// MeridianVC — Project Ascension V5
// Deterministic Term Sheet, SAFE/CCPS Conversion & Liquidation Preference Waterfall Engine
//
// 100% client-safe (ZERO node:* imports) and 100% deterministic TypeScript math.
// Every output is strictly labeled `epistemicClass: 'hypothetical_scenario'` with an explicit
// non-legal-advice disclaimer and `aiAutonomousApprovalPermitted: false`.
// Preserves native currencies (`USD` in M, `INR` in Cr, `EUR` in M, `GBP` in M) — ZERO hardcoded FX!

export type TermSheetCurrency = 'USD' | 'INR' | 'EUR' | 'GBP';

export type TermSheetJurisdiction = 'delaware_c_corp' | 'india_pvt_ltd';

export type TermSheetInstrumentType =
  | 'preferred_equity'
  | 'ccps'
  | 'post_money_safe'
  | 'pre_money_safe'
  | 'convertible_note';

export type OptionPoolTiming = 'pre_money' | 'post_money';

export type LiquidationPreferenceType =
  | '1x_non_participating'
  | '1x_participating'
  | '1x_participating_capped'
  | '2x_senior_non_participating';

export type LiquidationSeniority = 'pari_passu' | 'senior_stacked';

export type AntiDilutionType =
  | 'broad_based_weighted_average'
  | 'narrow_based_weighted_average'
  | 'full_ratchet'
  | 'none';

export interface SafeOrNoteInput {
  id?: string;
  label: string;
  /** Principal amount in native currency units (USD/EUR/GBP in M, INR in Cr) */
  principal: number;
  /** Valuation cap in native currency units, or null/undefined if uncapped */
  valuationCap?: number | null;
  /** Conversion discount percentage (0..60, e.g., 20 means 20% discount) */
  discountPct: number;
  /** true = YC Post-Money SAFE (or post-money iSAFE); false = Pre-Money SAFE / Convertible Note */
  postMoney: boolean;
  /** Optional annual simple interest % for convertible notes */
  interestRatePct?: number;
  /** Optional months elapsed before qualified financing conversion */
  accrualMonths?: number;
}

export interface DownRoundScenarioInput {
  /** New capital raised in hypothetical follow-on down round (native units) */
  newMoneyRaise: number;
  /** Hypothetical down-round pre-money valuation (native units) */
  downRoundPreMoneyValuation: number;
}

export interface TermSheetInputs {
  scenarioName?: string;
  companyName: string;
  jurisdiction: TermSheetJurisdiction;
  instrumentType: TermSheetInstrumentType;
  currency: TermSheetCurrency;
  unitLabel?: string;
  /** Pre-money valuation for the priced equity/CCPS round (native units) */
  preMoneyValuation: number;
  /** Total new money invested in this priced round (native units) */
  newMoneyInvestment: number;
  /** Lead VC's check inside newMoneyInvestment (defaults to newMoneyInvestment) */
  leadVcCheck?: number;
  /** Existing founder common shares prior to financing (default 10,000,000) */
  existingFounderShares?: number;
  /** Existing allocated/granted ESOP shares prior to financing (default 0) */
  existingAllocatedEsopShares?: number;
  /** Existing unallocated ESOP pool shares prior to financing (default 0) */
  existingUnallocatedEsopShares?: number;
  /** Target post-round unallocated ESOP pool % (0..45) */
  targetUnallocatedEsopPct: number;
  /** Whether the ESOP expansion is carved out pre-money (diluting founders) or post-money (shared pro-rata) */
  optionPoolTiming: OptionPoolTiming;
  /** Prior SAFEs / iSAFEs / Convertible Notes converting in this round */
  safes?: SafeOrNoteInput[];
  /** Preferred liquidation preference structure */
  liquidationPreference: LiquidationPreferenceType;
  /** Cap multiple for 1x_participating_capped (default 3.0) */
  participationCapMultiple?: number;
  /** Seniority of new preferred relative to converted SAFEs/prior preferred */
  liquidationSeniority?: LiquidationSeniority;
  /** Anti-dilution ratchet mechanism */
  antiDilution: AntiDilutionType;
  /** Annual cumulative dividend % (0 = non-cumulative / standard) */
  cumulativeDividendPct?: number;
  /** Assumed exit horizon in years for annualized IRR math (default 5) */
  exitHorizonYears?: number;
  /** Target exit valuation in native currency units */
  targetExitValuation: number;
  /** Optional explicit hypothetical follow-on down-round scenario */
  downRoundScenario?: DownRoundScenarioInput;
  /** Optional governance clause flags for market-standardness audit */
  boardControlInvestorMajority?: boolean;
  redemptionRightsYears?: number;
}

export interface SafeConversionBreakdown {
  id: string;
  label: string;
  postMoney: boolean;
  principal: number;
  accruedPrincipal: number;
  valuationCap: number | null;
  discountPct: number;
  capPrice: number | null;
  discountPrice: number;
  roundSharePrice: number;
  effectiveConversionPrice: number;
  conversionDriver: 'valuation_cap' | 'discount' | 'round_price';
  sharesIssued: number;
  postMoneyOwnershipPct: number;
  effectiveDiscountToRoundPct: number;
  founderDilutionCausedPct: number;
}

export interface StakeholderOwnershipRow {
  bucket: 'lead_vc' | 'converted_safes_and_co_investors' | 'founders' | 'esop_pool';
  label: string;
  shares: number;
  investedCapital: number;
  postMoneyOwnershipPct: number;
}

export interface OptionPoolShuffleAnalysis {
  selectedTiming: OptionPoolTiming;
  targetUnallocatedEsopPct: number;
  preMoneyPoolFounderOwnershipPct: number;
  postMoneyPoolFounderOwnershipPct: number;
  /** Positive value = percentage points of ownership shifted from founders to investors by pre-money shuffle */
  founderDilutionDeltaPct: number;
  preMoneyPoolLeadVcOwnershipPct: number;
  postMoneyPoolLeadVcOwnershipPct: number;
  leadVcOwnershipBenefitFromPreMoneyShufflePct: number;
  nominalPreMoneyValuation: number;
  effectiveFounderPreMoneyValuation: number;
  esopExpansionValueCarvedFromPreMoney: number;
  explanation: string;
}

export interface StakeholderExitPayout {
  proceeds: number;
  shareOfExitPct: number;
  investedCapital: number;
  moic: number | null;
  annualizedIrrPct: number | null;
  convertedToCommon?: boolean;
}

export interface ExitWaterfallPoint {
  label: string;
  exitMultipleOfPostMoney: number;
  exitValuation: number;
  leadVc: StakeholderExitPayout;
  convertedSafesAndCoInvestors: StakeholderExitPayout;
  founders: StakeholderExitPayout;
  esopPool: StakeholderExitPayout;
  totalDistributed: number;
  conservationDelta: number;
}

export interface AntiDilutionMechanismOutcome {
  mechanism: AntiDilutionType;
  label: string;
  triggered: boolean;
  originalConversionPrice: number;
  downRoundSharePrice: number;
  adjustedConversionPrice: number;
  conversionRatio: number;
  leadVcOriginalShares: number;
  leadVcAdjustedShares: number;
  leadVcBonusShares: number;
  leadVcOwnershipWithoutProtectionPct: number;
  leadVcOwnershipWithProtectionPct: number;
  dilutionProtectionDeltaPct: number;
  founderOwnershipWithoutProtectionPct: number;
  founderOwnershipWithProtectionPct: number;
  extraFounderDilutionPct: number;
}

export interface AntiDilutionSimulationResult {
  epistemicClass: 'hypothetical_scenario';
  downRoundPreMoneyValuation: number;
  downRoundNewMoneyRaise: number;
  downRoundPostMoneyValuation: number;
  downRoundTriggered: boolean;
  downRoundPriceDropPct: number;
  selectedMechanism: AntiDilutionType;
  selectedOutcome: AntiDilutionMechanismOutcome;
  comparison: AntiDilutionMechanismOutcome[];
}

export interface TermSheetRedFlag {
  id: string;
  clause: string;
  severity: 'critical' | 'high' | 'medium' | 'info';
  affectedParty: 'founders' | 'investors' | 'both';
  title: string;
  gpFounderTradeOff: string;
  marketStandardAlternative: string;
}

export interface TermSheetAuditResult {
  marketStandardnessScore: number; // 0..100
  overallVerdict:
    | 'market_standard'
    | 'negotiate_key_terms'
    | 'founder_hostile_non_standard'
    | 'investor_risk_gaps';
  redFlagCount: number;
  criticalCount: number;
  highCount: number;
  flags: TermSheetRedFlag[];
  jurisdictionNotes: string[];
}

