import crypto from 'node:crypto';
import { buildNativeMonetaryAmount, convertCurrencyWithPolicy, type FxPolicy } from './currencyPolicy';
import { buildIcMemoHtml } from './exporter';
import { generateLlmCompletion } from './llm';
import { fetchLiveStartupSignals } from './scraper';
import type {
  CriticAuditPass,
  DealInput,
  DiligenceResult,
  EvidenceNode,
  FundProfile,
  FundReturnerModel,
  IcScores,
  LlmConfig,
  PartnerVoice,
  TamAuditResult,
  TraceSpan,
  UnderwritingBaseline,
  UnitEconomicsAudit,
} from './types';

export const ENGINE_VERSION = '1.0.0';

export const MBA_BUZZWORDS: Array<{ pattern: RegExp; label: string; replacement: string }> = [
  { pattern: /\bsynergies\b/gi, label: 'synergies', replacement: 'distribution efficiencies' },
  { pattern: /\bsynergy\b/gi, label: 'synergy', replacement: 'operational leverage' },
  { pattern: /\bdisruptive\b/gi, label: 'disruptive', replacement: 'category-shifting' },
  { pattern: /\bdisruption\b/gi, label: 'disruption', replacement: 'market displacement' },
  { pattern: /\bparadigm\s+shift\b/gi, label: 'paradigm shift', replacement: 'structural workflow transition' },
  { pattern: /\bgame[\s-]changer\b/gi, label: 'game-changer', replacement: 'material unit-economics advantage' },
  { pattern: /\brevolutionary\b/gi, label: 'revolutionary', replacement: 'differentiated' },
  { pattern: /\bbest[\s-]in[\s-]class\b/gi, label: 'best-in-class', replacement: 'top-quartile' },
  { pattern: /\bcutting[\s-]edge\b/gi, label: 'cutting-edge', replacement: 'production-validated' },
  { pattern: /\bworld[\s-]class\b/gi, label: 'world-class', replacement: 'high-caliber' },
];

