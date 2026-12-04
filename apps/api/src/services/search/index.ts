import { prisma } from '../../db/prisma';
import { VectorEngine, DenseSeedScreen } from './vector-engine';
import { GraphWalkEngine } from './graph-walk';
import { FlowStitcher } from './flow-stitcher';
import { IntentBalancer } from './intent-balancer';
import { RerankEngine } from './rerank-engine';
import { ScreenFieldEmbeddingService, FieldEmbeddingCandidate } from './screen-field-embedding.service';
import { IntentRouter } from './intent-router';
import type {
  CognitiveRetrievalParams,
  CognitiveSearchResult,
  RetrievedCandidateFlow,
  RetrievedApp,
} from './types';

export * from './types';
export { VectorEngine } from './vector-engine';
export { GraphWalkEngine } from './graph-walk';
export { FlowStitcher } from './flow-stitcher';
export { IntentBalancer } from './intent-balancer';
export { RerankEngine } from './rerank-engine';
export { FlowDocumentService } from './flow-document.service';
export { ScreenFieldEmbeddingService } from './screen-field-embedding.service';
export { IntentRouter } from './intent-router';

export class CognitiveSearchEngine {
  /**
   * Applies Variant 3 additive low-weight per-field fusion on Stage-1 dense candidate flows,
   * hydrating any newly injected (appId, flowId) flows not present in the dense candidate set.
   */
  private static async fuseVariant3Candidates(
    denseFlows: RetrievedCandidateFlow[],
    fieldHits: FieldEmbeddingCandidate[],
    weight: number
  ): Promise<RetrievedCandidateFlow[]> {
    const scoreMap = new Map<string, { flow?: RetrievedCandidateFlow; appId: string; flowId: string; score: number }>();

    for (const f of denseFlows) {
      const key = `${f.appId}:::${f.flowId}`;
      scoreMap.set(key, {
        flow: f,
        appId: f.appId,
        flowId: f.flowId,
        score: f.anchorSimilarity || 0.4,
      });
    }

    const missingFlowIds = new Set<string>();
    for (const fm of fieldHits) {
      const appId = fm.screen?.appId;
      const flowId = fm.screen?.flowId;
      if (!appId || !flowId) continue;

      const key = `${appId}:::${flowId}`;
      const existing = scoreMap.get(key);
      if (existing) {
        existing.score += fm.similarity * weight;
      } else {
        scoreMap.set(key, {
          appId,
          flowId,
          score: 0.4 + fm.similarity * weight,
        });
        missingFlowIds.add(flowId);
      }
    }

    // Hydrate newly injected (appId, flowId) pairs that were not in Stage-1 dense candidates
    if (missingFlowIds.size > 0) {
      const injectedScreens = await prisma.screen.findMany({
        where: {
          flowId: { in: Array.from(missingFlowIds) },
          imageUrl: { not: '' },
        },
        select: {
          id: true,
          name: true,
          screenNo: true,
          imageUrl: true,
          uxAnalysis: true,
          keyHighlights: true,
          evidenceWhoWhy: true,
          whereToUse: true,
          whereNotToUse: true,
          appId: true,
          flowId: true,
          app: { select: { id: true, name: true, slug: true } },
          flow: { select: { id: true, name: true, slug: true, description: true } },
          uiElements: { select: { title: true } },
        },
        orderBy: { screenNo: 'asc' },
      });

      const hitScreenIds = new Set(fieldHits.map((h) => h.screenId));
      const groupedByPair = new Map<string, any[]>();
      for (const sc of injectedScreens) {
        if (!sc.appId || !sc.flowId || !sc.app || !sc.flow) continue;
        const key = `${sc.appId}:::${sc.flowId}`;
        if (!scoreMap.has(key) || scoreMap.get(key)?.flow) continue;
        const list = groupedByPair.get(key) || [];
        if (list.length < 10) list.push(sc);
        groupedByPair.set(key, list);
      }

      for (const [key, scList] of groupedByPair.entries()) {
        const entry = scoreMap.get(key);
        const first = scList[0];
        if (!entry || entry.flow || !first?.app || !first?.flow) continue;
        entry.flow = {
          appId: first.app.id,
          appName: first.app.name,
          appSlug: first.app.slug,
          flowId: first.flow.id,
          flowName: first.flow.name,
          flowSlug: first.flow.slug,
          description: first.flow.description || `Flow from ${first.app.name}`,
          anchorSimilarity: entry.score,
          screens: scList.map((sc: any, idx: number) => ({
            id: sc.id,
            name: sc.name,
            screenNo: sc.screenNo || idx + 1,
            imageUrl: sc.imageUrl,
            uxAnalysis: sc.uxAnalysis,
            keyHighlights: sc.keyHighlights,
            evidenceWhoWhy: sc.evidenceWhoWhy,
            whereToUse: sc.whereToUse,
            whereNotToUse: sc.whereNotToUse,
            uiElements: (sc.uiElements || []).map((u: any) => u.title).filter(Boolean),
            isAnchor: hitScreenIds.has(sc.id),
            activationScore: hitScreenIds.has(sc.id) ? 1.0 : 0.6,
          })),
        };
      }
    }

    return Array.from(scoreMap.values())
      .filter((entry): entry is { flow: RetrievedCandidateFlow; appId: string; flowId: string; score: number } => Boolean(entry.flow))
      .sort((a, b) => b.score - a.score)
      .map((entry) => ({
        ...entry.flow,
        anchorSimilarity: entry.score,
      }));
  }