export interface TermSheetEvaluationResult {
  epistemicClass: 'hypothetical_scenario';
  aiAutonomousApprovalPermitted: false;
  scenarioLabel: 'Deterministic Term Sheet & Waterfall Simulation (Not Legal Advice)';
  legalDisclaimer: string;
  scenarioName: string;
  companyName: string;
  jurisdiction: TermSheetJurisdiction;
  instrumentType: TermSheetInstrumentType;
  currency: TermSheetCurrency;
  unitLabel: string;
  validation: {
    valid: boolean;
    errors: string[];
    warnings: string[];
  };
  roundSummary: {
    preMoneyValuation: number;
    newMoneyInvestment: number;
    leadVcCheck: number;
    pricedCoInvestorCheck: number;
    totalSafePrincipal: number;
    totalSafeAccruedPrincipal: number;
    totalCapitalInvestedAllSources: number;
    postMoneyValuation: number;
    pricedRoundSharePrice: number;
    totalPostMoneyShares: number;
    newMoneySharesIssued: number;
    safeSharesIssued: number;
    esopAddedShares: number;
    unallocatedEsopPostPct: number;
    totalEsopPostPct: number;
    ownershipSumPct: number;
  };
  safeConversions: SafeConversionBreakdown[];
  capTable: StakeholderOwnershipRow[];
  optionPoolShuffle: OptionPoolShuffleAnalysis;
  waterfallConfig: {
    liquidationPreference: LiquidationPreferenceType;
    participationCapMultiple: number | null;
    liquidationSeniority: LiquidationSeniority;
    exitHorizonYears: number;
  };
  targetExitWaterfall: ExitWaterfallPoint;
  exitCurve: ExitWaterfallPoint[];
  antiDilutionSimulation: AntiDilutionSimulationResult;
  marketAudit: TermSheetAuditResult;
}

const EXIT_CURVE_MULTIPLES = [0.5, 1, 2, 3, 5, 10, 15, 25] as const;

export const TERM_SHEET_LEGAL_DISCLAIMER =
  'HYPOTHETICAL SCENARIO SIMULATION ONLY — NOT LEGAL, TAX, FEMA, OR SECURITIES ADVICE. All share counts, SAFE/CCPS conversions, liquidation preference waterfalls, and anti-dilution outputs are deterministic mathematical approximations based solely on user-supplied parameters. Consult qualified corporate counsel (Delaware / India Companies Act & FEMA specialists) before executing any term sheet, SAFE, iSAFE, or CCPS Shareholders Agreement.';

export function defaultTermSheetUnitLabel(currency: TermSheetCurrency): string {
  return currency === 'INR' ? 'Cr' : 'M';
}

function currencyUnitMultiplier(currency: TermSheetCurrency, unitLabel?: string): number {
  const u = (unitLabel || defaultTermSheetUnitLabel(currency)).trim().toLowerCase();
  if (u === 'cr' || u === 'crore' || u === 'crores') return 10_000_000;
  if (u === 'l' || u === 'lakh' || u === 'lakhs') return 100_000;
  if (u === 'k' || u === 'thousand' || u === 'thousands') return 1_000;
  if (u === 'b' || u === 'bn' || u === 'billion' || u === 'billions') return 1_000_000_000;
  return 1_000_000; // M (USD/EUR/GBP millions)
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function r4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

function r6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000;
}

function isFinitePositive(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n > 0;
}

function isFiniteNonNegative(n: unknown): n is number {
  return typeof n === 'number' && Number.isFinite(n) && n >= 0;
}

interface InternalSafeState {
  id: string;
  label: string;
  postMoney: boolean;
  principal: number;
  accruedPrincipal: number;
  valuationCap: number | null;
  discountPct: number;
  capPrice: number | null;
  discountPrice: number;
  effectivePrice: number;
  driver: 'valuation_cap' | 'discount' | 'round_price';
  shares: number;
}

interface SolvedCapTable {
  unitMultiplier: number;
  preMoneyValuation: number;
  newMoneyInvestment: number;
  leadVcCheck: number;
  pricedCoInvestorCheck: number;
  postMoneyValuation: number;
  roundSharePrice: number;
  founderShares: number;
  existingAllocatedEsopShares: number;
  existingUnallocatedEsopShares: number;
  esopAddedShares: number;
  totalEsopShares: number;
  leadVcShares: number;
  pricedCoInvestorShares: number;
  safeTotalShares: number;
  totalShares: number;
  safes: InternalSafeState[];
  leadVcOwnershipFrac: number;
  pricedCoInvestorOwnershipFrac: number;
  safeOwnershipFrac: number;
  combinedCoInvestorOwnershipFrac: number;
  founderOwnershipFrac: number;
  esopOwnershipFrac: number;
  unallocatedEsopPct: number;
  totalSafePrincipal: number;
  totalSafeAccruedPrincipal: number;
}

