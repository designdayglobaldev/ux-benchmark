import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { CognitiveSearchEngine, ScreenFieldEmbeddingService } from '../services/search';
import { prisma } from '../db/prisma';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function calcDCG(rels: number[], k = 10): number {
  let dcg = 0;
  for (let i = 0; i < Math.min(rels.length, k); i++) {
    dcg += (Math.pow(2, rels[i]) - 1) / Math.log2(i + 2);
  }
  return dcg;
}

function scoreFlows(
  flows: Array<{ appSlug: string; flowSlug: string }>,
  targets: Array<{ appSlug: string; flowSlug: string; grade: number }>
): number {
  if (!targets || targets.length === 0) return 0;
  const targetMap = new Map<string, number>();
  for (const t of targets) {
    targetMap.set(`${t.appSlug.toLowerCase()}:::${t.flowSlug.toLowerCase()}`, t.grade);
  }
  const rels = flows.map((f) => {
    const key = `${f.appSlug.toLowerCase()}:::${f.flowSlug.toLowerCase()}`;
    let g = targetMap.get(key) || 0;
    if (g === 0) {
      for (const [tKey, tGrade] of targetMap.entries()) {
        const [tApp, tFlow] = tKey.split(':::');
        if (f.appSlug.toLowerCase() === tApp && f.flowSlug.toLowerCase().includes(tFlow)) {
          g = Math.max(g, tGrade);
        }
      }
    }
    return g;
  });
  const dcg = calcDCG(rels, 10);
  const ideal = targets.map((t) => t.grade).sort((a, b) => b - a);
  const idcg = calcDCG(ideal, 10);
  return idcg > 0 ? Math.min(1.0, dcg / idcg) : 0;
}

function bootstrap(deltas: number[], iters = 10000, seed = 42) {
  let s = seed;
  const rng = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const n = deltas.length;
  const means = new Array<number>(iters);
  for (let i = 0; i < iters; i++) {
    let sum = 0;
    for (let j = 0; j < n; j++) {
      sum += deltas[Math.floor(rng() * n)];
    }
    means[i] = sum / n;
  }
  means.sort((a, b) => a - b);
  return {
    meanDelta: deltas.reduce((a, b) => a + b, 0) / n,
    ci95: [means[Math.floor(0.025 * iters)], means[Math.floor(0.975 * iters)]],
    pVal: means.filter((m) => m <= 0).length / iters,
  };
}

async function main() {
  const datasetPath = path.resolve(__dirname, '../../../../docs/UX_BENCH_V2_RECONCILED.json');
  const datasetHash = crypto.createHash('sha256').update(fs.readFileSync(datasetPath)).digest('hex');
  const dataset = JSON.parse(fs.readFileSync(datasetPath, 'utf8'));

  const testInDomain = dataset.filter((q: any) => q.split === 'test' && q.intent !== 'out_of_domain');
  console.log(`Running Step 6 Gate 1 Test Evaluation on ${testInDomain.length} in-domain test queries (w=0.05)...`);

  // Batch-embed all 51 test queries in 3 calls (~45s total)
  const vectors: number[][] = [];
  for (let i = 0; i < testInDomain.length; i += 20) {
    const batch = testInDomain.slice(i, i + 20).map((q: any) => q.query);
    console.log(`Embedding test batch ${Math.floor(i / 20) + 1} (${batch.length} queries)...`);
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        const emb = await ScreenFieldEmbeddingService.embedTexts(batch);
        vectors.push(...emb);
        break;
      } catch (err: any) {
        if (String(err.message).includes('429') && attempt < 4) {
          console.log('429 hit, sleeping 25s...');
          await sleep(25000);
        } else {
          throw err;
        }
      }
    }
  }

  const rows: any[] = [];
  for (let i = 0; i < testInDomain.length; i++) {
    const q = testInDomain[i];
    const vec = vectors[i];

    const a0Res = await CognitiveSearchEngine.search({
      prompt: q.query,
      limit: 10,
      variant3Fusion: false,
      disableReranker: true,
      precomputedQueryVector: vec,
    });
    if (a0Res.flows.length === 0) {
      throw new Error(`Empty A0 flows on ${q.id} (possible silent API/DB failure)`);
    }

    const v3Res = await CognitiveSearchEngine.search({
      prompt: q.query,
      limit: 10,
      variant3Fusion: true,
      fieldFusionWeight: 0.05,
      precomputedQueryVector: vec,
    });
    if (v3Res.flows.length === 0) {
      throw new Error(`Empty V3 flows on ${q.id} (possible silent API/DB failure)`);
    }

    const a0Score = scoreFlows(a0Res.flows, q.targets);
    const v3Score = scoreFlows(v3Res.flows, q.targets);
    rows.push({
      id: q.id,
      intent: q.intent,
      a0Ndcg10: a0Score,
      v3Ndcg10: v3Score,
      delta: v3Score - a0Score,
      a0Top5: a0Res.flows.slice(0, 5).map((f) => `${f.appSlug}:${f.flowSlug}`),
      v3Top5: v3Res.flows.slice(0, 5).map((f) => `${f.appSlug}:${f.flowSlug}`),
    });
    console.log(`[${i + 1}/${testInDomain.length}] ${q.id} (${q.intent}): A0=${a0Score.toFixed(4)} V3=${v3Score.toFixed(4)} (${v3Score >= a0Score ? '+' : ''}${(v3Score - a0Score).toFixed(4)})`);
  }

  const deltas = rows.map((r) => r.delta);
  const overall = bootstrap(deltas);
  const meanA0 = rows.reduce((s, r) => s + r.a0Ndcg10, 0) / rows.length;
  const meanV3 = rows.reduce((s, r) => s + r.v3Ndcg10, 0) / rows.length;

  const byIntent: Record<string, any> = {};
  for (const intent of ['flow', 'situational', 'component', 'compare']) {
    const sub = rows.filter((r) => r.intent === intent);
    const bs = bootstrap(sub.map((r) => r.delta));
    byIntent[intent] = {
      n: sub.length,
      meanA0: sub.reduce((s, r) => s + r.a0Ndcg10, 0) / sub.length,
      meanV3: sub.reduce((s, r) => s + r.v3Ndcg10, 0) / sub.length,
      ...bs,
    };
  }

  const out = {
    generatedAt: new Date().toISOString(),
    datasetPath: 'docs/UX_BENCH_V2_RECONCILED.json',
    datasetSha256: datasetHash,
    weight: 0.05,
    testInDomainCount: rows.length,
    meanA0,
    meanV3,
    overallBootstrap: overall,
    byIntent,
    rows,
  };

  const outPath = path.resolve(__dirname, '../../../../docs/gate1_step6_test_results.json');
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log('\n=== STEP 6 GATE 1 TEST RESULTS ===');
  console.log(`A0=${meanA0.toFixed(4)} -> V3=${meanV3.toFixed(4)} (delta=${overall.meanDelta.toFixed(4)}, CI=[${overall.ci95[0].toFixed(4)}, ${overall.ci95[1].toFixed(4)}], p=${overall.pVal.toFixed(4)})`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
