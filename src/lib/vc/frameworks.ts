// MeridianVC — Project Ascension
// Sector-Specific Venture Diligence Frameworks (6 Institutional Sector Archetypes)
// Pure deterministic TypeScript — zero fabricated metrics, strict unknown handling.

export type SectorId =
  | 'b2b_saas'
  | 'consumer_d2c'
  | 'marketplace'
  | 'fintech'
  | 'ai_infra_applied_ai'
  | 'deep_tech_healthcare';

export interface SectorKpiBenchmark {
  key: string;
  label: string;
  unit: '%' | 'x' | 'months' | 'days' | 'ratio' | '$M';
  topQuartile: number;
  median: number;
  redFlagThreshold: number;
  direction: 'higher_is_better' | 'lower_is_better';
  rationale: string;
}

export interface SectorDiligenceCheck {
  id: string;
  category: 'financials' | 'retention' | 'gtm' | 'moat' | 'risk' | 'regulatory';
  title: string;
  evidenceRequired: string;
  criticality: 'mandatory' | 'high' | 'standard';
  linkedMetricKeys: string[];
}

export interface SectorMetricSnapshot {
  grossMarginPct?: number | null;
  contributionMarginPct?: number | null;
  nrrPct?: number | null;
  grrPct?: number | null;
  burnMultiple?: number | null;
  cacPaybackMonths?: number | null;
  ltvCacRatio?: number | null;
  runwayMonths?: number | null;
  revenueGrowthPct?: number | null;
  workingCapitalDays?: number | null;
  takeRatePct?: number | null;
  gmvToNetRevRatio?: number | null;
  repeatPurchase12mPct?: number | null;
  paidAcquisitionSharePct?: number | null;
  liquidityFillRatePct?: number | null;
  lossProvisionRatePct?: number | null;
  inferenceCogsSharePct?: number | null;
  productionArrSharePct?: number | null;
  nonDilutiveGrantSharePct?: number | null;
  topCustomerConcentrationPct?: number | null;
}

export interface SectorRedFlagRule {
  id: string;
  label: string;
  severity: 'critical' | 'warning';
  conditionSummary: string;
  questionOnTrigger: string;
  evaluate: (
    metrics: SectorMetricSnapshot,
    contextText: string
  ) => { triggered: boolean; detail: string; status: 'triggered' | 'clear' | 'unknown' };
}

export interface SectorFramework {
  id: SectorId;
  name: string;
  aliases: string[];
  tagline: string;
  primaryRevenueModel: string;
  valuationBasis: string;
  kpiBenchmarks: SectorKpiBenchmark[];
  requiredDiligenceChecks: SectorDiligenceCheck[];
  redFlagRules: SectorRedFlagRule[];
  coreQuestions: string[];
}

export interface SectorKpiEvaluation {
  key: string;
  label: string;
  unit: SectorKpiBenchmark['unit'];
  observedValue: number | null;
  formattedValue: string;
  topQuartile: number;
  median: number;
  redFlagThreshold: number;
  rating: 'top_quartile' | 'median' | 'below_median' | 'red_flag' | 'unknown';
  rationale: string;
}

export interface SectorFrameworkAuditResult {
  frameworkId: SectorId;
  frameworkName: string;
  valuationBasis: string;
  kpiEvaluations: SectorKpiEvaluation[];
  triggeredRedFlags: Array<{
    id: string;
    label: string;
    severity: 'critical' | 'warning';
    detail: string;
  }>;
  unknownRedFlags: Array<{ id: string; label: string; conditionSummary: string }>;
  diligenceChecklist: Array<
    SectorDiligenceCheck & { status: 'covered' | 'missing_evidence' }
  >;
  founderDiligenceQuestions: string[];
  coveragePct: number;
}

function isFiniteNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function fmtKpi(val: number | null, unit: SectorKpiBenchmark['unit']): string {
  if (val === null) return 'Unknown';
  const rounded = Math.round(val * 100) / 100;
  switch (unit) {
    case '%':
      return `${rounded}%`;
    case 'x':
      return `${rounded}x`;
    case 'months':
      return `${rounded} mo`;
    case 'days':
      return `${rounded} d`;
    case '$M':
      return `$${rounded}M`;
    default:
      return `${rounded}`;
  }
}

