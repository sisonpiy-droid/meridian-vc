// MeridianVC — Project Ascension
// Deterministic Financial Intelligence, Cap Table Dilution, Sensitivity Matrix & Market Sizing Lab
// STRICT EPISTEMIC RULE: Separates company_reported vs independently_calculated vs unknown.
// NEVER fabricates or guesses missing financial numbers.

export type MetricProvenance = 'company_reported' | 'independently_calculated' | 'unknown';

export interface FinancialMetricValue {
  key: string;
  label: string;
  value: number | null;
  formatted: string;
  unit: string;
  provenance: MetricProvenance;
  formula: string;
  inputsUsed: Record<string, number | null>;
  note?: string;
}

export interface ReportedVsCalculatedVariance {
  metricKey: string;
  metricLabel: string;
  reportedValue: number;
  calculatedValue: number;
  deltaAbs: number;
  deltaPct: number;
  severity: 'critical' | 'warning';
  explanation: string;
}

export interface FinancialLabInputs {
  companyName?: string;
  sector?: string;
  // Revenue & Growth
  currentArrM?: number | null;
  priorArrM?: number | null;
  annualRevenueM?: number | null;
  annualCogsM?: number | null;
  annualVariableOpexM?: number | null;
  annualFixedOpexM?: number | null;
  annualSalesMarketingM?: number | null;
  annualRnDM?: number | null;
  annualGnAM?: number | null;
  annualDepreciationAmortM?: number | null;
  // Cash & Burn
  cashOnHandM?: number | null;
  reportedMonthlyBurnK?: number | null;
  // Unit Economics
  newCustomersAnnual?: number | null;
  arpaAnnualUsd?: number | null;
  annualLogoChurnPct?: number | null;
  reportedCacUsd?: number | null;
  reportedLtvUsd?: number | null;
  reportedGrossMarginPct?: number | null;
  reportedContributionMarginPct?: number | null;
  // Retention (Cohort ARR Bridge)
  startingCohortArrM?: number | null;
  expansionArrM?: number | null;
  contractionArrM?: number | null;
  churnedArrM?: number | null;
  reportedNrrPct?: number | null;
  reportedGrrPct?: number | null;
  // Working Capital Efficiency
  dsoDays?: number | null;
  dioDays?: number | null;
  dpoDays?: number | null;
  // Marketplace / GMV optional
  annualGmvM?: number | null;
}

export interface FollowOnRoundInput {
  name: string;
  raiseM: number;
  preMoneyM: number;
  optionPoolRefreshPct?: number;
  participateProRata?: boolean;
  customCheckM?: number;
}

export interface CapTableInput {
  entryCheckM: number;
  preMoneyValuationM: number;
  optionPoolRefreshPct?: number;
  followOnRounds?: FollowOnRoundInput[];
}

export interface CapTableRoundRow {
  roundName: string;
  preMoneyM: number;
  raiseM: number;
  postMoneyM: number;
  newInvestorDilutionPct: number;
  optionPoolDilutionPct: number;
  fundCheckThisRoundM: number;
  cumulativeFundInvestedM: number;
  ownershipBeforePct: number;
  ownershipAfterPct: number;
  formula: string;
}

export interface CapTableResult {
  valid: boolean;
  errorNote?: string;
  entryOwnershipPct: number | null;
  finalOwnershipPct: number | null;
  totalDilutionPct: number | null;
  totalFundInvestedM: number | null;
  rounds: CapTableRoundRow[];
  formulaSummary: string;
}

export interface ExitScenarioResult {
  id: 'downside' | 'base' | 'upside';
  label: string;
  horizonYears: number;
  arrCagrPct: number;
  exitMultiple: number;
  terminalArrM: number | null;
  exitValuationM: number | null;
  grossFundProceedsM: number | null;
  netFundProceedsM: number | null;
  grossMoic: number | null;
  netMoic: number | null;
  netIrrPct: number | null;
  formula: string;
}

export interface SensitivityCell {
  exitMultiple: number;
  arrCagrPct: number;
  terminalArrM: number | null;
  exitValuationM: number | null;
  grossMoic: number | null;
  netMoic: number | null;
  netIrrPct: number | null;
}

export interface SensitivityMatrixResult {
  valid: boolean;
  horizonYears: number;
  carryPct: number;
  feeDragPct: number;
  exitMultiples: number[];
  arrGrowthRatesPct: number[];
  rows: SensitivityCell[][]; // rows[multipleIdx][growthIdx]
  formula: string;
  missingInputs: string[];
}

export interface MarketSizingInput {
  claimedTopDownTamB?: number | null;
  topDownSource?: string;
  targetBuyersCount?: number | null;
  annualAcvUsd?: number | null;
  serviceableSharePct?: number | null; // % of target buyers actually reachable (default 35% if omitted ONLY when explicitly labeled assumption)
  obtainableSharePct?: number | null; // realistic 5-year capture %
}

export interface MarketSizingResult {
  claimedTopDownTamB: number | null;
  bottomUpTamM: number | null;
  bottomUpSamM: number | null;
  bottomUpSomM: number | null;
  inflationRatio: number | null;
  unsupportedTopDownTam: boolean;
  verdict: 'CREDIBLE' | 'STRETCHED' | 'UNSUPPORTED_TOP_DOWN_TAM' | 'UNKNOWN';
  formulas: {
    tam: string;
    sam: string;
    som: string;
    inflationRatio: string;
  };
  explanation: string;
  missingInputs: string[];
}

export interface FinancialLabResult {
  generatedAt: string;
  metrics: Record<string, FinancialMetricValue>;
  metricList: FinancialMetricValue[];
  variances: ReportedVsCalculatedVariance[];
  unknownMetricKeys: string[];
  capTable: CapTableResult;
  scenarios: ExitScenarioResult[];
  sensitivityMatrix: SensitivityMatrixResult;
  marketSizing: MarketSizingResult;
}