function solveRoundCapTable(
  inputs: TermSheetInputs,
  timingOverride: OptionPoolTiming,
  safesOverride?: SafeOrNoteInput[]
): SolvedCapTable {
  const unitMultiplier = currencyUnitMultiplier(inputs.currency, inputs.unitLabel);
  const preMoney = inputs.preMoneyValuation;
  const newMoney = inputs.newMoneyInvestment;
  const leadVcCheck = Math.min(newMoney, Math.max(0, inputs.leadVcCheck ?? newMoney));
  const pricedCoInvestorCheck = Math.max(0, newMoney - leadVcCheck);

  const preMoneyBase = preMoney * unitMultiplier;
  const newMoneyBase = newMoney * unitMultiplier;
  const leadVcCheckBase = leadVcCheck * unitMultiplier;
  const pricedCoInvestorCheckBase = pricedCoInvestorCheck * unitMultiplier;

  const founderShares = inputs.existingFounderShares ?? 10_000_000;
  const existingAllocatedEsop = inputs.existingAllocatedEsopShares ?? 0;
  const existingUnallocatedEsop = inputs.existingUnallocatedEsopShares ?? 0;
  const existingTotalShares = founderShares + existingAllocatedEsop + existingUnallocatedEsop;

  const targetPoolFrac = Math.max(0, Math.min(0.45, inputs.targetUnallocatedEsopPct / 100));
  const safeInputs = safesOverride ?? inputs.safes ?? [];

  const preparedSafes = safeInputs.map((s, idx) => {
    const principal = Math.max(0, s.principal);
    const interestRate = Math.max(0, s.interestRatePct ?? 0);
    const accrualMonths = Math.max(0, s.accrualMonths ?? 0);
    const accruedPrincipal = principal * (1 + (interestRate / 100) * (accrualMonths / 12));
    return {
      id: s.id || `safe_${idx + 1}`,
      label: s.label || `SAFE / Note ${idx + 1}`,
      postMoney: Boolean(s.postMoney),
      principal,
      accruedPrincipal,
      accruedPrincipalBase: accruedPrincipal * unitMultiplier,
      valuationCap: s.valuationCap && s.valuationCap > 0 ? s.valuationCap : null,
      valuationCapBase: s.valuationCap && s.valuationCap > 0 ? s.valuationCap * unitMultiplier : null,
      discountPct: Math.max(0, Math.min(60, s.discountPct ?? 0)),
    };
  });

  // Fixed-point solve for (roundSharePrice in native currency/share, safeTotalShares, esopAddedShares, newMoneyShares)
  let safeTotalShares = 0;
  let esopAddedShares = 0;
  let roundSharePrice = preMoneyBase / existingTotalShares;
  let newMoneyShares = newMoneyBase / roundSharePrice;
  let solvedSafes: InternalSafeState[] = [];

  for (let iter = 0; iter < 120; iter++) {
    const prevPrice = roundSharePrice;
    const prevSafeTotal = safeTotalShares;
    const prevEsopAdded = esopAddedShares;

    // 1. Determine round share price based on option pool timing
    const preMoneyDenom =
      timingOverride === 'pre_money'
        ? existingTotalShares + safeTotalShares + esopAddedShares
        : existingTotalShares + safeTotalShares;
    roundSharePrice = preMoneyBase / Math.max(1, preMoneyDenom);
    newMoneyShares = newMoneyBase / roundSharePrice;

    // 2. Compute SAFE / Convertible Note shares
    let nextSafeTotal = 0;
    const nextSafes: InternalSafeState[] = [];
    for (const s of preparedSafes) {
      if (s.accruedPrincipalBase <= 0) {
        nextSafes.push({
          id: s.id,
          label: s.label,
          postMoney: s.postMoney,
          principal: s.principal,
          accruedPrincipal: s.accruedPrincipal,
          valuationCap: s.valuationCap,
          discountPct: s.discountPct,
          capPrice: null,
          discountPrice: roundSharePrice * (1 - s.discountPct / 100),
          effectivePrice: roundSharePrice,
          driver: 'round_price',
          shares: 0,
        });
        continue;
      }

      // YC Post-Money SAFE: cap denominator includes existing shares + all converting SAFEs (excludes new money & new ESOP top-up)
      // Pre-Money SAFE / Note: cap denominator excludes converting SAFEs (includes pre-money ESOP top-up if pre-money timing)
      const capDenom = s.postMoney
        ? existingTotalShares + safeTotalShares
        : existingTotalShares + (timingOverride === 'pre_money' ? esopAddedShares : 0);

      const capPrice = s.valuationCapBase ? s.valuationCapBase / Math.max(1, capDenom) : null;
      const discountPrice = roundSharePrice * (1 - s.discountPct / 100);

      let effectivePrice = roundSharePrice;
      let driver: 'valuation_cap' | 'discount' | 'round_price' = 'round_price';

      if (capPrice !== null && capPrice < effectivePrice) {
        effectivePrice = capPrice;
        driver = 'valuation_cap';
      }
      if (discountPrice < effectivePrice) {
        effectivePrice = discountPrice;
        driver = 'discount';
      }

      const shares = s.accruedPrincipalBase / Math.max(1e-12, effectivePrice);
      nextSafeTotal += shares;
      nextSafes.push({
        id: s.id,
        label: s.label,
        postMoney: s.postMoney,
        principal: s.principal,
        accruedPrincipal: s.accruedPrincipal,
        valuationCap: s.valuationCap,
        discountPct: s.discountPct,
        capPrice,
        discountPrice,
        effectivePrice,
        driver,
        shares,
      });
    }

    // 3. Recompute required unallocated ESOP top-up so (existingUnallocated + esopAdded) / totalShares == targetPoolFrac
    const nonAddedTotal = existingTotalShares + nextSafeTotal + newMoneyShares;
    const rawNeededPool =
      targetPoolFrac > 0
        ? (targetPoolFrac * nonAddedTotal - existingUnallocatedEsop) / (1 - targetPoolFrac)
        : 0;
    const nextEsopAdded = Math.max(0, rawNeededPool);

    // Light damping on updates ensures guaranteed convergence even with stacked post-money SAFEs
    safeTotalShares = prevSafeTotal * 0.25 + nextSafeTotal * 0.75;
    esopAddedShares = prevEsopAdded * 0.25 + nextEsopAdded * 0.75;
    solvedSafes = nextSafes;

    const priceDiff = Math.abs(roundSharePrice - prevPrice) / Math.max(1e-12, prevPrice);
    const safeDiff = Math.abs(safeTotalShares - prevSafeTotal) / Math.max(1, prevSafeTotal);
    const esopDiff = Math.abs(esopAddedShares - prevEsopAdded) / Math.max(1, prevEsopAdded);
    if (iter > 4 && priceDiff < 1e-11 && safeDiff < 1e-11 && esopDiff < 1e-11) {
      safeTotalShares = nextSafeTotal;
      esopAddedShares = nextEsopAdded;
      break;
    }
  }

  // Final exact pass with converged safeTotalShares & esopAddedShares
  const finalPreMoneyDenom =
    timingOverride === 'pre_money'
      ? existingTotalShares + safeTotalShares + esopAddedShares
      : existingTotalShares + safeTotalShares;
  roundSharePrice = preMoneyBase / Math.max(1, finalPreMoneyDenom);
  const leadVcShares = leadVcCheckBase / roundSharePrice;
  const pricedCoInvestorShares = pricedCoInvestorCheckBase / roundSharePrice;
  newMoneyShares = leadVcShares + pricedCoInvestorShares;

  const totalEsopShares = existingAllocatedEsop + existingUnallocatedEsop + esopAddedShares;
  const exactSafeShares = solvedSafes.reduce((sum, s) => sum + s.shares, 0);
  const totalShares = founderShares + totalEsopShares + exactSafeShares + newMoneyShares;

  // Post-money valuation in native units (M or Cr)
  const postMoneyValuation =
    timingOverride === 'pre_money'
      ? preMoney + newMoney
      : (totalShares * roundSharePrice) / unitMultiplier;

  const leadVcOwnershipFrac = leadVcShares / totalShares;
  const pricedCoInvestorOwnershipFrac = pricedCoInvestorShares / totalShares;
  const safeOwnershipFrac = exactSafeShares / totalShares;
  const combinedCoInvestorOwnershipFrac = pricedCoInvestorOwnershipFrac + safeOwnershipFrac;
  const founderOwnershipFrac = founderShares / totalShares;
  const esopOwnershipFrac = totalEsopShares / totalShares;
  const unallocatedEsopPct = ((existingUnallocatedEsop + esopAddedShares) / totalShares) * 100;

  return {
    unitMultiplier,
    preMoneyValuation: preMoney,
    newMoneyInvestment: newMoney,
    leadVcCheck,
    pricedCoInvestorCheck,
    postMoneyValuation,
    roundSharePrice,
    founderShares,
    existingAllocatedEsopShares: existingAllocatedEsop,
    existingUnallocatedEsopShares: existingUnallocatedEsop,
    esopAddedShares,
    totalEsopShares,
    leadVcShares,
    pricedCoInvestorShares,
    safeTotalShares: exactSafeShares,
    totalShares,
    safes: solvedSafes,
    leadVcOwnershipFrac,
    pricedCoInvestorOwnershipFrac,
    safeOwnershipFrac,
    combinedCoInvestorOwnershipFrac,
    founderOwnershipFrac,
    esopOwnershipFrac,
    unallocatedEsopPct,
    totalSafePrincipal: preparedSafes.reduce((sum, s) => sum + s.principal, 0),
    totalSafeAccruedPrincipal: preparedSafes.reduce((sum, s) => sum + s.accruedPrincipal, 0),
  };
}

interface PreferredTranche {
  key: 'leadVc' | 'pricedCoInvestors' | 'convertedSafes';
  invested: number;
  ownershipFrac: number;
  prefAmount: number;
  participating: boolean;
  capTotalAmount: number | null; // null = uncapped
  seniorityTier: 1 | 2;
}

interface TrancheAllocation {
  leadVc: number;
  pricedCoInvestors: number;
  convertedSafes: number;
  founders: number;
  esopPool: number;
  convertedKeys: Set<PreferredTranche['key']>;
}

function distributeWaterfallForConversionState(
  exitValuation: number,
  tranches: PreferredTranche[],
  founderFrac: number,
  esopFrac: number,
  convertedKeys: Set<PreferredTranche['key']>
): TrancheAllocation {
  const payouts: Record<string, number> = {
    leadVc: 0,
    pricedCoInvestors: 0,
    convertedSafes: 0,
    founders: 0,
    esopPool: 0,
  };

  if (exitValuation <= 0) {
    return {
      leadVc: 0,
      pricedCoInvestors: 0,
      convertedSafes: 0,
      founders: 0,
      esopPool: 0,
      convertedKeys,
    };
  }

  let remaining = exitValuation;

  // Step 1: Pay liquidation preferences in seniority tier order (Tier 1 senior, then Tier 2 junior)
  for (const tier of [1, 2] as const) {
    if (remaining <= 1e-12) break;
    const tierTranches = tranches.filter(
      (t) => t.seniorityTier === tier && !convertedKeys.has(t.key) && t.prefAmount > 0
    );
    const tierTotalPref = tierTranches.reduce((sum, t) => sum + t.prefAmount, 0);
    if (tierTotalPref <= 0) continue;

    if (remaining >= tierTotalPref) {
      for (const t of tierTranches) {
        payouts[t.key] += t.prefAmount;
      }
      remaining -= tierTotalPref;
    } else {
      // Pro-rata across pari passu tranches inside this seniority tier
      for (const t of tierTranches) {
        payouts[t.key] += remaining * (t.prefAmount / tierTotalPref);
      }
      remaining = 0;
    }
  }

  // Step 2: Distribute residual proceeds across common + converted preferred + participating preferred (with cap water-filling)
  if (remaining > 1e-12) {
    interface ResidualParticipant {
      key: string;
      weight: number;
      maxExtra: number; // Infinity for uncapped common/converted/uncapped participating
    }

    const participants: ResidualParticipant[] = [
      { key: 'founders', weight: founderFrac, maxExtra: Infinity },
      { key: 'esopPool', weight: esopFrac, maxExtra: Infinity },
    ];

    for (const t of tranches) {
      if (t.ownershipFrac <= 0) continue;
      if (convertedKeys.has(t.key)) {
        participants.push({ key: t.key, weight: t.ownershipFrac, maxExtra: Infinity });
      } else if (t.participating) {
        const capAllowance =
          t.capTotalAmount !== null
            ? Math.max(0, t.capTotalAmount - payouts[t.key])
            : Infinity;
        if (capAllowance > 1e-12) {
          participants.push({ key: t.key, weight: t.ownershipFrac, maxExtra: capAllowance });
        }
      }
    }

    // Exact water-filling loop to respect participation caps
    let active = participants.filter((p) => p.weight > 0 && p.maxExtra > 1e-12);
    let pool = remaining;
    for (let guard = 0; guard < 10 && pool > 1e-12 && active.length > 0; guard++) {
      const totalWeight = active.reduce((sum, p) => sum + p.weight, 0);
      if (totalWeight <= 0) break;

      let anyCapped = false;
      const nextActive: ResidualParticipant[] = [];
      let distributedThisRound = 0;

      for (const p of active) {
        const share = pool * (p.weight / totalWeight);
        if (share >= p.maxExtra - 1e-12) {
          payouts[p.key] += p.maxExtra;
          distributedThisRound += p.maxExtra;
          anyCapped = true;
        } else {
          nextActive.push(p);
        }
      }

      if (!anyCapped) {
        for (const p of active) {
          payouts[p.key] += pool * (p.weight / totalWeight);
        }
        pool = 0;
        break;
      } else {
        pool = Math.max(0, pool - distributedThisRound);
        active = nextActive;
      }
    }

    // Fallback safety if all participants were capped (impossible when founders/esop > 0, but guarded)
    if (pool > 1e-9) {
      const commonWeight = founderFrac + esopFrac;
      if (commonWeight > 0) {
        payouts.founders += pool * (founderFrac / commonWeight);
        payouts.esopPool += pool * (esopFrac / commonWeight);
      } else {
        payouts.leadVc += pool;
      }
    }
  }

  return {
    leadVc: payouts.leadVc,
    pricedCoInvestors: payouts.pricedCoInvestors,
    convertedSafes: payouts.convertedSafes,
    founders: payouts.founders,
    esopPool: payouts.esopPool,
    convertedKeys,
  };
}

