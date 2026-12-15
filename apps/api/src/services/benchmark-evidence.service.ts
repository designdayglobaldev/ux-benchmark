import { prisma } from '../db/prisma';
import type {
  ComputedBenchmarkScores,
  RubricCheckResult,
  RubricItem,
} from './benchmark-rubric';

export interface PeerStats {
  categoryName: string;
  peerAppsCount: number;
  peerAppNames: string[];
  avgScreensInFlow: number | null;
}

export interface BusinessRiskItem {
  id: string;
  title: string;
  dimension: string;
  status: 'PARTIAL' | 'FAIL';
  businessRisk: string;
  researchCitation: string;
  devAction: string;
}

export interface BusinessSummary {
  overallScore: number;
  conversionReadiness: number;
  trustScore: number;
  speedToValue: number;
  peerComparisonText: string;
  topRisks: BusinessRiskItem[];
  quickWins: BusinessRiskItem[];
}

export async function getCategoryPeerStats(
  categoryId?: string,
  flowName?: string
): Promise<PeerStats> {
  try {
    const [apps, totalAppsInCategory] = await Promise.all([
      prisma.app.findMany({
        where: {
          ...(categoryId ? { categoryId } : {}),
          status: 'LIVE',
        },
        select: {
          name: true,
          category: { select: { title: true } },
        },
        take: 5,
      }),
      prisma.app.count({
        where: {
          ...(categoryId ? { categoryId } : {}),
          status: 'LIVE',
        },
      }),
    ]);

    const categoryName = apps[0]?.category?.title || 'Industry';
    const peerAppNames = apps.map((a) => a.name).slice(0, 5);

    let avgScreensInFlow: number | null = null;
    if (flowName) {
      const flow = await prisma.flow.findFirst({
        where: { name: { contains: flowName, mode: 'insensitive' } },
        select: { id: true },
      });
      if (flow) {
        const grouped = await prisma.screen.groupBy({
          by: ['appId'],
          where: {
            flowId: flow.id,
            ...(categoryId ? { app: { categoryId } } : {}),
          },
          _count: { id: true },
        });
        if (grouped.length > 0) {
          const total = grouped.reduce((sum, g) => sum + g._count.id, 0);
          avgScreensInFlow = Math.round(total / grouped.length);
        }
      }
    }

    return {
      categoryName,
      peerAppsCount: totalAppsInCategory,
      peerAppNames,
      avgScreensInFlow,
    };
  } catch (err) {
    console.warn('Failed to fetch category peer stats (using fallback):', err);
    return {
      categoryName: 'Industry',
      peerAppsCount: 0,
      peerAppNames: [],
      avgScreensInFlow: null,
    };
  }
}

export function buildBusinessSummary(
  scores: ComputedBenchmarkScores,
  results: RubricCheckResult[],
  rubric: RubricItem[],
  peerStats: PeerStats
): BusinessSummary {
  const resultMap = new Map(results.map((r) => [r.id, r]));

  const failedOrPartial: BusinessRiskItem[] = rubric
    .filter((item) => {
      const st = resultMap.get(item.id)?.status ?? 'FAIL';
      return st === 'FAIL' || st === 'PARTIAL';
    })
    .sort((a, b) => b.weight - a.weight)
    .map((item) => ({
      id: item.id,
      title: item.question,
      dimension: item.businessDimension,
      status: (resultMap.get(item.id)?.status ?? 'FAIL') as 'PARTIAL' | 'FAIL',
      businessRisk: item.businessRisk,
      researchCitation: item.researchCitation,
      devAction: item.devAction,
    }));

  const peerList =
    peerStats.peerAppNames.length > 0
      ? `Benchmarked against ${peerStats.peerAppsCount} ${peerStats.categoryName} apps (including ${peerStats.peerAppNames.slice(0, 3).join(', ')}).`
      : 'Benchmarked against curated industry UX research standards.';

  const flowAvgNote =
    peerStats.avgScreensInFlow !== null
      ? ` Average ${peerStats.categoryName} flow length: ${peerStats.avgScreensInFlow} screens.`
      : '';

  return {
    overallScore: scores.overallScore,
    conversionReadiness: scores.businessDimensions.conversion,
    trustScore: scores.businessDimensions.trust,
    speedToValue: scores.businessDimensions.speedToValue,
    peerComparisonText: `${peerList}${flowAvgNote}`,
    topRisks: failedOrPartial.slice(0, 3),
    quickWins: failedOrPartial.slice(0, 5),
  };
}
