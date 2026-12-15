export const RUBRIC_VERSION = 'v2';

export type BenchmarkMetricKey =
  | 'marketStandardParity'
  | 'provenPatternAdherence'
  | 'informationDensityMatch'
  | 'competitiveEdge';

export type BusinessDimension = 'conversion' | 'trust' | 'speedToValue';

export type CheckStatus = 'PASS' | 'PARTIAL' | 'FAIL';

export interface RubricItem {
  id: string;
  metric: BenchmarkMetricKey;
  businessDimension: BusinessDimension;
  weight: number;
  question: string;
  businessRisk: string;
  devAction: string;
  researchCitation: string;
}

export interface RubricCheckResult {
  id: string;
  status: CheckStatus;
  observation: string;
}

export interface ComputedBenchmarkScores {
  rubricVersion: string;
  overallScore: number;
  metrics: Record<BenchmarkMetricKey, number>;
  businessDimensions: Record<BusinessDimension, number>;
}

const CORE_RUBRIC: RubricItem[] = [
  {
    id: 'core_primary_cta',
    metric: 'marketStandardParity',
    businessDimension: 'conversion',
    weight: 2,
    question: 'Is there a single, unmistakable primary call-to-action (CTA) button above the fold with high contrast?',
    businessRisk: 'Users may miss or hesitate on the main action, directly lowering conversion.',
    devAction: 'Ensure primary CTA uses high-contrast fill, min 44px height, and sits above the fold.',
    researchCitation: 'NN/g: Clear visual hierarchy on primary actions reduces task hesitation by up to 35%.',
  },
  {
    id: 'core_trust_signal',
    metric: 'provenPatternAdherence',
    businessDimension: 'trust',
    weight: 2,
    question: 'Are relevant trust or reassurance cues visible (e.g. brand logo, security badge, social proof, or clear pricing/terms)?',
    businessRisk: 'Lack of reassurance cues increases user anxiety and abandonment before commitment.',
    devAction: 'Add concise reassurance copy, security/privacy cue, or social proof near the primary CTA.',
    researchCitation: 'Baymard Institute: 18% of users abandon flows when trust and security cues are missing.',
  },
  {
    id: 'core_density_clarity',
    metric: 'informationDensityMatch',
    businessDimension: 'speedToValue',
    weight: 1.5,
    question: 'Is the screen free of competing clutter, with clear spacing and scannable hierarchy?',
    businessRisk: 'Visual clutter slows comprehension and increases early bounce rate.',
    devAction: 'Group secondary actions into menus/links and enforce consistent spacing tokens.',
    researchCitation: 'NN/g: Users read at most 20–28% of words on a page; scannable hierarchy speeds time-to-value.',
  },
  {
    id: 'core_copy_value',
    metric: 'provenPatternAdherence',
    businessDimension: 'conversion',
    weight: 1.5,
    question: 'Does the headline or prompt clearly state the user benefit rather than generic system jargon?',
    businessRisk: 'Unclear value proposition causes users to drop off before understanding why to continue.',
    devAction: 'Replace generic headings with outcome-focused copy and concise supporting subtext.',
    researchCitation: 'CXL Research: Benefit-oriented headlines outperform generic labels in first-time user activation.',
  },
  {
    id: 'core_error_prevention',
    metric: 'competitiveEdge',
    businessDimension: 'trust',
    weight: 1,
    question: 'Are inputs, controls, or interactive states clearly afforded (e.g. visible labels, placeholders, or active states)?',
    businessRisk: 'Ambiguous controls cause mis-taps, form errors, and frustrated drop-offs.',
    devAction: 'Add explicit input labels, focus/disabled states, and inline validation feedback.',
    researchCitation: 'Baymard Institute: Inline validation and clear field affordances reduce form errors by 22%.',
  },
  {
    id: 'core_accessibility_contrast',
    metric: 'marketStandardParity',
    businessDimension: 'speedToValue',
    weight: 1,
    question: 'Is body and button text legible with sufficient contrast and comfortable tap/click targets?',
    businessRisk: 'Poor legibility excludes users on mobile/bright screens and hurts completion.',
    devAction: 'Verify WCAG AA contrast (>= 4.5:1 for body text) and >= 44x44px touch targets.',
    researchCitation: 'W3C WAI: Accessible contrast and target sizing measurably improve mobile task completion.',
  },
];