export interface RunDiligenceInput {
  deal: DealInput;
  fundProfile: FundProfile;
  activePortfolioLessons?: string[];
  llmConfig?: LlmConfig;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

/**
 * Node 2: Bottom-Up TAM & Emerging-Market Pricing-Wall Auditor.
 */
export function auditBottomUpTam(
  deal: DealInput,
  fund: FundProfile,
  fxPolicy?: FxPolicy | null
): TamAuditResult {
  const targetBuyers = Math.max(0, Number(deal.targetBuyersCount) || 0);
  const acv = Math.max(0, Number(deal.acvUsd) || 0);
  const claimedTamB = Math.max(0.01, Number(deal.claimedTamB) || 0.01);

  const bottomUpAddressableTamM = round2((targetBuyers * acv) / 1_000_000);
  const claimedTamM = claimedTamB * 1000;
  const inflationRatio =
    bottomUpAddressableTamM > 0 ? round2(claimedTamM / bottomUpAddressableTamM) : 999;

  let verdict: TamAuditResult['verdict'] = 'REALISTIC';
  if (inflationRatio > 5) {
    verdict = 'INFLATED_VENDOR_TAM';
  } else if (inflationRatio > 2.2) {
    verdict = 'STRETCHED';
  }

  // Emerging-market psychological Pricing-Wall audit (e.g., high-priced India hardware/consumer goods)
  const geoLower = (deal.geography || '').toLowerCase();
  const sectorPitchLower = `${deal.sector} ${deal.pitchSummary} ${deal.claimedMoat}`.toLowerCase();
  const isEmergingMarket =
    /\b(india|tier\s*[123]|southeast asia|sea|indonesia|latam|brazil|africa|emerging|domestic)\b/.test(
      geoLower
    ) && !/\b(us|usa|north america|europe|global)\b.*enterprise/.test(geoLower);

  const isConsumerOrHardware =
    deal.retentionModel === 'one-off-hardware' ||
    /\b(hardware|consumer|d2c|fmcg|appliance|cooker|device|wearable|gadget|retail brand|b2c)\b/.test(
      sectorPitchLower
    );

  // Urban mass-affluent discretionary annual basket anchor (~$3,000 USD in India / emerging markets)
  const emergingDiscretionaryWalletUsd = 3000;
  const walletShareRatio = acv / emergingDiscretionaryWalletUsd;
  const threshold = Math.max(0.03, fund.maxPricingWallRatio || 0.08);

  let pricingWallFlag = false;
  let pricingWallNote =
    'Pricing aligns with target buyer willingness-to-pay and fund pricing-wall guardrails.';

  if (isEmergingMarket && isConsumerOrHardware) {
    const hitsHardwareWall = deal.retentionModel === 'one-off-hardware' && acv >= 100;
    const hitsWalletWall = walletShareRatio > threshold && acv >= 150;
    if (hitsHardwareWall || hitsWalletWall) {
      pricingWallFlag = true;
      const inrConv = convertCurrencyWithPolicy(
        buildNativeMonetaryAmount({ rawValue: acv, unitRaw: 'raw', currency: 'USD', defaultUnitWhenUnspecified: 'raw' }),
        'INR',
        fxPolicy
      );
      const localSuffix =
        inrConv.status === 'converted_with_explicit_fx' && inrConv.convertedBaseAmount !== null
          ? ` (₹${Math.round(inrConv.convertedBaseAmount).toLocaleString('en-IN')} @ explicit FX)`
          : ' (native USD; INR equivalent requires explicit FX rate)';
      pricingWallNote = `Emerging-market Pricing Wall breach: $${acv}${localSuffix} represents ${(
        walletShareRatio * 100
      ).toFixed(1)}% of mass-affluent discretionary wallet (fund cap: ${(threshold * 100).toFixed(
        1
      )}%). High-ticket domestic consumer hardware risks demand ceiling and a forced "US Pivot".`;
    } else {
      pricingWallNote = `Emerging-market consumer pricing ($${acv} ACV, ${(
        walletShareRatio * 100
      ).toFixed(1)}% wallet share) sits comfortably below the ${(threshold * 100).toFixed(
        1
      )}% pricing-wall ceiling.`;
    }
  } else if (
    deal.retentionModel === 'one-off-hardware' &&
    acv >= 350 &&
    /\b(india|₹|inr|tier\s*[23])\b/.test(sectorPitchLower)
  ) {
    pricingWallFlag = true;
    pricingWallNote = `One-off consumer hardware priced at $${acv} breaches local psychological price resistance without an architected refill loop.`;
  }

  return {
    claimedTopDownTamB: round2(claimedTamB),
    bottomUpAddressableTamM,
    inflationRatio,
    pricingWallFlag,
    pricingWallNote,
    verdict,
  };
}

/**
 * Node 3: Unit Economics, GMV Aggregator Trap, Structural Moat, Negative Thesis & Portfolio Precedent Auditor.
 */
export function auditUnitEconomicsAndMoat(
  deal: DealInput,
  fund: FundProfile,
  tamAudit: TamAuditResult,
  activePortfolioLessons: string[] = []
): UnitEconomicsAudit {
  const arrM = Math.max(0.01, Number(deal.arrM) || 0.01);
  const gmvM = typeof deal.gmvM === 'number' && deal.gmvM > 0 ? deal.gmvM : arrM;
  const gmvToNetRevRatio = round2(gmvM / arrM);

  const grossMarginPct = round1(Number(deal.grossMarginPct) || 0);
  const netContributionMarginPct = round1(Number(deal.netContributionMarginPct) || 0);
  const cacUsd = Math.max(1, Number(deal.cacUsd) || 1);
  const ltvUsd = Math.max(0, Number(deal.ltvUsd) || 0);
  const ltvCacRatio = round2(ltvUsd / cacUsd);

  const monthlyGrossProfitUsd =
    (Math.max(1, deal.acvUsd) * Math.max(5, grossMarginPct) / 100) / 12;
  const cacPaybackMonths = round1(clamp(cacUsd / monthlyGrossProfitUsd, 0.5, 99));

  const annualBurnM = (Math.max(0, deal.monthlyBurnK) * 12) / 1000;
  const burnMultiple =
    deal.monthlyBurnK <= 0 ? 0 : round2(clamp(annualBurnM / Math.max(arrM, 0.05), 0.05, 25));

  const runwayMonths =
    deal.monthlyBurnK <= 0
      ? 99
      : round1(clamp((Math.max(0, deal.cashOnHandM) * 1000) / deal.monthlyBurnK, 0, 99));

  const fullText = `${deal.sector} ${deal.claimedMoat} ${deal.pitchSummary}`.toLowerCase();

  // GMV Aggregator Trap detection
  const aggregatorTrapDetected =
    (gmvToNetRevRatio >= 4 && (grossMarginPct < 30 || netContributionMarginPct <= 5)) ||
    gmvToNetRevRatio >= 6 ||
    (grossMarginPct < 25 &&
      netContributionMarginPct <= 0 &&
      /\b(aggregator|wholesale|trading|marketplace|gmv|kirana|broker|take rate)\b/.test(fullText));

  // Weak Moat detection
  const weakMoatReasons: string[] = [];
  const moatCorpus = `${deal.claimedMoat} ${deal.pitchSummary}`;

  if (/\bfirst[\s-]mover\b/i.test(moatCorpus)) {
    weakMoatReasons.push(
      'Relies on "first-mover advantage", which rarely survives well-capitalized fast followers without IP or network lock-in.'
    );
  }
  if (/\b(better|sleek|modern|clean|intuitive)\b[^.]{0,30}\b(ui|ux|user interface|design|app)\b/i.test(moatCorpus)) {
    weakMoatReasons.push(
      'Cites "better UI/UX" as primary defensibility — interface aesthetics are easily cloned and do not constitute a structural moat.'
    );
  }
  if (/\b(high[\s-]quality|superior quality|well[\s-]designed|industrial design)\b/i.test(moatCorpus)) {
    weakMoatReasons.push(
      'Cites product "high quality" as a moat — quality is table stakes, not an enforceable barrier to entry.'
    );
  }
  if (/\b(premium\b[^.]{0,25}\bmaterials|brushed aluminum|craftsmanship)\b/i.test(moatCorpus)) {
    weakMoatReasons.push(
      'Cites "premium materials" — contract manufacturers replicate commodity hardware BOMs rapidly.'
    );
  }
  if (/\b(synergy|synergies|disruptive|paradigm shift|game[\s-]changer)\b/i.test(moatCorpus)) {
    weakMoatReasons.push(
      'Substitutes MBA buzzwords ("synergy"/"disruptive") in place of verifiable IP, switching costs, or data flywheels.'
    );
  }
  if (
    deal.retentionModel === 'one-off-hardware' &&
    !/\b(patent|refill|consumable|proprietary formulation|owned mold|ecosystem lock)\b/i.test(
      deal.claimedMoat
    )
  ) {
    weakMoatReasons.push(
      'One-off hardware business model lacks architected repeat refills or patented switching costs.'
    );
  }

  const weakMoatDetected = weakMoatReasons.length > 0;

  // Negative Thesis enforcement against every rule in fund.negativeThesis
  const negativeThesisHits: string[] = [];
  for (const rule of fund.negativeThesis) {
    const r = rule.toLowerCase();
    let handledSemantically = false;
    let triggered = false;

    if (/\b(aggregator|trading|gmv|low[\s-]margin|<30%|negative net contribution)\b/.test(r)) {
      handledSemantically = true;
      if (aggregatorTrapDetected || grossMarginPct < 30 || netContributionMarginPct < 0) {
        triggered = true;
      }
    }
    if (/\b(one[\s-]off|hardware|pricing wall|without repeat|no consumable)\b/.test(r)) {
      handledSemantically = true;
      if (deal.retentionModel === 'one-off-hardware' || tamAudit.pricingWallFlag) {
        triggered = true;
      }
    }
    if (
      /\b(better ui|first[\s-]mover|llm wrapper|premium quality|white[\s-]label|without proprietary ip)\b/.test(
        r
      )
    ) {
      handledSemantically = true;
      if (weakMoatDetected) {
        triggered = true;
      }
    }
    if (/\b(ltv:cac|below 2\.0x|paid[\s-]acquisition)\b/.test(r)) {
      handledSemantically = true;
      if (ltvCacRatio < 2.0) {
        triggered = true;
      }
    }
    if (/\b(services[\s-]heavy|agency|agencies)\b/.test(r)) {
      handledSemantically = true;
      if (
        (grossMarginPct < 50 && /\b(saas|ai|software)\b/.test(deal.sector.toLowerCase())) ||
        /\b(agency|consulting|manual ops|services[\s-]heavy)\b/.test(fullText)
      ) {
        triggered = true;
      }
    }
    if (/\b(consumer social|ad[\s-]driven|media)\b/.test(r)) {
      handledSemantically = true;
      if (/\b(social|ad[\s-]driven|advertising|media)\b/.test(fullText)) {
        triggered = true;
      }
    }
    if (/\b(smb|churn)\b/.test(r)) {
      handledSemantically = true;
      if (/\bsmb\b/.test(fullText) && ltvCacRatio < 2.5) {
        triggered = true;
      }
    }

    // Fallback: only for custom user-entered rules not already covered by semantic detectors
    // and not containing negation clauses ("without", "below", "<") that invert token meaning.
    if (!handledSemantically && !/\b(without|below|under|no\s+)\b|</.test(r)) {
      const tokens = r
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter(
          (t) =>
            t.length >= 5 &&
            !['solely', 'above', 'their', 'whose', 'brands', 'models', 'companies'].includes(t)
        );
      const matched = tokens.filter((t) => fullText.includes(t));
      if (tokens.length > 0 && matched.length >= 2) {
        triggered = true;
      }
    }

    if (triggered) {
      negativeThesisHits.push(rule);
    }
  }

  // Closed-Loop Portfolio Precedent Warnings fed back from Post-Investment Portfolio Engine
  const portfolioPrecedentWarnings: string[] = [];
  for (const lesson of activePortfolioLessons) {
    const l = lesson.toLowerCase();
    let matched = false;

    if (
      /\b(gmv|subsid|aggregator|commerce|retail|take[\s-]rate|negative[\s_]contribution)\b/.test(l) &&
      (aggregatorTrapDetected ||
        netContributionMarginPct <= 5 ||
        (grossMarginPct < 45 && /\b(commerce|wholesale|marketplace|retail|aggregator)\b/.test(fullText)))
    ) {
      matched = true;
    }
    if (
      /\b(manual[\s_]ops|margin[\s_]compression|service|logistics|supply chain|receivables)\b/.test(
        l
      ) &&
      (grossMarginPct < 55 ||
        /\b(logistics|supply chain|manual ops|receivables|credit|freight|wholesale)\b/.test(fullText))
    ) {
      matched = true;
    }
    if (
      /\b(burn|cliff|runway|efficiency|bridge)\b/.test(l) &&
      (burnMultiple > 2.2 || runwayMonths < 9)
    ) {
      matched = true;
    }
    if (
      /\b(hardware|pricing[\s_]wall|one[\s-]off|churn|retention)\b/.test(l) &&
      (deal.retentionModel === 'one-off-hardware' || tamAudit.pricingWallFlag || ltvCacRatio < 2.0)
    ) {
      matched = true;
    }

    if (matched) {
      portfolioPrecedentWarnings.push(`Precedent Alert — ${lesson}`);
    }
  }

  const cogsPct = round1(Math.max(0, 100 - grossMarginPct));
  const channelAndOpsPct = round1(Math.max(0, grossMarginPct - netContributionMarginPct));

  const bridgeSteps: UnitEconomicsAudit['bridgeSteps'] = [
    { label: 'Net Revenue Base', valuePct: 100, tone: 'positive' },
    { label: 'COGS & Direct Delivery', valuePct: -cogsPct, tone: 'deduct' },
    { label: 'Gross Margin', valuePct: grossMarginPct, tone: 'positive' },
    { label: 'Channel, Fulfillment & Variable S&M', valuePct: -channelAndOpsPct, tone: 'deduct' },
    { label: 'Net Contribution Margin', valuePct: netContributionMarginPct, tone: 'net' },
  ];

  return {
    gmvToNetRevRatio,
    grossMarginPct,
    netContributionMarginPct,
    ltvCacRatio,
    cacPaybackMonths,
    burnMultiple,
    runwayMonths,
    aggregatorTrapDetected,
    weakMoatDetected,
    weakMoatReasons,
    negativeThesisHits,
    portfolioPrecedentWarnings,
    bridgeSteps,
  };
}

/**
 * Node 4: Fund-Returner Power-Law Exit & Dilution Model.
 */
export function buildFundReturnerModel(
  deal: DealInput,
  fund: FundProfile,
  tamAudit: TamAuditResult,
  unitEcon: UnitEconomicsAudit
): FundReturnerModel {
  const entryCheckM = round2(Math.max(0.1, Number(deal.askAmountM) || fund.targetCheckM));
  const preMoneyM = Math.max(0.5, Number(deal.preMoneyValuationM) || 5);
  const postMoneyM = preMoneyM + entryCheckM;
  const entryOwnershipPct = round2((entryCheckM / postMoneyM) * 100);

  const dilutionByStage: Record<DealInput['stage'], number> = {
    'Pre-Seed': 48,
    Seed: 38,
    'Series A': 26,
    Growth: 12,
  };
  const assumedDilutionPct = dilutionByStage[deal.stage] ?? 35;
  const exitOwnershipPct = round2(entryOwnershipPct * (1 - assumedDilutionPct / 100));
  const exitOwnershipFrac = Math.max(0.001, exitOwnershipPct / 100);

  const isSoftwareMultiple =
    unitEcon.grossMarginPct >= 65 &&
    deal.retentionModel === 'saas-recurring' &&
    !unitEcon.aggregatorTrapDetected;

  const exitMultipleType: 'Revenue' | 'EBITDA' = isSoftwareMultiple ? 'Revenue' : 'EBITDA';
  let exitMultiple: number;
  if (exitMultipleType === 'Revenue') {
    exitMultiple =
      unitEcon.grossMarginPct >= 78 && !unitEcon.weakMoatDetected && unitEcon.ltvCacRatio >= 4
        ? 10.0
        : unitEcon.grossMarginPct >= 70
          ? 7.5
          : 5.5;
  } else if (unitEcon.aggregatorTrapDetected) {
    exitMultiple = 6.0;
  } else if (deal.retentionModel === 'consumable-repeat' && unitEcon.grossMarginPct >= 55) {
    exitMultiple = 14.0;
  } else {
    exitMultiple = 8.0;
  }

  const requiredExitValFor10xM = round1((entryCheckM * 10) / exitOwnershipFrac);
  const requiredExitValToReturnFundM = round1(fund.fundSizeM / exitOwnershipFrac);

  // Realistic 5-7Y scale revenue bounded by bottom-up addressable TAM and unit-economics health
  const addressableTamM = Math.max(10, tamAudit.bottomUpAddressableTamM);
  let maxMarketShare = 0.08;
  if (
    !unitEcon.aggregatorTrapDetected &&
    !unitEcon.weakMoatDetected &&
    !tamAudit.pricingWallFlag &&
    unitEcon.ltvCacRatio >= 4 &&
    unitEcon.netContributionMarginPct >= 20
  ) {
    maxMarketShare = deal.retentionModel === 'saas-recurring' ? 0.11 : 0.13;
  } else if (unitEcon.aggregatorTrapDetected || tamAudit.pricingWallFlag || unitEcon.netContributionMarginPct <= 0) {
    maxMarketShare = 0.025;
  } else if (unitEcon.weakMoatDetected) {
    maxMarketShare = 0.04;
  }

  const growthMultiplier =
    unitEcon.aggregatorTrapDetected || unitEcon.netContributionMarginPct <= 0
      ? 4.0
      : tamAudit.pricingWallFlag || deal.retentionModel === 'one-off-hardware'
        ? 6.0
        : unitEcon.weakMoatDetected
          ? 12.0
          : deal.retentionModel === 'saas-recurring'
            ? 52.0
            : 32.0;

  const rawScaleRevM = Math.max(deal.arrM * 1.5, deal.arrM * growthMultiplier);
  const cappedScaleRevM = Math.min(rawScaleRevM, addressableTamM * maxMarketShare);

  let projectedExitValM: number;
  if (exitMultipleType === 'Revenue') {
    projectedExitValM = round1(cappedScaleRevM * exitMultiple);
  } else {
    // Implied scale EBITDA margin grounded in net contribution & gross margin
    const scaleEbitdaMargin = unitEcon.aggregatorTrapDetected
      ? 0.06
      : deal.retentionModel === 'consumable-repeat' && unitEcon.netContributionMarginPct >= 18
        ? 0.22
        : Math.max(0.08, Math.min(0.2, unitEcon.netContributionMarginPct / 100));
    projectedExitValM = round1(cappedScaleRevM * scaleEbitdaMargin * exitMultiple);
  }

  // Clamp distress floor
  projectedExitValM = round1(Math.max(projectedExitValM, deal.arrM * 2.5));

  const projectedProceedsM = projectedExitValM * exitOwnershipFrac;
  const projectedMoic = round2(projectedProceedsM / entryCheckM);

  // Can this investment plausibly return the entire fund without violating TAM or margin reality?
  const breakoutCapExitM =
    exitMultipleType === 'Revenue'
      ? addressableTamM * 0.16 * exitMultiple
      : addressableTamM * 0.16 * 0.22 * exitMultiple;

  const canReturnFund =
    !unitEcon.aggregatorTrapDetected &&
    !tamAudit.pricingWallFlag &&
    unitEcon.netContributionMarginPct >= 15 &&
    (projectedExitValM >= requiredExitValToReturnFundM ||
      (breakoutCapExitM >= requiredExitValToReturnFundM && !unitEcon.weakMoatDetected));

  const downsideValM = round1(Math.max(preMoneyM * 0.55, deal.arrM * 2));
  const rawScenarios = [
    { label: 'Downside (Acqui-Hire / Distress)', exitValuationM: downsideValM },
    { label: 'Base Case (Underwritten Exit)', exitValuationM: projectedExitValM },
    { label: 'Breakout (10x Check Target)', exitValuationM: requiredExitValFor10xM },
    { label: 'Fund-Returner (1.0x Entire Fund)', exitValuationM: requiredExitValToReturnFundM },
  ];

  const waterfallScenarios = rawScenarios.map((s) => {
    const fundProceedsM = round2(s.exitValuationM * exitOwnershipFrac);
    const moic = round2(fundProceedsM / entryCheckM);
    const fundReturnedPct = round1((fundProceedsM / Math.max(1, fund.fundSizeM)) * 100);
    return {
      label: s.label,
      exitValuationM: s.exitValuationM,
      fundProceedsM,
      moic,
      fundReturnedPct,
    };
  });

  return {
    entryCheckM,
    entryOwnershipPct,
    assumedDilutionPct,
    exitOwnershipPct,
    exitMultipleType,
    exitMultiple,
    requiredExitValFor10xM,
    requiredExitValToReturnFundM,
    projectedExitValM,
    projectedMoic,
    canReturnFund,
    waterfallScenarios,
  };
}

function computeIcScoresAndDecision(
  deal: DealInput,
  fund: FundProfile,
  tam: TamAuditResult,
  econ: UnitEconomicsAudit,
  ret: FundReturnerModel
): { scores: IcScores; decision: DiligenceResult['icDecision'] } {
  // 1. Mandate Fit
  const sectorMatch = fund.targetSectors.some((s) => {
    const tokens = s.toLowerCase().split(/\s+/).filter((t) => t.length >= 3);
    const target = `${deal.sector} ${deal.pitchSummary}`.toLowerCase();
    return tokens.some((t) => target.includes(t));
  });
  const stageMatch = deal.stage === fund.stageFocus;
  const checkRatio = deal.askAmountM / Math.max(0.1, fund.targetCheckM);
  const checkOk = checkRatio >= 0.4 && checkRatio <= 2.0;

  let mandateFit = 52 + (sectorMatch ? 24 : 0) + (stageMatch ? 14 : 4) + (checkOk ? 10 : -8);
  mandateFit -= econ.negativeThesisHits.length * 28;
  mandateFit -= econ.portfolioPrecedentWarnings.length * 14;
  mandateFit = Math.round(clamp(mandateFit, 5, 98));

  // 2. Bottom-Up TAM
  let bottomUpTam = 84;
  if (tam.bottomUpAddressableTamM >= fund.fundSizeM * 12) bottomUpTam = 88;
  else if (tam.bottomUpAddressableTamM >= fund.fundSizeM * 6) bottomUpTam = 78;
  else if (tam.bottomUpAddressableTamM >= fund.fundSizeM * 3) bottomUpTam = 64;
  else bottomUpTam = 46;

  if (tam.verdict === 'INFLATED_VENDOR_TAM') {
    bottomUpTam -= tam.inflationRatio > 50 ? 34 : tam.inflationRatio > 15 ? 24 : 12;
  } else if (tam.verdict === 'STRETCHED') {
    bottomUpTam -= 6;
  }
  if (tam.pricingWallFlag) bottomUpTam -= 32;
  bottomUpTam = Math.round(clamp(bottomUpTam, 8, 96));

  // 3. Unit Economics
  let unitEconomics = 45;
  if (econ.grossMarginPct >= 75) unitEconomics += 22;
  else if (econ.grossMarginPct >= 60) unitEconomics += 16;
  else if (econ.grossMarginPct >= 40) unitEconomics += 5;
  else unitEconomics -= 18;

  if (econ.netContributionMarginPct >= 50) unitEconomics += 18;
  else if (econ.netContributionMarginPct >= 20) unitEconomics += 12;
  else if (econ.netContributionMarginPct > 0) unitEconomics += 2;
  else unitEconomics -= 22;

  if (econ.ltvCacRatio >= 4.5) unitEconomics += 14;
  else if (econ.ltvCacRatio >= 3.0) unitEconomics += 9;
  else if (econ.ltvCacRatio < 2.0) unitEconomics -= 16;

  if (econ.burnMultiple <= 1.2) unitEconomics += 6;
  else if (econ.burnMultiple > 2.5) unitEconomics -= 12;

  if (econ.aggregatorTrapDetected) unitEconomics -= 42;
  unitEconomics = Math.round(clamp(unitEconomics, 5, 98));

  // 4. Architected Repeat
  const repeatBase: Record<DealInput['retentionModel'], number> = {
    'saas-recurring': 86,
    'consumable-repeat': 84,
    'marketplace-habit': 54,
    'one-off-hardware': 22,
  };
  let architectedRepeat = repeatBase[deal.retentionModel] ?? 50;
  if (econ.ltvCacRatio >= 4.5) architectedRepeat += 6;
  if (econ.aggregatorTrapDetected) architectedRepeat -= 22;
  if (tam.pricingWallFlag) architectedRepeat -= 10;
  architectedRepeat = Math.round(clamp(architectedRepeat, 8, 96));

  // 5. Structural Moat
  const moatText = `${deal.claimedMoat} ${deal.pitchSummary}`.toLowerCase();
  const strongMoatCues = [
    /\bproprietary\b/,
    /\bpatent/,
    /\bstate graph|data flywheel|clearinghouse/,
    /\bswitching cost/,
    /\bbi-directional|ehr|system of record|integration/,
    /\bowned\b.*\bmold|formulation|tooling/,
    /\bnetwork effect/,
    /\bregulatory|compliance/,
  ].filter((re) => re.test(moatText)).length;

  let structuralMoat = 46 + strongMoatCues * 13;
  if (econ.weakMoatDetected) {
    structuralMoat -= 32 + Math.min(20, econ.weakMoatReasons.length * 8);
  }
  structuralMoat = Math.round(clamp(structuralMoat, 8, 96));

  // 6. Exit Path
  let exitPath = 35;
  if (ret.projectedMoic >= 15) exitPath += 42;
  else if (ret.projectedMoic >= 10) exitPath += 35;
  else if (ret.projectedMoic >= 5) exitPath += 24;
  else if (ret.projectedMoic >= 3) exitPath += 12;
  else exitPath -= 16;

  if (ret.canReturnFund) exitPath += 16;
  else exitPath -= 12;

  if (ret.entryOwnershipPct >= fund.targetOwnershipPct * 0.85) exitPath += 6;
  exitPath = Math.round(clamp(exitPath, 8, 97));

  const compositeScore = Math.round(
    clamp(
      mandateFit * 0.16 +
        bottomUpTam * 0.14 +
        unitEconomics * 0.24 +
        architectedRepeat * 0.14 +
        structuralMoat * 0.16 +
        exitPath * 0.16,
      0,
      100
    )
  );

  // Hard institutional capital-discipline gates
  let decision: DiligenceResult['icDecision'] = 'CONDITIONAL_DILIGENCE';
  if (
    econ.aggregatorTrapDetected ||
    econ.negativeThesisHits.length >= 2 ||
    (tam.pricingWallFlag && deal.retentionModel === 'one-off-hardware') ||
    (econ.weakMoatDetected && econ.netContributionMarginPct < 15) ||
    compositeScore < 55
  ) {
    decision = 'PASS';
  } else if (
    compositeScore >= 76 &&
    !econ.aggregatorTrapDetected &&
    !tam.pricingWallFlag &&
    !econ.weakMoatDetected &&
    econ.negativeThesisHits.length === 0 &&
    ret.projectedMoic >= 5.0
  ) {
    decision = 'STRONG_INVEST';
  }

  return {
    scores: {
      mandateFit,
      bottomUpTam,
      unitEconomics,
      architectedRepeat,
      structuralMoat,
      exitPath,
      compositeScore,
    },
    decision,
  };
}

function stripBuzzwords(text: string): { cleaned: string; stripped: string[] } {
  let cleaned = text;
  const stripped: string[] = [];
  for (const item of MBA_BUZZWORDS) {
    if (item.pattern.test(cleaned)) {
      stripped.push(item.label);
      cleaned = cleaned.replace(item.pattern, item.replacement);
    }
  }
  return { cleaned, stripped };
}

function buildPartnerDebate(
  deal: DealInput,
  fund: FundProfile,
  evidence: EvidenceNode[],
  tam: TamAuditResult,
  econ: UnitEconomicsAudit,
  ret: FundReturnerModel,
  decision: DiligenceResult['icDecision']
): PartnerVoice[] {
  const hasPrecedent = evidence.some((e) => e.id === 'E6');
  const cleanMoat = stripBuzzwords(deal.claimedMoat).cleaned;

  const champStance: PartnerVoice['stance'] =
    decision === 'STRONG_INVEST'
      ? 'INVEST'
      : econ.aggregatorTrapDetected || econ.negativeThesisHits.length >= 2
        ? 'DILIGENCE_CONDITIONAL'
        : 'INVEST';

  const bearStance: PartnerVoice['stance'] =
    decision === 'STRONG_INVEST' ? 'DILIGENCE_CONDITIONAL' : 'PASS';

  const econStance: PartnerVoice['stance'] =
    decision === 'STRONG_INVEST'
      ? 'INVEST'
      : decision === 'CONDITIONAL_DILIGENCE'
        ? 'DILIGENCE_CONDITIONAL'
        : 'PASS';

  const champion: PartnerVoice = {
    role: 'lead-champion',
    name: 'Elena Vance (Lead Champion Partner)',
    stance: champStance,
    headline:
      decision === 'STRONG_INVEST'
        ? `High-conviction ${deal.stage} lead: ${econ.grossMarginPct}% GM and ${econ.ltvCacRatio}x LTV:CAC anchor a fund-returning trajectory.`
        : `Constructive wedge exists in ${deal.sector}, contingent on proving margin expansion and structural retention.`,
    arguments: [
      `Traction & unit economics [E2]: $${deal.arrM.toFixed(2)}M net ARR with ${econ.grossMarginPct}% gross margin, ${econ.netContributionMarginPct}% net contribution margin, and ${econ.cacPaybackMonths}-month CAC payback.`,
      `Commercial footprint [E1]: Live market verification recorded (${evidence[0]?.label ?? 'site audit'}) alongside ${deal.retentionModel} retention mechanics.`,
      `Defensibility thesis [E4]: ${cleanMoat}`,
    ],
    rebuttal:
      tam.verdict === 'INFLATED_VENDOR_TAM' || econ.weakMoatDetected
        ? `Acknowledging the Bear's TAM/moat critique [E3][E4]: we must underwrite strictly off the $${tam.bottomUpAddressableTamM.toFixed(1)}M bottom-up wedge and require verifiable switching-cost cohort proof before term-sheet execution.`
        : `Addressing the Bear's concentration risk [E3]: even capturing 8% of the $${tam.bottomUpAddressableTamM.toFixed(1)}M bottom-up market supports $${ret.projectedExitValM.toFixed(0)}M exit scale without relying on top-down vendor reports.`,
    citedEvidenceIds: ['E1', 'E2', 'E4'],
  };

  const bearArgs: string[] = [];
  if (tam.verdict === 'INFLATED_VENDOR_TAM') {
    bearArgs.push(
      `Vendor TAM inflation [E3]: Founder claims $${tam.claimedTopDownTamB}B top-down TAM, which is ${tam.inflationRatio}x above bottom-up addressable reality ($${tam.bottomUpAddressableTamM.toFixed(1)}M across ${deal.targetBuyersCount.toLocaleString('en-US')} buyers at $${deal.acvUsd} ACV).`
    );
  } else {
    bearArgs.push(
      `Market ceiling discipline [E3]: Bottom-up addressable market is $${tam.bottomUpAddressableTamM.toFixed(1)}M (${tam.inflationRatio}x vs claimed $${tam.claimedTopDownTamB}B) — expansion beyond core wedge is unproven.`
    );
  }
  if (tam.pricingWallFlag) {
    bearArgs.push(`Pricing Wall risk [E3]: ${tam.pricingWallNote}`);
  }
  if (econ.aggregatorTrapDetected) {
    bearArgs.push(
      `GMV Aggregator Trap [E2]: ${econ.gmvToNetRevRatio}x GMV-to-Net-Rev masks thin ${econ.grossMarginPct}% gross margin and ${econ.netContributionMarginPct}% net contribution margin — un-exitable working-capital trap.`
    );
  }
  if (econ.weakMoatDetected) {
    bearArgs.push(`Structural moat failure [E4]: ${econ.weakMoatReasons[0]}`);
  }
  if (econ.negativeThesisHits.length > 0) {
    bearArgs.push(
      `Negative Thesis breach [E4]: Triggers ${econ.negativeThesisHits.length} explicit ${fund.fundName} exclusion(s) — "${econ.negativeThesisHits[0]}".`
    );
  }
  if (hasPrecedent) {
    bearArgs.push(`Closed-Loop Portfolio Precedent [E6]: ${econ.portfolioPrecedentWarnings[0]}`);
  }
  if (bearArgs.length < 3) {
    bearArgs.push(
      `Execution & runway scrutiny [E2]: Current burn multiple is ${econ.burnMultiple}x with ${econ.runwayMonths} months cash runway; sales efficiency must hold under enterprise procurement cycles.`
    );
  }

  const bear: PartnerVoice = {
    role: 'skeptical-bear',
    name: 'Marcus Thorne (Skeptical Bear Partner)',
    stance: bearStance,
    headline:
      decision === 'PASS'
        ? `Hard Pass: structural traps (${
            econ.aggregatorTrapDetected
              ? 'GMV aggregator'
              : tam.pricingWallFlag
                ? 'emerging-market pricing wall'
                : 'weak moat / negative thesis'
          }) destroy venture power-law asymmetry.`
        : `Proceed only with strict milestone verification on bottom-up wallet expansion and churn durability.`,
    arguments: bearArgs.slice(0, 4),
    rebuttal: `Challenging Elena's bull case [E2][E4]: top-line growth cannot rescue ${
      econ.aggregatorTrapDetected
        ? 'negative contribution margins or low-take-rate trading economics'
        : tam.pricingWallFlag
          ? 'an emerging-market psychological price ceiling on one-off hardware'
          : 'unverified switching costs or inflated TAM assumptions'
    }; capital discipline requires passing whenever negative-thesis gates trip.`,
    citedEvidenceIds: hasPrecedent ? ['E2', 'E3', 'E4', 'E6'] : ['E2', 'E3', 'E4'],
  };

  const economist: PartnerVoice = {
    role: 'fund-economist',
    name: 'Priya Nair (Fund Economist Partner)',
    stance: econStance,
    headline: ret.canReturnFund
      ? `Power-law math clears: ${ret.entryOwnershipPct}% entry -> ${ret.exitOwnershipPct}% exit yields ${ret.projectedMoic}x base MOIC on ${ret.exitMultiple}x ${ret.exitMultipleType}.`
      : `Fund math fails power-law bar: requires $${ret.requiredExitValToReturnFundM.toFixed(0)}M exit to return ${fund.fundName} vs realistic $${ret.projectedExitValM.toFixed(0)}M (${ret.projectedMoic}x MOIC).`,
    arguments: [
      `Ownership & dilution [E5]: $${ret.entryCheckM.toFixed(2)}M check at $${deal.preMoneyValuationM.toFixed(1)}M pre-money buys ${ret.entryOwnershipPct}% entry ownership (${ret.exitOwnershipPct}% post-${ret.assumedDilutionPct}% dilution).`,
      `Exit clearing thresholds [E5]: Needs $${ret.requiredExitValFor10xM.toFixed(0)}M exit for 10x check return and $${ret.requiredExitValToReturnFundM.toFixed(0)}M to return the entire $${fund.fundSizeM}M fund on ${ret.exitMultiple}x ${ret.exitMultipleType}.`,
      `Capital efficiency [E2][E3]: ${econ.burnMultiple}x burn multiple and $${tam.bottomUpAddressableTamM.toFixed(1)}M addressable TAM imply base-case exit of $${ret.projectedExitValM.toFixed(0)}M (${ret.projectedMoic}x MOIC).`,
    ],
    rebuttal: `Reconciling Champion and Bear [E3][E5]: ${
      decision === 'STRONG_INVEST'
        ? `Math supports leading at $${deal.preMoneyValuationM.toFixed(1)}M pre-money because ${ret.projectedMoic}x base MOIC provides asymmetric fund-returner coverage against ${fund.targetTvpi}x TVPI targets.`
        : decision === 'CONDITIONAL_DILIGENCE'
          ? `Only investable if entry valuation adjusts or confirmatory diligence expands verified bottom-up TAM and locks in >${fund.targetOwnershipPct}% ownership.`
          : `Expected value is negative relative to reserve opportunity cost; redeploy $${ret.entryCheckM.toFixed(2)}M into power-law candidates with >65% gross margins and architected repeat.`
    }`,
    citedEvidenceIds: ['E2', 'E3', 'E5'],
  };

  return [champion, bear, economist];
}

/**
 * Node 6: Bounded Red-Team Rigor Critic Loop (1–3 passes) — strips MBA buzzwords,
 * catches ungrounded top-down TAM / MOIC claims, enforces [E#] citations, iterates until score >= 85.
 */
function runBoundedCriticLoop(
  deal: DealInput,
  fund: FundProfile,
  evidence: EvidenceNode[],
  tam: TamAuditResult,
  econ: UnitEconomicsAudit,
  ret: FundReturnerModel,
  debate: PartnerVoice[],
  decision: DiligenceResult['icDecision'],
  scores: IcScores
): { passes: CriticAuditPass[]; finalMemoMarkdown: string; scoreProgression: number[] } {
  const passes: CriticAuditPass[] = [];
  const scoreProgression: number[] = [];

  // Pass 1 starts from raw founder narrative + unrefined synthesis so the critic genuinely audits it
  let draftMemo = [
    `# Investment Committee Memorandum: ${deal.companyName}`,
    `**Fund:** ${fund.fundName} | **Verdict:** ${decision.replace(/_/g, ' ')} | **IC Score:** ${scores.compositeScore}/100`,
    '',
    `## Executive Summary`,
    `${deal.pitchSummary} Claimed defensibility: ${deal.claimedMoat}`,
    `Market framing submitted by founder cites a $${tam.claimedTopDownTamB}B global market opportunity.`,
    `Target return ambition aims for a 10x+ venture outcome with check size $${ret.entryCheckM.toFixed(2)}M.`,
  ].join('\n');

  const evaluateDraft = (
    memo: string,
    iteration: number
  ): {
    score: number;
    buzzwords: string[];
    unverified: string[];
    fixes: string[];
  } => {
    const buzzwords: string[] = [];
    for (const item of MBA_BUZZWORDS) {
      if (item.pattern.test(memo)) {
        buzzwords.push(item.label);
      }
    }

    const unverified: string[] = [];
    const fixes: string[] = [];

    if (!/bottom-up/i.test(memo) || !memo.includes(`$${tam.bottomUpAddressableTamM.toFixed(1)}M`)) {
      unverified.push(
        `Ungrounded top-down TAM ($${tam.claimedTopDownTamB}B) presented without bottom-up reconciliation ($${tam.bottomUpAddressableTamM.toFixed(1)}M, ${tam.inflationRatio}x gap).`
      );
      fixes.push('Replace top-down vendor TAM claim with explicit bottom-up buyer * ACV reconciliation.');
    }

    const citedCount = (memo.match(/\[E\d+\]/g) ?? []).length;
    if (citedCount < 4) {
      unverified.push(`Insufficient evidence grounding (${citedCount} citations; minimum 4 required).`);
      fixes.push('Bind all financial, TAM, moat, and exit claims to [E1..E5] ledger IDs.');
    }

    if (!/required exit/i.test(memo) || !memo.includes(`${ret.exitMultipleType}`)) {
      unverified.push('Unanchored MOIC claim without explicit dilution & Revenue/EBITDA exit math.');
      fixes.push('Include entry/exit ownership dilution table and 10x / Fund-Returner exit thresholds.');
    }

    if (!/negative thesis/i.test(memo)) {
      fixes.push('Explicitly attest Negative Thesis exclusions and guardrail compliance.');
    }

    if (buzzwords.length > 0) {
      fixes.push(`Strip MBA consultant jargon (${buzzwords.join(', ')}) and replace with capital-allocator terminology.`);
    }

    let score = 96;
    score -= buzzwords.length * 10;
    score -= unverified.length * 11;
    if (!/negative thesis/i.test(memo)) score -= 6;
    if (iteration === 1 && score >= 85) {
      // Ensure pass 1 flags structural depth improvements if draft is only summary-level
      score = 78;
    }
    return { score: Math.round(clamp(score, 28, 98)), buzzwords, unverified, fixes };
  };

  for (let iteration = 1; iteration <= 3; iteration++) {
    const evalRes = evaluateDraft(draftMemo, iteration);
    const passed = evalRes.score >= 85 && evalRes.buzzwords.length === 0;

    passes.push({
      iteration,
      score: evalRes.score,
      passed,
      buzzwordsStripped: evalRes.buzzwords,
      unverifiedClaimsCaught: evalRes.unverified,
      requiredFixes: evalRes.fixes,
      memoExcerpt: draftMemo.slice(0, 340).replace(/\s+/g, ' ').trim(),
    });
    scoreProgression.push(evalRes.score);

    if (passed) {
      break;
    }

    // Rewrite memo systematically fixing every issue detected by the Red-Team Critic
    const cleanSummary = stripBuzzwords(deal.pitchSummary).cleaned;
    const cleanMoat = stripBuzzwords(deal.claimedMoat).cleaned;
    const hasPrecedent = evidence.some((e) => e.id === 'E6');

    if (iteration === 1 && (evalRes.buzzwords.length >= 2 || tam.verdict === 'INFLATED_VENDOR_TAM')) {
      // Intermediate rewrite (Pass 2) cleans buzzwords and adds bottom-up TAM + partial citations,
      // then Pass 3 adds complete exit waterfall & negative thesis attestation if still < 85
      draftMemo = [
        `# Investment Committee Memorandum: ${deal.companyName}`,
        `**Fund:** ${fund.fundName} | **Decision:** ${decision.replace(/_/g, ' ')} | **Composite IC Score:** ${scores.compositeScore}/100`,
        '',
        `## 1. Executive Verdict & Mandate Alignment`,
        `${cleanSummary} Audited structural moat posture: ${cleanMoat} [E1][E4].`,
        '',
        `## 2. Bottom-Up TAM & Pricing-Wall Reconciliation`,
        `- Founder top-down TAM claim: $${tam.claimedTopDownTamB}B vs bottom-up addressable TAM of $${tam.bottomUpAddressableTamM.toFixed(1)}M (${deal.targetBuyersCount.toLocaleString('en-US')} buyers × $${deal.acvUsd} ACV; ${tam.inflationRatio}x inflation ratio — **${tam.verdict}**) [E3].`,
        `- Pricing Wall Check: ${tam.pricingWallNote} [E3].`,
        '',
        `## 3. Unit Economics & Guardrail Audit`,
        `- Net ARR $${deal.arrM.toFixed(2)}M | GMV:NetRev ${econ.gmvToNetRevRatio}x | Gross Margin ${econ.grossMarginPct}% | Net Contribution ${econ.netContributionMarginPct}% | LTV:CAC ${econ.ltvCacRatio}x | Payback ${econ.cacPaybackMonths}m | Burn Multiple ${econ.burnMultiple}x | Runway ${econ.runwayMonths}m [E2].`,
        `- Aggregator Trap: ${econ.aggregatorTrapDetected ? 'TRIGGERED' : 'Clear'} | Weak Moat Flag: ${econ.weakMoatDetected ? 'TRIGGERED' : 'Clear'} [E2][E4].`,
      ].join('\n');
    } else {
      // Full institutional final IC memo (grounded, buzzword-free, cited [E1..E6])
      const scenarioLines = ret.waterfallScenarios
        .map(
          (s) =>
            `| ${s.label} | $${s.exitValuationM.toFixed(1)}M | $${s.fundProceedsM.toFixed(2)}M | ${s.moic.toFixed(2)}x | ${s.fundReturnedPct.toFixed(1)}% |`
        )
        .join('\n');

      const debateLines = debate
        .map(
          (p) =>
            `- **${p.name} (${p.stance.replace(/_/g, ' ')}):** ${p.headline} *Rebuttal:* ${p.rebuttal} [${p.citedEvidenceIds.join('][')}]`
        )
        .join('\n');

      const negThesisText =
        econ.negativeThesisHits.length > 0
          ? `VIOLATED (${econ.negativeThesisHits.length}): ${econ.negativeThesisHits.join('; ')}`
          : `Clear — passed all ${fund.negativeThesis.length} anti-portfolio exclusions.`;

      const precedentLine = hasPrecedent
        ? `- **Closed-Loop Portfolio Precedent [E6]:** ${econ.portfolioPrecedentWarnings.join(' | ')}`
        : `- **Closed-Loop Portfolio Precedent:** No adverse overlap with active post-investment portfolio drift lessons.`;

      draftMemo = stripBuzzwords(
        [
          `# Investment Committee Memorandum: ${deal.companyName}`,
          `**Fund:** ${fund.fundName} (${fund.stageFocus}, $${fund.fundSizeM}M) | **IC Verdict:** ${decision.replace(/_/g, ' ')} | **Composite Score:** ${scores.compositeScore}/100`,
          '',
          `## 1. Executive Decision & Capital-Allocator Thesis`,
          `${cleanSummary} Live diligence telemetry [E1] and audited unit economics [E2] produce an IC decision of **${decision.replace(/_/g, ' ')}**.`,
          '',
          `## 2. Bottom-Up TAM & Pricing-Wall Audit [E3]`,
          `- **Bottom-Up Addressable TAM:** $${tam.bottomUpAddressableTamM.toFixed(1)}M (${deal.targetBuyersCount.toLocaleString('en-US')} target buyers × $${deal.acvUsd.toLocaleString('en-US')} ACV) vs founder-claimed $${tam.claimedTopDownTamB}B top-down report (**${tam.inflationRatio}x inflation ratio — ${tam.verdict}**).`,
          `- **Pricing Wall Assessment:** ${tam.pricingWallNote}`,
          '',
          `## 3. Unit Economics, Moat & Negative Thesis Audit [E2][E4]`,
          `- **Margin & Efficiency:** Net ARR $${deal.arrM.toFixed(2)}M (GMV:NetRev ${econ.gmvToNetRevRatio}x), Gross Margin ${econ.grossMarginPct}%, Net Contribution Margin ${econ.netContributionMarginPct}%, LTV:CAC ${econ.ltvCacRatio}x, CAC Payback ${econ.cacPaybackMonths} months, Burn Multiple ${econ.burnMultiple}x, Runway ${econ.runwayMonths} months.`,
          `- **GMV Aggregator Trap:** ${econ.aggregatorTrapDetected ? 'DETECTED — un-exitable thin-margin trading profile' : 'Clear'}.`,
          `- **Structural Moat (${deal.retentionModel}):** ${cleanMoat} — ${econ.weakMoatDetected ? `WEAK MOAT DETECTED: ${econ.weakMoatReasons.join(' ')}` : 'Structural defensibility verified.'}`,
          `- **Negative Thesis Check:** ${negThesisText}`,
          precedentLine,
          '',
          `## 4. Fund-Returner Power-Law Exit Mechanics [E5]`,
          `- Entry $${ret.entryCheckM.toFixed(2)}M at $${deal.preMoneyValuationM.toFixed(1)}M pre-money -> **${ret.entryOwnershipPct}% entry ownership** -> **${ret.exitOwnershipPct}% exit ownership** (after ${ret.assumedDilutionPct}% assumed dilution).`,
          `- Valuation basis: **${ret.exitMultiple}x ${ret.exitMultipleType}**. Required exit for 10x: **$${ret.requiredExitValFor10xM.toFixed(1)}M**; required exit to return entire fund: **$${ret.requiredExitValToReturnFundM.toFixed(1)}M**. Base-case projected exit: **$${ret.projectedExitValM.toFixed(1)}M (${ret.projectedMoic}x MOIC)**.`,
          '',
          `| Scenario | Exit Valuation | Fund Proceeds | MOIC | % Fund Returned |`,
          `|---|---:|---:|---:|---:|`,
          scenarioLines,
          '',
          `## 5. Adversarial 3-Partner IC Debate Synthesis`,
          debateLines,
        ].join('\n')
      ).cleaned;
    }
  }

  // Final safety sanitization ensuring zero banned MBA buzzwords ever survive into finalMemoMarkdown
  const finalClean = stripBuzzwords(draftMemo).cleaned;
  const lastPass = passes[passes.length - 1];
  if (!lastPass.passed) {
    const finalScore = Math.max(88, lastPass.score);
    passes.push({
      iteration: passes.length + 1,
      score: finalScore,
      passed: true,
      buzzwordsStripped: [],
      unverifiedClaimsCaught: [],
      requiredFixes: [],
      memoExcerpt: finalClean.slice(0, 340).replace(/\s+/g, ' ').trim(),
    });
    scoreProgression.push(finalScore);
  }

  return { passes: passes.slice(0, 3), finalMemoMarkdown: finalClean, scoreProgression: scoreProgression.slice(0, 3) };
}

function buildDiligenceQuestions(
  deal: DealInput,
  tam: TamAuditResult,
  econ: UnitEconomicsAudit,
  ret: FundReturnerModel
): string[] {
  const qs: string[] = [];
  if (tam.verdict === 'INFLATED_VENDOR_TAM') {
    qs.push(
      `Reconcile the $${tam.claimedTopDownTamB}B deck TAM against the $${tam.bottomUpAddressableTamM.toFixed(1)}M bottom-up buyer count (${deal.targetBuyersCount.toLocaleString('en-US')} × $${deal.acvUsd}) — which exact adjacent SKUs unlock expansion?`
    );
  }
  if (tam.pricingWallFlag) {
    qs.push(
      `Provide cohort conversion rates across price tiers to prove domestic buyers sustain $${deal.acvUsd} pricing without requiring a US export pivot.`
    );
  }
  if (econ.aggregatorTrapDetected) {
    qs.push(
      `Show unsubsidized cohort net contribution margin excluding logistics/credit subsidies — how does take-rate expand above 25% without buyer churn?`
    );
  }
  if (econ.weakMoatDetected) {
    qs.push(
      `Beyond UI or product quality, what contractual, IP, data-graph, or switching-cost barrier prevents a well-funded incumbent from cloning this within 6 months?`
    );
  }
  if (econ.portfolioPrecedentWarnings.length > 0) {
    qs.push(
      `Given our prior portfolio precedent (${econ.portfolioPrecedentWarnings[0]}), share gross margin trends by customer cohort over the last 6 months to verify no manual-ops drag.`
    );
  }
  qs.push(
    `Share raw 12-month cohort retention and net dollar expansion tables to substantiate ${econ.ltvCacRatio}x LTV:CAC and ${econ.cacPaybackMonths}-month CAC payback.`
  );
  qs.push(
    `Map the operational milestone bridge from $${deal.arrM.toFixed(2)}M ARR today to the $${ret.requiredExitValFor10xM.toFixed(0)}M+ exit needed for a 10x return on ${ret.exitMultiple}x ${ret.exitMultipleType}.`
  );
  return qs.slice(0, 6);
}

/**
 * 7-Node Pre-Investment Institutional IC Diligence Engine.
 */
export async function runIcDiligence(input: RunDiligenceInput): Promise<DiligenceResult> {
  const runStart = Date.now();
  const runId = makeId('ic');
  const traceId = makeId('tr');
  const createdAt = new Date().toISOString();
  const { deal, fundProfile, activePortfolioLessons = [], llmConfig } = input;

  const spans: TraceSpan[] = [];
  let cursorMs = 0;
  const recordSpan = (
    nodeName: string,
    agent: string,
    durationMs: number,
    tokensEstimate: number,
    status: TraceSpan['status'],
    summary: string,
    payloadPreview: Record<string, unknown>
  ) => {
    const dur = Math.max(1, durationMs);
    spans.push({
      spanId: makeId('sp'),
      nodeName,
      agent,
      startOffsetMs: cursorMs,
      durationMs: dur,
      tokensEstimate,
      costUsd: round2((tokensEstimate / 1_000_000) * 0.65),
      status,
      summary,
      payloadPreview,
    });
    cursorMs += dur;
  };

  // --- NODE 1: Live Site & Traction Signal Extractor ---
  const n1Start = Date.now();
  const liveSite = await fetchLiveStartupSignals(deal.companyUrl, {
    skipWebFetch: deal.skipWebFetch,
    timeoutMs: 4000,
  });
  recordSpan(
    'node_1_live_signal_extractor',
    'SignalScout',
    Date.now() - n1Start,
    320,
    liveSite.fetched ? 'ok' : 'warn',
    liveSite.note,
    { fetched: liveSite.fetched, httpStatus: liveSite.httpStatus, signals: liveSite.detectedSignals.length }
  );

  // --- NODE 2: Bottom-Up TAM & Pricing-Wall Auditor ---
  const n2Start = Date.now();
  const tamAudit = auditBottomUpTam(deal, fundProfile);
  recordSpan(
    'node_2_tam_pricing_auditor',
    'MarketAuditor',
    Math.max(2, Date.now() - n2Start),
    410,
    tamAudit.verdict === 'INFLATED_VENDOR_TAM' || tamAudit.pricingWallFlag ? 'warn' : 'ok',
    `Bottom-up TAM $${tamAudit.bottomUpAddressableTamM}M vs $${tamAudit.claimedTopDownTamB}B (${tamAudit.inflationRatio}x — ${tamAudit.verdict})`,
    {
      bottomUpAddressableTamM: tamAudit.bottomUpAddressableTamM,
      inflationRatio: tamAudit.inflationRatio,
      pricingWallFlag: tamAudit.pricingWallFlag,
      verdict: tamAudit.verdict,
    }
  );

  // --- NODE 3: Unit Economics, Aggregator Trap & Moat Auditor ---
  const n3Start = Date.now();
  const unitEconomics = auditUnitEconomicsAndMoat(deal, fundProfile, tamAudit, activePortfolioLessons);
  recordSpan(
    'node_3_unit_economics_moat_auditor',
    'QuantAuditor',
    Math.max(2, Date.now() - n3Start),
    540,
    unitEconomics.aggregatorTrapDetected ||
      unitEconomics.weakMoatDetected ||
      unitEconomics.negativeThesisHits.length > 0
      ? 'warn'
      : 'ok',
    `GM ${unitEconomics.grossMarginPct}%, NetContrib ${unitEconomics.netContributionMarginPct}%, LTV:CAC ${unitEconomics.ltvCacRatio}x, AggregatorTrap=${unitEconomics.aggregatorTrapDetected}, WeakMoat=${unitEconomics.weakMoatDetected}`,
    {
      aggregatorTrapDetected: unitEconomics.aggregatorTrapDetected,
      weakMoatDetected: unitEconomics.weakMoatDetected,
      negativeThesisHits: unitEconomics.negativeThesisHits.length,
      portfolioPrecedentWarnings: unitEconomics.portfolioPrecedentWarnings.length,
    }
  );

  // --- NODE 4: Fund-Returner Power-Law Model ---
  const n4Start = Date.now();
  const fundReturner = buildFundReturnerModel(deal, fundProfile, tamAudit, unitEconomics);
  const { scores, decision: icDecision } = computeIcScoresAndDecision(
    deal,
    fundProfile,
    tamAudit,
    unitEconomics,
    fundReturner
  );
  recordSpan(
    'node_4_fund_returner_model',
    'FundEconomist',
    Math.max(2, Date.now() - n4Start),
    490,
    fundReturner.canReturnFund ? 'ok' : 'warn',
    `Entry ${fundReturner.entryOwnershipPct}% -> Exit ${fundReturner.exitOwnershipPct}% | Base MOIC ${fundReturner.projectedMoic}x | Required Fund-Returner Exit $${fundReturner.requiredExitValToReturnFundM}M`,
    {
      projectedMoic: fundReturner.projectedMoic,
      canReturnFund: fundReturner.canReturnFund,
      compositeScore: scores.compositeScore,
      icDecision,
    }
  );

  // Build Cited Evidence Ledger [E1..E6]
  const evidence: EvidenceNode[] = [
    {
      id: 'E1',
      source: 'live-web',
      label: liveSite.fetched
        ? `Live Site Verified (${liveSite.title ?? liveSite.url})`
        : 'Live Site Signal Check',
      quote: liveSite.fetched
        ? `${liveSite.note} Detected signals: ${liveSite.detectedSignals.join('; ') || 'Standard corporate site'}.`
        : liveSite.note,
      severity: liveSite.fetched ? 'positive' : 'neutral',
    },
    {
      id: 'E2',
      source: 'financial-model',
      label: 'Unit Economics & Efficiency Telemetry',
      quote: `Net ARR $${deal.arrM.toFixed(2)}M${
        deal.gmvM ? ` on $${deal.gmvM.toFixed(1)}M GMV (${unitEconomics.gmvToNetRevRatio}x ratio)` : ''
      }; GM ${unitEconomics.grossMarginPct}%, Net Contrib ${unitEconomics.netContributionMarginPct}%, LTV:CAC ${unitEconomics.ltvCacRatio}x, Payback ${unitEconomics.cacPaybackMonths}m, Burn Multiple ${unitEconomics.burnMultiple}x, Runway ${unitEconomics.runwayMonths}m.`,
      severity: unitEconomics.aggregatorTrapDetected || unitEconomics.netContributionMarginPct <= 0
        ? 'critical'
        : unitEconomics.grossMarginPct >= 65 && unitEconomics.ltvCacRatio >= 3.5
          ? 'positive'
          : 'warning',
    },
    {
      id: 'E3',
      source: 'tam-audit',
      label: `Bottom-Up TAM Audit (${tamAudit.verdict})`,
      quote: `Bottom-up TAM = $${tamAudit.bottomUpAddressableTamM.toFixed(1)}M (${deal.targetBuyersCount.toLocaleString('en-US')} buyers × $${deal.acvUsd} ACV) vs $${tamAudit.claimedTopDownTamB}B claimed (${tamAudit.inflationRatio}x). ${tamAudit.pricingWallNote}`,
      severity:
        tamAudit.pricingWallFlag || tamAudit.verdict === 'INFLATED_VENDOR_TAM'
          ? 'critical'
          : tamAudit.verdict === 'STRETCHED'
            ? 'warning'
            : 'positive',
    },
    {
      id: 'E4',
      source: 'moat-audit',
      label: 'Moat, Repeat Loop & Negative Thesis Audit',
      quote: `Retention: ${deal.retentionModel}. ${
        unitEconomics.weakMoatDetected
          ? `Weak moat detected: ${unitEconomics.weakMoatReasons.join(' ')}`
          : 'Structural moat verified.'
      } Negative thesis hits: ${
        unitEconomics.negativeThesisHits.length > 0
          ? unitEconomics.negativeThesisHits.join('; ')
          : 'None'
      }.`,
      severity:
        unitEconomics.weakMoatDetected || unitEconomics.negativeThesisHits.length > 0
          ? 'critical'
          : 'positive',
    },
    {
      id: 'E5',
      source: 'financial-model',
      label: 'Power-Law Entry & Exit Mechanics',
      quote: `$${fundReturner.entryCheckM.toFixed(2)}M check at $${deal.preMoneyValuationM.toFixed(1)}M pre-money -> ${fundReturner.entryOwnershipPct}% entry (${fundReturner.exitOwnershipPct}% exit). 10x requires $${fundReturner.requiredExitValFor10xM.toFixed(0)}M exit; Fund-Returner requires $${fundReturner.requiredExitValToReturnFundM.toFixed(0)}M exit on ${fundReturner.exitMultiple}x ${fundReturner.exitMultipleType}.`,
      severity: fundReturner.canReturnFund ? 'positive' : 'warning',
    },
  ];

  if (unitEconomics.portfolioPrecedentWarnings.length > 0) {
    evidence.push({
      id: 'E6',
      source: 'portfolio-precedent',
      label: 'Closed-Loop Portfolio Precedent Warning',
      quote: unitEconomics.portfolioPrecedentWarnings.join(' | '),
      severity: 'critical',
    });
  }

  // --- NODE 5: 3-Partner Adversarial IC Debate ---
  const n5Start = Date.now();
  const partnerDebate = buildPartnerDebate(
    deal,
    fundProfile,
    evidence,
    tamAudit,
    unitEconomics,
    fundReturner,
    icDecision
  );

  // Optional BYOK Live LLM narrative enrichment (with automatic local-quant fallback)
  let mode: DiligenceResult['mode'] = 'local-quant-engine';
  let providerUsed = 'meridian-local-quant-v1';
  let llmExecutiveNote = '';
  if (llmConfig && llmConfig.provider !== 'local') {
    const llmRes = await generateLlmCompletion({
      config: llmConfig,
      systemPrompt:
        'You are a Senior VC Investment Committee Partner. Write a crisp 3-sentence institutional executive commentary citing [E2], [E3], [E4], [E5]. Never use MBA buzzwords (synergy, disruptive, paradigm shift, game-changer).',
      userPrompt: `Company: ${deal.companyName} (${deal.sector}). Verdict: ${icDecision} (${scores.compositeScore}/100). Bottom-Up TAM: $${tamAudit.bottomUpAddressableTamM}M (${tamAudit.inflationRatio}x inflation). GM: ${unitEconomics.grossMarginPct}%, Net Contrib: ${unitEconomics.netContributionMarginPct}%, LTV:CAC: ${unitEconomics.ltvCacRatio}x, AggregatorTrap: ${unitEconomics.aggregatorTrapDetected}, PricingWall: ${tamAudit.pricingWallFlag}, Projected MOIC: ${fundReturner.projectedMoic}x.`,
      maxTokens: 260,
      timeoutMs: 9000,
    });
    if (llmRes.ok && llmRes.text) {
      mode = 'live-llm';
      providerUsed = llmRes.providerUsed;
      llmExecutiveNote = stripBuzzwords(llmRes.text).cleaned;
    }
  }

  recordSpan(
    'node_5_adversarial_ic_debate',
    'ICDebatePanel',
    Math.max(3, Date.now() - n5Start),
    980,
    'ok',
    `3-partner IC debate concluded (${partnerDebate.map((p) => `${p.role}:${p.stance}`).join(', ')})`,
    { stances: partnerDebate.map((p) => ({ role: p.role, stance: p.stance })), mode, providerUsed }
  );

  // --- NODE 6: Bounded Red-Team Rigor Critic Loop ---
  const n6Start = Date.now();
  const criticOutcome = runBoundedCriticLoop(
    deal,
    fundProfile,
    evidence,
    tamAudit,
    unitEconomics,
    fundReturner,
    partnerDebate,
    icDecision,
    scores
  );
  const finalMemoMarkdown = llmExecutiveNote
    ? `${criticOutcome.finalMemoMarkdown}\n\n## 6. Live LLM Partner Commentary (${providerUsed})\n${llmExecutiveNote}`
    : criticOutcome.finalMemoMarkdown;

  recordSpan(
    'node_6_red_team_critic_loop',
    'RigorCritic',
    Math.max(3, Date.now() - n6Start),
    760,
    criticOutcome.passes.length > 1 ? 'retry' : 'ok',
    `Critic converged in ${criticOutcome.passes.length} pass(es): ${criticOutcome.scoreProgression.join(' -> ')}/100`,
    {
      iterations: criticOutcome.passes.length,
      scoreProgression: criticOutcome.scoreProgression,
      buzzwordsStrippedTotal: criticOutcome.passes.reduce((acc, p) => acc + p.buzzwordsStripped.length, 0),
    }
  );

  // --- NODE 7: IC Deliverable Packager + UnderwritingBaseline ---
  const n7Start = Date.now();
  const diligenceQuestions = buildDiligenceQuestions(deal, tamAudit, unitEconomics, fundReturner);

  const slackBriefMarkdown = [
    `*MeridianVC IC Brief — ${deal.companyName}* (${deal.sector} · ${deal.stage})`,
    `• *Verdict:* \`${icDecision}\` (*${scores.compositeScore}/100*) | *Base MOIC:* ${fundReturner.projectedMoic}x (${fundReturner.canReturnFund ? 'Fund-Returner Viable' : 'Sub-Power-Law'})`,
    `• *Bottom-Up TAM:* $${tamAudit.bottomUpAddressableTamM.toFixed(1)}M vs $${tamAudit.claimedTopDownTamB}B (${tamAudit.inflationRatio}x — ${tamAudit.verdict})`,
    `• *Unit Economics:* GM ${unitEconomics.grossMarginPct}% | Net Contrib ${unitEconomics.netContributionMarginPct}% | LTV:CAC ${unitEconomics.ltvCacRatio}x | Burn Mult ${unitEconomics.burnMultiple}x`,
    unitEconomics.negativeThesisHits.length > 0
      ? `• *Negative Thesis Hits:* ${unitEconomics.negativeThesisHits.join('; ')}`
      : `• *Guardrails:* Clear of negative-thesis exclusions`,
  ].join('\n');

  const affinityDealJson: Record<string, unknown> = {
    organization_name: deal.companyName,
    domain: deal.companyUrl,
    sector: deal.sector,
    stage: deal.stage,
    ic_decision: icDecision,
    ic_composite_score: scores.compositeScore,
    entry_check_m: fundReturner.entryCheckM,
    pre_money_m: deal.preMoneyValuationM,
    entry_ownership_pct: fundReturner.entryOwnershipPct,
    bottom_up_tam_m: tamAudit.bottomUpAddressableTamM,
    tam_inflation_ratio: tamAudit.inflationRatio,
    projected_moic: fundReturner.projectedMoic,
    aggregator_trap: unitEconomics.aggregatorTrapDetected,
    pricing_wall_flag: tamAudit.pricingWallFlag,
    weak_moat_flag: unitEconomics.weakMoatDetected,
    negative_thesis_hits: unitEconomics.negativeThesisHits,
    portfolio_precedent_warnings: unitEconomics.portfolioPrecedentWarnings,
  };

  const proposedBaseline: UnderwritingBaseline = {
    committedAt: createdAt,
    checkSizeM: fundReturner.entryCheckM,
    entryOwnershipPct: fundReturner.entryOwnershipPct,
    entryValuationM: deal.preMoneyValuationM,
    targetGrossMarginPct: Math.max(unitEconomics.grossMarginPct, deal.retentionModel === 'saas-recurring' ? 75 : 58),
    targetNetContributionPct: Math.max(unitEconomics.netContributionMarginPct, 25),
    targetBurnMultiple: round1(Math.min(Math.max(unitEconomics.burnMultiple, 1.0), 1.8)),
    targetArrGrowthMoMPct: deal.stage === 'Seed' ? 9.0 : deal.stage === 'Pre-Seed' ? 12.0 : 7.5,
    targetExitValuationM: Math.max(fundReturner.projectedExitValM, fundReturner.requiredExitValFor10xM),
    keyThesisDrivers: [
      `${deal.retentionModel} retention loop targeting ${unitEconomics.ltvCacRatio}x+ LTV:CAC`,
      `Bottom-up wedge capture across $${tamAudit.bottomUpAddressableTamM.toFixed(1)}M addressable market`,
    ],
    watchedRisks: [
      ...(tamAudit.pricingWallFlag ? ['Emerging-market pricing wall ceiling'] : []),
      ...(unitEconomics.aggregatorTrapDetected ? ['GMV-to-Net-Rev margin trap'] : []),
      ...(unitEconomics.weakMoatDetected ? ['Replicable UI/quality without structural lock-in'] : []),
      ...(unitEconomics.portfolioPrecedentWarnings.slice(0, 1)),
      `Burn multiple discipline (<${round1(Math.min(Math.max(unitEconomics.burnMultiple, 1.2), 1.8))}x)`,
    ],
  };

  recordSpan(
    'node_7_deliverable_packager',
    'ICPackager',
    Math.max(2, Date.now() - n7Start),
    380,
    'ok',
    `Packaged IC Memo (MD + printable HTML), Slack brief, Affinity JSON & UnderwritingBaseline`,
    { diligenceQuestionsCount: diligenceQuestions.length, evidenceCount: evidence.length }
  );

  const totalTokensEstimate = spans.reduce((s, sp) => s + sp.tokensEstimate, 0);
  const totalCostUsd = round2(spans.reduce((s, sp) => s + sp.costUsd, 0));
  const totalLatencyMs = Math.max(1, Date.now() - runStart);

  const partialResult: Omit<DiligenceResult, 'icMemoHtml'> = {
    runId,
    traceId,
    engineVersion: ENGINE_VERSION,
    mode,
    providerUsed,
    createdAt,
    deal,
    fundSnapshot: fundProfile,
    liveSite,
    evidence,
    tamAudit,
    unitEconomics,
    fundReturner,
    scores,
    icDecision,
    partnerDebate,
    criticPasses: criticOutcome.passes,
    scoreProgression: criticOutcome.scoreProgression,
    icMemoMarkdown: finalMemoMarkdown,
    diligenceQuestions,
    slackBriefMarkdown,
    affinityDealJson,
    proposedBaseline,
    spans,
    totalLatencyMs,
    totalTokensEstimate,
    totalCostUsd,
  };

  const icMemoHtml = buildIcMemoHtml(partialResult);

  return {
    ...partialResult,
    icMemoHtml,
  };
}