function isValidNumber(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function unknownMetric(
  key: string,
  label: string,
  unit: string,
  formula: string,
  inputsUsed: Record<string, number | null>,
  note: string
): FinancialMetricValue {
  return {
    key,
    label,
    value: null,
    formatted: 'Unknown',
    unit,
    provenance: 'unknown',
    formula,
    inputsUsed,
    note,
  };
}

/**
 * Pure deterministic Financial Intelligence computation.
 * Strictly distinguishes company_reported vs independently_calculated vs unknown.
 */
export function computeFinancialMetrics(inputs: FinancialLabInputs): {
  metrics: Record<string, FinancialMetricValue>;
  metricList: FinancialMetricValue[];
  variances: ReportedVsCalculatedVariance[];
  unknownMetricKeys: string[];
} {
  const variances: ReportedVsCalculatedVariance[] = [];
  const metrics: Record<string, FinancialMetricValue> = {};

  const currentArrM = isValidNumber(inputs.currentArrM) ? inputs.currentArrM : null;
  const priorArrM = isValidNumber(inputs.priorArrM) ? inputs.priorArrM : null;
  const annualRevenueM = isValidNumber(inputs.annualRevenueM)
    ? inputs.annualRevenueM
    : currentArrM;
  const annualCogsM = isValidNumber(inputs.annualCogsM) ? inputs.annualCogsM : null;
  const annualVariableOpexM = isValidNumber(inputs.annualVariableOpexM)
    ? inputs.annualVariableOpexM
    : null;
  const annualFixedOpexM = isValidNumber(inputs.annualFixedOpexM)
    ? inputs.annualFixedOpexM
    : null;
  const annualSalesMarketingM = isValidNumber(inputs.annualSalesMarketingM)
    ? inputs.annualSalesMarketingM
    : null;
  const annualRnDM = isValidNumber(inputs.annualRnDM) ? inputs.annualRnDM : null;
  const annualGnAM = isValidNumber(inputs.annualGnAM) ? inputs.annualGnAM : null;
  const annualDA = isValidNumber(inputs.annualDepreciationAmortM)
    ? inputs.annualDepreciationAmortM
    : 0;

  // 1. Revenue / ARR Growth YoY
  if (currentArrM !== null && priorArrM !== null && priorArrM > 0) {
    const val = r1(((currentArrM - priorArrM) / priorArrM) * 100);
    metrics.revenueGrowthPct = {
      key: 'revenueGrowthPct',
      label: 'YoY ARR Growth',
      value: val,
      formatted: `${val}%`,
      unit: '%',
      provenance: 'independently_calculated',
      formula: '((Current ARR - Prior ARR) / Prior ARR) * 100',
      inputsUsed: { currentArrM, priorArrM },
    };
  } else {
    metrics.revenueGrowthPct = unknownMetric(
      'revenueGrowthPct',
      'YoY ARR Growth',
      '%',
      '((Current ARR - Prior ARR) / Prior ARR) * 100',
      { currentArrM, priorArrM },
      'Requires positive Prior ARR and Current ARR; refusing to estimate growth.'
    );
  }

  // 2. Gross Margin %
  const calcGm =
    annualRevenueM !== null && annualRevenueM > 0 && annualCogsM !== null && annualCogsM >= 0
      ? r1(((annualRevenueM - annualCogsM) / annualRevenueM) * 100)
      : null;
  const repGm = isValidNumber(inputs.reportedGrossMarginPct) ? r1(inputs.reportedGrossMarginPct) : null;

  if (calcGm !== null) {
    metrics.grossMarginPct = {
      key: 'grossMarginPct',
      label: 'Gross Margin',
      value: calcGm,
      formatted: `${calcGm}%`,
      unit: '%',
      provenance: 'independently_calculated',
      formula: '((Annual Revenue - Annual COGS) / Annual Revenue) * 100',
      inputsUsed: { annualRevenueM, annualCogsM },
      note: repGm !== null ? `Company reported ${repGm}% GM; using P&L-calculated ${calcGm}%.` : undefined,
    };
    if (repGm !== null && Math.abs(repGm - calcGm) >= 2.0) {
      const deltaAbs = r1(repGm - calcGm);
      variances.push({
        metricKey: 'grossMarginPct',
        metricLabel: 'Gross Margin %',
        reportedValue: repGm,
        calculatedValue: calcGm,
        deltaAbs,
        deltaPct: calcGm !== 0 ? r1((deltaAbs / Math.abs(calcGm)) * 100) : 0,
        severity: Math.abs(deltaAbs) >= 4 ? 'critical' : 'warning',
        explanation: `Company reported ${repGm}% gross margin, but Revenue ($${annualRevenueM}M) less COGS ($${annualCogsM}M) independently calculates ${calcGm}% (${deltaAbs > 0 ? '+' : ''}${deltaAbs}pp variance).`,
      });
    }
  } else if (repGm !== null) {
    metrics.grossMarginPct = {
      key: 'grossMarginPct',
      label: 'Gross Margin',
      value: repGm,
      formatted: `${repGm}%`,
      unit: '%',
      provenance: 'company_reported',
      formula: 'Company-reported Gross Margin % (COGS schedule not yet audited)',
      inputsUsed: { reportedGrossMarginPct: repGm },
      note: 'Unverified company-reported figure; request COGS schedule for independent calculation.',
    };
  } else {
    metrics.grossMarginPct = unknownMetric(
      'grossMarginPct',
      'Gross Margin',
      '%',
      '((Annual Revenue - Annual COGS) / Annual Revenue) * 100',
      { annualRevenueM, annualCogsM, reportedGrossMarginPct: null },
      'Missing Annual COGS and reported Gross Margin %.'
    );
  }

  // 3. Contribution Margin %
  const calcCm =
    annualRevenueM !== null &&
    annualRevenueM > 0 &&
    annualCogsM !== null &&
    annualVariableOpexM !== null
      ? r1(((annualRevenueM - annualCogsM - annualVariableOpexM) / annualRevenueM) * 100)
      : null;
  const repCm = isValidNumber(inputs.reportedContributionMarginPct)
    ? r1(inputs.reportedContributionMarginPct)
    : null;

  if (calcCm !== null) {
    metrics.contributionMarginPct = {
      key: 'contributionMarginPct',
      label: 'Contribution Margin',
      value: calcCm,
      formatted: `${calcCm}%`,
      unit: '%',
      provenance: 'independently_calculated',
      formula: '((Annual Revenue - COGS - Variable OpEx) / Annual Revenue) * 100',
      inputsUsed: { annualRevenueM, annualCogsM, annualVariableOpexM },
    };
    if (repCm !== null && Math.abs(repCm - calcCm) >= 2.5) {
      const deltaAbs = r1(repCm - calcCm);
      variances.push({
        metricKey: 'contributionMarginPct',
        metricLabel: 'Contribution Margin %',
        reportedValue: repCm,
        calculatedValue: calcCm,
        deltaAbs,
        deltaPct: calcCm !== 0 ? r1((deltaAbs / Math.abs(calcCm)) * 100) : 0,
        severity: Math.abs(deltaAbs) >= 5 ? 'critical' : 'warning',
        explanation: `Reported contribution margin (${repCm}%) diverges from calculated (${calcCm}%) by ${deltaAbs}pp.`,
      });
    }
  } else if (repCm !== null) {
    metrics.contributionMarginPct = {
      key: 'contributionMarginPct',
      label: 'Contribution Margin',
      value: repCm,
      formatted: `${repCm}%`,
      unit: '%',
      provenance: 'company_reported',
      formula: 'Company-reported Contribution Margin %',
      inputsUsed: { reportedContributionMarginPct: repCm },
    };
  } else {
    metrics.contributionMarginPct = unknownMetric(
      'contributionMarginPct',
      'Contribution Margin',
      '%',
      '((Annual Revenue - COGS - Variable OpEx) / Annual Revenue) * 100',
      { annualRevenueM, annualCogsM, annualVariableOpexM },
      'Missing Variable OpEx / COGS schedule and reported Contribution Margin.'
    );
  }

  // 4. EBITDA ($M) & EBITDA Margin (%)
  const hasLineOpex =
    annualSalesMarketingM !== null && annualRnDM !== null && annualGnAM !== null;
  const totalOpexM = hasLineOpex
    ? r2(annualSalesMarketingM + annualRnDM + annualGnAM)
    : annualFixedOpexM !== null && annualVariableOpexM !== null
      ? r2(annualFixedOpexM + annualVariableOpexM)
      : annualFixedOpexM;

  const grossProfitM =
    annualRevenueM !== null && annualCogsM !== null
      ? r2(annualRevenueM - annualCogsM)
      : annualRevenueM !== null && metrics.grossMarginPct.value !== null
        ? r2(annualRevenueM * (metrics.grossMarginPct.value / 100))
        : null;

  if (grossProfitM !== null && totalOpexM !== null && annualRevenueM !== null && annualRevenueM > 0) {
    const ebitdaM = r2(grossProfitM - totalOpexM + annualDA);
    const ebitdaMarginPct = r1((ebitdaM / annualRevenueM) * 100);
    metrics.ebitdaM = {
      key: 'ebitdaM',
      label: 'EBITDA',
      value: ebitdaM,
      formatted: `${ebitdaM < 0 ? '-' : ''}$${Math.abs(ebitdaM)}M`,
      unit: '$M',
      provenance: 'independently_calculated',
      formula: 'Gross Profit - Total OpEx + D&A',
      inputsUsed: { grossProfitM, totalOpexM, annualDA },
    };
    metrics.ebitdaMarginPct = {
      key: 'ebitdaMarginPct',
      label: 'EBITDA Margin',
      value: ebitdaMarginPct,
      formatted: `${ebitdaMarginPct}%`,
      unit: '%',
      provenance: 'independently_calculated',
      formula: '(EBITDA / Annual Revenue) * 100',
      inputsUsed: { ebitdaM, annualRevenueM },
    };
  } else {
    metrics.ebitdaM = unknownMetric(
      'ebitdaM',
      'EBITDA',
      '$M',
      'Gross Profit - Total OpEx + D&A',
      { grossProfitM, totalOpexM },
      'Requires Gross Profit and Total Operating Expenses (S&M + R&D + G&A or Fixed/Variable OpEx).'
    );
    metrics.ebitdaMarginPct = unknownMetric(
      'ebitdaMarginPct',
      'EBITDA Margin',
      '%',
      '(EBITDA / Annual Revenue) * 100',
      { annualRevenueM, totalOpexM },
      'Cannot compute EBITDA Margin without EBITDA and positive Annual Revenue.'
    );
  }

  // 5. Monthly Net Burn ($K)
  const calcMonthlyBurnK =
    metrics.ebitdaM.value !== null ? r1((Math.max(0, -metrics.ebitdaM.value) * 1000) / 12) : null;
  const repBurnK = isValidNumber(inputs.reportedMonthlyBurnK)
    ? r1(inputs.reportedMonthlyBurnK)
    : null;

  if (repBurnK !== null) {
    metrics.monthlyBurnK = {
      key: 'monthlyBurnK',
      label: 'Monthly Net Burn',
      value: repBurnK,
      formatted: repBurnK <= 0 ? '$0K (Cash-Flow Positive)' : `$${repBurnK}K/mo`,
      unit: '$K/mo',
      provenance: 'company_reported',
      formula: 'Reported Monthly Cash Net Burn ($K)',
      inputsUsed: { reportedMonthlyBurnK: repBurnK, ebitdaImpliedBurnK: calcMonthlyBurnK },
      note:
        calcMonthlyBurnK !== null && repBurnK > 0 && Math.abs(repBurnK - calcMonthlyBurnK) / repBurnK > 0.25
          ? `Implied P&L burn ($${calcMonthlyBurnK}K/mo) differs >25% from reported cash burn ($${repBurnK}K/mo); check working capital or prepaid billings.`
          : undefined,
    };
  } else if (calcMonthlyBurnK !== null) {
    metrics.monthlyBurnK = {
      key: 'monthlyBurnK',
      label: 'Monthly Net Burn (P&L Implied)',
      value: calcMonthlyBurnK,
      formatted: calcMonthlyBurnK <= 0 ? '$0K (EBITDA Positive)' : `$${calcMonthlyBurnK}K/mo`,
      unit: '$K/mo',
      provenance: 'independently_calculated',
      formula: 'max(0, -EBITDA) * 1000 / 12',
      inputsUsed: { ebitdaM: metrics.ebitdaM.value },
    };
  } else {
    metrics.monthlyBurnK = unknownMetric(
      'monthlyBurnK',
      'Monthly Net Burn',
      '$K/mo',
      'Cash Outflows - Cash Inflows (Monthly)',
      { reportedMonthlyBurnK: null, ebitdaM: null },
      'Monthly burn omitted; critical liquidity disclosure gap.'
    );
  }

  // 6. Runway (Months)
  const cashOnHandM = isValidNumber(inputs.cashOnHandM) ? inputs.cashOnHandM : null;
  const burnValK = metrics.monthlyBurnK.value;
  if (cashOnHandM !== null && cashOnHandM >= 0 && burnValK !== null) {
    if (burnValK <= 0) {
      metrics.runwayMonths = {
        key: 'runwayMonths',
        label: 'Cash Runway',
        value: 999,
        formatted: 'Default Alive (Cash-Flow Positive)',
        unit: 'months',
        provenance: 'independently_calculated',
        formula: 'Cash on Hand ($K) / Monthly Net Burn ($K)',
        inputsUsed: { cashOnHandM, monthlyBurnK: burnValK },
      };
    } else {
      const runway = r1((cashOnHandM * 1000) / burnValK);
      metrics.runwayMonths = {
        key: 'runwayMonths',
        label: 'Cash Runway',
        value: runway,
        formatted: `${runway} mo`,
        unit: 'months',
        provenance: 'independently_calculated',
        formula: '(Cash on Hand ($M) * 1,000) / Monthly Net Burn ($K)',
        inputsUsed: { cashOnHandM, monthlyBurnK: burnValK },
      };
    }
  } else {
    metrics.runwayMonths = unknownMetric(
      'runwayMonths',
      'Cash Runway',
      'months',
      '(Cash on Hand ($M) * 1,000) / Monthly Net Burn ($K)',
      { cashOnHandM, monthlyBurnK: burnValK },
      'Requires both Cash on Hand and Monthly Net Burn.'
    );
  }

  // 7. Burn Multiple
  const netNewArrM =
    currentArrM !== null && priorArrM !== null ? r2(currentArrM - priorArrM) : null;
  if (burnValK !== null && netNewArrM !== null && netNewArrM > 0) {
    const annualBurnM = (Math.max(0, burnValK) * 12) / 1000;
    const bm = r2(annualBurnM / netNewArrM);
    metrics.burnMultiple = {
      key: 'burnMultiple',
      label: 'Burn Multiple',
      value: bm,
      formatted: `${bm}x`,
      unit: 'x',
      provenance: 'independently_calculated',
      formula: '(Monthly Net Burn ($K) * 12 / 1,000) / (Current ARR - Prior ARR)',
      inputsUsed: { monthlyBurnK: burnValK, currentArrM, priorArrM, netNewArrM },
    };
  } else {
    metrics.burnMultiple = unknownMetric(
      'burnMultiple',
      'Burn Multiple',
      'x',
      'Annualized Net Burn / Net New ARR',
      { monthlyBurnK: burnValK, currentArrM, priorArrM },
      netNewArrM !== null && netNewArrM <= 0
        ? 'Net New ARR is <= 0 (flat or shrinking ARR); Burn Multiple is undefined / negative.'
        : 'Requires Monthly Burn, Current ARR, and Prior ARR.'
    );
  }

  // 8. CAC (USD)
  const newCustomers = isValidNumber(inputs.newCustomersAnnual) ? inputs.newCustomersAnnual : null;
  const calcCac =
    annualSalesMarketingM !== null && newCustomers !== null && newCustomers > 0
      ? Math.round((annualSalesMarketingM * 1_000_000) / newCustomers)
      : null;
  const repCac = isValidNumber(inputs.reportedCacUsd) ? Math.round(inputs.reportedCacUsd) : null;

  if (calcCac !== null) {
    metrics.cacUsd = {
      key: 'cacUsd',
      label: 'Customer Acquisition Cost (CAC)',
      value: calcCac,
      formatted: `$${calcCac.toLocaleString('en-US')}`,
      unit: 'USD',
      provenance: 'independently_calculated',
      formula: '(Annual S&M Spend ($M) * 1,000,000) / New Customers Acquired',
      inputsUsed: { annualSalesMarketingM, newCustomersAnnual: newCustomers },
    };
    if (repCac !== null && repCac > 0 && Math.abs(repCac - calcCac) / calcCac >= 0.15) {
      const deltaAbs = repCac - calcCac;
      variances.push({
        metricKey: 'cacUsd',
        metricLabel: 'CAC (USD)',
        reportedValue: repCac,
        calculatedValue: calcCac,
        deltaAbs,
        deltaPct: r1((deltaAbs / calcCac) * 100),
        severity: 'warning',
        explanation: `Reported CAC ($${repCac.toLocaleString('en-US')}) differs from fully-loaded S&M CAC ($${calcCac.toLocaleString('en-US')}); check whether sales salaries/commissions were excluded.`,
      });
    }
  } else if (repCac !== null && repCac > 0) {
    metrics.cacUsd = {
      key: 'cacUsd',
      label: 'Customer Acquisition Cost (CAC)',
      value: repCac,
      formatted: `$${repCac.toLocaleString('en-US')}`,
      unit: 'USD',
      provenance: 'company_reported',
      formula: 'Company-reported CAC (USD)',
      inputsUsed: { reportedCacUsd: repCac },
    };
  } else {
    metrics.cacUsd = unknownMetric(
      'cacUsd',
      'Customer Acquisition Cost (CAC)',
      'USD',
      'Annual S&M Spend / New Customers Acquired',
      { annualSalesMarketingM, newCustomersAnnual: newCustomers, reportedCacUsd: null },
      'Missing S&M spend + new customer count or reported CAC.'
    );
  }

  // 9. LTV (USD)
  const arpaAnnualUsd = isValidNumber(inputs.arpaAnnualUsd) ? inputs.arpaAnnualUsd : null;
  const churnPct = isValidNumber(inputs.annualLogoChurnPct) ? inputs.annualLogoChurnPct : null;
  const gmForUnit = metrics.grossMarginPct.value;
  const calcLtv =
    arpaAnnualUsd !== null &&
    arpaAnnualUsd > 0 &&
    gmForUnit !== null &&
    gmForUnit > 0 &&
    churnPct !== null &&
    churnPct > 0
      ? Math.round((arpaAnnualUsd * (gmForUnit / 100)) / (churnPct / 100))
      : null;
  const repLtv = isValidNumber(inputs.reportedLtvUsd) ? Math.round(inputs.reportedLtvUsd) : null;

  if (calcLtv !== null) {
    metrics.ltvUsd = {
      key: 'ltvUsd',
      label: 'Gross-Margin LTV',
      value: calcLtv,
      formatted: `$${calcLtv.toLocaleString('en-US')}`,
      unit: 'USD',
      provenance: 'independently_calculated',
      formula: '(Annual ARPA * Gross Margin %) / Annual Churn %',
      inputsUsed: { arpaAnnualUsd, grossMarginPct: gmForUnit, annualLogoChurnPct: churnPct },
    };
  } else if (repLtv !== null && repLtv > 0) {
    metrics.ltvUsd = {
      key: 'ltvUsd',
      label: 'Customer LTV',
      value: repLtv,
      formatted: `$${repLtv.toLocaleString('en-US')}`,
      unit: 'USD',
      provenance: 'company_reported',
      formula: 'Company-reported LTV (USD)',
      inputsUsed: { reportedLtvUsd: repLtv },
    };
  } else {
    metrics.ltvUsd = unknownMetric(
      'ltvUsd',
      'Gross-Margin LTV',
      'USD',
      '(Annual ARPA * Gross Margin %) / Annual Churn %',
      { arpaAnnualUsd, grossMarginPct: gmForUnit, annualLogoChurnPct: churnPct },
      churnPct === 0
        ? 'Annual churn is 0% (division by zero); refusing to report infinite LTV without empirical cohort decay.'
        : 'Requires Annual ARPA, Gross Margin %, and positive Annual Churn % (or reported LTV).'
    );
  }

  // 10. LTV : CAC
  const cacVal = metrics.cacUsd.value;
  const ltvVal = metrics.ltvUsd.value;
  if (ltvVal !== null && cacVal !== null && cacVal > 0) {
    const ratio = r2(ltvVal / cacVal);
    metrics.ltvCacRatio = {
      key: 'ltvCacRatio',
      label: 'LTV : CAC Ratio',
      value: ratio,
      formatted: `${ratio}x`,
      unit: 'x',
      provenance: 'independently_calculated',
      formula: 'LTV (USD) / CAC (USD)',
      inputsUsed: { ltvUsd: ltvVal, cacUsd: cacVal },
    };
  } else {
    metrics.ltvCacRatio = unknownMetric(
      'ltvCacRatio',
      'LTV : CAC Ratio',
      'x',
      'LTV (USD) / CAC (USD)',
      { ltvUsd: ltvVal, cacUsd: cacVal },
      'Requires positive CAC and verified LTV.'
    );
  }

  // 11. CAC Payback (Months)
  if (
    cacVal !== null &&
    cacVal > 0 &&
    arpaAnnualUsd !== null &&
    arpaAnnualUsd > 0 &&
    gmForUnit !== null &&
    gmForUnit > 0
  ) {
    const monthlyGrossProfitPerCust = (arpaAnnualUsd / 12) * (gmForUnit / 100);
    const payback = r1(cacVal / monthlyGrossProfitPerCust);
    metrics.cacPaybackMonths = {
      key: 'cacPaybackMonths',
      label: 'CAC Payback Period',
      value: payback,
      formatted: `${payback} mo`,
      unit: 'months',
      provenance: 'independently_calculated',
      formula: 'CAC / ((Annual ARPA / 12) * Gross Margin %)',
      inputsUsed: { cacUsd: cacVal, arpaAnnualUsd, grossMarginPct: gmForUnit },
    };
  } else {
    metrics.cacPaybackMonths = unknownMetric(
      'cacPaybackMonths',
      'CAC Payback Period',
      'months',
      'CAC / ((Annual ARPA / 12) * Gross Margin %)',
      { cacUsd: cacVal, arpaAnnualUsd, grossMarginPct: gmForUnit },
      'Requires positive CAC, Annual ARPA, and Gross Margin %.'
    );
  }

  // 12. NRR & 13. GRR
  const startCohort = isValidNumber(inputs.startingCohortArrM) ? inputs.startingCohortArrM : null;
  const expansion = isValidNumber(inputs.expansionArrM) ? inputs.expansionArrM : null;
  const contraction = isValidNumber(inputs.contractionArrM) ? inputs.contractionArrM : 0;
  const churned = isValidNumber(inputs.churnedArrM) ? inputs.churnedArrM : null;

  if (startCohort !== null && startCohort > 0 && expansion !== null && churned !== null) {
    const nrr = r1(((startCohort + expansion - contraction - churned) / startCohort) * 100);
    const grr = r1(
      Math.min(100, ((startCohort - contraction - churned) / startCohort) * 100)
    );
    metrics.nrrPct = {
      key: 'nrrPct',
      label: 'Net Revenue Retention (NRR)',
      value: nrr,
      formatted: `${nrr}%`,
      unit: '%',
      provenance: 'independently_calculated',
      formula: '((Starting ARR + Expansion - Contraction - Churn) / Starting ARR) * 100',
      inputsUsed: { startingCohortArrM: startCohort, expansionArrM: expansion, contractionArrM: contraction, churnedArrM: churned },
    };
    metrics.grrPct = {
      key: 'grrPct',
      label: 'Gross Revenue Retention (GRR)',
      value: grr,
      formatted: `${grr}%`,
      unit: '%',
      provenance: 'independently_calculated',
      formula: 'min(100, ((Starting ARR - Contraction - Churn) / Starting ARR) * 100)',
      inputsUsed: { startingCohortArrM: startCohort, contractionArrM: contraction, churnedArrM: churned },
    };
  } else {
    if (isValidNumber(inputs.reportedNrrPct)) {
      const val = r1(inputs.reportedNrrPct);
      metrics.nrrPct = {
        key: 'nrrPct',
        label: 'Net Revenue Retention (NRR)',
        value: val,
        formatted: `${val}%`,
        unit: '%',
        provenance: 'company_reported',
        formula: 'Company-reported NRR %',
        inputsUsed: { reportedNrrPct: val },
      };
    } else {
      metrics.nrrPct = unknownMetric(
        'nrrPct',
        'Net Revenue Retention (NRR)',
        '%',
        '((Starting ARR + Expansion - Contraction - Churn) / Starting ARR) * 100',
        { startingCohortArrM: startCohort, expansionArrM: expansion, churnedArrM: churned },
        'Missing cohort ARR bridge and reported NRR.'
      );
    }
    if (isValidNumber(inputs.reportedGrrPct)) {
      const val = r1(inputs.reportedGrrPct);
      metrics.grrPct = {
        key: 'grrPct',
        label: 'Gross Revenue Retention (GRR)',
        value: val,
        formatted: `${val}%`,
        unit: '%',
        provenance: 'company_reported',
        formula: 'Company-reported GRR %',
        inputsUsed: { reportedGrrPct: val },
      };
    } else {
      metrics.grrPct = unknownMetric(
        'grrPct',
        'Gross Revenue Retention (GRR)',
        '%',
        '((Starting ARR - Contraction - Churn) / Starting ARR) * 100',
        { startingCohortArrM: startCohort, contractionArrM: contraction, churnedArrM: churned },
        'Missing cohort contraction/churn bridge and reported GRR.'
      );
    }
  }

  // 14. Working Capital Efficiency (Cash Conversion Cycle in Days)
  const dso = isValidNumber(inputs.dsoDays) ? inputs.dsoDays : null;
  const dio = isValidNumber(inputs.dioDays) ? inputs.dioDays : null;
  const dpo = isValidNumber(inputs.dpoDays) ? inputs.dpoDays : null;
  if (dso !== null && dpo !== null) {
    const dioVal = dio ?? 0;
    const ccc = r1(dso + dioVal - dpo);
    metrics.workingCapitalDays = {
      key: 'workingCapitalDays',
      label: 'Cash Conversion Cycle',
      value: ccc,
      formatted: `${ccc} days`,
      unit: 'days',
      provenance: 'independently_calculated',
      formula: 'DSO + DIO - DPO (days)',
      inputsUsed: { dsoDays: dso, dioDays: dioVal, dpoDays: dpo },
      note:
        ccc < 0
          ? 'Negative cash conversion cycle (customers prepay faster than payables) — strong working capital efficiency.'
          : undefined,
    };
  } else {
    metrics.workingCapitalDays = unknownMetric(
      'workingCapitalDays',
      'Cash Conversion Cycle',
      'days',
      'DSO + DIO - DPO (days)',
      { dsoDays: dso, dioDays: dio, dpoDays: dpo },
      'Requires DSO (receivables days) and DPO (payables days); DIO defaults to 0 only when DSO & DPO are disclosed.'
    );
  }

  // 15. Break-Even ARR ($M)
  const marginDenominatorPct =
    metrics.contributionMarginPct.value !== null && metrics.contributionMarginPct.value > 0
      ? metrics.contributionMarginPct.value
      : metrics.grossMarginPct.value !== null && metrics.grossMarginPct.value > 0
        ? metrics.grossMarginPct.value
        : null;
  const fixedCostBaseM = annualFixedOpexM ?? totalOpexM;

  if (fixedCostBaseM !== null && fixedCostBaseM > 0 && marginDenominatorPct !== null) {
    const beArr = r2(fixedCostBaseM / (marginDenominatorPct / 100));
    const usedCm = metrics.contributionMarginPct.value !== null && metrics.contributionMarginPct.value > 0;
    metrics.breakEvenArrM = {
      key: 'breakEvenArrM',
      label: 'Break-Even ARR',
      value: beArr,
      formatted: `$${beArr}M`,
      unit: '$M',
      provenance: 'independently_calculated',
      formula: usedCm
        ? 'Annual Fixed OpEx ($M) / Contribution Margin Ratio'
        : 'Annual Total OpEx ($M) / Gross Margin Ratio',
      inputsUsed: { fixedCostBaseM, marginDenominatorPct },
    };
  } else {
    metrics.breakEvenArrM = unknownMetric(
      'breakEvenArrM',
      'Break-Even ARR',
      '$M',
      'Annual Fixed OpEx ($M) / Contribution Margin Ratio',
      { fixedCostBaseM, marginDenominatorPct },
      'Requires positive Annual Fixed/Total OpEx and positive Contribution or Gross Margin.'
    );
  }

  const metricList = Object.values(metrics);
  const unknownMetricKeys = metricList.filter((m) => m.provenance === 'unknown').map((m) => m.key);

  return { metrics, metricList, variances, unknownMetricKeys };
}

/**
 * Deterministic Multi-Round Cap Table Ownership & Dilution Model.
 */
export function computeCapTableDilution(input: CapTableInput): CapTableResult {
  if (
    !isValidNumber(input.entryCheckM) ||
    !isValidNumber(input.preMoneyValuationM) ||
    input.entryCheckM <= 0 ||
    input.preMoneyValuationM <= 0
  ) {
    return {
      valid: false,
      errorNote: 'Entry check and pre-money valuation must be positive numbers.',
      entryOwnershipPct: null,
      finalOwnershipPct: null,
      totalDilutionPct: null,
      totalFundInvestedM: null,
      rounds: [],
      formulaSummary: 'Entry Ownership % = Entry Check / (Pre-Money + Entry Check)',
    };
  }

  const rounds: CapTableRoundRow[] = [];
  const entryPostM = r2(input.preMoneyValuationM + input.entryCheckM);
  const entryOwnPct = r2((input.entryCheckM / entryPostM) * 100);
  const initialPoolPct = Math.max(0, Math.min(30, input.optionPoolRefreshPct ?? 0));

  let currentOwnPct = entryOwnPct;
  let cumulativeInvestedM = r2(input.entryCheckM);

  rounds.push({
    roundName: 'Entry Round',
    preMoneyM: r2(input.preMoneyValuationM),
    raiseM: r2(input.entryCheckM),
    postMoneyM: entryPostM,
    newInvestorDilutionPct: r2((input.entryCheckM / entryPostM) * 100),
    optionPoolDilutionPct: initialPoolPct,
    fundCheckThisRoundM: r2(input.entryCheckM),
    cumulativeFundInvestedM: cumulativeInvestedM,
    ownershipBeforePct: 0,
    ownershipAfterPct: currentOwnPct,
    formula: `$${r2(input.entryCheckM)}M / ($${r2(input.preMoneyValuationM)}M + $${r2(input.entryCheckM)}M) = ${currentOwnPct}%`,
  });

  for (const r of input.followOnRounds ?? []) {
    if (!isValidNumber(r.raiseM) || !isValidNumber(r.preMoneyM) || r.raiseM <= 0 || r.preMoneyM <= 0) {
      continue;
    }
    const postM = r2(r.preMoneyM + r.raiseM);
    const poolPct = Math.max(0, Math.min(25, r.optionPoolRefreshPct ?? 0));
    const ownershipBeforePct = currentOwnPct;

    // Option pool refresh dilutes existing holders prior to new money
    const afterPoolPct = ownershipBeforePct * (1 - poolPct / 100);
    // New round dilution factor = preMoney / postMoney
    const roundRetentionFactor = r.preMoneyM / postM;
    const dilutedExistingPct = afterPoolPct * roundRetentionFactor;

    let fundCheckM = 0;
    if (isValidNumber(r.customCheckM) && r.customCheckM > 0) {
      fundCheckM = Math.min(r.raiseM, r.customCheckM);
    } else if (r.participateProRata) {
      // Exact pro-rata check needed to defend afterPool ownership
      fundCheckM = r2((afterPoolPct / 100) * r.raiseM);
    }

    const purchasedOwnershipPct = (fundCheckM / postM) * 100;
    currentOwnPct = r2(dilutedExistingPct + purchasedOwnershipPct);
    cumulativeInvestedM = r2(cumulativeInvestedM + fundCheckM);

    rounds.push({
      roundName: r.name,
      preMoneyM: r2(r.preMoneyM),
      raiseM: r2(r.raiseM),
      postMoneyM: postM,
      newInvestorDilutionPct: r2((r.raiseM / postM) * 100),
      optionPoolDilutionPct: poolPct,
      fundCheckThisRoundM: r2(fundCheckM),
      cumulativeFundInvestedM: cumulativeInvestedM,
      ownershipBeforePct: r2(ownershipBeforePct),
      ownershipAfterPct: currentOwnPct,
      formula: `(${r2(ownershipBeforePct)}% * (1 - ${poolPct}%) * (${r2(r.preMoneyM)}/${postM})) + (${r2(fundCheckM)}/${postM}) = ${currentOwnPct}%`,
    });
  }

  const totalDilutionPct =
    entryOwnPct > 0 ? r2(((entryOwnPct - currentOwnPct) / entryOwnPct) * 100) : 0;

  return {
    valid: true,
    entryOwnershipPct: entryOwnPct,
    finalOwnershipPct: currentOwnPct,
    totalDilutionPct,
    totalFundInvestedM: cumulativeInvestedM,
    rounds,
    formulaSummary:
      'Each subsequent round multiplies prior ownership by (1 - OptionPoolRefresh%) * (PreMoney / PostMoney) + (ProRataCheck / PostMoney).',
  };
}

function computeNetProceedsAndIrr(
  grossProceedsM: number,
  investedM: number,
  horizonYears: number,
  carryPct: number,
  feeDragPct: number
): { grossMoic: number; netProceedsM: number; netMoic: number; netIrrPct: number } {
  const grossMoic = investedM > 0 ? r2(grossProceedsM / investedM) : 0;
  const feeAmount = investedM * (feeDragPct / 100);
  const netBeforeCarry = Math.max(0, grossProceedsM - feeAmount);
  const profit = Math.max(0, netBeforeCarry - investedM);
  const carry = profit * (carryPct / 100);
  const netProceedsM = r2(Math.max(0, netBeforeCarry - carry));
  const netMoic = investedM > 0 ? r2(netProceedsM / investedM) : 0;
  const netIrrPct =
    investedM > 0 && horizonYears > 0 && netProceedsM > 0
      ? r1((Math.pow(netProceedsM / investedM, 1 / horizonYears) - 1) * 100)
      : -100;
  return { grossMoic, netProceedsM, netMoic, netIrrPct };
}

/**
 * Base / Upside / Downside Exit Scenarios + 5x5 Sensitivity Matrix (Exit Multiple x ARR Growth -> MOIC & Net IRR).
 */
export function computeExitScenariosAndMatrix(params: {
  currentArrM: number | null;
  finalOwnershipPct: number | null;
  totalFundInvestedM: number | null;
  horizonYears?: number;
  baseArrCagrPct?: number;
  baseExitMultiple?: number;
  carryPct?: number;
  feeDragPct?: number;
  exitMultiples?: number[];
  arrGrowthRatesPct?: number[];
}): { scenarios: ExitScenarioResult[]; sensitivityMatrix: SensitivityMatrixResult } {
  const horizonYears = Math.max(1, Math.min(12, Math.round(params.horizonYears ?? 5)));
  const carryPct = Math.max(0, Math.min(35, params.carryPct ?? 20));
  const feeDragPct = Math.max(0, Math.min(25, params.feeDragPct ?? 10)); // 2% * 5yr illustrative LP fee drag
  const baseCagr = isValidNumber(params.baseArrCagrPct) ? params.baseArrCagrPct : 60;
  const baseMult = isValidNumber(params.baseExitMultiple) ? params.baseExitMultiple : 10;

  const exitMultiples =
    params.exitMultiples && params.exitMultiples.length === 5
      ? params.exitMultiples
      : [
          r1(Math.max(2, baseMult * 0.5)),
          r1(Math.max(3, baseMult * 0.75)),
          r1(baseMult),
          r1(baseMult * 1.25),
          r1(baseMult * 1.5),
        ];

  const arrGrowthRatesPct =
    params.arrGrowthRatesPct && params.arrGrowthRatesPct.length === 5
      ? params.arrGrowthRatesPct
      : [
          Math.max(10, Math.round(baseCagr * 0.5)),
          Math.max(15, Math.round(baseCagr * 0.75)),
          Math.round(baseCagr),
          Math.round(baseCagr * 1.25),
          Math.round(baseCagr * 1.5),
        ];

  const missingInputs: string[] = [];
  if (!isValidNumber(params.currentArrM) || params.currentArrM <= 0) missingInputs.push('currentArrM');
  if (!isValidNumber(params.finalOwnershipPct) || params.finalOwnershipPct <= 0)
    missingInputs.push('finalOwnershipPct');
  if (!isValidNumber(params.totalFundInvestedM) || params.totalFundInvestedM <= 0)
    missingInputs.push('totalFundInvestedM');

  const scenarioDefs: Array<{
    id: 'downside' | 'base' | 'upside';
    label: string;
    cagr: number;
    mult: number;
  }> = [
    { id: 'downside', label: 'Downside Case', cagr: arrGrowthRatesPct[0], mult: exitMultiples[0] },
    { id: 'base', label: 'Base Case', cagr: arrGrowthRatesPct[2], mult: exitMultiples[2] },
    { id: 'upside', label: 'Upside Case', cagr: arrGrowthRatesPct[4], mult: exitMultiples[4] },
  ];

  const matrixFormula = `Terminal ARR = Current ARR * (1 + CAGR)^${horizonYears}; Exit Val = Terminal ARR * Multiple; Gross Proceeds = Exit Val * Final Ownership%; Net Proceeds = Gross - ${feeDragPct}% Fee Drag - ${carryPct}% Carry on Profit; Net IRR = (Net MOIC^(1/${horizonYears}) - 1).`;

  if (missingInputs.length > 0) {
    return {
      scenarios: scenarioDefs.map((s) => ({
        id: s.id,
        label: s.label,
        horizonYears,
        arrCagrPct: s.cagr,
        exitMultiple: s.mult,
        terminalArrM: null,
        exitValuationM: null,
        grossFundProceedsM: null,
        netFundProceedsM: null,
        grossMoic: null,
        netMoic: null,
        netIrrPct: null,
        formula: `Unavailable — missing required inputs: ${missingInputs.join(', ')}.`,
      })),
      sensitivityMatrix: {
        valid: false,
        horizonYears,
        carryPct,
        feeDragPct,
        exitMultiples,
        arrGrowthRatesPct,
        rows: exitMultiples.map((m) =>
          arrGrowthRatesPct.map((g) => ({
            exitMultiple: m,
            arrCagrPct: g,
            terminalArrM: null,
            exitValuationM: null,
            grossMoic: null,
            netMoic: null,
            netIrrPct: null,
          }))
        ),
        formula: matrixFormula,
        missingInputs,
      },
    };
  }

  const arr0 = params.currentArrM!;
  const ownFrac = params.finalOwnershipPct! / 100;
  const invM = params.totalFundInvestedM!;

  const scenarios: ExitScenarioResult[] = scenarioDefs.map((s) => {
    const terminalArrM = r2(arr0 * Math.pow(1 + s.cagr / 100, horizonYears));
    const exitValuationM = r2(terminalArrM * s.mult);
    const grossFundProceedsM = r2(exitValuationM * ownFrac);
    const net = computeNetProceedsAndIrr(grossFundProceedsM, invM, horizonYears, carryPct, feeDragPct);
    return {
      id: s.id,
      label: s.label,
      horizonYears,
      arrCagrPct: s.cagr,
      exitMultiple: s.mult,
      terminalArrM,
      exitValuationM,
      grossFundProceedsM,
      netFundProceedsM: net.netProceedsM,
      grossMoic: net.grossMoic,
      netMoic: net.netMoic,
      netIrrPct: net.netIrrPct,
      formula: `$${arr0}M * (1 + ${s.cagr}%)^${horizonYears} = $${terminalArrM}M ARR * ${s.mult}x = $${exitValuationM}M EV -> ${r2(ownFrac * 100)}% = $${grossFundProceedsM}M Gross (${net.grossMoic}x) / $${net.netProceedsM}M Net (${net.netMoic}x, ${net.netIrrPct}% Net IRR)`,
    };
  });

  const rows: SensitivityCell[][] = exitMultiples.map((mult) =>
    arrGrowthRatesPct.map((cagr) => {
      const terminalArrM = r2(arr0 * Math.pow(1 + cagr / 100, horizonYears));
      const exitValuationM = r2(terminalArrM * mult);
      const grossProceedsM = exitValuationM * ownFrac;
      const net = computeNetProceedsAndIrr(grossProceedsM, invM, horizonYears, carryPct, feeDragPct);
      return {
        exitMultiple: mult,
        arrCagrPct: cagr,
        terminalArrM,
        exitValuationM,
        grossMoic: net.grossMoic,
        netMoic: net.netMoic,
        netIrrPct: net.netIrrPct,
      };
    })
  );

  return {
    scenarios,
    sensitivityMatrix: {
      valid: true,
      horizonYears,
      carryPct,
      feeDragPct,
      exitMultiples,
      arrGrowthRatesPct,
      rows,
      formula: matrixFormula,
      missingInputs: [],
    },
  };
}

/**
 * Bottom-Up vs Top-Down Market Sizing Comparator.
 * Rejects unsubstantiated vendor top-down TAMs and returns UNKNOWN if bottom-up inputs are missing.
 */
export function computeMarketSizingComparison(input: MarketSizingInput): MarketSizingResult {
  const claimedB = isValidNumber(input.claimedTopDownTamB) && input.claimedTopDownTamB > 0
    ? r2(input.claimedTopDownTamB)
    : null;
  const buyers = isValidNumber(input.targetBuyersCount) && input.targetBuyersCount > 0
    ? Math.round(input.targetBuyersCount)
    : null;
  const acv = isValidNumber(input.annualAcvUsd) && input.annualAcvUsd > 0
    ? r2(input.annualAcvUsd)
    : null;
  const samShare = isValidNumber(input.serviceableSharePct) && input.serviceableSharePct > 0
    ? Math.min(100, input.serviceableSharePct)
    : null;
  const somShare = isValidNumber(input.obtainableSharePct) && input.obtainableSharePct > 0
    ? Math.min(100, input.obtainableSharePct)
    : null;

  const missingInputs: string[] = [];
  if (buyers === null) missingInputs.push('targetBuyersCount');
  if (acv === null) missingInputs.push('annualAcvUsd');

  const formulas = {
    tam: 'Bottom-Up TAM ($M) = (Target Buyers * Annual ACV $) / 1,000,000',
    sam: 'Bottom-Up SAM ($M) = Bottom-Up TAM * Serviceable Segment Share %',
    som: 'Bottom-Up SOM ($M) = Bottom-Up SAM * Realistic 5Y Obtainable Share %',
    inflationRatio: 'Inflation Ratio = (Claimed Top-Down TAM $B * 1,000) / Bottom-Up TAM $M',
  };

  if (buyers === null || acv === null) {
    return {
      claimedTopDownTamB: claimedB,
      bottomUpTamM: null,
      bottomUpSamM: null,
      bottomUpSomM: null,
      inflationRatio: null,
      unsupportedTopDownTam: claimedB !== null,
      verdict: claimedB !== null ? 'UNSUPPORTED_TOP_DOWN_TAM' : 'UNKNOWN',
      formulas,
      explanation:
        claimedB !== null
          ? `Deck cites a $${claimedB}B top-down TAM without verifiable bottom-up customer count & ACV inputs (${missingInputs.join(', ')} missing). Treat top-down TAM as unsupported.`
          : `Missing bottom-up customer count and ACV (${missingInputs.join(', ')}); refusing to fabricate market sizing.`,
      missingInputs,
    };
  }

  const bottomUpTamM = r2((buyers * acv) / 1_000_000);
  const bottomUpSamM = samShare !== null ? r2(bottomUpTamM * (samShare / 100)) : null;
  const bottomUpSomM =
    bottomUpSamM !== null && somShare !== null ? r2(bottomUpSamM * (somShare / 100)) : null;

  if (claimedB === null) {
    return {
      claimedTopDownTamB: null,
      bottomUpTamM,
      bottomUpSamM,
      bottomUpSomM,
      inflationRatio: null,
      unsupportedTopDownTam: false,
      verdict: 'CREDIBLE',
      formulas,
      explanation: `Bottom-up addressable TAM independently calculated at $${bottomUpTamM}M (${buyers.toLocaleString('en-US')} buyers × $${acv.toLocaleString('en-US')} ACV). No top-down vendor report claimed.`,
      missingInputs: [],
    };
  }

  const inflationRatio = bottomUpTamM > 0 ? r2((claimedB * 1000) / bottomUpTamM) : 999;
  const unsupportedTopDownTam = inflationRatio > 5;
  const verdict: MarketSizingResult['verdict'] =
    inflationRatio > 5
      ? 'UNSUPPORTED_TOP_DOWN_TAM'
      : inflationRatio > 2.2
        ? 'STRETCHED'
        : 'CREDIBLE';

  const explanation = unsupportedTopDownTam
    ? `Claimed $${claimedB}B top-down TAM (${input.topDownSource || 'vendor report'}) is ${inflationRatio}x higher than realistic bottom-up TAM ($${bottomUpTamM}M = ${buyers.toLocaleString('en-US')} buyers × $${acv.toLocaleString('en-US')} ACV). Reject top-down framing.`
    : verdict === 'STRETCHED'
      ? `Claimed $${claimedB}B TAM is ${inflationRatio}x bottom-up TAM ($${bottomUpTamM}M) — requires clear multi-product expansion proof.`
      : `Claimed $${claimedB}B TAM aligns within ${inflationRatio}x of bottom-up addressable TAM ($${bottomUpTamM}M).`;

  return {
    claimedTopDownTamB: claimedB,
    bottomUpTamM,
    bottomUpSamM,
    bottomUpSomM,
    inflationRatio,
    unsupportedTopDownTam,
    verdict,
    formulas,
    explanation,
    missingInputs: [],
  };
}

/**
 * Full Financial Intelligence & Sensitivity Lab Orchestrator.
 */
export function runFinancialLab(params: {
  inputs: FinancialLabInputs;
  capTable: CapTableInput;
  horizonYears?: number;
  baseArrCagrPct?: number;
  baseExitMultiple?: number;
  carryPct?: number;
  feeDragPct?: number;
  exitMultiples?: number[];
  arrGrowthRatesPct?: number[];
  marketSizing?: MarketSizingInput;
}): FinancialLabResult {
  const { metrics, metricList, variances, unknownMetricKeys } = computeFinancialMetrics(params.inputs);
  const capTable = computeCapTableDilution(params.capTable);
  const currentArrForModel = isValidNumber(params.inputs.currentArrM)
    ? params.inputs.currentArrM
    : isValidNumber(params.inputs.annualRevenueM)
      ? params.inputs.annualRevenueM
      : null;

  const { scenarios, sensitivityMatrix } = computeExitScenariosAndMatrix({
    currentArrM: currentArrForModel,
    finalOwnershipPct: capTable.finalOwnershipPct,
    totalFundInvestedM: capTable.totalFundInvestedM,
    horizonYears: params.horizonYears,
    baseArrCagrPct: params.baseArrCagrPct,
    baseExitMultiple: params.baseExitMultiple,
    carryPct: params.carryPct,
    feeDragPct: params.feeDragPct,
    exitMultiples: params.exitMultiples,
    arrGrowthRatesPct: params.arrGrowthRatesPct,
  });

  const marketSizing = computeMarketSizingComparison(params.marketSizing ?? {});

  return {
    generatedAt: new Date().toISOString(),
    metrics,
    metricList,
    variances,
    unknownMetricKeys,
    capTable,
    scenarios,
    sensitivityMatrix,
    marketSizing,
  };
}