function solveOptimalExitWaterfall(
  exitValuation: number,
  cap: SolvedCapTable,
  liquidationPreference: LiquidationPreferenceType,
  participationCapMultiple: number | null,
  liquidationSeniority: LiquidationSeniority
): TrancheAllocation {
  const is2xSenior = liquidationPreference === '2x_senior_non_participating';
  const isParticipating =
    liquidationPreference === '1x_participating' ||
    liquidationPreference === '1x_participating_capped';
  const roundMultiple = is2xSenior ? 2 : 1;
  const effectiveSeniority: LiquidationSeniority = is2xSenior
    ? 'senior_stacked'
    : liquidationSeniority;

  const tranches: PreferredTranche[] = [];
  if (cap.leadVcCheck > 0 || cap.leadVcOwnershipFrac > 0) {
    tranches.push({
      key: 'leadVc',
      invested: cap.leadVcCheck,
      ownershipFrac: cap.leadVcOwnershipFrac,
      prefAmount: roundMultiple * cap.leadVcCheck,
      participating: isParticipating,
      capTotalAmount:
        liquidationPreference === '1x_participating_capped' && participationCapMultiple
          ? participationCapMultiple * cap.leadVcCheck
          : null,
      seniorityTier: 1,
    });
  }
  if (cap.pricedCoInvestorCheck > 0 || cap.pricedCoInvestorOwnershipFrac > 0) {
    tranches.push({
      key: 'pricedCoInvestors',
      invested: cap.pricedCoInvestorCheck,
      ownershipFrac: cap.pricedCoInvestorOwnershipFrac,
      prefAmount: roundMultiple * cap.pricedCoInvestorCheck,
      participating: isParticipating,
      capTotalAmount:
        liquidationPreference === '1x_participating_capped' && participationCapMultiple
          ? participationCapMultiple * cap.pricedCoInvestorCheck
          : null,
      seniorityTier: 1,
    });
  }
  if (cap.totalSafeAccruedPrincipal > 0 || cap.safeOwnershipFrac > 0) {
    // Converted SAFEs hold 1x non-participating shadow preferred at their conversion price
    tranches.push({
      key: 'convertedSafes',
      invested: cap.totalSafeAccruedPrincipal,
      ownershipFrac: cap.safeOwnershipFrac,
      prefAmount: cap.totalSafeAccruedPrincipal,
      participating: false,
      capTotalAmount: null,
      seniorityTier: effectiveSeniority === 'senior_stacked' ? 2 : 1,
    });
  }

  // Rational conversion solver: evaluate in order of lowest preference-per-ownership-point
  // (cheapest conversion breakpoint converts first) until Nash fixed-point is reached.
  const convertibleTranches = tranches
    .filter((t) => !t.participating || t.capTotalAmount !== null)
    .sort((a, b) => {
      const bpA = a.ownershipFrac > 0 ? a.prefAmount / a.ownershipFrac : Infinity;
      const bpB = b.ownershipFrac > 0 ? b.prefAmount / b.ownershipFrac : Infinity;
      return bpA - bpB;
    });

  const converted = new Set<PreferredTranche['key']>();

  for (let pass = 0; pass < 6; pass++) {
    let changed = false;
    const current = distributeWaterfallForConversionState(
      exitValuation,
      tranches,
      cap.founderOwnershipFrac,
      cap.esopOwnershipFrac,
      converted
    );

    for (const t of convertibleTranches) {
      if (converted.has(t.key)) continue;
      const testConverted = new Set(converted);
      testConverted.add(t.key);
      const alt = distributeWaterfallForConversionState(
        exitValuation,
        tranches,
        cap.founderOwnershipFrac,
        cap.esopOwnershipFrac,
        testConverted
      );
      if (alt[t.key] > current[t.key] + 1e-9) {
        converted.add(t.key);
        changed = true;
      }
    }
    if (!changed) break;
  }

  return distributeWaterfallForConversionState(
    exitValuation,
    tranches,
    cap.founderOwnershipFrac,
    cap.esopOwnershipFrac,
    converted
  );
}

function buildWaterfallPoint(
  label: string,
  exitValuation: number,
  postMoneyValuation: number,
  cap: SolvedCapTable,
  liquidationPreference: LiquidationPreferenceType,
  participationCapMultiple: number | null,
  liquidationSeniority: LiquidationSeniority,
  exitHorizonYears: number
): ExitWaterfallPoint {
  const alloc = solveOptimalExitWaterfall(
    exitValuation,
    cap,
    liquidationPreference,
    participationCapMultiple,
    liquidationSeniority
  );

  const coInvested = cap.pricedCoInvestorCheck + cap.totalSafeAccruedPrincipal;
  const rawLead = alloc.leadVc;
  const rawCo = alloc.pricedCoInvestors + alloc.convertedSafes;
  const rawFounders = alloc.founders;
  const rawEsop = alloc.esopPool;

  // Round to 4 decimals and reconcile any 0.0001 rounding dust onto the largest bucket
  // so totalDistributed === round4(exitValuation) identically.
  const targetRoundedExit = r4(exitValuation);
  const buckets = [
    { key: 'lead', val: r4(rawLead) },
    { key: 'co', val: r4(rawCo) },
    { key: 'founders', val: r4(rawFounders) },
    { key: 'esop', val: r4(rawEsop) },
  ];
  const sumRounded = r4(buckets.reduce((s, b) => s + b.val, 0));
  const dust = r4(targetRoundedExit - sumRounded);
  if (Math.abs(dust) > 0 && targetRoundedExit > 0) {
    let largest = buckets[0];
    for (const b of buckets) {
      if (b.val > largest.val) largest = b;
    }
    largest.val = r4(Math.max(0, largest.val + dust));
  }

  const leadProceeds = buckets[0].val;
  const coProceeds = buckets[1].val;
  const founderProceeds = buckets[2].val;
  const esopProceeds = buckets[3].val;
  const totalDistributed = r4(leadProceeds + coProceeds + founderProceeds + esopProceeds);

  const makePayout = (
    proceeds: number,
    invested: number,
    convertedToCommon?: boolean
  ): StakeholderExitPayout => {
    const shareOfExitPct = exitValuation > 0 ? r2((proceeds / exitValuation) * 100) : 0;
    const moic = invested > 0 ? r2(proceeds / invested) : null;
    let annualizedIrrPct: number | null = null;
    if (invested > 0) {
      if (proceeds <= 0) {
        annualizedIrrPct = -100;
      } else {
        annualizedIrrPct = r2((Math.pow(proceeds / invested, 1 / exitHorizonYears) - 1) * 100);
      }
    }
    return {
      proceeds,
      shareOfExitPct,
      investedCapital: r4(invested),
      moic,
      annualizedIrrPct,
      ...(convertedToCommon !== undefined ? { convertedToCommon } : {}),
    };
  };

  return {
    label,
    exitMultipleOfPostMoney: postMoneyValuation > 0 ? r2(exitValuation / postMoneyValuation) : 0,
    exitValuation: targetRoundedExit,
    leadVc: makePayout(leadProceeds, cap.leadVcCheck, alloc.convertedKeys.has('leadVc')),
    convertedSafesAndCoInvestors: makePayout(
      coProceeds,
      coInvested,
      alloc.convertedKeys.has('convertedSafes') || alloc.convertedKeys.has('pricedCoInvestors')
    ),
    founders: makePayout(founderProceeds, 0),
    esopPool: makePayout(esopProceeds, 0),
    totalDistributed,
    conservationDelta: r6(Math.abs(totalDistributed - targetRoundedExit)),
  };
}