export const SECTOR_FRAMEWORKS: Record<SectorId, SectorFramework> = {
  b2b_saas: {
    id: 'b2b_saas',
    name: 'B2B SaaS',
    aliases: ['saas', 'b2b saas', 'enterprise software', 'vertical saas', 'workflow software', 'devtools'],
    tagline: 'Recurring software subscription economics, net expansion durability & capital-efficient GTM.',
    primaryRevenueModel: 'Annual / Multi-Year Recurring Software Subscriptions (ARR)',
    valuationBasis: 'Forward ARR Multiple (weighted by Rule of 40 & NRR)',
    kpiBenchmarks: [
      {
        key: 'grossMarginPct',
        label: 'Subscription Gross Margin',
        unit: '%',
        topQuartile: 80,
        median: 74,
        redFlagThreshold: 65,
        direction: 'higher_is_better',
        rationale: 'True B2B SaaS excludes implementation services and delivers >=75% recurring software GM.',
      },
      {
        key: 'nrrPct',
        label: 'Net Revenue Retention (NRR)',
        unit: '%',
        topQuartile: 120,
        median: 108,
        redFlagThreshold: 95,
        direction: 'higher_is_better',
        rationale: 'Expansion within existing logos compounds ARR without incremental CAC.',
      },
      {
        key: 'grrPct',
        label: 'Gross Revenue Retention (GRR)',
        unit: '%',
        topQuartile: 93,
        median: 88,
        redFlagThreshold: 80,
        direction: 'higher_is_better',
        rationale: 'GRR <80% signals leaky bucket churn that NRR expansion cannot mask indefinitely.',
      },
      {
        key: 'burnMultiple',
        label: 'Burn Multiple (Net Burn / Net New ARR)',
        unit: 'x',
        topQuartile: 1.2,
        median: 1.8,
        redFlagThreshold: 2.5,
        direction: 'lower_is_better',
        rationale: 'Measures capital consumed per dollar of durable net new ARR added.',
      },
      {
        key: 'cacPaybackMonths',
        label: 'Gross-Margin CAC Payback',
        unit: 'months',
        topQuartile: 12,
        median: 18,
        redFlagThreshold: 24,
        direction: 'lower_is_better',
        rationale: 'Payback >24 months strains working capital and slows scaling velocity.',
      },
      {
        key: 'ltvCacRatio',
        label: 'LTV : CAC Ratio',
        unit: 'x',
        topQuartile: 4.5,
        median: 3.2,
        redFlagThreshold: 2.2,
        direction: 'higher_is_better',
        rationale: 'Institutional SaaS requires >=3x LTV:CAC after gross-margin adjustment.',
      },
    ],
    requiredDiligenceChecks: [
      {
        id: 'saas-arr-quality',
        category: 'financials',
        title: 'ARR vs Non-Recurring Services Waterfall Separation',
        evidenceRequired: 'Customer-level ARR ledger separating subscriptions from setup/consulting fees.',
        criticality: 'mandatory',
        linkedMetricKeys: ['grossMarginPct', 'revenueGrowthPct'],
      },
      {
        id: 'saas-cohort-retention',
        category: 'retention',
        title: '12/24-Month Logo & Dollar Cohort Retention',
        evidenceRequired: 'Monthly cohort table showing GRR, contraction, and seat/usage expansion.',
        criticality: 'mandatory',
        linkedMetricKeys: ['nrrPct', 'grrPct'],
      },
      {
        id: 'saas-gtm-payback',
        category: 'gtm',
        title: 'Fully-Loaded S&M CAC Payback & Rep Ramp',
        evidenceRequired: 'Sales headcount quota attainment, pipeline conversion, and ACV ramp schedule.',
        criticality: 'high',
        linkedMetricKeys: ['cacPaybackMonths', 'ltvCacRatio'],
      },
      {
        id: 'saas-switching-moat',
        category: 'moat',
        title: 'System-of-Record Switching Cost Audit',
        evidenceRequired: 'Customer references confirming mission-critical ERP/CRM/compliance lock-in.',
        criticality: 'high',
        linkedMetricKeys: ['grrPct'],
      },
    ],
    redFlagRules: [
      {
        id: 'saas-services-disguise',
        label: 'Services-Heavy Agency Disguised as SaaS',
        severity: 'critical',
        conditionSummary: 'Subscription GM < 65% or heavy manual implementation services bundled into ARR.',
        questionOnTrigger: 'Break out recurring software ARR from one-time onboarding/managed services and explain your path to >=78% software GM.',
        evaluate: (m, txt) => {
          if (isFiniteNum(m.grossMarginPct) && m.grossMarginPct < 65) {
            return {
              triggered: true,
              status: 'triggered',
              detail: `Gross margin (${m.grossMarginPct}%) is below the 65% B2B SaaS floor, indicating hidden services or ops labor in COGS.`,
            };
          }
          if (/\b(managed service|custom implementation|professional services|agency)\b/i.test(txt)) {
            return {
              triggered: true,
              status: 'triggered',
              detail: 'Document text signals significant managed/professional services blended with software.',
            };
          }
          return isFiniteNum(m.grossMarginPct)
            ? { triggered: false, status: 'clear', detail: 'Gross margin aligns with pure SaaS delivery.' }
            : { triggered: false, status: 'unknown', detail: 'Gross margin not disclosed.' };
        },
      },
      {
        id: 'saas-leaky-bucket',
        label: 'Sub-Scale Retention / Leaky Bucket',
        severity: 'critical',
        conditionSummary: 'NRR < 95% or GRR < 80%.',
        questionOnTrigger: 'Walk through the last 10 churned logos: were losses driven by ROI failure, champion turnover, or incumbent displacement?',
        evaluate: (m) => {
          if (isFiniteNum(m.nrrPct) && m.nrrPct < 95) {
            return { triggered: true, status: 'triggered', detail: `NRR of ${m.nrrPct}% indicates net contraction across existing cohorts.` };
          }
          if (isFiniteNum(m.grrPct) && m.grrPct < 80) {
            return { triggered: true, status: 'triggered', detail: `GRR of ${m.grrPct}% exceeds institutional annual logo churn tolerance.` };
          }
          if (!isFiniteNum(m.nrrPct) && !isFiniteNum(m.grrPct)) {
            return { triggered: false, status: 'unknown', detail: 'Neither NRR nor GRR provided.' };
          }
          return { triggered: false, status: 'clear', detail: 'Cohort retention within B2B SaaS tolerance.' };
        },
      },
      {
        id: 'saas-inefficient-burn',
        label: 'Unsustainable Capital Burn Multiple',
        severity: 'warning',
        conditionSummary: 'Burn multiple > 2.5x or CAC payback > 24 months.',
        questionOnTrigger: 'Which GTM channels or R&D initiatives are driving the burn multiple above 2.5x, and what is the 2-quarter efficiency bridge?',
        evaluate: (m) => {
          if (isFiniteNum(m.burnMultiple) && m.burnMultiple > 2.5) {
            return { triggered: true, status: 'triggered', detail: `Burn multiple of ${m.burnMultiple}x exceeds the 2.5x Series A/B guardrail.` };
          }
          if (isFiniteNum(m.cacPaybackMonths) && m.cacPaybackMonths > 24) {
            return { triggered: true, status: 'triggered', detail: `CAC payback of ${m.cacPaybackMonths} months exceeds 24-month ceiling.` };
          }
          if (!isFiniteNum(m.burnMultiple) && !isFiniteNum(m.cacPaybackMonths)) {
            return { triggered: false, status: 'unknown', detail: 'Burn multiple and CAC payback inputs missing.' };
          }
          return { triggered: false, status: 'clear', detail: 'Burn efficiency and payback acceptable.' };
        },
      },
    ],
    coreQuestions: [
      'What exact portion of reported ARR is contracted multi-year recurring software versus pilot, usage burst, or implementation fees?',
      'Show bottom-up cohort NRR/GRR split by SMB vs Mid-Market vs Enterprise segments over the last 8 quarters.',
      'How long is median enterprise security/procurement cycle, and what percentage of pipeline is founder-led vs repeatable AE-closed?',
    ],
  },

  consumer_d2c: {
    id: 'consumer_d2c',
    name: 'Consumer / D2C',
    aliases: ['consumer', 'd2c', 'dtc', 'cpg', 'brand', 'consumables', 'consumer hardware', 'retail', 'commerce'],
    tagline: 'Architected repeat purchase, contribution margin after performance marketing, and inventory cash cycle.',
    primaryRevenueModel: 'Direct-to-Consumer & Omnichannel Repeat Product Sales',
    valuationBasis: 'Net Contribution / EBITDA Multiple (or Repeat-Adjusted Net Revenue)',
    kpiBenchmarks: [
      {
        key: 'grossMarginPct',
        label: 'Product Gross Margin (Landed)',
        unit: '%',
        topQuartile: 68,
        median: 56,
        redFlagThreshold: 45,
        direction: 'higher_is_better',
        rationale: 'Below 45% gross margin leaves zero room for shipping, returns, and paid acquisition.',
      },
      {
        key: 'contributionMarginPct',
        label: 'Net Contribution Margin (Post-Fulfillment & Ads)',
        unit: '%',
        topQuartile: 28,
        median: 18,
        redFlagThreshold: 8,
        direction: 'higher_is_better',
        rationale: 'True unit profitability after logistics, payment gateway, returns, and marketing.',
      },
      {
        key: 'repeatPurchase12mPct',
        label: '12-Month Repeat Customer Rate',
        unit: '%',
        topQuartile: 48,
        median: 32,
        redFlagThreshold: 20,
        direction: 'higher_is_better',
        rationale: 'Consumer VC requires architected repeat rather than perpetual Meta/Google CAC treadmill.',
      },
      {
        key: 'ltvCacRatio',
        label: '12-Month Contribution LTV : CAC',
        unit: 'x',
        topQuartile: 3.5,
        median: 2.4,
        redFlagThreshold: 1.6,
        direction: 'higher_is_better',
        rationale: 'LTV must be measured on contribution dollars (not top-line AOV) within 12–18 months.',
      },
      {
        key: 'workingCapitalDays',
        label: 'Cash Conversion Cycle (Inventory + AR - AP)',
        unit: 'days',
        topQuartile: 25,
        median: 48,
        redFlagThreshold: 75,
        direction: 'lower_is_better',
        rationale: 'High inventory days trap equity capital in working capital rather than brand growth.',
      },
    ],
    requiredDiligenceChecks: [
      {
        id: 'd2c-cm2-bridge',
        category: 'financials',
        title: 'SKU-Level CM1 / CM2 / CM3 Margin Bridge',
        evidenceRequired: 'Order-level P&L showing landed COGS, packaging, freight, RTO/returns, and blended CAC.',
        criticality: 'mandatory',
        linkedMetricKeys: ['grossMarginPct', 'contributionMarginPct'],
      },
      {
        id: 'd2c-cohort-repeat',
        category: 'retention',
        title: 'Organic vs Paid Repeat Cohort Curve',
        evidenceRequired: 'Monthly cohort repeat orders isolating unpaid organic/subscription reorders.',
        criticality: 'mandatory',
        linkedMetricKeys: ['repeatPurchase12mPct', 'ltvCacRatio'],
      },
      {
        id: 'd2c-working-capital',
        category: 'financials',
        title: 'Inventory Aging & Working Capital Stress Test',
        evidenceRequired: 'SKU inventory turnover, supplier credit terms, and seasonal peak cash requirements.',
        criticality: 'high',
        linkedMetricKeys: ['workingCapitalDays'],
      },
      {
        id: 'd2c-ip-moat',
        category: 'moat',
        title: 'Formulation / Tooling / Distribution Defensibility',
        evidenceRequired: 'Proof of proprietary formulation, owned molds/patents, or exclusive retail distribution (reject white-label).',
        criticality: 'high',
        linkedMetricKeys: ['grossMarginPct'],
      },
    ],
    redFlagRules: [
      {
        id: 'd2c-cac-treadmill',
        label: 'Paid Acquisition CAC Treadmill / Thin Contribution Margin',
        severity: 'critical',
        conditionSummary: 'Net contribution margin < 8% or LTV:CAC < 1.6x.',
        questionOnTrigger: 'Show first-order contribution margin before and after Meta/Google ad spend; what happens to revenue if paid ads pause for 60 days?',
        evaluate: (m) => {
          if (isFiniteNum(m.contributionMarginPct) && m.contributionMarginPct < 8) {
            return { triggered: true, status: 'triggered', detail: `Net contribution margin (${m.contributionMarginPct}%) leaves near-zero operating leverage.` };
          }
          if (isFiniteNum(m.ltvCacRatio) && m.ltvCacRatio < 1.6) {
            return { triggered: true, status: 'triggered', detail: `LTV:CAC (${m.ltvCacRatio}x) signals negative unit economics after returns/overhead.` };
          }
          if (!isFiniteNum(m.contributionMarginPct) && !isFiniteNum(m.ltvCacRatio)) {
            return { triggered: false, status: 'unknown', detail: 'Contribution margin and LTV:CAC missing.' };
          }
          return { triggered: false, status: 'clear', detail: 'Consumer unit contribution passes minimum floor.' };
        },
      },
      {
        id: 'd2c-one-off-hardware',
        label: 'One-Off Purchase Without Architected Repeat',
        severity: 'critical',
        conditionSummary: '12m repeat < 20% or one-off white-label hardware without consumables.',
        questionOnTrigger: 'What structural replenishment or consumable loop drives unpaid customer retention beyond the initial transaction?',
        evaluate: (m, txt) => {
          if (isFiniteNum(m.repeatPurchase12mPct) && m.repeatPurchase12mPct < 20) {
            return { triggered: true, status: 'triggered', detail: `12-month repeat rate of ${m.repeatPurchase12mPct}% lacks durable cohort compounding.` };
          }
          if (/\b(one-off|white-label|premium materials|appliance|smart gadget)\b/i.test(txt) && !/\b(refill|consumable|subscription)\b/i.test(txt)) {
            return { triggered: true, status: 'triggered', detail: 'Product description relies on one-off hardware/white-label without refill loop.' };
          }
          return isFiniteNum(m.repeatPurchase12mPct)
            ? { triggered: false, status: 'clear', detail: 'Repeat cadence satisfies consumer benchmark.' }
            : { triggered: false, status: 'unknown', detail: '12-month repeat rate not provided.' };
        },
      },
      {
        id: 'd2c-inventory-trap',
        label: 'Working Capital / Inventory Cash Trap',
        severity: 'warning',
        conditionSummary: 'Cash conversion cycle > 75 days.',
        questionOnTrigger: 'How will you finance 3x festive/seasonal inventory build without diluting equity holders?',
        evaluate: (m) => {
          if (isFiniteNum(m.workingCapitalDays) && m.workingCapitalDays > 75) {
            return { triggered: true, status: 'triggered', detail: `Cash conversion cycle of ${m.workingCapitalDays} days indicates heavy working capital drag.` };
          }
          return isFiniteNum(m.workingCapitalDays)
            ? { triggered: false, status: 'clear', detail: 'Working capital cycle manageable.' }
            : { triggered: false, status: 'unknown', detail: 'Inventory/receivables/payables days not disclosed.' };
        },
      },
    ],
    coreQuestions: [
      'Provide SKU-level CM1/CM2/CM3 margin bridge including return/RTO rates, warehousing, and payment gateway fees.',
      'What share of monthly orders comes from unpaid organic repeat customers vs Meta/Google/marketplace performance ads?',
      'Do you own proprietary IP, tooling, or formulations, or could a contract manufacturer replicate your hero SKU in 90 days?',
    ],
  },

  marketplace: {
    id: 'marketplace',
    name: 'Marketplace',
    aliases: ['marketplace', 'b2b commerce', 'aggregator', 'two-sided', 'network', 'freight', 'logistics marketplace'],
    tagline: 'Net take-rate integrity, liquidity density, disintermediation resistance & working capital discipline.',
    primaryRevenueModel: 'Net Take-Rate Commission + Embedded Workflow / Fintech Attach',
    valuationBasis: 'Net Revenue & Contribution Margin Multiple (NEVER raw GMV)',
    kpiBenchmarks: [
      {
        key: 'takeRatePct',
        label: 'Net Take Rate (Net Rev / GMV)',
        unit: '%',
        topQuartile: 18,
        median: 11,
        redFlagThreshold: 5,
        direction: 'higher_is_better',
        rationale: 'Sub-5% take rate signals a commodity brokerage / GMV pass-through trap.',
      },
      {
        key: 'gmvToNetRevRatio',
        label: 'GMV : Net Revenue Ratio',
        unit: 'x',
        topQuartile: 5,
        median: 9,
        redFlagThreshold: 15,
        direction: 'lower_is_better',
        rationale: 'Ratio >15x indicates vanity GMV masking razor-thin net economics.',
      },
      {
        key: 'contributionMarginPct',
        label: 'Contribution Margin (on Net Revenue)',
        unit: '%',
        topQuartile: 60,
        median: 42,
        redFlagThreshold: 20,
        direction: 'higher_is_better',
        rationale: 'Subsidies, rebates, and fulfillment ops must not consume net take-rate revenue.',
      },
      {
        key: 'liquidityFillRatePct',
        label: 'Match / Liquidity Fill Rate',
        unit: '%',
        topQuartile: 75,
        median: 55,
        redFlagThreshold: 35,
        direction: 'higher_is_better',
        rationale: 'Marketplace defensibility lives in instant match liquidity, not top-of-funnel signups.',
      },
      {
        key: 'nrrPct',
        label: 'Buyer Cohort GMV Retention (12m)',
        unit: '%',
        topQuartile: 110,
        median: 88,
        redFlagThreshold: 65,
        direction: 'higher_is_better',
        rationale: 'Declining buyer retention often indicates off-platform disintermediation.',
      },
    ],
    requiredDiligenceChecks: [
      {
        id: 'mkt-gmv-vs-net',
        category: 'financials',
        title: 'GMV-to-Net-Revenue & Subsidy Reconciliation',
        evidenceRequired: 'GAAP net revenue schedule stripping out contra-revenue discounts, buyer subsidies, and pass-through COGS.',
        criticality: 'mandatory',
        linkedMetricKeys: ['takeRatePct', 'gmvToNetRevRatio', 'contributionMarginPct'],
      },
      {
        id: 'mkt-disintermediation',
        category: 'moat',
        title: 'Leakage & Off-Platform Disintermediation Audit',
        evidenceRequired: 'Cohort repeat transaction telemetry proving buyers/suppliers remain on-platform after transaction #1.',
        criticality: 'mandatory',
        linkedMetricKeys: ['nrrPct', 'liquidityFillRatePct'],
      },
      {
        id: 'mkt-supply-conc',
        category: 'risk',
        title: 'Supply-Side & Demand-Side Concentration Analysis',
        evidenceRequired: 'Top-10 supplier and buyer share of GMV plus credit/receivables aging.',
        criticality: 'high',
        linkedMetricKeys: ['topCustomerConcentrationPct', 'workingCapitalDays'],
      },
    ],
    redFlagRules: [
      {
        id: 'mkt-gmv-trap',
        label: 'Subsidized GMV Aggregator Trap',
        severity: 'critical',
        conditionSummary: 'GMV:NetRev > 15x, take rate < 5%, or net contribution < 20%.',
        questionOnTrigger: 'Strip out all buyer/supplier incentives and logistics subsidies: what is your unsubsidized net take rate and contribution margin?',
        evaluate: (m) => {
          if (isFiniteNum(m.gmvToNetRevRatio) && m.gmvToNetRevRatio > 15) {
            return { triggered: true, status: 'triggered', detail: `GMV:NetRev ratio of ${m.gmvToNetRevRatio}x exposes a pass-through trading trap.` };
          }
          if (isFiniteNum(m.takeRatePct) && m.takeRatePct < 5) {
            return { triggered: true, status: 'triggered', detail: `Net take rate of ${m.takeRatePct}% is below sustainable marketplace threshold.` };
          }
          if (isFiniteNum(m.contributionMarginPct) && m.contributionMarginPct < 20) {
            return { triggered: true, status: 'triggered', detail: `Contribution margin (${m.contributionMarginPct}%) indicates heavy subsidization.` };
          }
          if (!isFiniteNum(m.takeRatePct) && !isFiniteNum(m.gmvToNetRevRatio) && !isFiniteNum(m.contributionMarginPct)) {
            return { triggered: false, status: 'unknown', detail: 'Take-rate, GMV ratio, and contribution margin undisclosed.' };
          }
          return { triggered: false, status: 'clear', detail: 'Take-rate and contribution structure clear aggregator trap screen.' };
        },
      },
      {
        id: 'mkt-leakage-risk',
        label: 'High Off-Platform Disintermediation Risk',
        severity: 'warning',
        conditionSummary: 'Buyer retention < 65% or directory-only brokerage without workflow/payments lock-in.',
        questionOnTrigger: 'Why can buyers and suppliers not transact directly via phone/WhatsApp after the first matched order?',
        evaluate: (m, txt) => {
          if (isFiniteNum(m.nrrPct) && m.nrrPct < 65) {
            return { triggered: true, status: 'triggered', detail: `Buyer cohort retention (${m.nrrPct}%) indicates severe platform leakage.` };
          }
          if (/\b(lead gen|directory|quote broker)\b/i.test(txt)) {
            return { triggered: true, status: 'triggered', detail: 'Broker/directory model faces high post-match disintermediation risk.' };
          }
          return isFiniteNum(m.nrrPct)
            ? { triggered: false, status: 'clear', detail: 'Repeat transaction retention shows platform stickiness.' }
            : { triggered: false, status: 'unknown', detail: 'Buyer cohort retention not provided.' };
        },
      },
    ],
    coreQuestions: [
      'Provide a clean reconciliation from Gross GMV to Net Revenue (GAAP) and Contribution Margin after all incentives, credit losses, and fulfillment.',
      'What percentage of transactions repeat on-platform after month 3, and what workflow/escrow/QA mechanism prevents disintermediation?',
      'What is your liquidity fill rate and time-to-match in your top 3 core cities/verticals vs newly launched geographies?',
    ],
  },

  fintech: {
    id: 'fintech',
    name: 'Fintech',
    aliases: ['fintech', 'payments', 'lending', 'insurtech', 'wealthtech', 'banking', 'treasury', 'credit', 'embedded finance'],
    tagline: 'Risk-adjusted net take rate, loss-provision discipline, sponsor-bank resilience & regulatory moat.',
    primaryRevenueModel: 'Interchange / Spread / Net Yield + SaaS Treasury / Compliance Fees',
    valuationBasis: 'Risk-Adjusted Net Revenue (Post-Loss Provision) & RoE / Tangible Book',
    kpiBenchmarks: [
      {
        key: 'grossMarginPct',
        label: 'Net Revenue Margin (Post-Processor & Bank Fees)',
        unit: '%',
        topQuartile: 72,
        median: 58,
        redFlagThreshold: 40,
        direction: 'higher_is_better',
        rationale: 'Payment rail, KYC, and sponsor-bank pass-through fees erode thin fintech margins.',
      },
      {
        key: 'contributionMarginPct',
        label: 'Risk-Adjusted Contribution Margin (Post-Losses)',
        unit: '%',
        topQuartile: 52,
        median: 38,
        redFlagThreshold: 20,
        direction: 'higher_is_better',
        rationale: 'Must deduct credit defaults, fraud chargebacks, and servicing costs.',
      },
      {
        key: 'lossProvisionRatePct',
        label: '90+ DPD Credit / Fraud Loss Rate',
        unit: '%',
        topQuartile: 1.5,
        median: 3.0,
        redFlagThreshold: 6.0,
        direction: 'lower_is_better',
        rationale: 'Loss curves >6% wipe out net interest or interchange spread in downcycles.',
      },
      {
        key: 'cacPaybackMonths',
        label: 'Risk-Adjusted CAC Payback',
        unit: 'months',
        topQuartile: 10,
        median: 15,
        redFlagThreshold: 22,
        direction: 'lower_is_better',
        rationale: 'Long fintech payback exposes the balance sheet to credit-cycle shifts.',
      },
      {
        key: 'nrrPct',
        label: 'Account TPV / Revenue Retention',
        unit: '%',
        topQuartile: 125,
        median: 110,
        redFlagThreshold: 92,
        direction: 'higher_is_better',
        rationale: 'Multi-product attach (cards + treasury + FX + ERP) creates deep switching costs.',
      },
    ],
    requiredDiligenceChecks: [
      {
        id: 'fin-regulatory',
        category: 'regulatory',
        title: 'Licensing, Sponsor Bank & Compliance Program Audit',
        evidenceRequired: 'Sponsor-bank agreements, RBI/SEC/FinCEN licensing roadmap, BSA/AML audit, and backup bank redundancy.',
        criticality: 'mandatory',
        linkedMetricKeys: ['grossMarginPct'],
      },
      {
        id: 'fin-vintage-loss',
        category: 'risk',
        title: 'Static-Pool Vintage Loss & Fraud Cohort Curves',
        evidenceRequired: 'Monthly origination vintage curves showing 30/60/90 DPD, recoveries, and chargebacks.',
        criticality: 'mandatory',
        linkedMetricKeys: ['lossProvisionRatePct', 'contributionMarginPct'],
      },
      {
        id: 'fin-capital-funding',
        category: 'financials',
        title: 'Balance-Sheet vs Off-Balance-Sheet Warehouse Funding',
        evidenceRequired: 'Debt facility covenants, advance rates, and first-loss equity capital requirements.',
        criticality: 'high',
        linkedMetricKeys: ['runwayMonths', 'burnMultiple'],
      },
    ],
    redFlagRules: [
      {
        id: 'fin-loss-spike',
        label: 'Elevated Credit / Fraud Loss Exposure',
        severity: 'critical',
        conditionSummary: 'Loss/delinquency rate > 6% or risk-adjusted contribution margin < 20%.',
        questionOnTrigger: 'Present static-pool vintage loss curves for the last 6 origination cohorts and explain underwriting tightening.',
        evaluate: (m) => {
          if (isFiniteNum(m.lossProvisionRatePct) && m.lossProvisionRatePct > 6) {
            return { triggered: true, status: 'triggered', detail: `Loss rate (${m.lossProvisionRatePct}%) breaches 6% fintech underwriting threshold.` };
          }
          if (isFiniteNum(m.contributionMarginPct) && m.contributionMarginPct < 20) {
            return { triggered: true, status: 'triggered', detail: `Post-loss contribution margin (${m.contributionMarginPct}%) is critically thin.` };
          }
          if (!isFiniteNum(m.lossProvisionRatePct) && !isFiniteNum(m.contributionMarginPct)) {
            return { triggered: false, status: 'unknown', detail: 'Loss provision rate and risk-adjusted contribution undisclosed.' };
          }
          return { triggered: false, status: 'clear', detail: 'Risk-adjusted fintech margin within guardrails.' };
        },
      },
      {
        id: 'fin-single-sponsor',
        label: 'Single Sponsor-Bank / Regulatory Bottleneck',
        severity: 'warning',
        conditionSummary: 'Single sponsor bank dependency or unresolved licensing gap mentioned.',
        questionOnTrigger: 'What is your contingency timeline if your primary sponsor bank or payment rail imposes onboarding caps or consent orders?',
        evaluate: (_m, txt) => {
          if (/\b(single sponsor bank|pending license|unlicensed|regulatory waiver)\b/i.test(txt)) {
            return { triggered: true, status: 'triggered', detail: 'Text indicates single sponsor-bank or unresolved licensing dependency.' };
          }
          return { triggered: false, status: 'clear', detail: 'No single-sponsor regulatory bottleneck flagged in text.' };
        },
      },
    ],
    coreQuestions: [
      'Separate gross transaction volume (TPV) from GAAP net revenue and risk-adjusted contribution margin after credit/fraud provisions.',
      'Detail your exact regulatory posture, sponsor-bank contractual notice periods, and backup bank readiness.',
      'How do unit economics behave under a 200bps interest-rate move or 2x stress scenario on default/chargeback rates?',
    ],
  },

  ai_infra_applied_ai: {
    id: 'ai_infra_applied_ai',
    name: 'AI Infra / Applied AI',
    aliases: ['ai', 'applied ai', 'ai infra', 'ai infrastructure', 'llm', 'agentic', 'foundation model', 'mlops', 'generative ai', 'clinical ai'],
    tagline: 'Inference-adjusted gross margin, proprietary data/workflow moat, production ARR quality vs pilot churn.',
    primaryRevenueModel: 'Platform Subscription + Usage / Outcome-Based AI Compute Tiers',
    valuationBasis: 'Inference-Adjusted Production ARR Multiple (excluding experimental POCs)',
    kpiBenchmarks: [
      {
        key: 'grossMarginPct',
        label: 'Inference-Adjusted Gross Margin',
        unit: '%',
        topQuartile: 76,
        median: 66,
        redFlagThreshold: 55,
        direction: 'higher_is_better',
        rationale: 'Must include GPU inference, third-party LLM API calls, and human-in-the-loop QA inside COGS.',
      },
      {
        key: 'inferenceCogsSharePct',
        label: 'GPU / LLM Inference COGS (% of Revenue)',
        unit: '%',
        topQuartile: 14,
        median: 24,
        redFlagThreshold: 40,
        direction: 'lower_is_better',
        rationale: 'Inference COGS >40% exposes margins to API pricing and heavy context-window growth.',
      },
      {
        key: 'productionArrSharePct',
        label: 'Production ARR Share (vs Pilots/POCs)',
        unit: '%',
        topQuartile: 85,
        median: 68,
        redFlagThreshold: 50,
        direction: 'higher_is_better',
        rationale: 'Experimental innovation-budget pilots exhibit high non-renewal risk.',
      },
      {
        key: 'nrrPct',
        label: 'Production Cohort NRR',
        unit: '%',
        topQuartile: 130,
        median: 115,
        redFlagThreshold: 98,
        direction: 'higher_is_better',
        rationale: 'Durable Applied AI expands as workflows move from copilot seats to autonomous execution.',
      },
      {
        key: 'burnMultiple',
        label: 'Burn Multiple',
        unit: 'x',
        topQuartile: 1.4,
        median: 2.1,
        redFlagThreshold: 3.0,
        direction: 'lower_is_better',
        rationale: 'Separates compute-disciplined AI businesses from GPU-subsidized demo growth.',
      },
    ],
    requiredDiligenceChecks: [
      {
        id: 'ai-inference-cogs',
        category: 'financials',
        title: 'Inference & HITL QA COGS Accounting Audit',
        evidenceRequired: 'P&L proving GPU/API token costs and human review labor are booked in COGS (not capitalized under R&D).',
        criticality: 'mandatory',
        linkedMetricKeys: ['grossMarginPct', 'inferenceCogsSharePct'],
      },
      {
        id: 'ai-pilot-to-prod',
        category: 'retention',
        title: 'Pilot-to-Production Conversion & Renewal Telemetry',
        evidenceRequired: 'Split of annual production contracts vs short-term innovation pilots and 12m renewal rate.',
        criticality: 'mandatory',
        linkedMetricKeys: ['productionArrSharePct', 'nrrPct'],
      },
      {
        id: 'ai-wrapper-defensibility',
        category: 'moat',
        title: 'Foundation Model Commoditization & Wrapper Stress Test',
        evidenceRequired: 'Architecture review of proprietary evaluation datasets, system integrations, and switching costs if frontier models improve 2x.',
        criticality: 'mandatory',
        linkedMetricKeys: ['grossMarginPct', 'nrrPct'],
      },
    ],
    redFlagRules: [
      {
        id: 'ai-cogs-understatement',
        label: 'Inference / HITL Margin Compression Risk',
        severity: 'critical',
        conditionSummary: 'Inference-adjusted GM < 55% or inference COGS > 40% of revenue.',
        questionOnTrigger: 'Show per-customer token/GPU cost and human-QA hours per workflow; are any inference costs currently booked in R&D?',
        evaluate: (m, txt) => {
          if (isFiniteNum(m.grossMarginPct) && m.grossMarginPct < 55) {
            return { triggered: true, status: 'triggered', detail: `AI gross margin (${m.grossMarginPct}%) falls below 55% floor after compute/QA costs.` };
          }
          if (isFiniteNum(m.inferenceCogsSharePct) && m.inferenceCogsSharePct > 40) {
            return { triggered: true, status: 'triggered', detail: `Inference COGS (${m.inferenceCogsSharePct}% of rev) threatens SaaS scalability.` };
          }
          if (/\b(capitalized inference|human-in-the-loop manual|mechanical turk)\b/i.test(txt)) {
            return { triggered: true, status: 'triggered', detail: 'Signals hidden inference or manual QA costs potentially excluded from COGS.' };
          }
          return isFiniteNum(m.grossMarginPct)
            ? { triggered: false, status: 'clear', detail: 'Inference-adjusted GM satisfies AI benchmark.' }
            : { triggered: false, status: 'unknown', detail: 'Inference-adjusted GM undisclosed.' };
        },
      },
      {
        id: 'ai-thin-wrapper',
        label: 'Thin Foundation-Model Wrapper Vulnerability',
        severity: 'critical',
        conditionSummary: 'Pitch relies on prompt UI / thin wrapper without proprietary data or system-of-record workflow.',
        questionOnTrigger: 'If OpenAI, Anthropic, or Google ships this exact capability natively next quarter, what proprietary data graph or enterprise workflow retains your customers?',
        evaluate: (_m, txt) => {
          if (/\b(thin wrapper|prompt wrapper|better ui|ui wrapper|first-mover)\b/i.test(txt)) {
            return { triggered: true, status: 'triggered', detail: 'Positioning indicates high vulnerability to native frontier-model commoditization.' };
          }
          return { triggered: false, status: 'clear', detail: 'No thin-wrapper positioning red flag detected in text.' };
        },
      },
      {
        id: 'ai-pilot-revenue',
        label: 'Experimental Pilot ARR Concentration',
        severity: 'warning',
        conditionSummary: 'Production ARR share < 50% or heavy reliance on short-term POCs.',
        questionOnTrigger: 'What percentage of reported ARR comes from multi-year production budgets versus 90-day innovation/POC pilots?',
        evaluate: (m) => {
          if (isFiniteNum(m.productionArrSharePct) && m.productionArrSharePct < 50) {
            return { triggered: true, status: 'triggered', detail: `Only ${m.productionArrSharePct}% of ARR is in production; high POC non-renewal risk.` };
          }
          return isFiniteNum(m.productionArrSharePct)
            ? { triggered: false, status: 'clear', detail: 'Majority of ARR is production-deployed.' }
            : { triggered: false, status: 'unknown', detail: 'Production vs pilot ARR split not disclosed.' };
        },
      },
    ],
    coreQuestions: [
      'Confirm that 100% of GPU compute, third-party model API spend, and human-in-the-loop verification labor are expensed inside COGS.',
      'What share of ARR is deployed in mission-critical production workflows vs 60–90 day innovation-budget pilots?',
      'Detail your proprietary data flywheel, domain evaluation harness, and model-routing architecture across cost/latency/accuracy tiers.',
    ],
  },

  deep_tech_healthcare: {
    id: 'deep_tech_healthcare',
    name: 'Deep Tech / Healthcare',
    aliases: ['deep tech', 'deeptech', 'healthcare', 'healthtech', 'biotech', 'medtech', 'climate', 'robotics', 'semiconductor', 'hardtech', 'life sciences'],
    tagline: 'Technical & clinical milestone de-risking, IP/patent fortress, regulatory runway & non-dilutive leverage.',
    primaryRevenueModel: 'Licensed IP / Clinical Reimbursement / Long-Term Industrial or Payer Contracts',
    valuationBasis: 'Milestone Risk-Adjusted NPV / Strategic M&A Comparable & Commercial Scale EV',
    kpiBenchmarks: [
      {
        key: 'runwayMonths',
        label: 'Cash Runway to Next Value Inflection Milestone',
        unit: 'months',
        topQuartile: 28,
        median: 20,
        redFlagThreshold: 12,
        direction: 'higher_is_better',
        rationale: 'Deep tech & healthcare require sufficient cash to clear FDA/clinical/pilot certification before raising again.',
      },
      {
        key: 'grossMarginPct',
        label: 'Target Commercial-Scale Gross Margin',
        unit: '%',
        topQuartile: 72,
        median: 58,
        redFlagThreshold: 42,
        direction: 'higher_is_better',
        rationale: 'Even hardware/diagnostic leaders must show BOM/manufacturing scale economics >=55%.',
      },
      {
        key: 'nonDilutiveGrantSharePct',
        label: 'Non-Dilutive Grant / Co-Dev Funding Share',
        unit: '%',
        topQuartile: 30,
        median: 15,
        redFlagThreshold: 0,
        direction: 'higher_is_better',
        rationale: 'SBIR/NIH/DOE/industrial co-development capital extends runway and validates technical rigor.',
      },
      {
        key: 'cacPaybackMonths',
        label: 'Enterprise / Hospital Implementation Payback',
        unit: 'months',
        topQuartile: 14,
        median: 22,
        redFlagThreshold: 36,
        direction: 'lower_is_better',
        rationale: 'Multi-year hospital/industrial sales cycles demand high ACV and clear reimbursement ROI.',
      },
    ],
    requiredDiligenceChecks: [
      {
        id: 'dt-ip-fto',
        category: 'moat',
        title: 'Patent Estate, Freedom-to-Operate (FTO) & University Licensing Audit',
        evidenceRequired: 'IP counsel FTO memo, granted/provisional patent claims, and clean university assignment terms.',
        criticality: 'mandatory',
        linkedMetricKeys: ['grossMarginPct'],
      },
      {
        id: 'dt-regulatory-pathway',
        category: 'regulatory',
        title: 'FDA / Regulatory Clearance & Reimbursement CPT Pathway',
        evidenceRequired: 'Pre-sub meeting minutes, 510(k)/De Novo/PMA timeline, or industrial certification roadmap.',
        criticality: 'mandatory',
        linkedMetricKeys: ['runwayMonths'],
      },
      {
        id: 'dt-milestone-cash',
        category: 'financials',
        title: 'Milestone-Gated Capital Plan & BOM Scale Curve',
        evidenceRequired: 'Milestone budget mapping cash burn directly to technical validation and unit BOM reduction.',
        criticality: 'mandatory',
        linkedMetricKeys: ['runwayMonths', 'grossMarginPct'],
      },
    ],
    redFlagRules: [
      {
        id: 'dt-runway-mismatch',
        label: 'Runway Falls Short of Regulatory / Technical Inflection',
        severity: 'critical',
        conditionSummary: 'Cash runway < 12 months before clearing key validation or FDA milestone.',
        questionOnTrigger: 'Your current runway is under 12 months — which exact de-risking milestone will be completed before you must return to market?',
        evaluate: (m) => {
          if (isFiniteNum(m.runwayMonths) && m.runwayMonths < 12) {
            return { triggered: true, status: 'triggered', detail: `Runway of ${m.runwayMonths} months is insufficient for deep-tech/regulatory milestone clearance.` };
          }
          return isFiniteNum(m.runwayMonths)
            ? { triggered: false, status: 'clear', detail: 'Runway covers near-term technical validation window.' }
            : { triggered: false, status: 'unknown', detail: 'Cash runway undisclosed.' };
        },
      },
      {
        id: 'dt-science-project',
        label: 'Unclear Commercial Reimbursement / Buyer Budget',
        severity: 'warning',
        conditionSummary: 'No identified payer/industrial buyer budget or commercial GM < 42%.',
        questionOnTrigger: 'Who owns the commercial budget line item (hospital CFO, payer CPT code, or industrial CapEx) and what is their signed willingness to pay?',
        evaluate: (m, txt) => {
          if (isFiniteNum(m.grossMarginPct) && m.grossMarginPct < 42) {
            return { triggered: true, status: 'triggered', detail: `Commercial GM (${m.grossMarginPct}%) indicates uncompetitive BOM or manufacturing economics.` };
          }
          if (/\b(pre-regulatory undefined|no reimbursement code|science experiment)\b/i.test(txt)) {
            return { triggered: true, status: 'triggered', detail: 'Commercial reimbursement/regulatory pathway appears undefined.' };
          }
          return isFiniteNum(m.grossMarginPct)
            ? { triggered: false, status: 'clear', detail: 'Commercial margin target passes threshold.' }
            : { triggered: false, status: 'unknown', detail: 'Target commercial gross margin not provided.' };
        },
      },
    ],
    coreQuestions: [
      'Map every dollar of this financing round to concrete technical, clinical, or regulatory de-risking milestones and remaining cash buffer.',
      'Provide IP counsel freedom-to-operate status and any university/lab royalty or exclusivity clauses.',
      'Detail the exact reimbursement code (CPT/DRG) or industrial CapEx buyer ROI proving adoption once technical risk is cleared.',
    ],
  },
};

