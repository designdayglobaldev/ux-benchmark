import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  RUBRIC_VERSION,
  getRubricForFlow,
  computeRubricScores,
  type RubricCheckResult,
} from '../benchmark-rubric';

describe('benchmark-rubric', () => {
  it('falls back to general rubric when flow type is unknown', () => {
    const unknownRubric = getRubricForFlow('SomeUnknownFlowType');
    const generalRubric = getRubricForFlow('general');
    assert.equal(unknownRubric.length, generalRubric.length);
    assert.ok(unknownRubric.length >= 6);
  });

  it('returns 100 overall and 10 per metric when all checks PASS', () => {
    const rubric = getRubricForFlow('onboarding');
    const results: RubricCheckResult[] = rubric.map((item) => ({
      id: item.id,
      status: 'PASS',
      observation: 'Verified',
    }));

    const scores = computeRubricScores(results, rubric);
    assert.equal(scores.rubricVersion, RUBRIC_VERSION);
    assert.equal(scores.overallScore, 100);
    assert.equal(scores.metrics.marketStandardParity, 10);
    assert.equal(scores.metrics.provenPatternAdherence, 10);
    assert.equal(scores.metrics.informationDensityMatch, 10);
    assert.equal(scores.metrics.competitiveEdge, 10);
  });

  it('computes deterministic weighted scores for mixed PASS / PARTIAL / FAIL', () => {
    const rubric = getRubricForFlow('general');
    const results: RubricCheckResult[] = rubric.map((item, idx) => ({
      id: item.id,
      status: idx % 2 === 0 ? 'PASS' : 'FAIL',
      observation: 'Checked',
    }));

    const first = computeRubricScores(results, rubric);
    const second = computeRubricScores(results, rubric);
    assert.deepEqual(first, second);
    assert.ok(first.overallScore > 0 && first.overallScore < 100);
  });
});