function simulateAntiDilution(
  cap: SolvedCapTable,
  selectedMechanism: AntiDilutionType,
  scenario?: DownRoundScenarioInput
): AntiDilutionSimulationResult {
  const downRoundNewMoneyRaise =
    scenario && isFinitePositive(scenario.newMoneyRaise)
      ? scenario.newMoneyRaise
      : cap.newMoneyInvestment;
  const downRoundPreMoneyValuation =
    scenario && isFinitePositive(scenario.downRoundPreMoneyValuation)
      ? scenario.downRoundPreMoneyValuation
      : r4(cap.postMoneyValuation * 0.5);
  const downRoundPostMoneyValuation = r4(downRoundPreMoneyValuation + downRoundNewMoneyRaise);

  const unitMult = cap.unitMultiplier;
  const cp1 = cap.roundSharePrice;
  const pDown = (downRoundPreMoneyValuation * unitMult) / cap.totalShares;
  const downRoundTriggered = pDown < cp1 - 1e-12;
  const downRoundPriceDropPct = cp1 > 0 ? r2(Math.max(0, (1 - pDown / cp1) * 100)) : 0;

  const downRoundRaiseBase = downRoundNewMoneyRaise * unitMult;
  const newDownRoundShares = downRoundRaiseBase / Math.max(1e-12, pDown);
  const bSharesAtOldPrice = downRoundRaiseBase / Math.max(1e-12, cp1);

  // Broad-based denominator: ALL fully diluted shares (common + preferred + SAFEs + allocated & unallocated ESOP)
  const aBroad = cap.totalShares;
  // Narrow-based denominator: ONLY issued common + preferred/SAFE shares (excludes ESOP pool)
  const aNarrow = Math.max(
    1,
    cap.founderShares + cap.leadVcShares + cap.pricedCoInvestorShares + cap.safeTotalShares
  );

  const totalSharesNoProtection = cap.totalShares + newDownRoundShares;
  const leadNoProtPct = (cap.leadVcShares / totalSharesNoProtection) * 100;
  const founderNoProtPct = (cap.founderShares / totalSharesNoProtection) * 100;

  const mechanisms: Array<{ id: AntiDilutionType; label: string }> = [
    { id: 'broad_based_weighted_average', label: 'Broad-Based Weighted Average (Market Standard)' },
    { id: 'narrow_based_weighted_average', label: 'Narrow-Based Weighted Average' },
    { id: 'full_ratchet', label: 'Full Ratchet (Severe Founder Dilution)' },
    { id: 'none', label: 'No Anti-Dilution Protection' },
  ];

  const comparison: AntiDilutionMechanismOutcome[] = mechanisms.map(({ id, label }) => {
    let cp2 = cp1;
    if (downRoundTriggered) {
      if (id === 'broad_based_weighted_average') {
        cp2 = cp1 * ((aBroad + bSharesAtOldPrice) / (aBroad + newDownRoundShares));
      } else if (id === 'narrow_based_weighted_average') {
        cp2 = cp1 * ((aNarrow + bSharesAtOldPrice) / (aNarrow + newDownRoundShares));
      } else if (id === 'full_ratchet') {
        cp2 = pDown;
      }
    }

    const conversionRatio = cp2 > 0 ? cp1 / cp2 : 1;
    const leadAdjustedShares =
      cap.leadVcCheck > 0 ? (cap.leadVcCheck * unitMult) / cp2 : cap.leadVcShares;
    const leadBonusShares = Math.max(0, leadAdjustedShares - cap.leadVcShares);
    // Priced co-investors in the same round share the same class anti-dilution
    const coAdjustedShares =
      cap.pricedCoInvestorCheck > 0
        ? (cap.pricedCoInvestorCheck * unitMult) / cp2
        : cap.pricedCoInvestorShares;
    const coBonusShares = Math.max(0, coAdjustedShares - cap.pricedCoInvestorShares);

    const postDownTotalShares = totalSharesNoProtection + leadBonusShares + coBonusShares;
    const leadWithProtPct = (leadAdjustedShares / postDownTotalShares) * 100;
    const founderWithProtPct = (cap.founderShares / postDownTotalShares) * 100;

    return {
      mechanism: id,
      label,
      triggered: downRoundTriggered && id !== 'none',
      originalConversionPrice: r6(cp1),
      downRoundSharePrice: r6(pDown),
      adjustedConversionPrice: r6(cp2),
      conversionRatio: r4(conversionRatio),
      leadVcOriginalShares: Math.round(cap.leadVcShares),
      leadVcAdjustedShares: Math.round(leadAdjustedShares),
      leadVcBonusShares: Math.round(leadBonusShares),
      leadVcOwnershipWithoutProtectionPct: r2(leadNoProtPct),
      leadVcOwnershipWithProtectionPct: r2(leadWithProtPct),
      dilutionProtectionDeltaPct: r2(leadWithProtPct - leadNoProtPct),
      founderOwnershipWithoutProtectionPct: r2(founderNoProtPct),
      founderOwnershipWithProtectionPct: r2(founderWithProtPct),
      extraFounderDilutionPct: r2(Math.max(0, founderNoProtPct - founderWithProtPct)),
    };
  });

  const selectedOutcome =
    comparison.find((c) => c.mechanism === selectedMechanism) ?? comparison[0];

  return {
    epistemicClass: 'hypothetical_scenario',
    downRoundPreMoneyValuation: r4(downRoundPreMoneyValuation),
    downRoundNewMoneyRaise: r4(downRoundNewMoneyRaise),
    downRoundPostMoneyValuation,
    downRoundTriggered,
    downRoundPriceDropPct,
    selectedMechanism,
    selectedOutcome,
    comparison,
  };
}

