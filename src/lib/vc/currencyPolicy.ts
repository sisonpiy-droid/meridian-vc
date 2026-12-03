// MeridianVC — Project Ascension V4
// Native Currency, Unit, Period & Explicit FX Reconciliation Policy Engine
//
// ZERO hardcoded default FX rates (no 84.0 / 83.5 / 83.3 / 83.33 silent conversions).
// 100% client-safe (zero node:* imports) so both Next.js Client Components and Server APIs can import it.
//
// Invariants:
//   1. Native currencies (INR, USD, EUR, GBP, SGD, AED, JPY) and native units (crores, lakhs, millions, thousands)
//      are ALWAYS preserved intact.
//   2. Same-currency unit scaling (e.g. INR Lakhs -> INR Crores, USD Thousands -> USD Millions) is exact math
//      and requires no FX rate.
//   3. Cross-currency conversion or comparison STRICTLY requires either:
//        - a dated sourced FX rate (`basis: 'dated_sourced_fx'`), OR
//        - an explicit user-approved conversion assumption (`basis: 'user_approved_assumption'`).
//      Otherwise returns status `'fx_reconciliation_required'` without silently dividing by a hardcoded constant.

export type SupportedCurrency = 'INR' | 'USD' | 'EUR' | 'GBP' | 'SGD' | 'AED' | 'JPY';

export type MonetaryUnit =
  | 'raw'
  | 'thousands'
  | 'lakhs'
  | 'millions'
  | 'crores'
  | 'billions';

export type PeriodBasis =
  | 'monthly'
  | 'quarterly'
  | 'annual'
  | 'ltm'
  | 'run_rate'
  | 'point_in_time'
  | 'unspecified';

export type FxRateBasis = 'dated_sourced_fx' | 'user_approved_assumption';

export interface ExplicitFxRate {
  /** Base currency (1 unit of baseCurrency = `rate` units of quoteCurrency) */
  baseCurrency: SupportedCurrency;
  /** Quote currency */
  quoteCurrency: SupportedCurrency;
  /** Strictly positive conversion rate: 1 baseCurrency = rate quoteCurrency */
  rate: number;
  /** Provenance basis: dated external FX source OR explicit user-approved assumption */
  basis: FxRateBasis;
  /** ISO date string (YYYY-MM-DD) for when this rate applies */
  asOfDate: string;
  /** Citation or rationale (e.g. "RBI FBIL Reference Rate 2026-11-30" or "IC Partner Assumption") */
  source: string;
  /** Required when basis === 'user_approved_assumption' (or optional reviewer for sourced FX) */
  approvedBy?: string;
}

export interface FxPolicy {
  rates: ExplicitFxRate[];
}

export interface NativeMonetaryAmount {
  rawValue: number;
  rawUnitLabel: string;
  unit: MonetaryUnit;
  currency: SupportedCurrency;
  /** Exact amount in single base units of the native currency (e.g. rupees, dollars) */
  baseAmount: number;
  /** Exact amount in millions of the native currency (no FX applied) */
  nativeMillions: number;
  /** Populated ONLY when currency === 'INR' (1 Crore = 10,000,000 INR) */
  nativeCrores: number | null;
  /** Populated ONLY when currency === 'INR' (1 Lakh = 100,000 INR) */
  nativeLakhs: number | null;
  /** Human-readable native formatting preserving original currency and scale */
  formattedNative: string;
}

export type CurrencyConversionStatus =
  | 'same_currency'
  | 'converted_with_explicit_fx'
  | 'fx_reconciliation_required';

export interface CurrencyConversionResult {
  status: CurrencyConversionStatus;
  sourceCurrency: SupportedCurrency;
  targetCurrency: SupportedCurrency;
  originalAmount: NativeMonetaryAmount;
  convertedBaseAmount: number | null;
  convertedMillions: number | null;
  convertedCrores: number | null;
  fxRateApplied: {
    baseCurrency: SupportedCurrency;
    quoteCurrency: SupportedCurrency;
    effectiveMultiplier: number;
    basis: FxRateBasis;
    asOfDate: string;
    source: string;
    approvedBy?: string;
  } | null;
  missingPair?: string;
  note: string;
}