const FLOW_SPECIFIC_RUBRIC: Record<string, RubricItem[]> = {
  onboarding: [
    {
      id: 'onboarding_progress',
      metric: 'marketStandardParity',
      businessDimension: 'speedToValue',
      weight: 1.5,
      question: 'Is there a clear progress indicator (e.g. step count or progress bar) showing how much is left?',
      businessRisk: 'Users abandon multi-step onboarding when they cannot tell how long it will take.',
      devAction: 'Render a step indicator (e.g. "Step 2 of 4" or progress bar) in the header.',
      researchCitation: 'Appcues Benchmark: Progress indicators increase onboarding completion by 12–18%.',
    },
    {
      id: 'onboarding_skip_escape',
      metric: 'competitiveEdge',
      businessDimension: 'conversion',
      weight: 1,
      question: 'Can users skip optional personalization steps or move forward without unnecessary friction?',
      businessRisk: 'Forcing non-essential questions before value delivery increases early churn.',
      devAction: 'Add a secondary "Skip for now" action on optional personalization steps.',
      researchCitation: 'Reforge: Deferring non-essential setup until after first value improves Day-1 retention.',
    },
  ],
  checkout: [
    {
      id: 'checkout_price_transparency',
      metric: 'provenPatternAdherence',
      businessDimension: 'trust',
      weight: 2,
      question: 'Is the total price, currency, and any fees/taxes clearly visible before final confirmation?',
      businessRisk: 'Hidden or unclear pricing is the #1 driver of checkout abandonment.',
      devAction: 'Display itemized subtotal, fees, and final total above the payment CTA.',
      researchCitation: 'Baymard Institute: 48% of checkout abandonments are caused by unexpected extra costs.',
    },
    {
      id: 'checkout_payment_methods',
      metric: 'marketStandardParity',
      businessDimension: 'conversion',
      weight: 1.5,
      question: 'Are express or familiar payment methods (e.g. Apple Pay, Google Pay, Card) clearly presented?',
      businessRisk: 'Missing fast payment options adds friction and lowers paid conversion.',
      devAction: 'Surface express wallet buttons alongside standard card entry.',
      researchCitation: 'Stripe Checkout Report: Express payment methods increase mobile conversion by up to 14%.',
    },
  ],
  login: [
    {
      id: 'login_sso_options',
      metric: 'marketStandardParity',
      businessDimension: 'speedToValue',
      weight: 1.5,
      question: 'Are fast sign-in options (e.g. Google/Apple SSO or magic link) offered alongside email/password?',
      businessRisk: 'Password-only login slows down returning users and increases failed sign-ins.',
      devAction: 'Add OAuth/SSO buttons above or below the email/password form.',
      researchCitation: 'Auth0 Benchmark: Social/SSO login reduces sign-in drop-off by ~20% on mobile.',
    },
  ],
};

export function getRubricForFlow(flowName?: string): RubricItem[] {
  const normalized = (flowName || '').toLowerCase();
  let extra: RubricItem[] = [];

  if (normalized.includes('onboard')) extra = FLOW_SPECIFIC_RUBRIC.onboarding;
  else if (normalized.includes('checkout') || normalized.includes('pay') || normalized.includes('cart')) {
    extra = FLOW_SPECIFIC_RUBRIC.checkout;
  } else if (normalized.includes('login') || normalized.includes('sign in') || normalized.includes('auth')) {
    extra = FLOW_SPECIFIC_RUBRIC.login;
  }

  return [...CORE_RUBRIC, ...extra];
}

const STATUS_VALUE: Record<CheckStatus, number> = {
  PASS: 1,
  PARTIAL: 0.5,
  FAIL: 0,
};

export function computeRubricScores(
  results: RubricCheckResult[],
  rubric: RubricItem[]
): ComputedBenchmarkScores {
  const resultMap = new Map(results.map((r) => [r.id, r.status]));

  const metricTotals: Record<BenchmarkMetricKey, { earned: number; max: number }> = {
    marketStandardParity: { earned: 0, max: 0 },
    provenPatternAdherence: { earned: 0, max: 0 },
    informationDensityMatch: { earned: 0, max: 0 },
    competitiveEdge: { earned: 0, max: 0 },
  };

  const bizTotals: Record<BusinessDimension, { earned: number; max: number }> = {
    conversion: { earned: 0, max: 0 },
    trust: { earned: 0, max: 0 },
    speedToValue: { earned: 0, max: 0 },
  };

  let totalEarned = 0;
  let totalMax = 0;

  for (const item of rubric) {
    const status = resultMap.get(item.id) ?? 'FAIL';
    const earned = STATUS_VALUE[status] * item.weight;

    totalEarned += earned;
    totalMax += item.weight;

    metricTotals[item.metric].earned += earned;
    metricTotals[item.metric].max += item.weight;

    bizTotals[item.businessDimension].earned += earned;
    bizTotals[item.businessDimension].max += item.weight;
  }

  const to10 = (earned: number, max: number) =>
    max > 0 ? Math.round((earned / max) * 100) / 10 : 0;
  const to100 = (earned: number, max: number) =>
    max > 0 ? Math.round((earned / max) * 100) : 0;

  return {
    rubricVersion: RUBRIC_VERSION,
    overallScore: to100(totalEarned, totalMax),
    metrics: {
      marketStandardParity: to10(metricTotals.marketStandardParity.earned, metricTotals.marketStandardParity.max),
      provenPatternAdherence: to10(metricTotals.provenPatternAdherence.earned, metricTotals.provenPatternAdherence.max),
      informationDensityMatch: to10(metricTotals.informationDensityMatch.earned, metricTotals.informationDensityMatch.max),
      competitiveEdge: to10(metricTotals.competitiveEdge.earned, metricTotals.competitiveEdge.max),
    },
    businessDimensions: {
      conversion: to100(bizTotals.conversion.earned, bizTotals.conversion.max),
      trust: to100(bizTotals.trust.earned, bizTotals.trust.max),
      speedToValue: to100(bizTotals.speedToValue.earned, bizTotals.speedToValue.max),
    },
  };
}