function auditTermSheetClauses(
  inputs: TermSheetInputs,
  cap: SolvedCapTable,
  shuffle: OptionPoolShuffleAnalysis
): TermSheetAuditResult {
  const flags: TermSheetRedFlag[] = [];
  let score = 100;

  // 1. Liquidation Preference Checks
  if (inputs.liquidationPreference === '1x_participating') {
    score -= 22;
    flags.push({
      id: 'flag_participating_preferred',
      clause: 'Liquidation Preference — Uncapped Participating Preferred',
      severity: 'high',
      affectedParty: 'founders',
      title: 'Uncapped 1x Participating Preferred ("Double Dip")',
      gpFounderTradeOff:
        'Investors collect their 1x capital back first AND participate pro-rata alongside common in the remaining proceeds at every exit valuation. At modest exits (1x–4x), this materially compresses founder payouts; while GPs gain downside buffer, top founders routinely resist uncapped participation in competitive Seed/Series A processes.',
      marketStandardAlternative: '1x non-participating preferred (NVCA & India CCPS standard).',
    });
  } else if (inputs.liquidationPreference === '1x_participating_capped') {
    score -= 12;
    const capMult = inputs.participationCapMultiple ?? 3;
    flags.push({
      id: 'flag_participating_capped',
      clause: `Liquidation Preference — Participating Capped (${capMult}x)`,
      severity: 'medium',
      affectedParty: 'founders',
      title: `1x Participating Preferred with ${capMult}x Cap`,
      gpFounderTradeOff: `Creates a double-dip zone between 1x and ${capMult}x exit multiples until conversion to common overtakes the cap. Sometimes used as a bridge compromise when valuation is stretched, though cleaner rounds trade valuation rather than structure.`,
      marketStandardAlternative: '1x non-participating preferred with transparent headline valuation.',
    });
  } else if (inputs.liquidationPreference === '2x_senior_non_participating') {
    score -= 30;
    flags.push({
      id: 'flag_2x_liquidation_pref',
      clause: 'Liquidation Preference — >1x Multiple (2x Senior)',
      severity: 'critical',
      affectedParty: 'founders',
      title: '2x Senior Non-Participating Liquidation Preference',
      gpFounderTradeOff:
        'Requires the company to clear 2x invested capital before founders or employees receive any exit proceeds. Severely misaligns GP and founder incentives on mid-tier strategic M&A exits and signals distressed or off-market pricing.',
      marketStandardAlternative: '1x non-participating pari passu liquidation preference.',
    });
  }

  // 2. Senior Stacked Preference
  if (
    inputs.liquidationSeniority === 'senior_stacked' ||
    inputs.liquidationPreference === '2x_senior_non_participating'
  ) {
    score -= 12;
    flags.push({
      id: 'flag_senior_stacked_pref',
      clause: 'Liquidation Seniority — Senior Stacked',
      severity: 'high',
      affectedParty: 'both',
      title: 'Senior Stacked Liquidation Preference Over Prior Investors',
      gpFounderTradeOff:
        'Places new round investors ahead of prior SAFE/seed investors in the liquidation waterfall. While protective for the new lead in a distressed sale, it establishes a precedent that Series B/C leads will likely invoke to subordinate this round too.',
      marketStandardAlternative: 'Pari passu liquidation seniority across institutional preferred classes.',
    });
  }

  // 3. Anti-Dilution Checks
  if (inputs.antiDilution === 'full_ratchet') {
    score -= 28;
    flags.push({
      id: 'flag_full_ratchet',
      clause: 'Anti-Dilution — Full Ratchet',
      severity: 'critical',
      affectedParty: 'founders',
      title: 'Full Ratchet Anti-Dilution Provision',
      gpFounderTradeOff:
        'Reprices 100% of preferred shares down to the lowest share price of even a tiny future down round, wiping out founder equity disproportionately and making future recapitalizations/bridges nearly impossible to close cleanly.',
      marketStandardAlternative: 'Broad-based weighted average anti-dilution (NVCA & India SHA standard).',
    });
  } else if (inputs.antiDilution === 'narrow_based_weighted_average') {
    score -= 10;
    flags.push({
      id: 'flag_narrow_weighted_avg',
      clause: 'Anti-Dilution — Narrow-Based Weighted Average',
      severity: 'medium',
      affectedParty: 'founders',
      title: 'Narrow-Based Weighted Average Anti-Dilution',
      gpFounderTradeOff:
        'Excludes option pools and unexercised convertible securities from the weighted-average denominator, amplifying downward conversion adjustments relative to broad-based formulas.',
      marketStandardAlternative: 'Broad-based weighted average anti-dilution.',
    });
  } else if (inputs.antiDilution === 'none') {
    score -= 8;
    flags.push({
      id: 'flag_no_antidilution',
      clause: 'Anti-Dilution — None',
      severity: 'medium',
      affectedParty: 'investors',
      title: 'No Down-Round Anti-Dilution Protection (Investor Risk)',
      gpFounderTradeOff:
        'Leaves institutional LPs/GPs exposed to unmitigated dilution if the company raises a subsequent down round or flat bridge at a lower share price.',
      marketStandardAlternative: 'Standard broad-based weighted average anti-dilution.',
    });
  }

  // 4. Option Pool Shuffle > 15% (Pre-Money)
  if (inputs.optionPoolTiming === 'pre_money' && inputs.targetUnallocatedEsopPct > 15) {
    score -= 18;
    flags.push({
      id: 'flag_pre_money_esop_gt_15',
      clause: `Option Pool Shuffle — ${inputs.targetUnallocatedEsopPct}% Pre-Money ESOP`,
      severity: 'high',
      affectedParty: 'founders',
      title: `Oversized Pre-Money Option Pool (${inputs.targetUnallocatedEsopPct}% > 15% Market Norm)`,
      gpFounderTradeOff: `A ${inputs.targetUnallocatedEsopPct}% pre-money ESOP carve-out shifts ${shuffle.founderDilutionDeltaPct.toFixed(2)} pp of extra dilution onto founders and lowers effective founder pre-money valuation from ${shuffle.nominalPreMoneyValuation} to ${shuffle.effectiveFounderPreMoneyValuation}. Oversized unused pools act as a hidden valuation discount.`,
      marketStandardAlternative:
        'Size unallocated ESOP strictly to a documented 12–18 month hiring budget (typically 10%–12%) or split pool top-up post-money.',
    });
  } else if (inputs.optionPoolTiming === 'pre_money' && shuffle.founderDilutionDeltaPct >= 1.5) {
    score -= 4;
    flags.push({
      id: 'flag_pre_money_esop_shuffle_info',
      clause: `Option Pool Shuffle — ${inputs.targetUnallocatedEsopPct}% Pre-Money ESOP`,
      severity: 'info',
      affectedParty: 'founders',
      title: `Pre-Money Option Pool Shuffle Shifts ${shuffle.founderDilutionDeltaPct.toFixed(2)} pp to Founders`,
      gpFounderTradeOff:
        'Standard market practice in many Seed/Series A term sheets, but founders should evaluate headline pre-money net of the unallocated ESOP carve-out.',
      marketStandardAlternative: 'Verify 12–18 month hiring plan matches the requested pool size.',
    });
  }

  // 5. Cumulative Dividends
  if ((inputs.cumulativeDividendPct ?? 0) > 0) {
    score -= 16;
    flags.push({
      id: 'flag_cumulative_dividends',
      clause: `Dividends — ${inputs.cumulativeDividendPct}% Cumulative`,
      severity: 'high',
      affectedParty: 'founders',
      title: `Cumulative Dividends (${inputs.cumulativeDividendPct}% Annual Accrual)`,
      gpFounderTradeOff: `Accrues ${inputs.cumulativeDividendPct}% per year on top of the liquidation preference regardless of board declaration, silently growing the preference overhang over a 5–8 year hold period.`,
      marketStandardAlternative:
        inputs.jurisdiction === 'india_pvt_ltd'
          ? '0.001%–0.01% non-cumulative coupon on CCPS (standard Companies Act 2013 compliance).'
          : 'Non-cumulative dividends payable only if and when declared by the Board.',
    });
  }

  // 6. Governance red flags if provided
  if (inputs.boardControlInvestorMajority) {
    score -= 10;
    flags.push({
      id: 'flag_investor_board_majority',
      clause: 'Board Governance — Investor Majority at Early Stage',
      severity: 'medium',
      affectedParty: 'founders',
      title: 'Investor-Controlled Board Majority',
      gpFounderTradeOff:
        'Investor majority control prior to Series B can create premature governance friction and deter founder autonomy; balanced 2-1 or 2-2-1 (with mutually agreed independent) boards are standard.',
      marketStandardAlternative: 'Founder-majority or balanced Founder/Investor/Independent board.',
    });
  }

  if (inputs.redemptionRightsYears && inputs.redemptionRightsYears > 0 && inputs.redemptionRightsYears < 5) {
    score -= 12;
    flags.push({
      id: 'flag_short_redemption',
      clause: `Redemption Rights — ${inputs.redemptionRightsYears} Years`,
      severity: 'high',
      affectedParty: 'founders',
      title: `Aggressive Redemption Horizon (${inputs.redemptionRightsYears} Years)`,
      gpFounderTradeOff:
        'Short-dated mandatory redemption rights can force liquidity pressure before venture compounding matures.',
      marketStandardAlternative: 'No mandatory redemption (US Seed/A) or standard 5–7 year exit clauses (India SHA).',
    });
  }

  // 7. Cap Table Health / Founder Ownership Crunch & SAFE Overhang
  const founderPct = cap.founderOwnershipFrac * 100;
  const safePct = cap.safeOwnershipFrac * 100;
  if (founderPct < 50) {
    score -= 12;
    flags.push({
      id: 'flag_founder_ownership_crunch',
      clause: `Cap Table Health — Founder Ownership ${r2(founderPct)}%`,
      severity: 'high',
      affectedParty: 'both',
      title: `Post-Round Founder Ownership Drops Below 50% (${r2(founderPct)}%)`,
      gpFounderTradeOff:
        'Heavy early dilution creates "broken cap table" risk for downstream Series A/B institutional leads who require founders to retain meaningful long-term economic upside.',
      marketStandardAlternative: 'Re-evaluate round size, SAFE cap overhang, or option pool sizing.',
    });
  }
  if (safePct > 25) {
    score -= 8;
    flags.push({
      id: 'flag_safe_overhang',
      clause: `Convertible Overhang — ${r2(safePct)}% Post-Money from SAFEs/Notes`,
      severity: 'medium',
      affectedParty: 'both',
      title: `Heavy Pre-Round SAFE/Note Conversion Overhang (${r2(safePct)}%)`,
      gpFounderTradeOff:
        'Multiple stacked post-money SAFEs compound founder dilution prior to the priced round and can trigger unexpected shadow-preferred liquidation preference stacks.',
      marketStandardAlternative: 'Consolidate convertible instruments early and model cumulative post-money SAFE caps.',
    });
  }

  // Jurisdiction-specific institutional structuring notes
  const jurisdictionNotes: string[] = [];
  if (inputs.jurisdiction === 'india_pvt_ltd') {
    jurisdictionNotes.push(
      'India Private Limited (Companies Act 2013 & FEMA): Institutional VC rounds are structured via Compulsorily Convertible Preference Shares (CCPS) with a nominal non-cumulative dividend (typically 0.001%–0.01%) and mandatory conversion within 20 years.'
    );
    jurisdictionNotes.push(
      'FEMA / RBI Pricing Guidelines: Issue price and conversion ratio for non-resident investors must satisfy independent FMV floor valuation (Merchant Banker / CA valuation report); anti-dilution adjustments cannot push conversion below FEMA floor.'
    );
    if (inputs.instrumentType !== 'ccps') {
      jurisdictionNotes.push(
        `Selected instrument "${inputs.instrumentType}" under India Pvt Ltd — verify iSAFE / CCD compliance (convertible notes in India require DPIIT startup recognition and minimum ₹25 Lakh single-tranche investment for foreign investors).`
      );
    }
  } else {
    jurisdictionNotes.push(
      'Delaware C-Corp (NVCA / YC Standard): Seed rounds commonly use YC Post-Money SAFEs or Priced Preferred Equity (Series Seed / NVCA Series A) with 1x non-participating liquidation preference and broad-based weighted average anti-dilution.'
    );
    jurisdictionNotes.push(
      'QSBS (IRC Section 1202) & 409A: Maintain clean Delaware C-Corp structure and independent 409A common stock valuation before issuing ESOP grants from the expanded option pool.'
    );
  }

  score = Math.max(0, Math.min(100, Math.round(score)));
  const criticalCount = flags.filter((f) => f.severity === 'critical').length;
  const highCount = flags.filter((f) => f.severity === 'high').length;
  const onlyInvestorRisks =
    flags.length > 0 && flags.every((f) => f.affectedParty === 'investors' || f.severity === 'info');

  let overallVerdict: TermSheetAuditResult['overallVerdict'] = 'market_standard';
  if (criticalCount > 0 || score < 60) {
    overallVerdict = 'founder_hostile_non_standard';
  } else if (onlyInvestorRisks) {
    overallVerdict = 'investor_risk_gaps';
  } else if (highCount > 0 || score < 85) {
    overallVerdict = 'negotiate_key_terms';
  }

  return {
    marketStandardnessScore: score,
    overallVerdict,
    redFlagCount: flags.filter((f) => f.severity !== 'info').length,
    criticalCount,
    highCount,
    flags,
    jurisdictionNotes,
  };
}