export type CrossCurrencyComparisonStatus =
  | 'compared_same_currency'
  | 'compared_with_explicit_fx'
  | 'fx_reconciliation_required';

export interface MonetaryComparisonResult {
  status: CrossCurrencyComparisonStatus;
  comparableCurrency: SupportedCurrency | null;
  comparableUnit: 'INR_CR' | 'USD_M' | 'NATIVE_M' | null;
  valueA: number | null;
  valueB: number | null;
  absDelta: number | null;
  pctDelta: number | null;
  unitReconciled: boolean;
  currencyReconciled: boolean;
  fxRateApplied: CurrencyConversionResult['fxRateApplied'];
  missingPair?: string;
  note: string;
}

export interface PeriodReconciliationResult {
  compatible: boolean;
  reconciledBasis: 'annualized_comparable' | 'same_period_basis' | 'period_mismatch_requires_bridge';
  adjustedValueA: number;
  adjustedValueB: number;
  multiplierAppliedToA: number;
  multiplierAppliedToB: number;
  periodMismatchDetected: boolean;
  note: string;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function r4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

const CURRENCY_SYMBOLS: Record<SupportedCurrency, string> = {
  INR: '₹',
  USD: '$',
  EUR: '€',
  GBP: '£',
  SGD: 'S$',
  AED: 'AED ',
  JPY: '¥',
};

export function currencySymbol(currency: SupportedCurrency): string {
  return CURRENCY_SYMBOLS[currency] ?? `${currency} `;
}

export function detectCurrencyFromText(
  text: string,
  hint?: SupportedCurrency
): SupportedCurrency {
  if (hint) return hint;
  if (/₹|\bINR\b|\bRs\.?\b|\bcrore\b|\bcrores\b|\bCr\b|\blakh\b|\blakhs\b|\blac\b|\blacs\b/i.test(text)) {
    return 'INR';
  }
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/\bSGD\b|S\$/i.test(text)) return 'SGD';
  if (/\bAED\b/i.test(text)) return 'AED';
  if (/¥|\bJPY\b/i.test(text)) return 'JPY';
  return 'USD';
}

export function parseMonetaryUnit(unitRaw?: string | null, rawNum?: number): MonetaryUnit {
  const u = (unitRaw || '').trim().toLowerCase();
  if (u === 'b' || u === 'bn' || u === 'billion' || u === 'billions') return 'billions';
  if (u === 'cr' || u === 'crore' || u === 'crores') return 'crores';
  if (u === 'm' || u === 'mn' || u === 'mm' || u === 'million' || u === 'millions') return 'millions';
  if (u === 'l' || u === 'lac' || u === 'lacs' || u === 'lakh' || u === 'lakhs') return 'lakhs';
  if (u === 'k' || u === 'thousand' || u === 'thousands') return 'thousands';
  if (u === 'raw' || u === 'unit' || u === 'units') return 'raw';
  // If no explicit unit suffix and magnitude >= 100,000, treat as raw currency units (e.g. 3,400,000)
  if (typeof rawNum === 'number' && Math.abs(rawNum) >= 100_000) return 'raw';
  return 'raw';
}

export function unitToBaseMultiplier(unit: MonetaryUnit): number {
  switch (unit) {
    case 'billions':
      return 1_000_000_000;
    case 'crores':
      return 10_000_000;
    case 'millions':
      return 1_000_000;
    case 'lakhs':
      return 100_000;
    case 'thousands':
      return 1_000;
    case 'raw':
    default:
      return 1;
  }
}

