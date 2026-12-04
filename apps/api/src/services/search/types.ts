export interface CognitiveRetrievalParams {
  prompt: string;
  limit?: number;
  injectRationale?: boolean; // When true (Arm A+), injects whereToUse, whereNotToUse, and highlights into rerank payload
  variant3Fusion?: boolean; // Feature flag: dense + unrouted low-weight per-field fusion (w=0.20), reranker bypassed
  disableReranker?: boolean; // When true, bypass cross-encoder reranker (Arm A0 / Variant 3)
  fieldFusionWeight?: number; // Weight w applied to ScreenFieldEmbedding matches (default 0.20)
  precomputedQueryVector?: number[]; // Optional precomputed query vector for batched evaluations
}

export interface RetrievedFlowScreen {
  id: string;
  name: string;
  screenNo: number;
  imageUrl: string;
  uxAnalysis?: string | null;
  keyHighlights?: string | null;
  evidenceWhoWhy?: string | null;
  whereToUse?: string | null;
  whereNotToUse?: string | null;
  uiElements?: string[];
  isAnchor?: boolean;
  activationScore: number;
}

export interface RetrievedCandidateFlow {
  appId: string;
  appName: string;
  appSlug: string;
  flowId: string;
  flowName: string;
  flowSlug: string;
  description: string;
  anchorSimilarity: number;
  screens: RetrievedFlowScreen[];
}

export interface RetrievedApp {
  id: string;
  name: string;
  slug: string;
  category: string;
  similarity: number;
}

export interface CognitiveSearchResult {
  apps: RetrievedApp[];
  flows: RetrievedCandidateFlow[];
  rawAnchors: Array<{
    id: string;
    name: string;
    appName: string;
    similarity: number;
  }>;
}