/**
 * Deterministic Term Sheet, SAFE/CCPS Conversion, Option Pool Shuffle,
 * Liquidation Preference Waterfall, Anti-Dilution & Market-Standardness Engine.
 */
export function evaluateTermSheet(inputs: TermSheetInputs): TermSheetEvaluationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const companyName = (inputs.companyName || '').trim() || 'Target Company';
  const scenarioName =
    (inputs.scenarioName || '').trim() ||
    `${companyName} — ${inputs.jurisdiction === 'india_pvt_ltd' ? 'India CCPS' : 'Delaware'} Scenario`;
  const currency: TermSheetCurrency = (['USD', 'INR', 'EUR', 'GBP'] as const).includes(
    inputs.currency
  )
    ? inputs.currency
    : 'USD';
  const unitLabel = inputs.unitLabel?.trim() || defaultTermSheetUnitLabel(currency);
  const exitHorizonYears = isFinitePositive(inputs.exitHorizonYears) ? inputs.exitHorizonYears : 5;
  const liquidationSeniority: LiquidationSeniority =
    inputs.liquidationPreference === '2x_senior_non_participating'
      ? 'senior_stacked'
      : inputs.liquidationSeniority ?? 'pari_passu';
  const participationCapMultiple =
    inputs.liquidationPreference === '1x_participating_capped'
      ? isFinitePositive(inputs.participationCapMultiple)
        ? inputs.participationCapMultiple
        : 3.0
      : null;

  if (!isFinitePositive(inputs.preMoneyValuation)) {
    errors.push('preMoneyValuation must be a positive number.');
  }
  if (!isFinitePositive(inputs.newMoneyInvestment)) {
    errors.push('newMoneyInvestment must be a positive number.');
  }
  if (
    inputs.leadVcCheck !== undefined &&
    (!isFiniteNonNegative(inputs.leadVcCheck) || inputs.leadVcCheck > (inputs.newMoneyInvestment || 0) + 1e-9)
  ) {
    errors.push('leadVcCheck must be between 0 and newMoneyInvestment.');
  }
  if (
    !isFiniteNonNegative(inputs.targetUnallocatedEsopPct) ||
    inputs.targetUnallocatedEsopPct > 45
  ) {
    errors.push('targetUnallocatedEsopPct must be between 0 and 45.');
  }
  if (!isFiniteNonNegative(inputs.targetExitValuation)) {
    errors.push('targetExitValuation must be a non-negative number.');
  }

  const safes = Array.isArray(inputs.safes) ? inputs.safes : [];
  let postMoneySafeCapOwnershipSum = 0;
  for (let i = 0; i < safes.length; i++) {
    const s = safes[i];
    if (!isFiniteNonNegative(s.principal)) {
      errors.push(`safes[${i}].principal must be non-negative.`);
    }
    if (s.valuationCap !== null && s.valuationCap !== undefined && !isFinitePositive(s.valuationCap)) {
      errors.push(`safes[${i}].valuationCap must be positive or null.`);
    }
    if (!isFiniteNonNegative(s.discountPct) || s.discountPct > 60) {
      errors.push(`safes[${i}].discountPct must be between 0 and 60.`);
    }
    if (s.postMoney && s.valuationCap && s.valuationCap > 0) {
      postMoneySafeCapOwnershipSum += s.principal / s.valuationCap;
    }
  }
  if (postMoneySafeCapOwnershipSum >= 0.9) {
    errors.push(
      `Post-money SAFE principal/cap slices sum to ${r2(postMoneySafeCapOwnershipSum * 100)}% (>= 90%), leaving non-viable founder capitalization.`
    );
  }
  if (
    inputs.liquidationPreference === '1x_participating_capped' &&
    participationCapMultiple !== null &&
    participationCapMultiple < 1
  ) {
    errors.push('participationCapMultiple must be >= 1.0.');
  }

  if (inputs.jurisdiction === 'india_pvt_ltd' && currency !== 'INR') {
    warnings.push(
      `Modeling India Private Limited entity in ${currency} (${unitLabel}); ensure FEMA valuation report matches statutory INR reporting without unverified FX assumptions.`
    );
  }

  // Fallback safe numeric defaults if invalid so return type stays structurally complete
  const safeInputs: TermSheetInputs = {
    ...inputs,
    companyName,
    currency,
    preMoneyValuation: isFinitePositive(inputs.preMoneyValuation) ? inputs.preMoneyValuation : 10,
    newMoneyInvestment: isFinitePositive(inputs.newMoneyInvestment) ? inputs.newMoneyInvestment : 2,
    targetUnallocatedEsopPct:
      isFiniteNonNegative(inputs.targetUnallocatedEsopPct) && inputs.targetUnallocatedEsopPct <= 45
        ? inputs.targetUnallocatedEsopPct
        : 10,
    targetExitValuation: isFiniteNonNegative(inputs.targetExitValuation)
      ? inputs.targetExitValuation
      : 100,
    safes: errors.length > 0 ? [] : safes,
  };

  // Solve active cap table, plus both pre-money and post-money ESOP pool comparisons
  const preMoneyPoolCap = solveRoundCapTable(safeInputs, 'pre_money');
  const postMoneyPoolCap = solveRoundCapTable(safeInputs, 'post_money');
  const activeCap =
    safeInputs.optionPoolTiming === 'pre_money' ? preMoneyPoolCap : postMoneyPoolCap;

  // Compute baseline without SAFEs to measure exact founder dilution caused by SAFEs
  const noSafeCap = solveRoundCapTable(safeInputs, safeInputs.optionPoolTiming, []);
  const totalSafeShares = activeCap.safeTotalShares;
  const totalSafeFounderDilutionPct = Math.max(
    0,
    (noSafeCap.founderOwnershipFrac - activeCap.founderOwnershipFrac) * 100
  );

  const safeConversions: SafeConversionBreakdown[] = activeCap.safes.map((s) => {
    const postMoneyOwnershipPct = r2((s.shares / activeCap.totalShares) * 100);
    const effectiveDiscountToRoundPct =
      activeCap.roundSharePrice > 0
        ? r2(Math.max(0, (1 - s.effectivePrice / activeCap.roundSharePrice) * 100))
        : 0;
    const shareOfSafes = totalSafeShares > 0 ? s.shares / totalSafeShares : 0;
    return {
      id: s.id,
      label: s.label,
      postMoney: s.postMoney,
      principal: r4(s.principal),
      accruedPrincipal: r4(s.accruedPrincipal),
      valuationCap: s.valuationCap !== null ? r4(s.valuationCap) : null,
      discountPct: r2(s.discountPct),
      capPrice: s.capPrice !== null ? r6(s.capPrice) : null,
      discountPrice: r6(s.discountPrice),
      roundSharePrice: r6(activeCap.roundSharePrice),
      effectiveConversionPrice: r6(s.effectivePrice),
      conversionDriver: s.driver,
      sharesIssued: Math.round(s.shares),
      postMoneyOwnershipPct,
      effectiveDiscountToRoundPct,
      founderDilutionCausedPct: r2(totalSafeFounderDilutionPct * shareOfSafes),
    };
  });

  // Cap Table Ownership Summary (sums strictly to 100.00%)
  const rawPcts = [
    activeCap.leadVcOwnershipFrac * 100,
    activeCap.combinedCoInvestorOwnershipFrac * 100,
    activeCap.founderOwnershipFrac * 100,
    activeCap.esopOwnershipFrac * 100,
  ];
  const roundedPcts = rawPcts.map((p) => r2(p));
  const pctDust = r2(100 - r2(roundedPcts.reduce((a, b) => a + b, 0)));
  if (Math.abs(pctDust) > 0) {
    let maxIdx = 0;
    for (let i = 1; i < roundedPcts.length; i++) {
      if (roundedPcts[i] > roundedPcts[maxIdx]) maxIdx = i;
    }
    roundedPcts[maxIdx] = r2(roundedPcts[maxIdx] + pctDust);
  }

  const capTable: StakeholderOwnershipRow[] = [
    {
      bucket: 'lead_vc',
      label: 'Lead VC',
      shares: Math.round(activeCap.leadVcShares),
      investedCapital: r4(activeCap.leadVcCheck),
      postMoneyOwnershipPct: roundedPcts[0],
    },
    {
      bucket: 'converted_safes_and_co_investors',
      label: 'Converted SAFE / Co-Investors',
      shares: Math.round(activeCap.safeTotalShares + activeCap.pricedCoInvestorShares),
      investedCapital: r4(activeCap.totalSafeAccruedPrincipal + activeCap.pricedCoInvestorCheck),
      postMoneyOwnershipPct: roundedPcts[1],
    },
    {
      bucket: 'founders',
      label: 'Founders',
      shares: Math.round(activeCap.founderShares),
      investedCapital: 0,
      postMoneyOwnershipPct: roundedPcts[2],
    },
    {
      bucket: 'esop_pool',
      label: 'ESOP Pool',
      shares: Math.round(activeCap.totalEsopShares),
      investedCapital: 0,
      postMoneyOwnershipPct: roundedPcts[3],
    },
  ];
  const ownershipSumPct = r2(capTable.reduce((s, r) => s + r.postMoneyOwnershipPct, 0));

  // Option Pool Shuffle Analysis
  const preMoneyFounderPct = r2(preMoneyPoolCap.founderOwnershipFrac * 100);
  const postMoneyFounderPct = r2(postMoneyPoolCap.founderOwnershipFrac * 100);
  const founderDilutionDeltaPct = r2(postMoneyFounderPct - preMoneyFounderPct);
  const preMoneyLeadPct = r2(preMoneyPoolCap.leadVcOwnershipFrac * 100);
  const postMoneyLeadPct = r2(postMoneyPoolCap.leadVcOwnershipFrac * 100);
  const esopExpansionValueCarvedFromPreMoney = r4(
    (preMoneyPoolCap.esopAddedShares * preMoneyPoolCap.roundSharePrice) /
      preMoneyPoolCap.unitMultiplier
  );
  const effectiveFounderPreMoneyValuation = r4(
    Math.max(0, safeInputs.preMoneyValuation - esopExpansionValueCarvedFromPreMoney)
  );

  const optionPoolShuffle: OptionPoolShuffleAnalysis = {
    selectedTiming: safeInputs.optionPoolTiming,
    targetUnallocatedEsopPct: r2(safeInputs.targetUnallocatedEsopPct),
    preMoneyPoolFounderOwnershipPct: preMoneyFounderPct,
    postMoneyPoolFounderOwnershipPct: postMoneyFounderPct,
    founderDilutionDeltaPct,
    preMoneyPoolLeadVcOwnershipPct: preMoneyLeadPct,
    postMoneyPoolLeadVcOwnershipPct: postMoneyLeadPct,
    leadVcOwnershipBenefitFromPreMoneyShufflePct: r2(preMoneyLeadPct - postMoneyLeadPct),
    nominalPreMoneyValuation: r4(safeInputs.preMoneyValuation),
    effectiveFounderPreMoneyValuation,
    esopExpansionValueCarvedFromPreMoney,
    explanation:
      founderDilutionDeltaPct > 0
        ? `A ${r2(safeInputs.targetUnallocatedEsopPct)}% pre-money ESOP shuffle shifts ${founderDilutionDeltaPct.toFixed(2)} percentage points of dilution onto founders (${preMoneyFounderPct.toFixed(2)}% vs ${postMoneyFounderPct.toFixed(2)}% under post-money pool sizing), reducing effective founder pre-money valuation from ${safeInputs.preMoneyValuation} to ${effectiveFounderPreMoneyValuation} ${currency} ${unitLabel}.`
        : 'No incremental unallocated ESOP expansion required; pre-money and post-money pool timings produce identical founder ownership.',
  };

  // Liquidation Preference Waterfalls: Target Exit + 8-point Exit Curve (0.5x..25x Post-Money)
  const targetExitWaterfall = buildWaterfallPoint(
    `Target Exit (${r2(safeInputs.targetExitValuation / activeCap.postMoneyValuation)}x Post-Money)`,
    safeInputs.targetExitValuation,
    activeCap.postMoneyValuation,
    activeCap,
    safeInputs.liquidationPreference,
    participationCapMultiple,
    liquidationSeniority,
    exitHorizonYears
  );

  const exitCurve: ExitWaterfallPoint[] = EXIT_CURVE_MULTIPLES.map((mult) =>
    buildWaterfallPoint(
      `${mult}x Post-Money`,
      mult * activeCap.postMoneyValuation,
      activeCap.postMoneyValuation,
      activeCap,
      safeInputs.liquidationPreference,
      participationCapMultiple,
      liquidationSeniority,
      exitHorizonYears
    )
  );

  // Down-Round Anti-Dilution Simulator
  const antiDilutionSimulation = simulateAntiDilution(
    activeCap,
    safeInputs.antiDilution,
    safeInputs.downRoundScenario
  );

  // Market-Standardness & Red-Flag Auditor
  const marketAudit = auditTermSheetClauses(safeInputs, activeCap, optionPoolShuffle);

  return {
    epistemicClass: 'hypothetical_scenario',
    aiAutonomousApprovalPermitted: false,
    scenarioLabel: 'Deterministic Term Sheet & Waterfall Simulation (Not Legal Advice)',
    legalDisclaimer: TERM_SHEET_LEGAL_DISCLAIMER,
    scenarioName,
    companyName,
    jurisdiction: safeInputs.jurisdiction,
    instrumentType: safeInputs.instrumentType,
    currency,
    unitLabel,
    validation: {
      valid: errors.length === 0,
      errors,
      warnings,
    },
    roundSummary: {
      preMoneyValuation: r4(activeCap.preMoneyValuation),
      newMoneyInvestment: r4(activeCap.newMoneyInvestment),
      leadVcCheck: r4(activeCap.leadVcCheck),
      pricedCoInvestorCheck: r4(activeCap.pricedCoInvestorCheck),
      totalSafePrincipal: r4(activeCap.totalSafePrincipal),
      totalSafeAccruedPrincipal: r4(activeCap.totalSafeAccruedPrincipal),
      totalCapitalInvestedAllSources: r4(
        activeCap.newMoneyInvestment + activeCap.totalSafeAccruedPrincipal
      ),
      postMoneyValuation: r4(activeCap.postMoneyValuation),
      pricedRoundSharePrice: r6(activeCap.roundSharePrice),
      totalPostMoneyShares: Math.round(activeCap.totalShares),
      newMoneySharesIssued: Math.round(activeCap.leadVcShares + activeCap.pricedCoInvestorShares),
      safeSharesIssued: Math.round(activeCap.safeTotalShares),
      esopAddedShares: Math.round(activeCap.esopAddedShares),
      unallocatedEsopPostPct: r2(activeCap.unallocatedEsopPct),
      totalEsopPostPct: r2(activeCap.esopOwnershipFrac * 100),
      ownershipSumPct,
    },
    safeConversions,
    capTable,
    optionPoolShuffle,
    waterfallConfig: {
      liquidationPreference: safeInputs.liquidationPreference,
      participationCapMultiple,
      liquidationSeniority,
      exitHorizonYears,
    },
    targetExitWaterfall,
    exitCurve,
    antiDilutionSimulation,
    marketAudit,
  };
}