export function formatNativeMoney(
  baseAmount: number,
  currency: SupportedCurrency,
  preferredUnit?: MonetaryUnit
): string {
  if (!Number.isFinite(baseAmount)) return `${currencySymbol(currency)}0`;
  const sign = baseAmount < 0 ? '-' : '';
  const abs = Math.abs(baseAmount);
  const sym = currencySymbol(currency);

  if (currency === 'INR') {
    if (preferredUnit === 'crores' || (!preferredUnit && abs >= 10_000_000)) {
      return `${sign}${sym}${r2(abs / 10_000_000)} Cr`;
    }
    if (preferredUnit === 'lakhs' || (!preferredUnit && abs >= 100_000)) {
      return `${sign}${sym}${r2(abs / 100_000)} L`;
    }
    if (preferredUnit === 'thousands' || (!preferredUnit && abs >= 1_000)) {
      return `${sign}${sym}${r2(abs / 1_000)}K`;
    }
    return `${sign}${sym}${Math.round(abs).toLocaleString('en-IN')}`;
  }

  if (preferredUnit === 'billions' || (!preferredUnit && abs >= 1_000_000_000)) {
    return `${sign}${sym}${r2(abs / 1_000_000_000)}B`;
  }
  if (preferredUnit === 'millions' || (!preferredUnit && abs >= 1_000_000)) {
    return `${sign}${sym}${r2(abs / 1_000_000)}M`;
  }
  if (preferredUnit === 'thousands' || (!preferredUnit && abs >= 1_000)) {
    return `${sign}${sym}${r2(abs / 1_000)}K`;
  }
  return `${sign}${sym}${Math.round(abs).toLocaleString('en-US')}`;
}

/**
 * Constructs a native monetary amount preserving exact original currency and unit scale.
 * Applies ONLY same-currency unit scaling — NEVER applies any FX rate.
 */
export function buildNativeMonetaryAmount(params: {
  rawValue: number;
  unitRaw?: string | null;
  currency: SupportedCurrency;
  defaultUnitWhenUnspecified?: MonetaryUnit;
}): NativeMonetaryAmount {
  const explicitUnitStr = (params.unitRaw || '').trim();
  const unit: MonetaryUnit = explicitUnitStr
    ? parseMonetaryUnit(explicitUnitStr, params.rawValue)
    : Math.abs(params.rawValue) >= 100_000
      ? 'raw'
      : params.defaultUnitWhenUnspecified ?? (params.currency === 'INR' ? 'crores' : 'millions');

  const mult = unitToBaseMultiplier(unit);
  const baseAmount = r4(params.rawValue * mult);
  const nativeMillions = r4(baseAmount / 1_000_000);
  const nativeCrores = params.currency === 'INR' ? r4(baseAmount / 10_000_000) : null;
  const nativeLakhs = params.currency === 'INR' ? r4(baseAmount / 100_000) : null;

  return {
    rawValue: params.rawValue,
    rawUnitLabel: explicitUnitStr || unit,
    unit,
    currency: params.currency,
    baseAmount,
    nativeMillions,
    nativeCrores,
    nativeLakhs,
    formattedNative: formatNativeMoney(baseAmount, params.currency, unit === 'raw' ? undefined : unit),
  };
}

/**
 * Validates and builds an ExplicitFxRate. Rejects invalid/zero rates or missing provenance/date.
 */
export function createExplicitFxRate(input: ExplicitFxRate): ExplicitFxRate {
  if (!Number.isFinite(input.rate) || input.rate <= 0) {
    throw new Error('FX rate must be a strictly positive finite number.');
  }
  if (input.baseCurrency === input.quoteCurrency) {
    throw new Error('FX baseCurrency and quoteCurrency must differ.');
  }
  if (!input.asOfDate || !input.asOfDate.trim()) {
    throw new Error('FX rate requires a valid asOfDate (e.g. YYYY-MM-DD).');
  }
  if (!input.source || !input.source.trim()) {
    throw new Error('FX rate requires an explicit source citation or assumption rationale.');
  }
  if (input.basis === 'user_approved_assumption' && (!input.approvedBy || !input.approvedBy.trim())) {
    throw new Error('User-approved FX conversion assumptions require approvedBy identity.');
  }
  return {
    baseCurrency: input.baseCurrency,
    quoteCurrency: input.quoteCurrency,
    rate: input.rate,
    basis: input.basis,
    asOfDate: input.asOfDate.trim(),
    source: input.source.trim(),
    approvedBy: input.approvedBy?.trim() || undefined,
  };
}

export function createFxPolicy(rates: ExplicitFxRate[]): FxPolicy {
  return {
    rates: rates.map((r) => createExplicitFxRate(r)),
  };
}

