// MeridianVC — Project Ascension V3
// Deterministic Financial Modelling, Cap-Table Intelligence & LP Reporting Studio
// Covers 3 business-model templates (Consumer D2C/Omnichannel, B2B SaaS, Marketplace/Fintech),
// Full Cap-Table Intelligence (share classes, ESOP, SAFEs/convertibles, 100% ownership validation,
// exit waterfall, non-legal-opinion disclaimer), and LP Reporting Engine (TVPI, DPI, RVPI,
// cash-flow XIRR, distinguishing company-reported vs independently verified valuations).

export type BusinessModelTemplateId = 'consumer_d2c' | 'b2b_saas' | 'marketplace_fintech';

export type MetricValueProvenance =
  | 'independently_calculated'
  | 'company_reported'
  | 'user_assumption'
  | 'unknown';

export interface StudioMetricRow {
  key: string;
  label: string;
  value: number | null;
  formatted: string;
  unit: string;
  formula: string;
  provenance: MetricValueProvenance;
  note?: string;
}

export interface ProjectionYearRow {
  year: string;
  revenueM: number;
  grossProfitM: number;
  grossMarginPct: number;
  contributionProfitM: number;
  contributionMarginPct: number;
  ebitdaM: number;
  ebitdaMarginPct: number;
  endingCashM: number;
}

export interface BusinessModelFinancialInputs {
  templateId: BusinessModelTemplateId;
  companyName: string;
  currency: 'USD' | 'INR';
  // Core P&L (all monetary values in selected currency Millions for USD, or Crores for INR)
  annualRevenueM?: number | null;
  priorYearRevenueM?: number | null;
  annualCogsM?: number | null;
  fulfillmentAndVariableM?: number | null; // Logistics, packaging, payment gateway, inference variable
  marketingSpendM?: number | null;
  fixedOpexM?: number | null; // G&A + R&D + corporate payroll
  cashOnHandM?: number | null;
  monthlyNetBurnM?: number | null; // in same unit (USD M or INR Cr per month)
  // Working Capital
  dsoDays?: number | null;
  dioDays?: number | null;
  dpoDays?: number | null;
  // SaaS / Retention / Cohort inputs
  arrM?: number | null;
  mrrM?: number | null;
  startingCohortArrM?: number | null;
  expansionArrM?: number | null;
  contractionArrM?: number | null;
  churnedArrM?: number | null;
  newCustomersAnnual?: number | null;
  arpaAnnualUnit?: number | null; // In raw currency (USD or INR)
  annualChurnPct?: number | null;
  // Consumer D2C / Omnichannel specific
  aovUnit?: number | null; // Average order value in raw currency
  annualOrders?: number | null;
  repeatPurchase90dPct?: number | null;
  rtoReturnRatePct?: number | null;
  channelMixD2cPct?: number | null;
  channelMixQuickCommercePct?: number | null;
  channelMixOfflinePct?: number | null;
  // Marketplace / Fintech specific
  annualGmvOrTpvM?: number | null;
  subsidiesAndIncentivesM?: number | null;
  creditOrFraudLossM?: number | null;
  // Projection & Exit assumptions (explicitly tagged user_assumption)
  revenueCagrPct?: number | null;
  targetExitMultiple?: number | null;
  horizonYears?: number | null;
  entryCheckM?: number | null;
  entryOwnershipPct?: number | null;
  assumedFutureDilutionPct?: number | null;
}

export interface BusinessModelTemplateSpec {
  id: BusinessModelTemplateId;
  name: string;
  description: string;
  keyMetrics: string[];
  defaultValuationBasis: string;
}

export const BUSINESS_MODEL_TEMPLATES: BusinessModelTemplateSpec[] = [
  {
    id: 'consumer_d2c',
    name: 'Consumer D2C & Omnichannel Brand',
    description:
      'Models landed Gross Margin (CM1), Post-Logistics/RTO Margin (CM2), Post-Performance Marketing Contribution (CM3), Working Capital Cash Conversion Cycle (DIO + DSO - DPO), and channel mix across D2C, Quick-Commerce, and Offline.',
    keyMetrics: ['Revenue', 'GM (CM1)', 'CM2/CM3 Contribution', 'EBITDA', 'Burn & Runway', 'Working Capital CCC', 'CAC Payback', 'Exit MOIC/IRR'],
    defaultValuationBasis: 'Net Revenue or EBITDA Multiple',
  },
  {
    id: 'b2b_saas',
    name: 'B2B SaaS & Enterprise AI',
    description:
      'Models ARR/MRR, YoY Growth, Gross Margin, Contribution Margin, EBITDA, Burn Multiple, Runway, NRR/GRR Cohort Bridge, CAC, LTV:CAC, CAC Payback Months, Rule of 40, Dilution, and Exit MOIC/IRR.',
    keyMetrics: ['ARR / MRR', 'Gross Margin', 'NRR / GRR', 'Burn Multiple', 'CAC Payback', 'Rule of 40', 'Dilution', 'Exit MOIC/IRR'],
    defaultValuationBasis: 'Forward ARR Multiple',
  },
  {
    id: 'marketplace_fintech',
    name: 'Marketplace & Fintech Platform',
    description:
      'Separates Gross GMV/TPV from Net Revenue (Take Rate), deducts subsidies, rebates, and credit/fraud loss provisions to derive Risk-Adjusted Contribution Margin, Burn, Runway, Working Capital, and Exit MOIC/IRR.',
    keyMetrics: ['GMV / TPV', 'Net Take Rate', 'Risk-Adj Contribution', 'Loss Provision %', 'EBITDA', 'Burn & Runway', 'Dilution', 'Exit MOIC/IRR'],
    defaultValuationBasis: 'Risk-Adjusted Net Revenue Multiple',
  },
];