export function listSectorFrameworks(): SectorFramework[] {
  return Object.values(SECTOR_FRAMEWORKS);
}

/**
 * Deterministic sector resolver matching free-text sector descriptions to one of the 6 institutional frameworks.
 */
export function resolveSectorFramework(sectorInput?: string): SectorFramework {
  const raw = (sectorInput || '').trim().toLowerCase();
  if (!raw) return SECTOR_FRAMEWORKS.b2b_saas;

  // Direct ID match first
  if (raw in SECTOR_FRAMEWORKS) {
    return SECTOR_FRAMEWORKS[raw as SectorId];
  }

  // Prioritized pattern matching to avoid generic collisions (e.g., "Clinical AI" -> AI or Healthcare, "B2B Marketplace" -> Marketplace)
  if (/\b(marketplace|aggregator|two-sided|freight broker|kirana|b2b commerce|exchange)\b/.test(raw)) {
    return SECTOR_FRAMEWORKS.marketplace;
  }
  if (/\b(fintech|payment|lending|credit|banking|insurtech|treasury|wealth|neobank|embedded finance)\b/.test(raw)) {
    return SECTOR_FRAMEWORKS.fintech;
  }
  if (/\b(d2c|dtc|consumer|cpg|consumable|retail brand|apparel|beauty|beverage|appliance|hardware brand)\b/.test(raw)) {
    return SECTOR_FRAMEWORKS.consumer_d2c;
  }
  if (/\b(deep\s*tech|biotech|medtech|life\s*science|pharma|robotics|semiconductor|climate\s*hardware|fusion|diagnostics|healthcare\s*device)\b/.test(raw)) {
    return SECTOR_FRAMEWORKS.deep_tech_healthcare;
  }
  if (/\b(ai|llm|agentic|mlops|inference|foundation model|generative|autonomous|applied ai|clinical ai)\b/.test(raw)) {
    return SECTOR_FRAMEWORKS.ai_infra_applied_ai;
  }
  if (/\b(healthcare|health\s*tech|clinical|hospital|medical)\b/.test(raw)) {
    return SECTOR_FRAMEWORKS.deep_tech_healthcare;
  }
  if (/\b(saas|software|devtools|workflow|cloud|erp|crm|b2b)\b/.test(raw)) {
    return SECTOR_FRAMEWORKS.b2b_saas;
  }

  // Alias scan fallback
  for (const fw of Object.values(SECTOR_FRAMEWORKS)) {
    if (fw.aliases.some((a) => raw.includes(a))) {
      return fw;
    }
  }

  return SECTOR_FRAMEWORKS.b2b_saas;
}