function isValidExplicitRate(r: ExplicitFxRate): boolean {
  if (!r || !Number.isFinite(r.rate) || r.rate <= 0) return false;
  if (!r.asOfDate?.trim() || !r.source?.trim()) return false;
  if (r.basis !== 'dated_sourced_fx' && r.basis !== 'user_approved_assumption') return false;
  if (r.basis === 'user_approved_assumption' && !r.approvedBy?.trim()) return false;
  return true;
}

/**
 * Resolves an explicit multiplier converting 1 `fromCurrency` into `toCurrency` units.
 * Returns null if no valid dated sourced FX rate or user-approved assumption exists.
 * NEVER falls back to hardcoded constants!
 */
export function resolveExplicitFxMultiplier(
  fromCurrency: SupportedCurrency,
  toCurrency: SupportedCurrency,
  policy?: FxPolicy | null
): {
  multiplier: number;
  rateRecord: ExplicitFxRate;
} | null {
  if (fromCurrency === toCurrency) return null;
  const rates = policy?.rates ?? [];
  for (const r of rates) {
    if (!isValidExplicitRate(r)) continue;
    if (r.baseCurrency === fromCurrency && r.quoteCurrency === toCurrency) {
      return { multiplier: r.rate, rateRecord: r };
    }
    if (r.baseCurrency === toCurrency && r.quoteCurrency === fromCurrency) {
      return { multiplier: 1 / r.rate, rateRecord: r };
    }
  }
  return null;
}

/**
 * Converts a native monetary amount to a target currency ONLY when same-currency
 * OR when a valid explicit FX rate is supplied in `policy`.
 * Otherwise returns `status: 'fx_reconciliation_required'` with null converted values.
 */
export function convertCurrencyWithPolicy(
  amount: NativeMonetaryAmount,
  targetCurrency: SupportedCurrency,
  policy?: FxPolicy | null
): CurrencyConversionResult {
  if (amount.currency === targetCurrency) {
    return {
      status: 'same_currency',
      sourceCurrency: amount.currency,
      targetCurrency,
      originalAmount: amount,
      convertedBaseAmount: amount.baseAmount,
      convertedMillions: amount.nativeMillions,
      convertedCrores: targetCurrency === 'INR' ? amount.nativeCrores : null,
      fxRateApplied: null,
      note: `Native ${amount.currency} amount preserved without FX conversion (${amount.formattedNative}).`,
    };
  }

  const found = resolveExplicitFxMultiplier(amount.currency, targetCurrency, policy);
  if (!found) {
    return {
      status: 'fx_reconciliation_required',
      sourceCurrency: amount.currency,
      targetCurrency,
      originalAmount: amount,
      convertedBaseAmount: null,
      convertedMillions: null,
      convertedCrores: null,
      fxRateApplied: null,
      missingPair: `${amount.currency}/${targetCurrency}`,
      note: `FX reconciliation required: cannot convert ${amount.formattedNative} (${amount.currency}) to ${targetCurrency} without a dated sourced FX rate or explicit user-approved conversion assumption.`,
    };
  }

  const convertedBaseAmount = r4(amount.baseAmount * found.multiplier);
  const convertedMillions = r4(convertedBaseAmount / 1_000_000);
  const convertedCrores = targetCurrency === 'INR' ? r4(convertedBaseAmount / 10_000_000) : null;

  return {
    status: 'converted_with_explicit_fx',
    sourceCurrency: amount.currency,
    targetCurrency,
    originalAmount: amount,
    convertedBaseAmount,
    convertedMillions,
    convertedCrores,
    fxRateApplied: {
      baseCurrency: found.rateRecord.baseCurrency,
      quoteCurrency: found.rateRecord.quoteCurrency,
      effectiveMultiplier: r4(found.multiplier),
      basis: found.rateRecord.basis,
      asOfDate: found.rateRecord.asOfDate,
      source: found.rateRecord.source,
      approvedBy: found.rateRecord.approvedBy,
    },
    note: `Converted ${amount.formattedNative} to ${formatNativeMoney(convertedBaseAmount, targetCurrency)} using ${found.rateRecord.basis} (${found.rateRecord.baseCurrency}/${found.rateRecord.quoteCurrency} = ${found.rateRecord.rate}, as of ${found.rateRecord.asOfDate}, source: ${found.rateRecord.source}).`,
  };
}