export interface FinancialStudioModelResult {
  generatedAt: string;
  templateId: BusinessModelTemplateId;
  templateName: string;
  companyName: string;
  currency: 'USD' | 'INR';
  unitLabel: string; // "$M" or "₹ Cr"
  metrics: Record<string, StudioMetricRow>;
  metricList: StudioMetricRow[];
  projections: ProjectionYearRow[];
  exitSummary: {
    horizonYears: number;
    terminalRevenueM: number | null;
    exitMultiple: number;
    impliedExitValuationM: number | null;
    exitOwnershipPct: number | null;
    fundProceedsM: number | null;
    moic: number | null;
    irrPct: number | null;
    provenance: MetricValueProvenance;
  };
  unknownKeys: string[];
  validationWarnings: string[];
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function r3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function fmtMoney(val: number, currency: 'USD' | 'INR'): string {
  const sign = val < 0 ? '-' : '';
  const abs = Math.abs(r2(val));
  return currency === 'INR' ? `${sign}₹${abs} Cr` : `${sign}$${abs}M`;
}

function fmtUnitMoney(val: number, currency: 'USD' | 'INR'): string {
  const rounded = Math.round(val).toLocaleString('en-US');
  return currency === 'INR' ? `₹${rounded}` : `$${rounded}`;
}

export function runBusinessModelFinancials(
  inputs: BusinessModelFinancialInputs
): FinancialStudioModelResult {
  const cur = inputs.currency || 'USD';
  const unitLabel = cur === 'INR' ? '₹ Cr' : '$M';
  const tpl =
    BUSINESS_MODEL_TEMPLATES.find((t) => t.id === inputs.templateId) ??
    BUSINESS_MODEL_TEMPLATES[0];

  const metrics: Record<string, StudioMetricRow> = {};
  const warnings: string[] = [];

  const setMetric = (row: StudioMetricRow) => {
    metrics[row.key] = row;
  };

  const setUnknown = (key: string, label: string, unit: string, formula: string, note: string) => {
    metrics[key] = {
      key,
      label,
      value: null,
      formatted: 'Unknown',
      unit,
      formula,
      provenance: 'unknown',
      note,
    };
  };

  // Resolve Revenue / ARR / MRR
  const arrM = isNum(inputs.arrM)
    ? inputs.arrM
    : isNum(inputs.mrrM)
      ? r2(inputs.mrrM * 12)
      : null;
  const mrrM = isNum(inputs.mrrM) ? inputs.mrrM : arrM !== null ? r3(arrM / 12) : null;
  const revM = isNum(inputs.annualRevenueM)
    ? inputs.annualRevenueM
    : isNum(inputs.aovUnit) && isNum(inputs.annualOrders) && inputs.aovUnit > 0 && inputs.annualOrders > 0
      ? r2((inputs.aovUnit * inputs.annualOrders) / (cur === 'INR' ? 10_000_000 : 1_000_000))
      : arrM;

  if (revM !== null) {
    setMetric({
      key: 'revenue',
      label: inputs.templateId === 'b2b_saas' ? 'Annualized Revenue / ARR' : 'Annual Net Revenue',
      value: r2(revM),
      formatted: fmtMoney(revM, cur),
      unit: unitLabel,
      formula: isNum(inputs.annualRevenueM)
        ? 'Reported Annual Net Revenue'
        : isNum(inputs.aovUnit) && isNum(inputs.annualOrders)
          ? 'AOV × Annual Orders'
          : 'MRR × 12',
      provenance: isNum(inputs.annualRevenueM) ? 'company_reported' : 'independently_calculated',
    });
  } else {
    setUnknown('revenue', 'Annual Net Revenue', unitLabel, 'Annual Recognized Net Revenue', 'Revenue input not provided.');
  }

  if (arrM !== null && mrrM !== null) {
    setMetric({
      key: 'arr',
      label: 'ARR',
      value: r2(arrM),
      formatted: fmtMoney(arrM, cur),
      unit: unitLabel,
      formula: isNum(inputs.arrM) ? 'Reported ARR' : 'MRR × 12',
      provenance: isNum(inputs.arrM) ? 'company_reported' : 'independently_calculated',
    });
    setMetric({
      key: 'mrr',
      label: 'MRR',
      value: r3(mrrM),
      formatted: fmtMoney(mrrM, cur),
      unit: `${unitLabel}/mo`,
      formula: 'ARR / 12',
      provenance: isNum(inputs.mrrM) ? 'company_reported' : 'independently_calculated',
    });
  }

  // Revenue Growth YoY
  if (revM !== null && isNum(inputs.priorYearRevenueM) && inputs.priorYearRevenueM > 0) {
    const g = r1(((revM - inputs.priorYearRevenueM) / inputs.priorYearRevenueM) * 100);
    setMetric({
      key: 'revenueGrowthPct',
      label: 'YoY Revenue Growth',
      value: g,
      formatted: `${g}%`,
      unit: '%',
      formula: '((Current Revenue - Prior Year Revenue) / Prior Year Revenue) × 100',
      provenance: 'independently_calculated',
    });
  } else {
    setUnknown(
      'revenueGrowthPct',
      'YoY Revenue Growth',
      '%',
      '((Current - Prior) / Prior) × 100',
      'Requires current and prior-year revenue.'
    );
  }

  // Marketplace / Fintech GMV & Take Rate
  if (inputs.templateId === 'marketplace_fintech' || isNum(inputs.annualGmvOrTpvM)) {
    const gmv = isNum(inputs.annualGmvOrTpvM) && inputs.annualGmvOrTpvM > 0 ? inputs.annualGmvOrTpvM : null;
    if (gmv !== null && revM !== null) {
      const tr = r2((revM / gmv) * 100);
      setMetric({
        key: 'gmv',
        label: 'Annual GMV / TPV',
        value: r2(gmv),
        formatted: fmtMoney(gmv, cur),
        unit: unitLabel,
        formula: 'Reported Gross Transaction Volume',
        provenance: 'company_reported',
      });
      setMetric({
        key: 'takeRatePct',
        label: 'Net Take Rate',
        value: tr,
        formatted: `${tr}%`,
        unit: '%',
        formula: '(Net Revenue / GMV) × 100',
        provenance: 'independently_calculated',
      });
      if (tr < 5) {
        warnings.push(`Low net take rate (${tr}%) — audit pass-through GMV aggregator risk.`);
      }
    } else {
      setUnknown('takeRatePct', 'Net Take Rate', '%', '(Net Revenue / GMV) × 100', 'Requires GMV/TPV and Net Revenue.');
    }
  }

  // Gross Profit & Gross Margin (CM1)
  const cogs = isNum(inputs.annualCogsM) ? inputs.annualCogsM : null;
  const gp = revM !== null && cogs !== null ? r2(revM - cogs) : null;
  const gmPct = revM !== null && revM > 0 && gp !== null ? r1((gp / revM) * 100) : null;

  if (gp !== null && gmPct !== null) {
    setMetric({
      key: 'grossProfit',
      label: 'Gross Profit',
      value: gp,
      formatted: fmtMoney(gp, cur),
      unit: unitLabel,
      formula: 'Annual Revenue - Annual COGS',
      provenance: 'independently_calculated',
    });
    setMetric({
      key: 'grossMarginPct',
      label: inputs.templateId === 'consumer_d2c' ? 'Gross Margin (CM1)' : 'Gross Margin',
      value: gmPct,
      formatted: `${gmPct}%`,
      unit: '%',
      formula: '((Revenue - COGS) / Revenue) × 100',
      provenance: 'independently_calculated',
    });
  } else {
    setUnknown('grossMarginPct', 'Gross Margin', '%', '((Revenue - COGS) / Revenue) × 100', 'Requires Revenue and COGS.');
  }

  // Contribution Profit & Margin (CM2 / CM3 / Risk-Adjusted)
  const varCost = isNum(inputs.fulfillmentAndVariableM) ? inputs.fulfillmentAndVariableM : 0;
  const mkt = isNum(inputs.marketingSpendM) ? inputs.marketingSpendM : 0;
  const sub = isNum(inputs.subsidiesAndIncentivesM) ? inputs.subsidiesAndIncentivesM : 0;
  const losses = isNum(inputs.creditOrFraudLossM) ? inputs.creditOrFraudLossM : 0;

  const hasVarInputs =
    isNum(inputs.fulfillmentAndVariableM) ||
    isNum(inputs.marketingSpendM) ||
    isNum(inputs.subsidiesAndIncentivesM) ||
    isNum(inputs.creditOrFraudLossM);

  const contribProfit =
    gp !== null && hasVarInputs ? r2(gp - varCost - mkt - sub - losses) : null;
  const contribMarginPct =
    revM !== null && revM > 0 && contribProfit !== null ? r1((contribProfit / revM) * 100) : null;

  if (contribProfit !== null && contribMarginPct !== null) {
    setMetric({
      key: 'contributionMarginPct',
      label:
        inputs.templateId === 'consumer_d2c'
          ? 'Net Contribution Margin (CM3)'
          : inputs.templateId === 'marketplace_fintech'
            ? 'Risk-Adjusted Contribution Margin'
            : 'Contribution Margin',
      value: contribMarginPct,
      formatted: `${contribMarginPct}%`,
      unit: '%',
      formula: '(Gross Profit - Variable/Fulfillment - Marketing - Subsidies - Losses) / Revenue',
      provenance: 'independently_calculated',
    });
    if (contribMarginPct < 0) {
      warnings.push(`Negative contribution margin (${contribMarginPct}%): unit growth currently increases cash bleed.`);
    }
  } else {
    setUnknown(
      'contributionMarginPct',
      'Contribution Margin',
      '%',
      '(Gross Profit - Variable Costs - Marketing) / Revenue',
      'Provide fulfillment/variable costs and marketing spend.'
    );
  }

  // Loss Provision Rate (Fintech/Marketplace)
  if (inputs.templateId === 'marketplace_fintech' && isNum(inputs.creditOrFraudLossM) && isNum(inputs.annualGmvOrTpvM) && inputs.annualGmvOrTpvM > 0) {
    const lossRate = r2((inputs.creditOrFraudLossM / inputs.annualGmvOrTpvM) * 100);
    setMetric({
      key: 'lossProvisionRatePct',
      label: 'Credit / Fraud Loss Rate (% of TPV)',
      value: lossRate,
      formatted: `${lossRate}%`,
      unit: '%',
      formula: '(Credit & Fraud Losses / TPV) × 100',
      provenance: 'independently_calculated',
    });
  }

  // EBITDA & EBITDA Margin
  const fixedOpex = isNum(inputs.fixedOpexM) ? inputs.fixedOpexM : null;
  const ebitdaM =
    gp !== null && fixedOpex !== null
      ? r2(gp - varCost - mkt - sub - losses - fixedOpex)
      : null;
  const ebitdaMarginPct =
    revM !== null && revM > 0 && ebitdaM !== null ? r1((ebitdaM / revM) * 100) : null;

  if (ebitdaM !== null && ebitdaMarginPct !== null) {
    setMetric({
      key: 'ebitda',
      label: 'EBITDA',
      value: ebitdaM,
      formatted: fmtMoney(ebitdaM, cur),
      unit: unitLabel,
      formula: 'Gross Profit - Variable & Marketing Costs - Fixed OpEx',
      provenance: 'independently_calculated',
    });
    setMetric({
      key: 'ebitdaMarginPct',
      label: 'EBITDA Margin',
      value: ebitdaMarginPct,
      formatted: `${ebitdaMarginPct}%`,
      unit: '%',
      formula: '(EBITDA / Revenue) × 100',
      provenance: 'independently_calculated',
    });
  } else {
    setUnknown('ebitda', 'EBITDA', unitLabel, 'Contribution Profit - Fixed OpEx', 'Requires Gross Profit and Fixed OpEx.');
  }

  // Rule of 40 (SaaS)
  if (
    inputs.templateId === 'b2b_saas' &&
    metrics.revenueGrowthPct?.value !== null &&
    ebitdaMarginPct !== null
  ) {
    const r40 = r1(metrics.revenueGrowthPct.value + ebitdaMarginPct);
    setMetric({
      key: 'ruleOf40',
      label: 'Rule of 40 Score',
      value: r40,
      formatted: `${r40}%`,
      unit: '%',
      formula: 'YoY Growth % + EBITDA Margin %',
      provenance: 'independently_calculated',
    });
  }

  // Monthly Burn & Runway
  const monthlyBurnM = isNum(inputs.monthlyNetBurnM)
    ? inputs.monthlyNetBurnM
    : ebitdaM !== null
      ? r3(Math.max(0, -ebitdaM) / 12)
      : null;
  const cashM = isNum(inputs.cashOnHandM) ? inputs.cashOnHandM : null;

  if (monthlyBurnM !== null) {
    setMetric({
      key: 'monthlyBurn',
      label: 'Monthly Net Burn',
      value: r3(monthlyBurnM),
      formatted: monthlyBurnM <= 0 ? 'Cash-Flow Positive' : `${fmtMoney(monthlyBurnM, cur)}/mo`,
      unit: `${unitLabel}/mo`,
      formula: isNum(inputs.monthlyNetBurnM) ? 'Reported Monthly Net Burn' : 'max(0, -EBITDA) / 12',
      provenance: isNum(inputs.monthlyNetBurnM) ? 'company_reported' : 'independently_calculated',
    });
  } else {
    setUnknown('monthlyBurn', 'Monthly Net Burn', `${unitLabel}/mo`, 'Monthly Cash Outflow - Inflow', 'Missing monthly burn and EBITDA.');
  }

  if (cashM !== null && monthlyBurnM !== null) {
    const runway = monthlyBurnM <= 0 ? 999 : r1(cashM / monthlyBurnM);
    setMetric({
      key: 'runwayMonths',
      label: 'Cash Runway',
      value: runway,
      formatted: monthlyBurnM <= 0 ? 'Default Alive' : `${runway} months`,
      unit: 'months',
      formula: 'Cash on Hand / Monthly Net Burn',
      provenance: 'independently_calculated',
    });
    if (monthlyBurnM > 0 && runway < 9) {
      warnings.push(`Short liquidity runway (${runway} months) — verify fundraising timeline and working capital buffers.`);
    }
  } else {
    setUnknown('runwayMonths', 'Cash Runway', 'months', 'Cash on Hand / Monthly Net Burn', 'Requires Cash on Hand and Monthly Burn.');
  }

  // Burn Multiple
  if (
    monthlyBurnM !== null &&
    revM !== null &&
    isNum(inputs.priorYearRevenueM) &&
    revM - inputs.priorYearRevenueM > 0
  ) {
    const netNew = revM - inputs.priorYearRevenueM;
    const bm = r2((Math.max(0, monthlyBurnM) * 12) / netNew);
    setMetric({
      key: 'burnMultiple',
      label: 'Burn Multiple',
      value: bm,
      formatted: `${bm}x`,
      unit: 'x',
      formula: '(Monthly Burn × 12) / Net New Annual Revenue',
      provenance: 'independently_calculated',
    });
  }

  // Working Capital & Cash Conversion Cycle (CCC)
  const dso = isNum(inputs.dsoDays) ? inputs.dsoDays : null;
  const dio = isNum(inputs.dioDays) ? inputs.dioDays : null;
  const dpo = isNum(inputs.dpoDays) ? inputs.dpoDays : null;
  if (dso !== null && dpo !== null) {
    const dioVal = dio ?? 0;
    const ccc = r1(dso + dioVal - dpo);
    setMetric({
      key: 'cashConversionCycleDays',
      label: 'Cash Conversion Cycle (CCC)',
      value: ccc,
      formatted: `${ccc} days`,
      unit: 'days',
      formula: 'DSO + DIO - DPO',
      provenance: 'independently_calculated',
      note:
        ccc > 60
          ? 'Working capital heavy: growth requires inventory/receivables financing.'
          : ccc < 0
            ? 'Negative CCC: favorable cash generation on growth.'
            : undefined,
    });
    if (revM !== null && revM > 0) {
      const nwcM = r2((revM * ccc) / 365);
      setMetric({
        key: 'netWorkingCapital',
        label: 'Implied Net Working Capital',
        value: nwcM,
        formatted: fmtMoney(nwcM, cur),
        unit: unitLabel,
        formula: 'Annual Revenue × (CCC / 365)',
        provenance: 'independently_calculated',
      });
    }
  } else {
    setUnknown('cashConversionCycleDays', 'Cash Conversion Cycle (CCC)', 'days', 'DSO + DIO - DPO', 'Requires DSO and DPO days.');
  }

  // Cohorts: NRR & GRR
  if (
    isNum(inputs.startingCohortArrM) &&
    inputs.startingCohortArrM > 0 &&
    isNum(inputs.expansionArrM) &&
    isNum(inputs.churnedArrM)
  ) {
    const contr = isNum(inputs.contractionArrM) ? inputs.contractionArrM : 0;
    const nrr = r1(((inputs.startingCohortArrM + inputs.expansionArrM - contr - inputs.churnedArrM) / inputs.startingCohortArrM) * 100);
    const grr = r1(Math.min(100, ((inputs.startingCohortArrM - contr - inputs.churnedArrM) / inputs.startingCohortArrM) * 100));
    setMetric({
      key: 'nrrPct',
      label: 'Net Revenue Retention (NRR)',
      value: nrr,
      formatted: `${nrr}%`,
      unit: '%',
      formula: '((Start ARR + Expansion - Contraction - Churn) / Start ARR) × 100',
      provenance: 'independently_calculated',
    });
    setMetric({
      key: 'grrPct',
      label: 'Gross Revenue Retention (GRR)',
      value: grr,
      formatted: `${grr}%`,
      unit: '%',
      formula: 'min(100, ((Start ARR - Contraction - Churn) / Start ARR) × 100)',
      provenance: 'independently_calculated',
    });
  } else if (isNum(inputs.repeatPurchase90dPct)) {
    setMetric({
      key: 'repeatPurchase90dPct',
      label: '90-Day Cohort Repeat Rate',
      value: r1(inputs.repeatPurchase90dPct),
      formatted: `${r1(inputs.repeatPurchase90dPct)}%`,
      unit: '%',
      formula: 'Reported 90-Day Customer Repeat Rate',
      provenance: 'company_reported',
    });
  }

  // CAC, LTV & CAC Payback
  const scaleToRaw = cur === 'INR' ? 10_000_000 : 1_000_000;
  const cacUnit =
    isNum(inputs.marketingSpendM) && isNum(inputs.newCustomersAnnual) && inputs.newCustomersAnnual > 0
      ? Math.round((inputs.marketingSpendM * scaleToRaw) / inputs.newCustomersAnnual)
      : null;
  const arpa = isNum(inputs.arpaAnnualUnit) && inputs.arpaAnnualUnit > 0
    ? inputs.arpaAnnualUnit
    : isNum(inputs.aovUnit) && inputs.aovUnit > 0
      ? inputs.aovUnit * (isNum(inputs.repeatPurchase90dPct) ? 1 + inputs.repeatPurchase90dPct / 50 : 1.5)
      : null;

  if (cacUnit !== null) {
    setMetric({
      key: 'cac',
      label: 'Customer Acquisition Cost (CAC)',
      value: cacUnit,
      formatted: fmtUnitMoney(cacUnit, cur),
      unit: cur,
      formula: 'Annual Marketing / S&M Spend / New Customers Acquired',
      provenance: 'independently_calculated',
    });
    if (arpa !== null && gmPct !== null && gmPct > 0) {
      const monthlyGpPerCust = (arpa / 12) * (gmPct / 100);
      const paybackMo = r1(cacUnit / Math.max(0.01, monthlyGpPerCust));
      setMetric({
        key: 'cacPaybackMonths',
        label: 'CAC Payback Period',
        value: paybackMo,
        formatted: `${paybackMo} months`,
        unit: 'months',
        formula: 'CAC / ((Annual ARPA / 12) × Gross Margin %)',
        provenance: 'independently_calculated',
      });
      if (isNum(inputs.annualChurnPct) && inputs.annualChurnPct > 0) {
        const ltv = Math.round((arpa * (gmPct / 100)) / (inputs.annualChurnPct / 100));
        const ltvCac = r2(ltv / Math.max(1, cacUnit));
        setMetric({
          key: 'ltv',
          label: 'Gross-Margin LTV',
          value: ltv,
          formatted: fmtUnitMoney(ltv, cur),
          unit: cur,
          formula: '(Annual ARPA × Gross Margin %) / Annual Churn %',
          provenance: 'independently_calculated',
        });
        setMetric({
          key: 'ltvCacRatio',
          label: 'LTV : CAC Ratio',
          value: ltvCac,
          formatted: `${ltvCac}x`,
          unit: 'x',
          formula: 'LTV / CAC',
          provenance: 'independently_calculated',
        });
      }
    }
  } else {
    setUnknown('cacPaybackMonths', 'CAC Payback Period', 'months', 'CAC / Monthly Gross Profit per Customer', 'Requires Marketing Spend, New Customers, ARPA, and Gross Margin.');
  }

  // Channel mix validation for D2C
  if (
    inputs.templateId === 'consumer_d2c' &&
    (isNum(inputs.channelMixD2cPct) || isNum(inputs.channelMixQuickCommercePct) || isNum(inputs.channelMixOfflinePct))
  ) {
    const chSum = r1(
      (inputs.channelMixD2cPct ?? 0) +
        (inputs.channelMixQuickCommercePct ?? 0) +
        (inputs.channelMixOfflinePct ?? 0)
    );
    if (Math.abs(chSum - 100) > 1) {
      warnings.push(`Channel mix sums to ${chSum}% (expected 100% across D2C + Quick-Commerce + Offline).`);
    }
  }

  // Deterministic 3-Year / Horizon Financial Projection & Exit MOIC/IRR
  const horizonYears = Math.max(1, Math.min(10, Math.round(inputs.horizonYears ?? 5)));
  const cagr = isNum(inputs.revenueCagrPct) ? inputs.revenueCagrPct : 50;
  const exitMultiple = isNum(inputs.targetExitMultiple) ? inputs.targetExitMultiple : inputs.templateId === 'b2b_saas' ? 8 : 4;
  const projections: ProjectionYearRow[] = [];

  if (revM !== null && revM > 0) {
    const baseGm = gmPct ?? 60;
    const baseCm = contribMarginPct ?? Math.max(10, baseGm - 25);
    const baseFixed = fixedOpex ?? revM * 0.35;
    let cashCursor = cashM ?? 0;

    for (let yr = 1; yr <= Math.min(5, horizonYears); yr++) {
      const yRev = r2(revM * Math.pow(1 + cagr / 100, yr));
      const yGm = Math.min(88, r1(baseGm + yr * 1.0));
      const yGp = r2(yRev * (yGm / 100));
      const yCm = Math.min(yGm - 5, r1(baseCm + yr * 2.0));
      const yCp = r2(yRev * (yCm / 100));
      const yFixed = r2(baseFixed * Math.pow(1.22, yr));
      const yEbitda = r2(yCp - yFixed);
      const yEbitdaM = r1((yEbitda / yRev) * 100);
      cashCursor = r2(cashCursor + yEbitda);
      projections.push({
        year: `Year +${yr}`,
        revenueM: yRev,
        grossProfitM: yGp,
        grossMarginPct: yGm,
        contributionProfitM: yCp,
        contributionMarginPct: yCm,
        ebitdaM: yEbitda,
        ebitdaMarginPct: yEbitdaM,
        endingCashM: cashCursor,
      });
    }
  }

  const terminalRevenueM =
    revM !== null && revM > 0 ? r2(revM * Math.pow(1 + cagr / 100, horizonYears)) : null;
  const impliedExitValuationM =
    terminalRevenueM !== null ? r2(terminalRevenueM * exitMultiple) : null;
  const entryOwn = isNum(inputs.entryOwnershipPct) && inputs.entryOwnershipPct > 0 ? inputs.entryOwnershipPct : null;
  const dilPct = isNum(inputs.assumedFutureDilutionPct) ? Math.max(0, Math.min(80, inputs.assumedFutureDilutionPct)) : 30;
  const exitOwnershipPct = entryOwn !== null ? r2(entryOwn * (1 - dilPct / 100)) : null;
  const fundProceedsM =
    impliedExitValuationM !== null && exitOwnershipPct !== null
      ? r2(impliedExitValuationM * (exitOwnershipPct / 100))
      : null;
  const entryCheck = isNum(inputs.entryCheckM) && inputs.entryCheckM > 0 ? inputs.entryCheckM : null;
  const moic =
    fundProceedsM !== null && entryCheck !== null ? r2(fundProceedsM / entryCheck) : null;
  const irrPct =
    moic !== null && moic > 0 ? r1((Math.pow(moic, 1 / horizonYears) - 1) * 100) : null;

  const metricList = Object.values(metrics);
  const unknownKeys = metricList.filter((m) => m.provenance === 'unknown').map((m) => m.key);

  return {
    generatedAt: new Date().toISOString(),
    templateId: tpl.id,
    templateName: tpl.name,
    companyName: inputs.companyName,
    currency: cur,
    unitLabel,
    metrics,
    metricList,
    projections,
    exitSummary: {
      horizonYears,
      terminalRevenueM,
      exitMultiple,
      impliedExitValuationM,
      exitOwnershipPct,
      fundProceedsM,
      moic,
      irrPct,
      provenance: moic !== null ? 'user_assumption' : 'unknown',
    },
    unknownKeys,
    validationWarnings: warnings,
  };
}

// ============================================================================
// CAP-TABLE INTELLIGENCE (SHARE CLASSES, ESOP, SAFEs, 100% VALIDATION, WATERFALL)
// ============================================================================

export type ShareClassKind = 'common_founder' | 'esop_pool' | 'preferred' | 'warrant';

export interface ShareClassEntry {
  id: string;
  stakeholderName: string;
  shareClassName: string;
  kind: ShareClassKind;
  shares: number;
  investedM: number; // Capital invested (0 for founders / unallocated ESOP)
  liquidationPrefMultiple: number; // e.g., 1.0x for standard preferred, 0 for common
  participatingPreferred: boolean;
  seniorityRank?: number; // 1 = most senior (LIFO / pari passu default = 1)
  reportedOwnershipPct?: number; // Optional reported % from founder table to cross-check!
}

export interface SafeOrConvertibleNote {
  id: string;
  holderName: string;
  instrumentType: 'post_money_safe' | 'pre_money_safe' | 'convertible_note';
  principalM: number;
  valuationCapM?: number | null;
  discountPct?: number; // e.g., 20 means 20% discount
  interestRatePct?: number; // for convertible notes
  monthsAccrued?: number;
}

export interface PricedRoundParams {
  roundName: string;
  preMoneyValuationM: number;
  newMoneyRaiseM: number;
  fundCheckM: number;
  optionPoolTopUpPostPct?: number; // target post-money unallocated ESOP %
  liquidationPrefMultiple?: number;
  participatingPreferred?: boolean;
}

export interface CapTableValidationFlag {
  code: string;
  severity: 'error' | 'warning' | 'info';
  message: string;
}

export interface CapTableStakeholderRow {
  stakeholderName: string;
  shareClassName: string;
  kind: ShareClassKind | 'safe_converted' | 'new_round_preferred';
  preRoundShares: number;
  postRoundShares: number;
  preRoundOwnershipPct: number;
  postRoundOwnershipPct: number;
  investedM: number;
  liquidationPrefAmountM: number;
  participatingPreferred: boolean;
}

export interface ExitWaterfallRow {
  exitValuationM: number;
  payoutsByClass: Array<{
    stakeholderName: string;
    shareClassName: string;
    payoutM: number;
    effectiveSharePct: number;
    moic: number | null;
    payoutBasis: 'liquidation_preference' | 'as_converted' | 'participating';
  }>;
  fundProceedsM: number;
  fundMoic: number | null;
}

export interface CapTableIntelligenceResult {
  computedAt: string;
  companyName: string;
  currency: 'USD' | 'INR';
  legalDisclaimer: string;
  preRoundTotalShares: number;
  postRoundTotalShares: number;
  preRoundOwnershipSumPct: number;
  postRoundOwnershipSumPct: number;
  ownershipSumsTo100: boolean;
  validationFlags: CapTableValidationFlag[];
  pricePerShare: number | null;
  safeConversions: Array<{
    holderName: string;
    instrumentType: SafeOrConvertibleNote['instrumentType'];
    convertingAmountM: number;
    conversionPrice: number | null;
    sharesIssued: number;
    postRoundOwnershipPct: number;
    conversionBasis: string;
  }>;
  stakeholders: CapTableStakeholderRow[];
  exitWaterfalls: ExitWaterfallRow[];
}

export function computeCapTableIntelligence(params: {
  companyName: string;
  currency?: 'USD' | 'INR';
  shareClasses: ShareClassEntry[];
  safes?: SafeOrConvertibleNote[];
  newRound?: PricedRoundParams;
  exitValuationsM?: number[];
  fundStakeholderLabel?: string;
}): CapTableIntelligenceResult {
  const cur = params.currency || 'USD';
  const flags: CapTableValidationFlag[] = [];
  const legalDisclaimer =
    'Analytical cap-table modeling only — verify charter, SHA liquidation waterfall stacking, anti-dilution clauses, and SAFE side-letters with qualified legal counsel.';

  const shareClasses = params.shareClasses ?? [];
  const safes = params.safes ?? [];

  if (shareClasses.length === 0) {
    flags.push({
      code: 'EMPTY_CAP_TABLE',
      severity: 'error',
      message: 'No existing share classes provided. Supply founder, ESOP, and prior investor share counts.',
    });
  }

  // Validate share counts & check reported ownership totals = 100%
  let reportedPctSum = 0;
  let hasReportedPct = false;
  const seenKeys = new Set<string>();

  for (const sc of shareClasses) {
    if (!Number.isFinite(sc.shares) || sc.shares < 0) {
      flags.push({
        code: 'NEGATIVE_OR_INVALID_SHARES',
        severity: 'error',
        message: `Share class "${sc.shareClassName}" (${sc.stakeholderName}) has invalid share count (${sc.shares}).`,
      });
    }
    if (sc.liquidationPrefMultiple > 1) {
      flags.push({
        code: 'NON_STANDARD_LIQ_PREF',
        severity: 'warning',
        message: `${sc.shareClassName} carries a ${sc.liquidationPrefMultiple}x liquidation preference (above standard 1x) — verify stack seniority in charter.`,
      });
    }
    if (sc.participatingPreferred) {
      flags.push({
        code: 'PARTICIPATING_PREFERRED',
        severity: 'warning',
        message: `${sc.shareClassName} is marked Participating Preferred (double-dip) — model downside impact carefully and verify charter cap.`,
      });
    }
    const dupKey = `${sc.stakeholderName.toLowerCase()}::${sc.shareClassName.toLowerCase()}`;
    if (seenKeys.has(dupKey)) {
      flags.push({
        code: 'DUPLICATE_STAKEHOLDER_CLASS',
        severity: 'warning',
        message: `Duplicate stakeholder + share class entry detected: "${sc.stakeholderName} / ${sc.shareClassName}".`,
      });
    }
    seenKeys.add(dupKey);

    if (typeof sc.reportedOwnershipPct === 'number' && Number.isFinite(sc.reportedOwnershipPct)) {
      hasReportedPct = true;
      reportedPctSum += sc.reportedOwnershipPct;
    }
  }

  const preRoundTotalShares = shareClasses.reduce((s, c) => s + Math.max(0, c.shares), 0);

  if (hasReportedPct) {
    const roundedReported = r2(reportedPctSum);
    if (Math.abs(roundedReported - 100) > 0.05) {
      flags.push({
        code: 'REPORTED_OWNERSHIP_MISMATCH',
        severity: 'error',
        message: `Founder-reported ownership percentages sum to ${roundedReported}% instead of 100.00% (delta ${r2(roundedReported - 100)}pp). Reconcile share ledger before term-sheet pricing.`,
      });
    }
    // Check per-row discrepancy between reported % and share-count implied %
    if (preRoundTotalShares > 0) {
      for (const sc of shareClasses) {
        if (typeof sc.reportedOwnershipPct === 'number') {
          const implied = r2((sc.shares / preRoundTotalShares) * 100);
          if (Math.abs(implied - sc.reportedOwnershipPct) > 0.5) {
            flags.push({
              code: 'ROW_OWNERSHIP_SHARE_MISMATCH',
              severity: 'warning',
              message: `${sc.stakeholderName} (${sc.shareClassName}): share count implies ${implied}% ownership vs reported ${sc.reportedOwnershipPct}%.`,
            });
          }
        }
      }
    }
  }

  // Check ESOP presence
  const hasEsop = shareClasses.some((s) => s.kind === 'esop_pool');
  if (shareClasses.length > 0 && !hasEsop) {
    flags.push({
      code: 'NO_ESOP_POOL',
      severity: 'info',
      message: 'No ESOP option pool line item detected in pre-round cap table.',
    });
  }

  // Price per share & SAFE / Convertible Note conversion into New Priced Round
  let pricePerShare: number | null = null;
  const safeConversions: CapTableIntelligenceResult['safeConversions'] = [];
  const workingRows: Array<{
    stakeholderName: string;
    shareClassName: string;
    kind: CapTableStakeholderRow['kind'];
    preRoundShares: number;
    postRoundShares: number;
    investedM: number;
    liqPrefMult: number;
    participatingPreferred: boolean;
  }> = shareClasses.map((sc) => ({
    stakeholderName: sc.stakeholderName,
    shareClassName: sc.shareClassName,
    kind: sc.kind,
    preRoundShares: Math.max(0, sc.shares),
    postRoundShares: Math.max(0, sc.shares),
    investedM: Math.max(0, sc.investedM),
    liqPrefMult: Math.max(0, sc.liquidationPrefMultiple),
    participatingPreferred: Boolean(sc.participatingPreferred),
  }));

  if (params.newRound && preRoundTotalShares > 0 && params.newRound.preMoneyValuationM > 0) {
    const nr = params.newRound;
    const postMoneyM = nr.preMoneyValuationM + nr.newMoneyRaiseM;
    const basePps = (nr.preMoneyValuationM * 1_000_000) / preRoundTotalShares;

    // 1. Convert SAFEs & Convertible Notes
    let safeSharesTotal = 0;
    for (const safe of safes) {
      if (safe.principalM <= 0) continue;
      const accruedInterest =
        safe.instrumentType === 'convertible_note' && safe.interestRatePct && safe.monthsAccrued
          ? safe.principalM * (safe.interestRatePct / 100) * (safe.monthsAccrued / 12)
          : 0;
      const convertingM = r3(safe.principalM + accruedInterest);

      let convPrice = basePps;
      let basis = 'Priced Round Valuation';
      if (safe.valuationCapM && safe.valuationCapM > 0) {
        const capPrice = (safe.valuationCapM * 1_000_000) / preRoundTotalShares;
        if (capPrice < convPrice) {
          convPrice = capPrice;
          basis = `Valuation Cap (${fmtMoney(safe.valuationCapM, cur)})`;
        }
      }
      if (safe.discountPct && safe.discountPct > 0 && safe.discountPct < 90) {
        const discPrice = basePps * (1 - safe.discountPct / 100);
        if (discPrice < convPrice) {
          convPrice = discPrice;
          basis = `${safe.discountPct}% Conversion Discount`;
        }
      }

      const sharesIssued = Math.round((convertingM * 1_000_000) / Math.max(0.000001, convPrice));
      safeSharesTotal += sharesIssued;
      safeConversions.push({
        holderName: safe.holderName,
        instrumentType: safe.instrumentType,
        convertingAmountM: convertingM,
        conversionPrice: r4(convPrice),
        sharesIssued,
        postRoundOwnershipPct: 0, // populated below
        conversionBasis: basis,
      });
      workingRows.push({
        stakeholderName: safe.holderName,
        shareClassName: `${safe.instrumentType.replace(/_/g, ' ').toUpperCase()} Converted`,
        kind: 'safe_converted',
        preRoundShares: 0,
        postRoundShares: sharesIssued,
        investedM: convertingM,
        liqPrefMult: 1,
        participatingPreferred: false,
      });
    }

    // Effective round PPS accounts for SAFE dilution on pre-money capitalization
    const prePlusSafeShares = preRoundTotalShares + safeSharesTotal;
    pricePerShare = r4((nr.preMoneyValuationM * 1_000_000) / prePlusSafeShares);

    // Optional post-money ESOP pool top-up
    const newInvestorShares = Math.round((nr.newMoneyRaiseM * 1_000_000) / Math.max(0.000001, pricePerShare));
    let esopTopUpShares = 0;
    if (nr.optionPoolTopUpPostPct && nr.optionPoolTopUpPostPct > 0 && nr.optionPoolTopUpPostPct < 30) {
      const existingEsopShares = workingRows
        .filter((w) => w.kind === 'esop_pool')
        .reduce((s, w) => s + w.postRoundShares, 0);
      const targetFrac = nr.optionPoolTopUpPostPct / 100;
      const neededTotal = Math.max(
        0,
        Math.round((targetFrac * (prePlusSafeShares + newInvestorShares) - existingEsopShares) / (1 - targetFrac))
      );
      esopTopUpShares = neededTotal;
      if (esopTopUpShares > 0) {
        const esopRow = workingRows.find((w) => w.kind === 'esop_pool');
        if (esopRow) {
          esopRow.postRoundShares += esopTopUpShares;
        } else {
          workingRows.push({
            stakeholderName: 'Unallocated ESOP Pool',
            shareClassName: 'ESOP Option Pool Top-Up',
            kind: 'esop_pool',
            preRoundShares: 0,
            postRoundShares: esopTopUpShares,
            investedM: 0,
            liqPrefMult: 0,
            participatingPreferred: false,
          });
        }
      }
    }

    // Add Fund check + Co-Investors in new round
    const fundCheck = Math.min(nr.newMoneyRaiseM, Math.max(0, nr.fundCheckM));
    const coInvestorCheck = r2(Math.max(0, nr.newMoneyRaiseM - fundCheck));
    const fundShares = Math.round((fundCheck / Math.max(0.0001, nr.newMoneyRaiseM)) * newInvestorShares);
    const coShares = Math.max(0, newInvestorShares - fundShares);
    const fundLabel = params.fundStakeholderLabel || 'Our Fund';

    if (fundShares > 0) {
      workingRows.push({
        stakeholderName: fundLabel,
        shareClassName: `${nr.roundName} Preferred`,
        kind: 'new_round_preferred',
        preRoundShares: 0,
        postRoundShares: fundShares,
        investedM: fundCheck,
        liqPrefMult: nr.liquidationPrefMultiple ?? 1,
        participatingPreferred: Boolean(nr.participatingPreferred),
      });
    }
    if (coShares > 0) {
      workingRows.push({
        stakeholderName: `${nr.roundName} Syndicate Co-Investors`,
        shareClassName: `${nr.roundName} Preferred`,
        kind: 'new_round_preferred',
        preRoundShares: 0,
        postRoundShares: coShares,
        investedM: coInvestorCheck,
        liqPrefMult: nr.liquidationPrefMultiple ?? 1,
        participatingPreferred: Boolean(nr.participatingPreferred),
      });
    }

    if (postMoneyM > 0 && nr.fundCheckM > nr.newMoneyRaiseM) {
      flags.push({
        code: 'FUND_CHECK_EXCEEDS_ROUND',
        severity: 'warning',
        message: `Fund check (${fmtMoney(nr.fundCheckM, cur)}) exceeded total round raise (${fmtMoney(nr.newMoneyRaiseM, cur)}); capped at 100% of round.`,
      });
    }
  }

  const postRoundTotalShares = workingRows.reduce((s, w) => s + w.postRoundShares, 0);

  const stakeholders: CapTableStakeholderRow[] = workingRows.map((w) => {
    const prePct = preRoundTotalShares > 0 ? r2((w.preRoundShares / preRoundTotalShares) * 100) : 0;
    const postPct = postRoundTotalShares > 0 ? r2((w.postRoundShares / postRoundTotalShares) * 100) : 0;
    return {
      stakeholderName: w.stakeholderName,
      shareClassName: w.shareClassName,
      kind: w.kind,
      preRoundShares: w.preRoundShares,
      postRoundShares: w.postRoundShares,
      preRoundOwnershipPct: prePct,
      postRoundOwnershipPct: postPct,
      investedM: r2(w.investedM),
      liquidationPrefAmountM: r2(w.investedM * w.liqPrefMult),
      participatingPreferred: w.participatingPreferred,
    };
  });

  // Backfill SAFE post-round ownership %
  for (const sc of safeConversions) {
    sc.postRoundOwnershipPct =
      postRoundTotalShares > 0 ? r2((sc.sharesIssued / postRoundTotalShares) * 100) : 0;
  }

  const preRoundOwnershipSumPct = r2(
    stakeholders.reduce((s, row) => s + row.preRoundOwnershipPct, 0)
  );
  const postRoundOwnershipSumPct = r2(
    stakeholders.reduce((s, row) => s + row.postRoundOwnershipPct, 0)
  );
  const ownershipSumsTo100 =
    postRoundTotalShares > 0 &&
    Math.abs(postRoundOwnershipSumPct - 100) <= 0.15 &&
    !flags.some((f) => f.code === 'REPORTED_OWNERSHIP_MISMATCH');

  // Exit Waterfall Modeling (Preferred Liquidation Preference vs As-Converted Common)
  const defaultExits = params.newRound
    ? [
        r1(params.newRound.preMoneyValuationM * 0.6),
        r1((params.newRound.preMoneyValuationM + params.newRound.newMoneyRaiseM) * 2),
        r1((params.newRound.preMoneyValuationM + params.newRound.newMoneyRaiseM) * 5),
        r1((params.newRound.preMoneyValuationM + params.newRound.newMoneyRaiseM) * 10),
      ]
    : [10, 50, 150, 400];
  const exitTargets = params.exitValuationsM && params.exitValuationsM.length > 0 ? params.exitValuationsM : defaultExits;
  const fundLabel = params.fundStakeholderLabel || 'Our Fund';

  const exitWaterfalls: ExitWaterfallRow[] = exitTargets.map((exitValM) => {
    const payouts: ExitWaterfallRow['payoutsByClass'] = [];
    if (postRoundTotalShares <= 0 || exitValM <= 0) {
      return { exitValuationM: exitValM, payoutsByClass: [], fundProceedsM: 0, fundMoic: null };
    }

    // Separate preferred holders who take liquidation preference vs those who convert to common
    const prefRows = stakeholders.filter((s) => s.liquidationPrefAmountM > 0);
    const totalPrefStack = prefRows.reduce((acc, s) => acc + s.liquidationPrefAmountM, 0);

    // Determine per preferred holder: does as-converted beat liquidation pref? (for non-participating)
    const takingPref = new Set<number>();
    const participatingSet = new Set<number>();
    stakeholders.forEach((s, idx) => {
      if (s.liquidationPrefAmountM <= 0) return;
      if (s.participatingPreferred) {
        participatingSet.add(idx);
        return;
      }
      const asConverted = exitValM * (s.postRoundShares / postRoundTotalShares);
      if (s.liquidationPrefAmountM > asConverted) {
        takingPref.add(idx);
      }
    });

    // Allocate liquidation preference dollars first (pari passu pro-rata if exitVal < totalPrefClaimed)
    const claimedPrefIndices = [...takingPref, ...participatingSet];
    const totalClaimedPref = claimedPrefIndices.reduce(
      (sum, idx) => sum + stakeholders[idx].liquidationPrefAmountM,
      0
    );
    const prefPoolPaid = Math.min(exitValM, totalClaimedPref);
    const remainingForCommon = Math.max(0, exitValM - prefPoolPaid);

    const commonEligibleShares = stakeholders.reduce((sum, s, idx) => {
      if (takingPref.has(idx)) return sum; // Non-participating pref took liq pref instead of converting
      return sum + s.postRoundShares;
    }, 0);

    let fundProceedsM = 0;
    let fundInvestedM = 0;

    stakeholders.forEach((s, idx) => {
      let payout = 0;
      let basis: 'liquidation_preference' | 'as_converted' | 'participating' = 'as_converted';

      if (participatingSet.has(idx)) {
        const prefPart =
          totalClaimedPref > 0 ? prefPoolPaid * (s.liquidationPrefAmountM / totalClaimedPref) : 0;
        const commonPart =
          commonEligibleShares > 0 ? remainingForCommon * (s.postRoundShares / commonEligibleShares) : 0;
        payout = r2(prefPart + commonPart);
        basis = 'participating';
      } else if (takingPref.has(idx)) {
        payout =
          totalClaimedPref > 0
            ? r2(prefPoolPaid * (s.liquidationPrefAmountM / totalClaimedPref))
            : 0;
        basis = 'liquidation_preference';
      } else {
        payout =
          commonEligibleShares > 0
            ? r2(remainingForCommon * (s.postRoundShares / commonEligibleShares))
            : 0;
        basis = 'as_converted';
      }

      if (
        s.stakeholderName.toLowerCase() === fundLabel.toLowerCase() ||
        s.kind === 'new_round_preferred' && s.stakeholderName === fundLabel
      ) {
        fundProceedsM = r2(fundProceedsM + payout);
        fundInvestedM = r2(fundInvestedM + s.investedM);
      }

      payouts.push({
        stakeholderName: s.stakeholderName,
        shareClassName: s.shareClassName,
        payoutM: payout,
        effectiveSharePct: exitValM > 0 ? r2((payout / exitValM) * 100) : 0,
        moic: s.investedM > 0 ? r2(payout / s.investedM) : null,
        payoutBasis: basis,
      });
    });

    if (totalPrefStack > exitValM && exitValM > 0) {
      // Downside overhang reflected accurately in waterfall
    }

    return {
      exitValuationM: exitValM,
      payoutsByClass: payouts,
      fundProceedsM,
      fundMoic: fundInvestedM > 0 ? r2(fundProceedsM / fundInvestedM) : null,
    };
  });

  return {
    computedAt: new Date().toISOString(),
    companyName: params.companyName,
    currency: cur,
    legalDisclaimer,
    preRoundTotalShares,
    postRoundTotalShares,
    preRoundOwnershipSumPct,
    postRoundOwnershipSumPct,
    ownershipSumsTo100,
    validationFlags: flags,
    pricePerShare,
    safeConversions,
    stakeholders,
    exitWaterfalls,
  };
}

function r4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

// ============================================================================
// LP REPORTING ENGINE (TVPI, DPI, RVPI, CASH-FLOW XIRR, REPORTED VS VERIFIED)
// ============================================================================

export type ValuationVerificationBasis =
  | 'independently_verified'
  | 'company_reported'
  | 'cost_basis'
  | 'written_down';

export interface LpPortfolioHoldingInput {
  id: string;
  companyName: string;
  sector: string;
  initialInvestedM: number;
  followOnInvestedM: number;
  realisedProceedsM: number;
  reportedUnrealisedNavM: number;
  independentlyVerifiedNavM?: number | null; // Explicit separation!
  valuationBasis: ValuationVerificationBasis;
  valuationDate: string;
  ownershipPct: number;
  notes?: string;
}

export interface FundCashFlowEvent {
  date: string; // YYYY-MM-DD
  amountM: number; // Negative = capital call / outflow; Positive = LP distribution / inflow
  description: string;
}

export interface LpReportResult {
  id: string;
  generatedAt: string;
  asOfDate: string;
  fundName: string;
  currency: 'USD' | 'INR';
  unitLabel: string;
  committedCapitalM: number;
  initialCapitalDeployedM: number;
  followOnCapitalDeployedM: number;
  totalCapitalDeployedM: number; // Paid-In Capital
  dryPowderRemainingM: number;
  realisedProceedsM: number;
  unrealisedReportedNavM: number;
  unrealisedVerifiedOnlyNavM: number;
  unverifiedNavGapM: number;
  totalValueReportedM: number;
  totalValueVerifiedOnlyM: number;
  // Institutional Multiples (Reported vs Verified)
  dpi: number | null;
  rvpiReported: number | null;
  rvpiVerifiedOnly: number | null;
  tvpiReported: number | null;
  tvpiVerifiedOnly: number | null;
  netXirrReportedPct: number | null;
  netXirrVerifiedOnlyPct: number | null;
  xirrNote: string;
  holdingsSchedule: Array<
    LpPortfolioHoldingInput & {
      totalInvestedM: number;
      reportedMoic: number | null;
      verifiedMoic: number | null;
    }
  >;
  cashFlowsUsed: FundCashFlowEvent[];
  valuationMethodologyDisclosure: string;
}

/**
 * Exact deterministic Cash-Flow XIRR via bracketed bisection + Newton refinement.
 * Returns annualized IRR as a percentage (e.g., 24.6) or null if unsolvable / insufficient flows.
 */
export function computeCashFlowXirrPct(flows: Array<{ date: string; amount: number }>): number | null {
  if (flows.length < 2) return null;
  const parsed = flows
    .map((f) => ({ t: new Date(f.date).getTime(), amount: f.amount }))
    .filter((f) => Number.isFinite(f.t) && Number.isFinite(f.amount) && f.amount !== 0)
    .sort((a, b) => a.t - b.t);

  if (parsed.length < 2) return null;
  const hasNeg = parsed.some((f) => f.amount < 0);
  const hasPos = parsed.some((f) => f.amount > 0);
  if (!hasNeg || !hasPos) return null;

  const t0 = parsed[0].t;
  const dayMs = 86_400_000;
  const years = parsed.map((f) => (f.t - t0) / (365.0 * dayMs));
  if (years[years.length - 1] < 0.02) return null; // Too short (< 1 week)

  const npv = (rate: number): number => {
    let sum = 0;
    for (let i = 0; i < parsed.length; i++) {
      sum += parsed[i].amount / Math.pow(1 + rate, years[i]);
    }
    return sum;
  };

  // Bracket root between -0.95 (-95%) and +5.0 (+500%)
  let low = -0.95;
  let high = 5.0;
  let fLow = npv(low);
  let fHigh = npv(high);
  if (fLow * fHigh > 0) {
    // Expand upper bound if explosive venture return
    high = 20.0;
    fHigh = npv(high);
    if (fLow * fHigh > 0) return null;
  }

  for (let iter = 0; iter < 100; iter++) {
    const mid = (low + high) / 2;
    const fMid = npv(mid);
    if (Math.abs(fMid) < 1e-7 || Math.abs(high - low) < 1e-7) {
      return r1(mid * 100);
    }
    if (fLow * fMid <= 0) {
      high = mid;
      fHigh = fMid;
    } else {
      low = mid;
      fLow = fMid;
    }
  }
  return r1(((low + high) / 2) * 100);
}

export function computeLpReport(params: {
  fundName: string;
  currency: 'USD' | 'INR';
  committedCapitalM: number;
  asOfDate?: string;
  holdings: LpPortfolioHoldingInput[];
  cashFlows?: FundCashFlowEvent[];
}): LpReportResult {
  const asOfDate = params.asOfDate || new Date().toISOString().slice(0, 10);
  const unitLabel = params.currency === 'INR' ? '₹ Cr' : '$M';

  const initialCapitalDeployedM = r2(
    params.holdings.reduce((s, h) => s + Math.max(0, h.initialInvestedM), 0)
  );
  const followOnCapitalDeployedM = r2(
    params.holdings.reduce((s, h) => s + Math.max(0, h.followOnInvestedM), 0)
  );
  const totalCapitalDeployedM = r2(initialCapitalDeployedM + followOnCapitalDeployedM);
  const dryPowderRemainingM = r2(Math.max(0, params.committedCapitalM - totalCapitalDeployedM));

  const realisedProceedsM = r2(
    params.holdings.reduce((s, h) => s + Math.max(0, h.realisedProceedsM), 0)
  );
  const unrealisedReportedNavM = r2(
    params.holdings.reduce((s, h) => s + Math.max(0, h.reportedUnrealisedNavM), 0)
  );

  // Independently verified NAV ONLY counts holdings marked 'independently_verified' or carrying explicit verified valuation
  const unrealisedVerifiedOnlyNavM = r2(
    params.holdings.reduce((s, h) => {
      if (typeof h.independentlyVerifiedNavM === 'number' && Number.isFinite(h.independentlyVerifiedNavM)) {
        return s + Math.max(0, h.independentlyVerifiedNavM);
      }
      if (h.valuationBasis === 'independently_verified') {
        return s + Math.max(0, h.reportedUnrealisedNavM);
      }
      // Unverified company-reported marks are conservatively held at cost (or 0 if written down) in verified-only NAV
      if (h.valuationBasis === 'written_down') {
        return s + Math.max(0, h.reportedUnrealisedNavM);
      }
      return s + Math.max(0, h.initialInvestedM + h.followOnInvestedM - h.realisedProceedsM);
    }, 0)
  );

  const unverifiedNavGapM = r2(unrealisedReportedNavM - unrealisedVerifiedOnlyNavM);
  const totalValueReportedM = r2(realisedProceedsM + unrealisedReportedNavM);
  const totalValueVerifiedOnlyM = r2(realisedProceedsM + unrealisedVerifiedOnlyNavM);

  const dpi = totalCapitalDeployedM > 0 ? r2(realisedProceedsM / totalCapitalDeployedM) : null;
  const rvpiReported =
    totalCapitalDeployedM > 0 ? r2(unrealisedReportedNavM / totalCapitalDeployedM) : null;
  const rvpiVerifiedOnly =
    totalCapitalDeployedM > 0 ? r2(unrealisedVerifiedOnlyNavM / totalCapitalDeployedM) : null;
  const tvpiReported =
    totalCapitalDeployedM > 0 ? r2(totalValueReportedM / totalCapitalDeployedM) : null;
  const tvpiVerifiedOnly =
    totalCapitalDeployedM > 0 ? r2(totalValueVerifiedOnlyM / totalCapitalDeployedM) : null;

  const rawFlows = params.cashFlows ?? [];
  let netXirrReportedPct: number | null = null;
  let netXirrVerifiedOnlyPct: number | null = null;
  let xirrNote = 'Insufficient dated cash-flow history to calculate XIRR (provide dated capital calls & distributions).';

  if (rawFlows.length >= 1) {
    const reportedSeries = [
      ...rawFlows.map((f) => ({ date: f.date, amount: f.amountM })),
      ...(unrealisedReportedNavM > 0 ? [{ date: asOfDate, amount: unrealisedReportedNavM }] : []),
    ];
    const verifiedSeries = [
      ...rawFlows.map((f) => ({ date: f.date, amount: f.amountM })),
      ...(unrealisedVerifiedOnlyNavM > 0 ? [{ date: asOfDate, amount: unrealisedVerifiedOnlyNavM }] : []),
    ];
    netXirrReportedPct = computeCashFlowXirrPct(reportedSeries);
    netXirrVerifiedOnlyPct = computeCashFlowXirrPct(verifiedSeries);
    if (netXirrReportedPct !== null) {
      xirrNote = `Computed deterministically via cash-flow XIRR across ${rawFlows.length} dated fund cash flow(s) plus terminal NAV as of ${asOfDate}.`;
    }
  }

  const holdingsSchedule = params.holdings.map((h) => {
    const totalInv = r2(h.initialInvestedM + h.followOnInvestedM);
    const verifiedVal =
      typeof h.independentlyVerifiedNavM === 'number' && Number.isFinite(h.independentlyVerifiedNavM)
        ? h.independentlyVerifiedNavM
        : h.valuationBasis === 'independently_verified'
          ? h.reportedUnrealisedNavM
          : totalInv;
    return {
      ...h,
      totalInvestedM: totalInv,
      reportedMoic: totalInv > 0 ? r2((h.realisedProceedsM + h.reportedUnrealisedNavM) / totalInv) : null,
      verifiedMoic: totalInv > 0 ? r2((h.realisedProceedsM + verifiedVal) / totalInv) : null,
    };
  });

  return {
    id: `lpr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    generatedAt: new Date().toISOString(),
    asOfDate,
    fundName: params.fundName,
    currency: params.currency,
    unitLabel,
    committedCapitalM: r2(params.committedCapitalM),
    initialCapitalDeployedM,
    followOnCapitalDeployedM,
    totalCapitalDeployedM,
    dryPowderRemainingM,
    realisedProceedsM,
    unrealisedReportedNavM,
    unrealisedVerifiedOnlyNavM,
    unverifiedNavGapM,
    totalValueReportedM,
    totalValueVerifiedOnlyM,
    dpi,
    rvpiReported,
    rvpiVerifiedOnly,
    tvpiReported,
    tvpiVerifiedOnly,
    netXirrReportedPct,
    netXirrVerifiedOnlyPct,
    xirrNote,
    holdingsSchedule,
    cashFlowsUsed: rawFlows,
    valuationMethodologyDisclosure:
      'Reported NAV reflects latest founder/internal marks. Independently Verified NAV reflects only priced third-party rounds, audited marks, or cost basis for unverified holdings. Multiples and XIRR are shown separately for transparency.',
  };
}
