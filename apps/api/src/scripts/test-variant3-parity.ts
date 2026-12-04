import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

import { CognitiveSearchEngine } from '../services/search';
import { prisma } from '../db/prisma';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const args = process.argv.slice(2);
  const fullMode = args.includes('--full');

  const baseline = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../../../docs/arm_a_full_dev_baseline.json'), 'utf8'));
  const fieldCache = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../scratch/dev77_field_matches_cache.json'), 'utf8'));
  const devQueries = baseline.results.filter((r: any) => r.ndcg10 !== null);

  // When not --full, run 3 representative queries (1 flow, 1 situational, 1 compare) within Voyage 3 RPM burst
  const targetQueries = fullMode
    ? devQueries
    : [
        devQueries.find((r: any) => r.id === 'UXB-001'),
        devQueries.find((r: any) => r.id === 'UXB-036'),
        devQueries.find((r: any) => r.id === 'UXB-101'),
      ].filter(Boolean);

  console.log(`Running Variant 3 production parity test on ${targetQueries.length} dev queries (${fullMode ? 'FULL 77' : '3-QUERY SMOKE'})...`);
  if (!fullMode) {
    console.log('Waiting 40s for Voyage 3-RPM window reset before smoke queries...');
    await sleep(40000);
  }

  let exactTop10Matches = 0;
  let highOverlapCount = 0;

  for (let i = 0; i < targetQueries.length; i++) {
    const r = targetQueries[i];
    const rm = fieldCache.queries[r.id]?.resolvedMatches || [];

    // Offline Variant 3 reference top-10
    const offMap = new Map<string, { key: string; score: number }>();
    for (const f of r.firstStageCandidates || []) {
      const key = `${f.appSlug.toLowerCase()}:::${f.flowSlug.toLowerCase()}`;
      offMap.set(key, { key, score: f.anchorSimilarity || 0.4 });
    }
    for (const hit of rm) {
      const key = `${hit.appSlug.toLowerCase()}:::${hit.flowSlug.toLowerCase()}`;
      const cur = offMap.get(key);
      offMap.set(key, { key, score: (cur ? cur.score : 0.4) + hit.similarity * 0.20 });
    }
    const offlineTop10 = Array.from(offMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 10)
      .map((x) => x.key);

    // Production CognitiveSearchEngine with feature flag enabled
    const prodRes = await CognitiveSearchEngine.search({
      prompt: r.query,
      limit: 10,
      variant3Fusion: true,
    });
    const prodTop10 = prodRes.flows.map((f) => `${f.appSlug.toLowerCase()}:::${f.flowSlug.toLowerCase()}`);

    const identical = JSON.stringify(offlineTop10) === JSON.stringify(prodTop10);
    const prodSet = new Set(prodTop10);
    const overlap = offlineTop10.filter((k) => prodSet.has(k)).length;
    if (identical) exactTop10Matches++;
    if (overlap >= Math.min(8, offlineTop10.length)) highOverlapCount++;

    console.log(`[${r.id}] identicalTop10=${identical} | setOverlap=${overlap}/${offlineTop10.length} (prod=${prodTop10.length})`);
    if (!identical) {
      console.log(`  Offline top-5: ${offlineTop10.slice(0, 5).join(', ')}`);
      console.log(`  Prod    top-5: ${prodTop10.slice(0, 5).join(', ')}`);
    }

    if (i < targetQueries.length - 1) {
      await sleep(22000);
    }
  }

  console.log(`\nParity Summary: ${exactTop10Matches}/${targetQueries.length} identical top-10 (${((exactTop10Matches / targetQueries.length) * 100).toFixed(1)}%), high-overlap=${highOverlapCount}/${targetQueries.length}`);
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