/**
 * Compares two native monetary amounts:
 * - Same currency: compares natively in INR Cr (for INR) or Millions (for USD/EUR/GBP/etc.), handling
 *   crores <-> lakhs and millions <-> thousands cleanly.
 * - Different currencies: requires explicit dated sourced FX or user-approved assumption;
 *   otherwise returns `status: 'fx_reconciliation_required'` WITHOUT silently dividing by a hardcoded constant.
 */
export function compareMonetaryAmountsWithPolicy(
  a: NativeMonetaryAmount,
  b: NativeMonetaryAmount,
  policy?: FxPolicy | null,
  preferredTargetCurrency?: SupportedCurrency
): MonetaryComparisonResult {
  const unitReconciled = a.unit !== b.unit;

  if (a.currency === b.currency) {
    const isInr = a.currency === 'INR';
    const valA = isInr ? (a.nativeCrores ?? r4(a.baseAmount / 10_000_000)) : a.nativeMillions;
    const valB = isInr ? (b.nativeCrores ?? r4(b.baseAmount / 10_000_000)) : b.nativeMillions;
    const absDelta = r4(Math.abs(valA - valB));
    const denom = Math.max(Math.abs(valA), Math.abs(valB), 0.0001);
    const pctDelta = Math.round((absDelta / denom) * 1000) / 10;
    const comparableUnit: MonetaryComparisonResult['comparableUnit'] = isInr
      ? 'INR_CR'
      : a.currency === 'USD'
        ? 'USD_M'
        : 'NATIVE_M';

    return {
      status: 'compared_same_currency',
      comparableCurrency: a.currency,
      comparableUnit,
      valueA: valA,
      valueB: valB,
      absDelta,
      pctDelta,
      unitReconciled,
      currencyReconciled: false,
      fxRateApplied: null,
      note: unitReconciled
        ? `Same-currency comparison in ${a.currency} (${comparableUnit}) after exact unit scaling (${a.rawUnitLabel} vs ${b.rawUnitLabel}).`
        : `Native same-currency comparison in ${a.currency} (${comparableUnit}).`,
    };
  }

  const targetCurrency = preferredTargetCurrency ?? a.currency;
  const convA = convertCurrencyWithPolicy(a, targetCurrency, policy);
  const convB = convertCurrencyWithPolicy(b, targetCurrency, policy);

  if (
    convA.status === 'fx_reconciliation_required' ||
    convB.status === 'fx_reconciliation_required'
  ) {
    const missingPair = convA.missingPair || convB.missingPair || `${a.currency}/${b.currency}`;
    return {
      status: 'fx_reconciliation_required',
      comparableCurrency: null,
      comparableUnit: null,
      valueA: null,
      valueB: null,
      absDelta: null,
      pctDelta: null,
      unitReconciled,
      currencyReconciled: false,
      fxRateApplied: null,
      missingPair,
      note: `FX reconciliation required: cannot compare ${a.formattedNative} (${a.currency}) against ${b.formattedNative} (${b.currency}) without a dated sourced FX rate or explicit user-approved conversion assumption for ${missingPair}.`,
    };
  }

  const isInr = targetCurrency === 'INR';
  const valA = isInr ? (convA.convertedCrores ?? 0) : (convA.convertedMillions ?? 0);
  const valB = isInr ? (convB.convertedCrores ?? 0) : (convB.convertedMillions ?? 0);
  const absDelta = r4(Math.abs(valA - valB));
  const denom = Math.max(Math.abs(valA), Math.abs(valB), 0.0001);
  const pctDelta = Math.round((absDelta / denom) * 1000) / 10;
  const fxApplied = convB.fxRateApplied ?? convA.fxRateApplied;
  const comparableUnit: MonetaryComparisonResult['comparableUnit'] = isInr
    ? 'INR_CR'
    : targetCurrency === 'USD'
      ? 'USD_M'
      : 'NATIVE_M';

  return {
    status: 'compared_with_explicit_fx',
    comparableCurrency: targetCurrency,
    comparableUnit,
    valueA: valA,
    valueB: valB,
    absDelta,
    pctDelta,
    unitReconciled,
    currencyReconciled: true,
    fxRateApplied: fxApplied,
    note: `Cross-currency comparison in ${targetCurrency} (${comparableUnit}) using explicit ${fxApplied?.basis} (${fxApplied?.baseCurrency}/${fxApplied?.quoteCurrency}, as of ${fxApplied?.asOfDate}, source: ${fxApplied?.source}).`,
  };
}