  /**
   * Main High-Level Search Pipeline:
   * 1. Multi-Intent Balancing: splits "A or B" / "X vs Y" into balanced sub-queries.
   * 2. Dense Vector Retrieval: Voyage-multimodal-3 + HNSW pgvector.
   * 3. Graph Walk: Spreading activation across FLOW_SEQUENCE & SHARED_PATTERN edges.
   * 4. Contiguous Flow Stitching: Fills step gaps for uninterrupted user journeys.
   * 5. Scoring:
   *    - Variant 3 Feature Flag (`variant3Fusion: true`): unrouted low-weight per-field fusion (w=0.20), reranker bypassed.
   *    - Arm A0 Fallback (`disableReranker: true`): pure dense ranking without reranker.
   *    - Legacy Arm A / A+: routed field seeds + Voyage rerank-2 cross-encoder.
   */
  public static async search(params: CognitiveRetrievalParams): Promise<CognitiveSearchResult> {
    const {
      prompt,
      limit = 4,
      injectRationale = true,
      variant3Fusion = process.env.FEATURE_VARIANT3_FUSION === 'true',
      disableReranker = process.env.FEATURE_ENABLE_RERANKER !== 'true',
      fieldFusionWeight = 0.05,
    } = params;
    const subQueries = IntentBalancer.splitPromptIntents(prompt);

    const aggregatedFlows: RetrievedCandidateFlow[] = [];
    const aggregatedApps: RetrievedApp[] = [];
    const rawAnchors: any[] = [];
    const seenFlowKeys = new Set<string>();
    const seenAppIds = new Set<string>();

    const perQueryLimit = subQueries.length > 1 ? Math.max(2, Math.floor(limit / subQueries.length)) : limit;

    for (const q of subQueries) {
      try {
        // 1. Embed query (or reuse precomputed vector for single-query batched eval)
        const [vector, routeClassification] = await Promise.all([
          params.precomputedQueryVector && subQueries.length === 1
            ? Promise.resolve(params.precomputedQueryVector)
            : VectorEngine.embedQuery(q),
          Promise.resolve(IntentRouter.classify(q)),
        ]);
        const vectorJson = JSON.stringify(vector);
        const shouldSearchFields = variant3Fusion || (!disableReranker && routeClassification.activeRoutes.includes('situational'));

        // 2. Dense vector searches (App, Screen, and Situational Fields in parallel)
        const [apps, seedScreens, situationalFields] = await Promise.all([
          VectorEngine.searchApps(vectorJson, 12),
          VectorEngine.searchAnchorScreens(vectorJson, 24),
          shouldSearchFields
            ? ScreenFieldEmbeddingService.searchFields(vector, {
                fields: ['WHERE_TO_USE', 'WHERE_NOT_TO_USE'],
                limit: variant3Fusion ? 20 : 10,
                minSimilarity: 0.35,
              })
            : Promise.resolve([]),
        ]);

        // For Variant 3 & A0, keep dense seeds separate so dense anchorSimilarity is untouched
        const combinedSeeds: DenseSeedScreen[] = variant3Fusion
          ? [...seedScreens]
          : (() => {
              const situationalSeeds: DenseSeedScreen[] = [];
              for (const sf of situationalFields) {
                if (sf.screen && !seedScreens.some((s) => s.id === sf.screenId)) {
                  situationalSeeds.push({
                    id: sf.screen.id,
                    name: sf.screen.name,
                    appName: sf.screen.name || '',
                    similarity: sf.similarity,
                  });
                }
              }
              return [...situationalSeeds, ...seedScreens];
            })();
        combinedSeeds.forEach((s) => rawAnchors.push(s));

        // 3. Spreading activation graph walk
        const anchorIds = combinedSeeds.map((s) => s.id);
        const activatedNodes = await GraphWalkEngine.walk(anchorIds, 50);

        // 4. Contiguous flow stitching (reconstruct complete flows)
        const candidateCap = Math.max(5, perQueryLimit);
        const candidateFlows = await FlowStitcher.stitchFlows(combinedSeeds, activatedNodes, candidateCap);

        // 5. Variant 3 fusion / Arm A0 / Cross-Encoder Re-Ranking
        let rankedFlows = candidateFlows;
        if (variant3Fusion) {
          rankedFlows = await CognitiveSearchEngine.fuseVariant3Candidates(
            candidateFlows,
            situationalFields,
            fieldFusionWeight
          );
        } else if (!disableReranker && candidateFlows.length > 1) {
          const flowCandidates = candidateFlows.map((f) => {
            const anchors = f.screens.filter((s) => s.isAnchor);
            const nonAnchors = f.screens.filter((s) => !s.isAnchor);
            const selected = [...anchors, ...nonAnchors].slice(0, 5);
            const representativeScreens = selected.sort((a, b) => a.screenNo - b.screenNo);

            const screenSummaries = representativeScreens
              .map((s) => {
                if (!injectRationale) {
                  return `[Step ${s.screenNo}] ${s.name}`;
                }
                const parts = [
                  `[Step ${s.screenNo}] ${s.name}`,
                  s.uiElements && s.uiElements.length > 0 ? `Components: ${s.uiElements.slice(0, 4).join(', ')}` : null,
                  s.whereToUse ? `Where To Use: ${s.whereToUse.slice(0, 300)}` : null,
                  s.whereNotToUse ? `Where Not To Use: ${s.whereNotToUse.slice(0, 200)}` : null,
                  s.evidenceWhoWhy ? `Evidence: ${s.evidenceWhoWhy.slice(0, 200)}` : null,
                  s.keyHighlights ? `Highlights: ${s.keyHighlights.slice(0, 200)}` : null,
                ].filter(Boolean);
                return parts.join(' | ');
              })
              .join('\n');

            const document = `App: ${f.appName}\nFlow: ${f.flowName}\nDescription: ${f.description}\nScreens:\n${screenSummaries}`;
            return { id: `${f.appId}:::${f.flowId}`, document };
          });

          const rerankResults = await RerankEngine.rerank(q, flowCandidates, candidateFlows.length);
          if (rerankResults.length > 0) {
            rankedFlows = rerankResults.map((r) => {
              const flow = candidateFlows[r.index];
              return {
                ...flow,
                anchorSimilarity: Math.max(flow.anchorSimilarity, r.relevanceScore),
              };
            });
          }
        }

        for (const f of rankedFlows) {
          const key = `${f.appId}:::${f.flowId}`;
          if (!seenFlowKeys.has(key)) {
            seenFlowKeys.add(key);
            aggregatedFlows.push(f);
          }
        }

        for (const a of apps) {
          if (!seenAppIds.has(a.id)) {
            seenAppIds.add(a.id);
            aggregatedApps.push(a);
          }
        }
      } catch (err) {
        console.warn(`[CognitiveSearchEngine] Subquery failed for "${q}":`, err);
      }
    }

    return {
      apps: aggregatedApps.slice(0, 10),
      flows: aggregatedFlows.slice(0, limit),
      rawAnchors: rawAnchors.slice(0, 8),
    };
  }
}