/**
 * Audits a company's disclosed metrics and text against its sector-specific framework.
 * Explicitly labels undisclosed KPIs as 'unknown' — NEVER fabricates missing values.
 */
export function evaluateSectorFramework(
  sectorInput: string,
  metrics: SectorMetricSnapshot,
  contextText = ''
): SectorFrameworkAuditResult {
  const fw = resolveSectorFramework(sectorInput);
  const metricMap = metrics as Record<string, number | null | undefined>;

  const kpiEvaluations: SectorKpiEvaluation[] = fw.kpiBenchmarks.map((b) => {
    const rawVal = metricMap[b.key];
    if (!isFiniteNum(rawVal)) {
      return {
        key: b.key,
        label: b.label,
        unit: b.unit,
        observedValue: null,
        formattedValue: 'Unknown',
        topQuartile: b.topQuartile,
        median: b.median,
        redFlagThreshold: b.redFlagThreshold,
        rating: 'unknown',
        rationale: b.rationale,
      };
    }

    let rating: SectorKpiEvaluation['rating'] = 'below_median';
    if (b.direction === 'higher_is_better') {
      if (rawVal >= b.topQuartile) rating = 'top_quartile';
      else if (rawVal >= b.median) rating = 'median';
      else if (rawVal < b.redFlagThreshold) rating = 'red_flag';
      else rating = 'below_median';
    } else {
      if (rawVal <= b.topQuartile) rating = 'top_quartile';
      else if (rawVal <= b.median) rating = 'median';
      else if (rawVal > b.redFlagThreshold) rating = 'red_flag';
      else rating = 'below_median';
    }

    return {
      key: b.key,
      label: b.label,
      unit: b.unit,
      observedValue: rawVal,
      formattedValue: fmtKpi(rawVal, b.unit),
      topQuartile: b.topQuartile,
      median: b.median,
      redFlagThreshold: b.redFlagThreshold,
      rating,
      rationale: b.rationale,
    };
  });

  const triggeredRedFlags: SectorFrameworkAuditResult['triggeredRedFlags'] = [];
  const unknownRedFlags: SectorFrameworkAuditResult['unknownRedFlags'] = [];
  const dynamicQuestions: string[] = [];

  for (const rule of fw.redFlagRules) {
    const res = rule.evaluate(metrics, contextText);
    if (res.triggered) {
      triggeredRedFlags.push({
        id: rule.id,
        label: rule.label,
        severity: rule.severity,
        detail: res.detail,
      });
      dynamicQuestions.push(rule.questionOnTrigger);
    } else if (res.status === 'unknown') {
      unknownRedFlags.push({
        id: rule.id,
        label: rule.label,
        conditionSummary: rule.conditionSummary,
      });
    }
  }

  // Dynamic questions for missing mandatory KPIs
  for (const ev of kpiEvaluations) {
    if (ev.rating === 'unknown') {
      dynamicQuestions.push(
        `Disclose verifiable data for "${ev.label}" (${fw.name} median: ${fmtKpi(ev.median, ev.unit)}, red-flag threshold: ${fmtKpi(ev.redFlagThreshold, ev.unit)}).`
      );
    }
  }

  const diligenceChecklist = fw.requiredDiligenceChecks.map((chk) => {
    const hasLinkedMetric =
      chk.linkedMetricKeys.length > 0 &&
      chk.linkedMetricKeys.some((k) => isFiniteNum(metricMap[k]));
    return {
      ...chk,
      status: hasLinkedMetric ? ('covered' as const) : ('missing_evidence' as const),
    };
  });

  const knownKpiCount = kpiEvaluations.filter((k) => k.rating !== 'unknown').length;
  const coveragePct =
    kpiEvaluations.length > 0 ? Math.round((knownKpiCount / kpiEvaluations.length) * 100) : 0;

  // Deduplicate founder diligence questions
  const mergedQuestions = Array.from(new Set([...dynamicQuestions, ...fw.coreQuestions])).slice(0, 8);

  return {
    frameworkId: fw.id,
    frameworkName: fw.name,
    valuationBasis: fw.valuationBasis,
    kpiEvaluations,
    triggeredRedFlags,
    unknownRedFlags,
    diligenceChecklist,
    founderDiligenceQuestions: mergedQuestions,
    coveragePct,
  };
}