/**
 * Reconciles monthly / quarterly / annual / run-rate periods transparently before flagging discrepancies.
 */
export function reconcilePeriodValues(params: {
  valueA: number;
  periodA: PeriodBasis;
  valueB: number;
  periodB: PeriodBasis;
  allowAnnualization?: boolean;
}): PeriodReconciliationResult {
  const { valueA, periodA, valueB, periodB } = params;
  const allowAnnualization = params.allowAnnualization ?? true;

  if (periodA === periodB || periodA === 'unspecified' || periodB === 'unspecified') {
    return {
      compatible: true,
      reconciledBasis: 'same_period_basis',
      adjustedValueA: valueA,
      adjustedValueB: valueB,
      multiplierAppliedToA: 1,
      multiplierAppliedToB: 1,
      periodMismatchDetected: false,
      note: `Compatible period basis (${periodA} vs ${periodB}).`,
    };
  }

  const isAnnualLike = (p: PeriodBasis) => p === 'annual' || p === 'ltm' || p === 'run_rate';

  if (allowAnnualization && periodA === 'monthly' && isAnnualLike(periodB)) {
    return {
      compatible: true,
      reconciledBasis: 'annualized_comparable',
      adjustedValueA: r4(valueA * 12),
      adjustedValueB: valueB,
      multiplierAppliedToA: 12,
      multiplierAppliedToB: 1,
      periodMismatchDetected: true,
      note: `Period reconciled: annualized monthly figure A (×12 = ${r2(valueA * 12)}) to compare with ${periodB} figure B (${r2(valueB)}). Note: annualized run-rate can still diverge from trailing FY recognized totals during rapid growth or seasonality.`,
    };
  }

  if (allowAnnualization && isAnnualLike(periodA) && periodB === 'monthly') {
    return {
      compatible: true,
      reconciledBasis: 'annualized_comparable',
      adjustedValueA: valueA,
      adjustedValueB: r4(valueB * 12),
      multiplierAppliedToA: 1,
      multiplierAppliedToB: 12,
      periodMismatchDetected: true,
      note: `Period reconciled: annualized monthly figure B (×12 = ${r2(valueB * 12)}) to compare with ${periodA} figure A (${r2(valueA)}).`,
    };
  }

  if (allowAnnualization && periodA === 'quarterly' && isAnnualLike(periodB)) {
    return {
      compatible: true,
      reconciledBasis: 'annualized_comparable',
      adjustedValueA: r4(valueA * 4),
      adjustedValueB: valueB,
      multiplierAppliedToA: 4,
      multiplierAppliedToB: 1,
      periodMismatchDetected: true,
      note: `Period reconciled: annualized quarterly figure A (×4 = ${r2(valueA * 4)}) against ${periodB} figure B (${r2(valueB)}).`,
    };
  }

  if (allowAnnualization && isAnnualLike(periodA) && periodB === 'quarterly') {
    return {
      compatible: true,
      reconciledBasis: 'annualized_comparable',
      adjustedValueA: valueA,
      adjustedValueB: r4(valueB * 4),
      multiplierAppliedToA: 1,
      multiplierAppliedToB: 4,
      periodMismatchDetected: true,
      note: `Period reconciled: annualized quarterly figure B (×4 = ${r2(valueB * 4)}) against ${periodA} figure A (${r2(valueA)}).`,
    };
  }

  return {
    compatible: false,
    reconciledBasis: 'period_mismatch_requires_bridge',
    adjustedValueA: valueA,
    adjustedValueB: valueB,
    multiplierAppliedToA: 1,
    multiplierAppliedToB: 1,
    periodMismatchDetected: true,
    note: `Period mismatch (${periodA} vs ${periodB}) requires an explicit cutoff bridge before declaring a misstatement.`,
  };
}
