// MeridianVC — Project Ascension V4
// 20-Check Institutional Financial Forensics Engine & 8-Dimension Financial Quality Assessment
//
// Core Discipline:
//   - Evaluates ALL 20 institutional forensic checks deterministically.
//   - Preserves native currency and units via currencyPolicy.ts (ZERO hardcoded FX defaults).
//   - Returns `'fx_reconciliation_required'` when cross-currency checks lack a dated sourced FX
//     rate or explicit user-approved assumption.
//   - Non-accusatory taxonomy strictly separating:
//       * 'accounting_difference' (e.g., GMV vs net revenue, CM1 vs GAAP GM, Adjusted vs statutory EBITDA)
//       * 'reporting_inconsistency' (e.g., period cutoff, monthly run-rate vs FY, unit/rounding variance)
//       * 'risk_flag' (e.g., customer/revenue concentration, working capital strain, runway pressure)
//       * 'unresolved_contradiction' (material unexplained same-metric discrepancy)
//       * 'fx_reconciliation_required' (cross-currency comparison missing explicit FX)
//       * 'cleared' (reconciled within tolerance)
//       * 'insufficient_documents' (required financial schedules not yet provided)
//   - Separates extraction accuracy from verification status (never labels management accounts
//     or founder spreadsheets as independently verified).

import crypto from 'node:crypto';
import { getRelationalDb } from '@/lib/platform/db';
import {
  classifyExtractedDocumentEvidence,
  upsertEvidenceGraphNode,
  type EpistemicClassV4,
  type ExtractionAccuracy,
  type VerificationStatus,
} from '@/lib/platform/evidenceGraph';
import type { RequestPrincipal } from '@/lib/platform/types';
import {
  buildNativeMonetaryAmount,
  compareMonetaryAmountsWithPolicy,
  formatNativeMoney,
  type FxPolicy,
  type MonetaryUnit,
  type NativeMonetaryAmount,
  type SupportedCurrency,
} from './currencyPolicy';
import type { DocumentOrigin, ExtractedDocumentFact } from './documentIngestor';

export type ForensicCheckId =
  | 'gmv_vs_net_revenue'
  | 'reported_vs_recognised_revenue'
  | 'revenue_vs_cash_collection'
  | 'revenue_vs_receivables'
  | 'gross_margin_reconciliation'
  | 'ebitda_vs_operating_cash_flow'
  | 'cash_flow_vs_profitability'
  | 'forecast_vs_actual'
  | 'channel_profitability'
  | 'inventory_growth'
  | 'working_capital'
  | 'customer_concentration'
  | 'revenue_concentration'
  | 'one_time_vs_recurring'
  | 'cac_vs_contribution_ltv'
  | 'retention_vs_reported_repeat'
  | 'monthly_vs_annual'
  | 'cap_table_ownership_inconsistencies'
  | 'funding_history_vs_valuation'
  | 'runway_vs_actual_cash_consumption';

export type ForensicClassification =
  | 'cleared'
  | 'accounting_difference'
  | 'reporting_inconsistency'
  | 'risk_flag'
  | 'unresolved_contradiction'
  | 'fx_reconciliation_required'
  | 'insufficient_documents';

export type ForensicMateriality = 'none' | 'low' | 'medium' | 'high' | 'critical';

export type FinancialQualityDimensionId =
  | 'revenue_quality'
  | 'earnings_quality'
  | 'cash_conversion'
  | 'capital_efficiency'
  | 'growth_sustainability'
  | 'reporting_reliability'
  | 'margin_durability'
  | 'balance_sheet_risk';

export interface ForensicMonetaryFigure {
  value: number;
  unit?: MonetaryUnit | string;
  currency: SupportedCurrency;
  period?: string;
  sourceDoc: string;
  location?: string;
  documentOrigin?: DocumentOrigin;
}

export interface ChannelProfitabilityEntry {
  channelName: string;
  revenueSharePct: number;
  contributionMarginPct: number;
  sourceDoc?: string;
}

export interface CapTableStakeholderCheckInput {
  holderName: string;
  ownershipPct: number;
  sourceDoc?: string;
}

export interface ForensicFinancialStatementsInput {
  dealRoomId: string;
  companyName: string;
  reportingCurrency: SupportedCurrency;
  reportingUnit?: MonetaryUnit;
  periodLabel?: string;
  documentOrigin?: DocumentOrigin;
  fxPolicy?: FxPolicy | null;
  extractedFacts?: ExtractedDocumentFact[];

  // 1. GMV vs Net Revenue
  gmv?: ForensicMonetaryFigure | null;
  netRevenue?: ForensicMonetaryFigure | null;
  deckHeadlineRevenue?: ForensicMonetaryFigure | null;

  // 2. Reported vs Recognised Revenue
  reportedBookingsOrBilledRevenue?: ForensicMonetaryFigure | null;
  recognisedGaapRevenue?: ForensicMonetaryFigure | null;
  deferredRevenueChange?: ForensicMonetaryFigure | null;

  // 3. Revenue vs Cash Collection
  cashCollectedFromCustomers?: ForensicMonetaryFigure | null;

  // 4. Revenue vs Receivables
  priorYearRevenue?: ForensicMonetaryFigure | null;
  accountsReceivableCurrent?: ForensicMonetaryFigure | null;
  accountsReceivablePrior?: ForensicMonetaryFigure | null;
  dsoDays?: number | null;

  // 5. Gross Margin Reconciliation
  deckGrossMarginPct?: number | null;
  pnlGrossMarginPct?: number | null;
  pnlCogs?: ForensicMonetaryFigure | null;

  // 6. EBITDA vs Operating Cash Flow
  reportedEbitda?: ForensicMonetaryFigure | null;
  adjustedEbitda?: ForensicMonetaryFigure | null;
  operatingCashFlow?: ForensicMonetaryFigure | null;

  // 7. Cash Flow vs Profitability
  netIncomePat?: ForensicMonetaryFigure | null;
  freeCashFlow?: ForensicMonetaryFigure | null;

  // 8. Forecast vs Actual
  forecastedRevenue?: ForensicMonetaryFigure | null;
  actualRevenue?: ForensicMonetaryFigure | null;
  forecastedBurnMonthly?: ForensicMonetaryFigure | null;
  actualBurnMonthly?: ForensicMonetaryFigure | null;

  // 9. Channel Profitability
  blendedContributionMarginPct?: number | null;
  channels?: ChannelProfitabilityEntry[];

  // 10. Inventory Growth
  inventoryCurrent?: ForensicMonetaryFigure | null;
  inventoryPrior?: ForensicMonetaryFigure | null;
  dioDays?: number | null;

  // 11. Working Capital
  dpoDays?: number | null;
  netWorkingCapitalChange?: ForensicMonetaryFigure | null;

  // 12. Customer Concentration
  top1CustomerRevenuePct?: number | null;
  top3CustomersRevenuePct?: number | null;
  top10CustomersRevenuePct?: number | null;

  // 13. Revenue Concentration (Product / Channel / Geo)
  topSingleProductOrSkuPct?: number | null;
  topSingleChannelPct?: number | null;
  topSingleGeographyPct?: number | null;

  // 14. One-Time vs Recurring
  reportedArrOrRecurring?: ForensicMonetaryFigure | null;
  oneTimeServicesOrGrants?: ForensicMonetaryFigure | null;
  totalRecognisedRevenue?: ForensicMonetaryFigure | null;

  // 15. CAC vs Contribution LTV
  fullyLoadedCac?: ForensicMonetaryFigure | null;
  contributionLtv?: ForensicMonetaryFigure | null;
  deckClaimedLtv?: ForensicMonetaryFigure | null;
  cacPaybackMonths?: number | null;

  // 16. Retention vs Reported Repeat
  reportedRepeatOrderPct?: number | null;
  cohortDollarRetentionNrrPct?: number | null;
  cohortGrossRetentionGrrPct?: number | null;

  // 17. Monthly vs Annual
  latestMonthRevenueOrMrr?: ForensicMonetaryFigure | null;
  trailingAnnualRevenue?: ForensicMonetaryFigure | null;

  // 18. Cap-Table Ownership Inconsistencies
  capTableStakeholders?: CapTableStakeholderCheckInput[];
  unmodeledSafeOrConvertibleCount?: number | null;
  deckFounderOwnershipPct?: number | null;
  capTableFounderOwnershipPct?: number | null;

  // 19. Funding History vs Valuation
  cumulativeCapitalRaised?: ForensicMonetaryFigure | null;
  currentPreMoneyValuation?: ForensicMonetaryFigure | null;
  priorRoundPostMoneyValuation?: ForensicMonetaryFigure | null;
  totalLiquidationPreferenceStack?: ForensicMonetaryFigure | null;

  // 20. Runway vs Actual Cash Consumption
  claimedRunwayMonths?: number | null;
  unrestrictedCashOnHand?: ForensicMonetaryFigure | null;
  actualMonthlyTotalCashOutflow?: ForensicMonetaryFigure | null;
  reportedMonthlyOperatingBurn?: ForensicMonetaryFigure | null;
}

export interface ForensicCheckResult {
  checkNumber: number;
  checkId: ForensicCheckId;
  checkName: string;
  classification: ForensicClassification;
  materiality: ForensicMateriality;
  summary: string;
  quantitativeDetail: string;
  citations: Array<{
    documentRef: string;
    location: string;
    currency: SupportedCurrency;
    originalFormatted: string;
    period: string;
    epistemicClass: EpistemicClassV4;
    extractionAccuracy: ExtractionAccuracy;
    verificationStatus: VerificationStatus;
  }>;
  benignExplanations: string[];
  founderClarificationQuestion: string | null;
  requiredMissingDocuments: string[];
  linkedDimensions: FinancialQualityDimensionId[];
}

export interface FinancialQualityDimensionScore {
  dimensionId: FinancialQualityDimensionId;
  label: string;
  score: number | null; // 0-100; null when insufficient evidence
  rating: 'strong' | 'acceptable' | 'caution' | 'weak' | 'insufficient_data';
  checksEvaluated: number;
  checksTotal: number;
  drivers: string[];
  gaps: string[];
}

export interface FinancialForensicsV4Result {
  forensicsId: string;
  evaluatedAt: string;
  dealRoomId: string;
  companyName: string;
  reportingCurrency: SupportedCurrency;
  fxPolicyApplied: FxPolicy | null;
  epistemicSummary: {
    documentOrigin: DocumentOrigin;
    epistemicClass: EpistemicClassV4;
    extractionAccuracy: ExtractionAccuracy;
    verificationStatus: VerificationStatus;
    note: string;
  };
  checks: ForensicCheckResult[];
  qualityAssessment: {
    overallScore: number | null;
    overallRating: 'strong' | 'acceptable' | 'caution' | 'weak' | 'insufficient_data';
    dimensions: FinancialQualityDimensionScore[];
  };
  summary: {
    totalChecks: 20;
    evaluatedCount: number;
    clearedCount: number;
    accountingDifferencesCount: number;
    reportingInconsistenciesCount: number;
    riskFlagsCount: number;
    unresolvedContradictionsCount: number;
    fxReconciliationRequiredCount: number;
    insufficientDocumentsCount: number;
    criticalOrHighCount: number;
  };
  missingStatementsChecklist: string[];
  founderClarificationPacket: Array<{
    checkId: ForensicCheckId;
    classification: ForensicClassification;
    materiality: ForensicMateriality;
    question: string;
  }>;
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function toNative(fig: ForensicMonetaryFigure, fallbackUnit: MonetaryUnit = 'millions'): NativeMonetaryAmount {
  return buildNativeMonetaryAmount({
    rawValue: fig.value,
    unitRaw: fig.unit,
    currency: fig.currency,
    defaultUnitWhenUnspecified: fig.currency === 'INR' && fallbackUnit === 'millions' ? 'crores' : fallbackUnit,
  });
}

function makeCitation(
  fig: ForensicMonetaryFigure,
  defaultOrigin: DocumentOrigin,
  fallbackUnit: MonetaryUnit = 'millions'
): ForensicCheckResult['citations'][number] {
  const native = toNative(fig, fallbackUnit);
  const cls = classifyExtractedDocumentEvidence({
    documentOrigin: fig.documentOrigin ?? defaultOrigin,
    extractionConfidence: 0.92,
  });
  return {
    documentRef: fig.sourceDoc,
    location: fig.location || 'Financial Schedule',
    currency: fig.currency,
    originalFormatted: native.formattedNative,
    period: fig.period || 'Unspecified',
    epistemicClass: cls.epistemicClass,
    extractionAccuracy: cls.extractionAccuracy,
    verificationStatus: cls.verificationStatus,
  };
}

function hydrateFromExtractedFacts(
  input: ForensicFinancialStatementsInput
): ForensicFinancialStatementsInput {
  const facts = input.extractedFacts ?? [];
  if (facts.length === 0) return input;

  const out: ForensicFinancialStatementsInput = { ...input };
  const findFact = (cat: ExtractedDocumentFact['metricCategory'], preferCategory?: string) => {
    const matches = facts.filter((f) => f.metricCategory === cat);
    if (matches.length === 0) return null;
    if (preferCategory) {
      const pref = matches.find((f) => f.docCategory === preferCategory);
      if (pref) return pref;
    }
    return matches[0];
  };

  const factToFig = (f: ExtractedDocumentFact): ForensicMonetaryFigure => ({
    value: f.rawValue,
    unit: f.rawUnit,
    currency: f.currency,
    period: f.period,
    sourceDoc: f.documentName,
    location: f.sourceLocation,
    documentOrigin: f.documentOrigin,
  });

  if (!out.gmv) {
    const gf = findFact('gmv');
    if (gf) out.gmv = factToFig(gf);
  }
  if (!out.netRevenue) {
    const rf = findFact('revenue', 'financial_model') ?? findFact('revenue', 'management_accounts') ?? findFact('revenue');
    if (rf) out.netRevenue = factToFig(rf);
  }
  if (!out.deckHeadlineRevenue) {
    const df = findFact('revenue', 'pitch_deck') ?? findFact('arr', 'pitch_deck');
    if (df) out.deckHeadlineRevenue = factToFig(df);
  }
  if (out.deckGrossMarginPct == null) {
    const dgm = findFact('gross_margin', 'pitch_deck');
    if (dgm) out.deckGrossMarginPct = dgm.normalizedValue;
  }
  if (out.pnlGrossMarginPct == null) {
    const pgm = findFact('gross_margin', 'financial_model') ?? findFact('gross_margin', 'management_accounts');
    if (pgm) out.pnlGrossMarginPct = pgm.normalizedValue;
  }
  if (out.claimedRunwayMonths == null) {
    const rw = findFact('runway');
    if (rw) out.claimedRunwayMonths = rw.normalizedValue;
  }
  if (!out.reportedMonthlyOperatingBurn) {
    const burn = findFact('cash_burn');
    if (burn) out.reportedMonthlyOperatingBurn = factToFig(burn);
  }

  return out;
}

export function runFinancialForensicsV4(
  rawInput: ForensicFinancialStatementsInput
): FinancialForensicsV4Result {
  const input = hydrateFromExtractedFacts(rawInput);
  const fxPolicy = input.fxPolicy && input.fxPolicy.rates.length > 0 ? input.fxPolicy : null;
  const defaultOrigin: DocumentOrigin = input.documentOrigin ?? 'management_accounts_pnl';
  const defaultUnit: MonetaryUnit =
    input.reportingUnit ?? (input.reportingCurrency === 'INR' ? 'crores' : 'millions');
  const rootEpistemic = classifyExtractedDocumentEvidence({
    documentOrigin: defaultOrigin,
    extractionConfidence: 0.92,
  });

  const checks: ForensicCheckResult[] = [];
  const missingDocsSet = new Set<string>();

  const pushMissing = (
    checkNumber: number,
    checkId: ForensicCheckId,
    checkName: string,
    missingDocs: string[],
    linkedDimensions: FinancialQualityDimensionId[]
  ) => {
    missingDocs.forEach((d) => missingDocsSet.add(d));
    checks.push({
      checkNumber,
      checkId,
      checkName,
      classification: 'insufficient_documents',
      materiality: 'none',
      summary: `Insufficient documents to evaluate ${checkName}; required schedule(s) not yet provided.`,
      quantitativeDetail: 'Not evaluated — awaiting supporting financial schedules.',
      citations: [],
      benignExplanations: ['Supporting schedule has not been requested or uploaded yet.'],
      founderClarificationQuestion: `Please upload ${missingDocs.join(' and ')} to complete ${checkName}.`,
      requiredMissingDocuments: missingDocs,
      linkedDimensions,
    });
  };

  const pushFxRequired = (
    checkNumber: number,
    checkId: ForensicCheckId,
    checkName: string,
    figA: ForensicMonetaryFigure,
    figB: ForensicMonetaryFigure,
    missingPair: string,
    note: string,
    linkedDimensions: FinancialQualityDimensionId[]
  ) => {
    checks.push({
      checkNumber,
      checkId,
      checkName,
      classification: 'fx_reconciliation_required',
      materiality: 'medium',
      summary: `Cross-currency check paused (${missingPair}): explicit dated sourced FX rate or user-approved FX assumption required.`,
      quantitativeDetail: note,
      citations: [
        makeCitation(figA, defaultOrigin, defaultUnit),
        makeCitation(figB, defaultOrigin, defaultUnit),
      ],
      benignExplanations: [
        'Documents are denominated in different currencies; conversion requires an approved period-matched FX rate.',
      ],
      founderClarificationQuestion: `Confirm the reporting FX rate and date used to bridge ${figA.currency} (${figA.sourceDoc}) and ${figB.currency} (${figB.sourceDoc}).`,
      requiredMissingDocuments: [`Dated FX rate schedule (${missingPair})`],
      linkedDimensions,
    });
  };

  // CHECK 1: GMV vs Net Revenue
  {
    const gmv = input.gmv;
    const netRev = input.netRevenue ?? input.totalRecognisedRevenue;
    const dims: FinancialQualityDimensionId[] = ['revenue_quality', 'reporting_reliability'];
    if (!gmv || !netRev) {
      pushMissing(1, 'gmv_vs_net_revenue', 'GMV vs Net Revenue Reconciliation', ['Gross billing / GMV breakdown', 'Net revenue P&L schedule'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(gmv, defaultUnit), toNative(netRev, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(1, 'gmv_vs_net_revenue', 'GMV vs Net Revenue Reconciliation', gmv, netRev, cmp.missingPair || `${gmv.currency}/${netRev.currency}`, cmp.note, dims);
      } else {
        const gVal = cmp.valueA ?? 0;
        const rVal = cmp.valueB ?? 0;
        const takeRate = gVal > 0 ? r1((rVal / gVal) * 100) : 0;
        let deckConflatesGmv = false;
        if (input.deckHeadlineRevenue) {
          const deckVsGmv = compareMonetaryAmountsWithPolicy(toNative(input.deckHeadlineRevenue, defaultUnit), toNative(gmv, defaultUnit), fxPolicy);
          if (deckVsGmv.status !== 'fx_reconciliation_required' && (deckVsGmv.pctDelta ?? 100) <= 10 && gVal > rVal * 1.35) {
            deckConflatesGmv = true;
          }
        }
        const classification: ForensicClassification = deckConflatesGmv
          ? 'unresolved_contradiction'
          : gVal > rVal * 1.35
            ? 'accounting_difference'
            : 'cleared';
        const materiality: ForensicMateriality = deckConflatesGmv
          ? 'critical'
          : takeRate < 15 && gVal > rVal * 1.5
            ? 'high'
            : gVal > rVal * 1.35
              ? 'medium'
              : 'none';
        checks.push({
          checkNumber: 1,
          checkId: 'gmv_vs_net_revenue',
          checkName: 'GMV vs Net Revenue Reconciliation',
          classification,
          materiality,
          summary: deckConflatesGmv
            ? `Pitch deck headline revenue closely mirrors gross GMV rather than net recognised revenue (implied take rate ${takeRate}%).`
            : classification === 'accounting_difference'
              ? `Distinct gross-to-net bridge observed (implied net take rate ${takeRate}%): gross volume exceeds net recognised revenue.`
              : `GMV and Net Revenue align closely (net realization ${takeRate}%).`,
          quantitativeDetail: `GMV ${toNative(gmv, defaultUnit).formattedNative} vs Net Revenue ${toNative(netRev, defaultUnit).formattedNative} (Implied take rate: ${takeRate}%).`,
          citations: [
            makeCitation(gmv, defaultOrigin, defaultUnit),
            makeCitation(netRev, defaultOrigin, defaultUnit),
            ...(input.deckHeadlineRevenue ? [makeCitation(input.deckHeadlineRevenue, 'pitch_deck', defaultUnit)] : []),
          ],
          benignExplanations: [
            'Marketplace/commerce companies legitimately track GMV as ecosystem scale while recognising net commission/take-rate under Ind-AS 115 / ASC 606.',
            'Consumer brands experience deductions between gross MRP billing and net revenue due to GST, trade margins, returns, and marketplace promos.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : `Provide the full gross-to-net revenue waterfall from ${toNative(gmv, defaultUnit).formattedNative} gross billing to ${toNative(netRev, defaultUnit).formattedNative} net revenue (returns, discounts, GST, channel deductions).`,
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 2: Reported vs Recognised Revenue
  {
    const rep = input.reportedBookingsOrBilledRevenue ?? input.deckHeadlineRevenue;
    const rec = input.recognisedGaapRevenue ?? input.netRevenue;
    const dims: FinancialQualityDimensionId[] = ['revenue_quality', 'reporting_reliability'];
    if (!rep || !rec) {
      pushMissing(2, 'reported_vs_recognised_revenue', 'Reported vs Recognised Revenue', ['Bookings/invoicing report', 'GAAP/Ind-AS recognised revenue P&L'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(rep, defaultUnit), toNative(rec, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(2, 'reported_vs_recognised_revenue', 'Reported vs Recognised Revenue', rep, rec, cmp.missingPair || `${rep.currency}/${rec.currency}`, cmp.note, dims);
      } else {
        const pct = cmp.pctDelta ?? 0;
        const hasDeferred = Boolean(input.deferredRevenueChange);
        const classification: ForensicClassification =
          pct < 5
            ? 'cleared'
            : hasDeferred
              ? 'accounting_difference'
              : pct >= 20
                ? 'unresolved_contradiction'
                : 'reporting_inconsistency';
        const materiality: ForensicMateriality =
          pct < 5 ? 'none' : pct >= 25 ? 'critical' : pct >= 12 ? 'high' : 'medium';
        checks.push({
          checkNumber: 2,
          checkId: 'reported_vs_recognised_revenue',
          checkName: 'Reported vs Recognised Revenue',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Reported revenue reconciles within ${pct}% of recognised GAAP/Ind-AS revenue.`
              : `Variance of ${pct}% between reported/billed revenue and recognised revenue (${hasDeferred ? 'partially attributable to deferred revenue timing' : 'requires ASC 606 / Ind-AS 115 cutoff bridge'}).`,
          quantitativeDetail: `Reported ${toNative(rep, defaultUnit).formattedNative} vs Recognised ${toNative(rec, defaultUnit).formattedNative} (${pct}% variance).`,
          citations: [makeCitation(rep, defaultOrigin, defaultUnit), makeCitation(rec, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'Annual upfront SaaS contracts billed in cash create deferred revenue liabilities that recognise ratably over 12 months.',
            'Channel shipment cutoff vs customer acceptance timing can shift revenue between periods.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Share the deferred revenue roll-forward schedule bridging reported bookings/billings to GAAP/Ind-AS recognised revenue.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 3: Revenue vs Cash Collection
  {
    const rev = input.recognisedGaapRevenue ?? input.netRevenue;
    const cash = input.cashCollectedFromCustomers;
    const dims: FinancialQualityDimensionId[] = ['cash_conversion', 'revenue_quality'];
    if (!rev || !cash) {
      pushMissing(3, 'revenue_vs_cash_collection', 'Revenue vs Cash Collection', ['Customer cash receipts / bank collection summary', 'Recognised revenue P&L'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(rev, defaultUnit), toNative(cash, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(3, 'revenue_vs_cash_collection', 'Revenue vs Cash Collection', rev, cash, cmp.missingPair || `${rev.currency}/${cash.currency}`, cmp.note, dims);
      } else {
        const revV = cmp.valueA ?? 0;
        const cashV = cmp.valueB ?? 0;
        const ratioPct = revV > 0 ? r1((cashV / revV) * 100) : 0;
        const classification: ForensicClassification =
          ratioPct >= 88
            ? 'cleared'
            : ratioPct >= 75
              ? 'accounting_difference'
              : 'risk_flag';
        const materiality: ForensicMateriality =
          ratioPct >= 88 ? 'none' : ratioPct < 65 ? 'critical' : ratioPct < 75 ? 'high' : 'medium';
        checks.push({
          checkNumber: 3,
          checkId: 'revenue_vs_cash_collection',
          checkName: 'Revenue vs Cash Collection',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Cash collection ratio is healthy at ${ratioPct}% of recognised revenue.`
              : `Cash collections represent only ${ratioPct}% of recognised revenue — material cash-conversion lag requires AR aging verification.`,
          quantitativeDetail: `Cash collected ${toNative(cash, defaultUnit).formattedNative} vs Recognised Revenue ${toNative(rev, defaultUnit).formattedNative} (Collection ratio: ${ratioPct}%).`,
          citations: [makeCitation(rev, defaultOrigin, defaultUnit), makeCitation(cash, 'bank_statement_or_tax_registry', defaultUnit)],
          benignExplanations: [
            'Rapid Q4 revenue ramp with Net-45 / Net-60 enterprise invoicing naturally lags cash receipts into Q1.',
            'Marketplace payout settlement cycles (T+14 / T+21) create quarter-end timing gaps.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : `Cash receipts equal ${ratioPct}% of revenue; provide bank-reconciled receipts by month and customer AR aging (>60d / >90d).`,
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 4: Revenue vs Receivables
  {
    const revCurr = input.netRevenue ?? input.recognisedGaapRevenue;
    const revPrev = input.priorYearRevenue;
    const arCurr = input.accountsReceivableCurrent;
    const arPrev = input.accountsReceivablePrior;
    const dso = input.dsoDays;
    const dims: FinancialQualityDimensionId[] = ['cash_conversion', 'balance_sheet_risk'];
    if ((!arCurr || !revCurr) && dso == null) {
      pushMissing(4, 'revenue_vs_receivables', 'Revenue vs Receivables (AR & DSO)', ['Balance Sheet / AR aging schedule'], dims);
    } else {
      let computedDso = dso ?? null;
      let arGrowthPct: number | null = null;
      let revGrowthPct: number | null = null;
      const cits: ForensicCheckResult['citations'] = [];
      let fxBlocked = false;

      if (arCurr && revCurr) {
        const cmp = compareMonetaryAmountsWithPolicy(toNative(arCurr, defaultUnit), toNative(revCurr, defaultUnit), fxPolicy);
        if (cmp.status === 'fx_reconciliation_required') {
          pushFxRequired(4, 'revenue_vs_receivables', 'Revenue vs Receivables (AR & DSO)', arCurr, revCurr, cmp.missingPair || `${arCurr.currency}/${revCurr.currency}`, cmp.note, dims);
          fxBlocked = true;
        } else if (cmp.valueA !== null && cmp.valueB && cmp.valueB > 0) {
          computedDso = computedDso ?? r1((cmp.valueA / cmp.valueB) * 365);
          cits.push(makeCitation(arCurr, defaultOrigin, defaultUnit), makeCitation(revCurr, defaultOrigin, defaultUnit));
        }
      }
      if (!fxBlocked && arCurr && arPrev && revCurr && revPrev) {
        const arCmp = compareMonetaryAmountsWithPolicy(toNative(arCurr, defaultUnit), toNative(arPrev, defaultUnit), fxPolicy);
        const rvCmp = compareMonetaryAmountsWithPolicy(toNative(revCurr, defaultUnit), toNative(revPrev, defaultUnit), fxPolicy);
        if (arCmp.status !== 'fx_reconciliation_required' && rvCmp.status !== 'fx_reconciliation_required') {
          if (arCmp.valueB && arCmp.valueB > 0 && arCmp.valueA !== null) {
            arGrowthPct = r1(((arCmp.valueA - arCmp.valueB) / arCmp.valueB) * 100);
          }
          if (rvCmp.valueB && rvCmp.valueB > 0 && rvCmp.valueA !== null) {
            revGrowthPct = r1(((rvCmp.valueA - rvCmp.valueB) / rvCmp.valueB) * 100);
          }
        }
      }

      if (!fxBlocked) {
        const arOutpacesRev =
          arGrowthPct !== null && revGrowthPct !== null && arGrowthPct > revGrowthPct + 20;
        const highDso = computedDso !== null && computedDso > 75;
        const classification: ForensicClassification =
          arOutpacesRev || highDso ? 'risk_flag' : 'cleared';
        const materiality: ForensicMateriality =
          (computedDso !== null && computedDso > 110) || (arOutpacesRev && highDso)
            ? 'high'
            : classification === 'risk_flag'
              ? 'medium'
              : 'none';
        checks.push({
          checkNumber: 4,
          checkId: 'revenue_vs_receivables',
          checkName: 'Revenue vs Receivables (AR & DSO)',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Receivables discipline healthy (DSO ${computedDso ?? 'N/A'} days).`
              : `Elevated receivables pressure: DSO is ${computedDso ?? 'N/A'} days${arOutpacesRev ? ` and AR growth (${arGrowthPct}%) outpaced revenue growth (${revGrowthPct}%)` : ''}.`,
          quantitativeDetail: `DSO: ${computedDso ?? 'N/A'} days${arGrowthPct !== null ? `; AR YoY: ${arGrowthPct}% vs Revenue YoY: ${revGrowthPct}%` : ''}.`,
          citations: cits,
          benignExplanations: [
            'Shift toward larger enterprise or modern-trade retail accounts often lengthens contractual payment terms.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Provide AR aging buckets (0-30, 31-60, 61-90, >90 days) and bad-debt write-off history over the last 4 quarters.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 5: Gross Margin Reconciliation
  {
    const deckGm = input.deckGrossMarginPct;
    let pnlGm = input.pnlGrossMarginPct ?? null;
    const rev = input.netRevenue ?? input.recognisedGaapRevenue;
    const cogs = input.pnlCogs;
    const dims: FinancialQualityDimensionId[] = ['margin_durability', 'reporting_reliability'];

    if (pnlGm === null && rev && cogs) {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(rev, defaultUnit), toNative(cogs, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(5, 'gross_margin_reconciliation', 'Gross Margin Reconciliation', rev, cogs, cmp.missingPair || `${rev.currency}/${cogs.currency}`, cmp.note, dims);
        pnlGm = NaN;
      } else if (cmp.valueA && cmp.valueA > 0 && cmp.valueB !== null) {
        pnlGm = r1(((cmp.valueA - cmp.valueB) / cmp.valueA) * 100);
      }
    }

    if (Number.isNaN(pnlGm)) {
      // FX reconciliation item already added
    } else if (deckGm == null && pnlGm == null) {
      pushMissing(5, 'gross_margin_reconciliation', 'Gross Margin Reconciliation', ['Itemized COGS & Gross Margin P&L schedule'], dims);
    } else if (deckGm != null && pnlGm != null) {
      const gapPp = r1(Math.abs(deckGm - pnlGm));
      const classification: ForensicClassification =
        gapPp < 2.5
          ? 'cleared'
          : gapPp >= 10
            ? 'unresolved_contradiction'
            : 'accounting_difference';
      const materiality: ForensicMateriality =
        gapPp < 2.5 ? 'none' : gapPp >= 12 ? 'critical' : gapPp >= 6 ? 'high' : 'medium';
      checks.push({
        checkNumber: 5,
        checkId: 'gross_margin_reconciliation',
        checkName: 'Gross Margin Reconciliation',
        classification,
        materiality,
        summary:
          classification === 'cleared'
            ? `Deck gross margin (${deckGm}%) reconciles cleanly with P&L gross margin (${pnlGm}%).`
            : `Gross margin gap of ${gapPp}pp between presentation (${deckGm}%) and P&L (${pnlGm}%) — verify COGS line-item inclusion.`,
        quantitativeDetail: `Presentation GM: ${deckGm}% vs P&L GM: ${pnlGm}% (Delta: ${gapPp}pp).`,
        citations: [
          ...(rev ? [makeCitation(rev, defaultOrigin, defaultUnit)] : []),
          ...(cogs ? [makeCitation(cogs, defaultOrigin, defaultUnit)] : []),
        ],
        benignExplanations: [
          'Pitch deck may quote CM1 product margin (direct manufacturing/cloud cost only), whereas P&L COGS includes logistics, packaging, payment gateway, GPU inference, or customer support.',
        ],
        founderClarificationQuestion:
          classification === 'cleared'
            ? null
            : `Reconcile the ${gapPp}pp Gross Margin gap (${deckGm}% vs ${pnlGm}%) with an itemized COGS bridge (materials/hosting, inference, fulfillment, payment fees, support ops).`,
        requiredMissingDocuments: [],
        linkedDimensions: dims,
      });
    } else {
      const singleGm = pnlGm ?? deckGm!;
      checks.push({
        checkNumber: 5,
        checkId: 'gross_margin_reconciliation',
        checkName: 'Gross Margin Reconciliation',
        classification: pnlGm === null ? 'reporting_inconsistency' : 'cleared',
        materiality: pnlGm === null ? 'low' : 'none',
        summary:
          pnlGm === null
            ? `Only presentation Gross Margin (${singleGm}%) available; P&L COGS schedule still needed to reconcile.`
            : `P&L Gross Margin computed at ${singleGm}%.`,
        quantitativeDetail: `Observed Gross Margin: ${singleGm}%.`,
        citations: rev ? [makeCitation(rev, defaultOrigin, defaultUnit)] : [],
        benignExplanations: ['Single-source gross margin figure pending cross-document verification.'],
        founderClarificationQuestion:
          pnlGm === null ? 'Upload itemized P&L COGS breakdown to reconcile pitch deck gross margin.' : null,
        requiredMissingDocuments: pnlGm === null ? ['Itemized P&L COGS schedule'] : [],
        linkedDimensions: dims,
      });
    }
  }

  // CHECK 6: EBITDA vs Operating Cash Flow
  {
    const ebitda = input.reportedEbitda ?? input.adjustedEbitda;
    const ocf = input.operatingCashFlow;
    const dims: FinancialQualityDimensionId[] = ['earnings_quality', 'cash_conversion'];
    if (!ebitda || !ocf) {
      pushMissing(6, 'ebitda_vs_operating_cash_flow', 'EBITDA vs Operating Cash Flow', ['Cash Flow Statement (Operating Cash Flow)', 'P&L EBITDA line'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(ebitda, defaultUnit), toNative(ocf, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(6, 'ebitda_vs_operating_cash_flow', 'EBITDA vs Operating Cash Flow', ebitda, ocf, cmp.missingPair || `${ebitda.currency}/${ocf.currency}`, cmp.note, dims);
      } else {
        const ebV = cmp.valueA ?? 0;
        const ocfV = cmp.valueB ?? 0;
        const divergence = ebV - ocfV;
        const positiveEbitdaNegOcf = ebV > 0 && ocfV < 0;
        const largeGap = Math.abs(ebV) > 0 && divergence > Math.max(Math.abs(ebV) * 0.3, 0.25);
        const classification: ForensicClassification = positiveEbitdaNegOcf
          ? 'risk_flag'
          : largeGap
            ? 'accounting_difference'
            : 'cleared';
        const materiality: ForensicMateriality = positiveEbitdaNegOcf
          ? 'critical'
          : largeGap
            ? 'high'
            : 'none';
        checks.push({
          checkNumber: 6,
          checkId: 'ebitda_vs_operating_cash_flow',
          checkName: 'EBITDA vs Operating Cash Flow',
          classification,
          materiality,
          summary: positiveEbitdaNegOcf
            ? `EBITDA is positive (${toNative(ebitda, defaultUnit).formattedNative}) while Operating Cash Flow is negative (${toNative(ocf, defaultUnit).formattedNative}) — high working-capital or add-back distortion.`
            : largeGap
              ? `Operating Cash Flow trails EBITDA by ${r2(divergence)} — inspect capitalized costs, ESOP add-backs, and working capital consumption.`
              : `Operating Cash Flow aligns reasonably with EBITDA.`,
          quantitativeDetail: `EBITDA ${toNative(ebitda, defaultUnit).formattedNative} vs Operating Cash Flow ${toNative(ocf, defaultUnit).formattedNative}.`,
          citations: [makeCitation(ebitda, defaultOrigin, defaultUnit), makeCitation(ocf, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'Rapidly growing inventory/receivables companies consume operating cash even when EBITDA-positive.',
            'Adjusted EBITDA frequently adds back non-cash ESOP and one-time legal/fundraising fees.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Provide an EBITDA-to-Operating Cash Flow bridge showing working capital movements, capitalized R&D/software, and every non-GAAP adjustment.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 7: Cash Flow vs Profitability
  {
    const pat = input.netIncomePat;
    const fcf = input.freeCashFlow;
    const dims: FinancialQualityDimensionId[] = ['earnings_quality', 'cash_conversion'];
    if (!pat || !fcf) {
      pushMissing(7, 'cash_flow_vs_profitability', 'Cash Flow vs Profitability (PAT vs FCF)', ['Statutory P&L (PAT / Net Income)', 'Cash Flow Statement (Free Cash Flow / CapEx)'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(pat, defaultUnit), toNative(fcf, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(7, 'cash_flow_vs_profitability', 'Cash Flow vs Profitability (PAT vs FCF)', pat, fcf, cmp.missingPair || `${pat.currency}/${fcf.currency}`, cmp.note, dims);
      } else {
        const patV = cmp.valueA ?? 0;
        const fcfV = cmp.valueB ?? 0;
        const patPosFcfNeg = patV > 0 && fcfV < 0;
        const gap = patV - fcfV;
        const significant = patPosFcfNeg || (Math.abs(patV) > 0 && gap > Math.abs(patV) * 0.4);
        const classification: ForensicClassification = patPosFcfNeg
          ? 'risk_flag'
          : significant
            ? 'accounting_difference'
            : 'cleared';
        const materiality: ForensicMateriality = patPosFcfNeg ? 'high' : significant ? 'medium' : 'none';
        checks.push({
          checkNumber: 7,
          checkId: 'cash_flow_vs_profitability',
          checkName: 'Cash Flow vs Profitability (PAT vs FCF)',
          classification,
          materiality,
          summary: patPosFcfNeg
            ? `Company reports positive net profit (${toNative(pat, defaultUnit).formattedNative}) despite negative Free Cash Flow (${toNative(fcf, defaultUnit).formattedNative}).`
            : significant
              ? `Free Cash Flow lags Net Profit due to CapEx, capitalized development, or working capital investment.`
              : `Free Cash Flow tracks Net Profit within normal accounting variance.`,
          quantitativeDetail: `Net Income/PAT ${toNative(pat, defaultUnit).formattedNative} vs Free Cash Flow ${toNative(fcf, defaultUnit).formattedNative}.`,
          citations: [makeCitation(pat, defaultOrigin, defaultUnit), makeCitation(fcf, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'Upfront manufacturing CapEx, warehouse build-out, or software capitalization creates legitimate PAT-vs-FCF divergence.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Detail maintenance vs growth CapEx and capitalized software/R&D explaining the gap between Net Profit and Free Cash Flow.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 8: Forecast vs Actual
  {
    const fcRev = input.forecastedRevenue;
    const actRev = input.actualRevenue ?? input.netRevenue;
    const dims: FinancialQualityDimensionId[] = ['reporting_reliability', 'earnings_quality'];
    if (!fcRev || !actRev) {
      pushMissing(8, 'forecast_vs_actual', 'Forecast vs Actual Execution', ['Prior annual operating budget / forecast', 'Actual realised P&L'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(fcRev, defaultUnit), toNative(actRev, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(8, 'forecast_vs_actual', 'Forecast vs Actual Execution', fcRev, actRev, cmp.missingPair || `${fcRev.currency}/${actRev.currency}`, cmp.note, dims);
      } else {
        const fcV = cmp.valueA ?? 0;
        const actV = cmp.valueB ?? 0;
        const attainmentPct = fcV > 0 ? r1((actV / fcV) * 100) : 100;
        const missPct = r1(100 - attainmentPct);
        const classification: ForensicClassification =
          attainmentPct >= 88
            ? 'cleared'
            : attainmentPct >= 70
              ? 'reporting_inconsistency'
              : 'risk_flag';
        const materiality: ForensicMateriality =
          attainmentPct >= 88 ? 'none' : attainmentPct < 65 ? 'high' : 'medium';
        checks.push({
          checkNumber: 8,
          checkId: 'forecast_vs_actual',
          checkName: 'Forecast vs Actual Execution',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Actual revenue achieved ${attainmentPct}% of prior forecast — strong budgeting discipline.`
              : `Actual revenue reached ${attainmentPct}% of forecast (${missPct}% shortfall) — calibrate forward projections conservatively.`,
          quantitativeDetail: `Forecast ${toNative(fcRev, defaultUnit).formattedNative} vs Actual ${toNative(actRev, defaultUnit).formattedNative} (Attainment: ${attainmentPct}%).`,
          citations: [makeCitation(fcRev, 'founder_spreadsheet', defaultUnit), makeCitation(actRev, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'Enterprise sales cycle slippage or deliberate burn-reduction pivot can reduce top-line attainment while improving efficiency.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : `Explain the ${missPct}% variance between budgeted revenue (${toNative(fcRev, defaultUnit).formattedNative}) and actuals (${toNative(actRev, defaultUnit).formattedNative}) and what changed in next-year forecast assumptions.`,
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 9: Channel Profitability
  {
    const channels = input.channels ?? [];
    const dims: FinancialQualityDimensionId[] = ['margin_durability', 'growth_sustainability'];
    if (channels.length === 0) {
      pushMissing(9, 'channel_profitability', 'Channel-Level Profitability (CM2 / CM3)', ['Channel-wise P&L / CM3 breakdown (D2C, marketplace, enterprise, partner)'], dims);
    } else {
      const negativeChannels = channels.filter((c) => c.contributionMarginPct < 0);
      const negRevShare = r1(negativeChannels.reduce((acc, c) => acc + c.revenueSharePct, 0));
      const weightedCm = r1(
        channels.reduce((acc, c) => acc + (c.revenueSharePct / 100) * c.contributionMarginPct, 0)
      );
      const blendedGap =
        input.blendedContributionMarginPct != null
          ? r1(Math.abs(input.blendedContributionMarginPct - weightedCm))
          : 0;
      const classification: ForensicClassification =
        blendedGap >= 5
          ? 'reporting_inconsistency'
          : negativeChannels.length > 0 && negRevShare >= 25
            ? 'risk_flag'
            : negativeChannels.length > 0
              ? 'accounting_difference'
              : 'cleared';
      const materiality: ForensicMateriality =
        negRevShare >= 40 || blendedGap >= 8
          ? 'high'
          : classification === 'cleared'
            ? 'none'
            : 'medium';
      checks.push({
        checkNumber: 9,
        checkId: 'channel_profitability',
        checkName: 'Channel-Level Profitability (CM2 / CM3)',
        classification,
        materiality,
        summary:
          classification === 'cleared'
            ? `All ${channels.length} channels show positive contribution margin (weighted CM ${weightedCm}%).`
            : `${negativeChannels.length} channel(s) representing ${negRevShare}% of revenue run negative contribution margin (weighted CM ${weightedCm}%${blendedGap >= 5 ? `; differs ${blendedGap}pp from headline ${input.blendedContributionMarginPct}%` : ''}).`,
        quantitativeDetail: channels
          .map((c) => `${c.channelName}: ${c.revenueSharePct}% rev share @ ${c.contributionMarginPct}% CM`)
          .join(' | '),
        citations: [],
        benignExplanations: [
          'New acquisition channels (e.g., quick-commerce launch or new enterprise outbound pod) can run temporarily negative CM3 during ramp.',
        ],
        founderClarificationQuestion:
          classification === 'cleared'
            ? null
            : `Explain the path to positive CM3 in negative-margin channel(s) (${negativeChannels.map((c) => c.channelName).join(', ')}) including ad/performance-marketing and fulfillment allocations.`,
        requiredMissingDocuments: [],
        linkedDimensions: dims,
      });
    }
  }

  // CHECK 10: Inventory Growth
  {
    const invCurr = input.inventoryCurrent;
    const invPrev = input.inventoryPrior;
    const revCurr = input.netRevenue ?? input.recognisedGaapRevenue;
    const revPrev = input.priorYearRevenue;
    const dio = input.dioDays;
    const dims: FinancialQualityDimensionId[] = ['cash_conversion', 'balance_sheet_risk'];
    if ((!invCurr || !invPrev) && dio == null) {
      pushMissing(10, 'inventory_growth', 'Inventory Growth & Obsolescence Check', ['Comparative Inventory Balance Sheet & Aging / DIO schedule'], dims);
    } else {
      let invGrowthPct: number | null = null;
      let revGrowthPct: number | null = null;
      let fxBlocked = false;
      const cits: ForensicCheckResult['citations'] = [];

      if (invCurr && invPrev) {
        const cmp = compareMonetaryAmountsWithPolicy(toNative(invCurr, defaultUnit), toNative(invPrev, defaultUnit), fxPolicy);
        if (cmp.status === 'fx_reconciliation_required') {
          pushFxRequired(10, 'inventory_growth', 'Inventory Growth & Obsolescence Check', invCurr, invPrev, cmp.missingPair || `${invCurr.currency}/${invPrev.currency}`, cmp.note, dims);
          fxBlocked = true;
        } else if (cmp.valueB && cmp.valueB > 0 && cmp.valueA !== null) {
          invGrowthPct = r1(((cmp.valueA - cmp.valueB) / cmp.valueB) * 100);
          cits.push(makeCitation(invCurr, defaultOrigin, defaultUnit), makeCitation(invPrev, defaultOrigin, defaultUnit));
        }
      }
      if (!fxBlocked && revCurr && revPrev) {
        const rv = compareMonetaryAmountsWithPolicy(toNative(revCurr, defaultUnit), toNative(revPrev, defaultUnit), fxPolicy);
        if (rv.status !== 'fx_reconciliation_required' && rv.valueB && rv.valueB > 0 && rv.valueA !== null) {
          revGrowthPct = r1(((rv.valueA - rv.valueB) / rv.valueB) * 100);
        }
      }

      if (!fxBlocked) {
        const outpacing = invGrowthPct !== null && revGrowthPct !== null && invGrowthPct > revGrowthPct + 25;
        const highDio = dio != null && dio > 90;
        const classification: ForensicClassification = outpacing || highDio ? 'risk_flag' : 'cleared';
        const materiality: ForensicMateriality =
          (dio != null && dio > 135) || (outpacing && highDio)
            ? 'high'
            : classification === 'risk_flag'
              ? 'medium'
              : 'none';
        checks.push({
          checkNumber: 10,
          checkId: 'inventory_growth',
          checkName: 'Inventory Growth & Obsolescence Check',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Inventory velocity is disciplined (DIO ${dio ?? 'N/A'} days${invGrowthPct !== null ? `, inventory YoY ${invGrowthPct}%` : ''}).`
              : `Inventory buildup risk: ${outpacing ? `inventory grew ${invGrowthPct}% vs revenue growth ${revGrowthPct}%` : ''}${highDio ? `${outpacing ? '; ' : ''}DIO elevated at ${dio} days` : ''}.`,
          quantitativeDetail: `Inventory YoY: ${invGrowthPct ?? 'N/A'}% | Revenue YoY: ${revGrowthPct ?? 'N/A'}% | DIO: ${dio ?? 'N/A'} days.`,
          citations: cits,
          benignExplanations: [
            'Pre-festive or pre-launch stock build for newly onboarded dark stores / retail chains temporarily elevates DIO.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Provide SKU-level inventory aging (>90d / >180d), expiry/obsolescence provisions, and replenishment lead times.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 11: Working Capital
  {
    const dso = input.dsoDays;
    const dio = input.dioDays;
    const dpo = input.dpoDays;
    const dims: FinancialQualityDimensionId[] = ['cash_conversion', 'balance_sheet_risk'];
    if (dso == null && dio == null && dpo == null) {
      pushMissing(11, 'working_capital', 'Working Capital & Cash Conversion Cycle', ['Working Capital schedule (DSO, DIO, DPO)'], dims);
    } else {
      const ccc = r1((dso ?? 0) + (dio ?? 0) - (dpo ?? 0));
      const classification: ForensicClassification = ccc > 60 ? 'risk_flag' : 'cleared';
      const materiality: ForensicMateriality = ccc > 105 ? 'high' : ccc > 60 ? 'medium' : 'none';
      checks.push({
        checkNumber: 11,
        checkId: 'working_capital',
        checkName: 'Working Capital & Cash Conversion Cycle',
        classification,
        materiality,
        summary:
          classification === 'cleared'
            ? `Cash Conversion Cycle is well-controlled at ${ccc} days (DSO ${dso ?? 0} + DIO ${dio ?? 0} - DPO ${dpo ?? 0}).`
            : `Extended Cash Conversion Cycle of ${ccc} days creates working-capital cash drag as the business scales.`,
        quantitativeDetail: `CCC = ${dso ?? 0} (DSO) + ${dio ?? 0} (DIO) - ${dpo ?? 0} (DPO) = ${ccc} days.`,
        citations: [],
        benignExplanations: [
          'Vendor credit lines or bill discounting can offset long receivable cycles once scale is achieved.',
        ],
        founderClarificationQuestion:
          classification === 'cleared'
            ? null
            : `How will the ${ccc}-day Cash Conversion Cycle be financed at 3x revenue scale without consuming equity capital?`,
        requiredMissingDocuments: [],
        linkedDimensions: dims,
      });
    }
  }

  // CHECK 12: Customer Concentration
  {
    const t1 = input.top1CustomerRevenuePct;
    const t3 = input.top3CustomersRevenuePct;
    const t10 = input.top10CustomersRevenuePct;
    const dims: FinancialQualityDimensionId[] = ['revenue_quality', 'balance_sheet_risk'];
    if (t1 == null && t3 == null && t10 == null) {
      pushMissing(12, 'customer_concentration', 'Customer Concentration Analysis', ['Top-20 customer revenue concentration schedule'], dims);
    } else {
      const critical = (t1 != null && t1 >= 30) || (t3 != null && t3 >= 60);
      const high = (t1 != null && t1 >= 20) || (t3 != null && t3 >= 45) || (t10 != null && t10 >= 75);
      const classification: ForensicClassification = critical || high ? 'risk_flag' : 'cleared';
      const materiality: ForensicMateriality = critical ? 'critical' : high ? 'high' : 'none';
      checks.push({
        checkNumber: 12,
        checkId: 'customer_concentration',
        checkName: 'Customer Concentration Analysis',
        classification,
        materiality,
        summary:
          classification === 'cleared'
            ? `Customer revenue is well diversified (Top 1: ${t1 ?? 'N/A'}%, Top 3: ${t3 ?? 'N/A'}%, Top 10: ${t10 ?? 'N/A'}%).`
            : `Elevated customer concentration risk (Top 1: ${t1 ?? 'N/A'}%, Top 3: ${t3 ?? 'N/A'}%, Top 10: ${t10 ?? 'N/A'}%) — single-logo churn could impair revenue durability.`,
        quantitativeDetail: `Top 1: ${t1 ?? 'N/A'}% | Top 3: ${t3 ?? 'N/A'}% | Top 10: ${t10 ?? 'N/A'}%.`,
        citations: [],
        benignExplanations: [
          'Early-stage enterprise software companies often start with 2-3 lighthouse accounts before broadening logo base.',
        ],
        founderClarificationQuestion:
          classification === 'cleared'
            ? null
            : 'Provide contract renewal dates, multi-year lock-in terms, and direct customer reference access for the top 3 accounts.',
        requiredMissingDocuments: [],
        linkedDimensions: dims,
      });
    }
  }

  // CHECK 13: Revenue Concentration (Product / Channel / Geography)
  {
    const prod = input.topSingleProductOrSkuPct;
    const ch = input.topSingleChannelPct;
    const geo = input.topSingleGeographyPct;
    const dims: FinancialQualityDimensionId[] = ['revenue_quality', 'growth_sustainability'];
    if (prod == null && ch == null && geo == null) {
      pushMissing(13, 'revenue_concentration', 'Revenue Concentration (Product / Channel / Geography)', ['Revenue mix breakdown by product/SKU, channel, and geography'], dims);
    } else {
      const maxConc = Math.max(prod ?? 0, ch ?? 0, geo ?? 0);
      const classification: ForensicClassification = maxConc >= 70 ? 'risk_flag' : 'cleared';
      const materiality: ForensicMateriality = maxConc >= 85 ? 'high' : maxConc >= 70 ? 'medium' : 'none';
      checks.push({
        checkNumber: 13,
        checkId: 'revenue_concentration',
        checkName: 'Revenue Concentration (Product / Channel / Geography)',
        classification,
        materiality,
        summary:
          classification === 'cleared'
            ? `Revenue mix is reasonably balanced across products, channels, and geographies (peak concentration ${maxConc}%).`
            : `High structural concentration (${maxConc}% peak share in a single product/channel/geography) exposes growth to platform or SKU risk.`,
        quantitativeDetail: `Top Product/SKU: ${prod ?? 'N/A'}% | Top Channel: ${ch ?? 'N/A'}% | Top Geography: ${geo ?? 'N/A'}%.`,
        citations: [],
        benignExplanations: [
          'Focused wedge products or single-city density strategies intentionally concentrate early revenue before horizontal expansion.',
        ],
        founderClarificationQuestion:
          classification === 'cleared'
            ? null
            : 'What platform-policy, algorithm, or single-SKU vulnerability exists given >70% revenue concentration, and what is the diversification plan?',
        requiredMissingDocuments: [],
        linkedDimensions: dims,
      });
    }
  }

  // CHECK 14: One-Time vs Recurring Revenue
  {
    const recurring = input.reportedArrOrRecurring;
    const oneTime = input.oneTimeServicesOrGrants;
    const total = input.totalRecognisedRevenue ?? input.netRevenue;
    const dims: FinancialQualityDimensionId[] = ['revenue_quality', 'reporting_reliability'];
    if (!oneTime || (!recurring && !total)) {
      pushMissing(14, 'one_time_vs_recurring', 'One-Time vs Recurring Revenue Separation', ['Revenue schedule separating recurring subscriptions from one-time services/grants'], dims);
    } else {
      const denomFig = total ?? recurring!;
      const cmp = compareMonetaryAmountsWithPolicy(toNative(oneTime, defaultUnit), toNative(denomFig, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(14, 'one_time_vs_recurring', 'One-Time vs Recurring Revenue Separation', oneTime, denomFig, cmp.missingPair || `${oneTime.currency}/${denomFig.currency}`, cmp.note, dims);
      } else {
        const oneTimeV = cmp.valueA ?? 0;
        const totalV = cmp.valueB ?? 0;
        const oneTimeSharePct = totalV > 0 ? r1((oneTimeV / totalV) * 100) : 0;
        const classification: ForensicClassification =
          oneTimeSharePct <= 10
            ? 'cleared'
            : oneTimeSharePct >= 25
              ? 'unresolved_contradiction'
              : 'accounting_difference';
        const materiality: ForensicMateriality =
          oneTimeSharePct <= 10 ? 'none' : oneTimeSharePct >= 30 ? 'high' : 'medium';
        checks.push({
          checkNumber: 14,
          checkId: 'one_time_vs_recurring',
          checkName: 'One-Time vs Recurring Revenue Separation',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Non-recurring revenue is limited (${oneTimeSharePct}% of total) — recurring revenue quality intact.`
              : `One-time services/setup/grants represent ${oneTimeSharePct}% of revenue — verify headline ARR excludes all non-recurring line items.`,
          quantitativeDetail: `One-Time Revenue ${toNative(oneTime, defaultUnit).formattedNative} / Total ${toNative(denomFig, defaultUnit).formattedNative} (${oneTimeSharePct}%).`,
          citations: [makeCitation(oneTime, defaultOrigin, defaultUnit), makeCitation(denomFig, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'Enterprise implementations frequently carry initial onboarding/integration fees alongside recurring multi-year licenses.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Confirm that quoted ARR strictly excludes implementation fees, custom engineering, hardware pass-throughs, and non-recurring grants.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 15: CAC vs Contribution LTV
  {
    const cac = input.fullyLoadedCac;
    const contribLtv = input.contributionLtv;
    const deckLtv = input.deckClaimedLtv;
    const dims: FinancialQualityDimensionId[] = ['capital_efficiency', 'margin_durability'];
    if (!cac || !contribLtv) {
      pushMissing(15, 'cac_vs_contribution_ltv', 'CAC vs Contribution-Margin LTV', ['Fully-loaded S&M / CAC schedule', 'Contribution-margin-adjusted LTV cohort model'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(contribLtv, 'raw'), toNative(cac, 'raw'), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(15, 'cac_vs_contribution_ltv', 'CAC vs Contribution-Margin LTV', contribLtv, cac, cmp.missingPair || `${contribLtv.currency}/${cac.currency}`, cmp.note, dims);
      } else {
        const ltvV = cmp.valueA ?? 0;
        const cacV = cmp.valueB ?? 0;
        const ratio = cacV > 0 ? r2(ltvV / cacV) : 0;
        let deckLtvInflated = false;
        if (deckLtv) {
          const ltvDiff = compareMonetaryAmountsWithPolicy(toNative(deckLtv, 'raw'), toNative(contribLtv, 'raw'), fxPolicy);
          if (ltvDiff.status !== 'fx_reconciliation_required' && ltvDiff.valueA && ltvDiff.valueB && ltvDiff.valueA > ltvDiff.valueB * 1.3) {
            deckLtvInflated = true;
          }
        }
        const classification: ForensicClassification = deckLtvInflated
          ? 'accounting_difference'
          : ratio < 2.5 || (input.cacPaybackMonths != null && input.cacPaybackMonths > 24)
            ? 'risk_flag'
            : 'cleared';
        const materiality: ForensicMateriality =
          ratio < 1.5
            ? 'critical'
            : ratio < 2.5 || deckLtvInflated
              ? 'high'
              : classification === 'cleared'
                ? 'none'
                : 'medium';
        checks.push({
          checkNumber: 15,
          checkId: 'cac_vs_contribution_ltv',
          checkName: 'CAC vs Contribution-Margin LTV',
          classification,
          materiality,
          summary: deckLtvInflated
            ? `Deck LTV materially exceeds contribution-margin-adjusted LTV (${ratio}x true Contribution LTV:CAC) — likely uses revenue LTV instead of contribution LTV.`
            : ratio < 2.5
              ? `Contribution LTV:CAC is compressed at ${ratio}x${input.cacPaybackMonths ? ` (${input.cacPaybackMonths}m payback)` : ''} — unit acquisition economics under strain.`
              : `Contribution LTV:CAC is strong at ${ratio}x${input.cacPaybackMonths ? ` (${input.cacPaybackMonths}m payback)` : ''}.`,
          quantitativeDetail: `Contribution LTV ${toNative(contribLtv, 'raw').formattedNative} / Fully-Loaded CAC ${toNative(cac, 'raw').formattedNative} = ${ratio}x.`,
          citations: [makeCitation(cac, defaultOrigin, 'raw'), makeCitation(contribLtv, defaultOrigin, 'raw')],
          benignExplanations: [
            'Many founder decks compute LTV on top-line revenue rather than gross/contribution margin; reconciling to CM3 standardizes evaluation.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Share cohort-level contribution LTV (after COGS, fulfillment, and retention churn) and confirm CAC includes full S&M salaries, agency fees, and discounts.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 16: Retention vs Reported Repeat
  {
    const repeat = input.reportedRepeatOrderPct;
    const nrr = input.cohortDollarRetentionNrrPct;
    const grr = input.cohortGrossRetentionGrrPct;
    const dims: FinancialQualityDimensionId[] = ['growth_sustainability', 'reporting_reliability'];
    if (repeat == null && nrr == null && grr == null) {
      pushMissing(16, 'retention_vs_reported_repeat', 'Retention vs Reported Repeat Reconciliation', ['Monthly customer cohort retention table (dollar & logo retention)'], dims);
    } else {
      const gapRepeatVsGrr = repeat != null && grr != null ? r1(repeat - grr) : 0;
      const weakCohort = (grr != null && grr < 75) || (nrr != null && nrr < 95);
      const classification: ForensicClassification =
        gapRepeatVsGrr >= 15
          ? 'accounting_difference'
          : weakCohort
            ? 'risk_flag'
            : 'cleared';
      const materiality: ForensicMateriality =
        gapRepeatVsGrr >= 25 || (grr != null && grr < 60)
          ? 'high'
          : classification === 'cleared'
            ? 'none'
            : 'medium';
      checks.push({
        checkNumber: 16,
        checkId: 'retention_vs_reported_repeat',
        checkName: 'Retention vs Reported Repeat Reconciliation',
        classification,
        materiality,
        summary:
          gapRepeatVsGrr >= 15
            ? `Headline repeat rate (${repeat}%) exceeds empirical cohort GRR (${grr}%) by ${gapRepeatVsGrr}pp — verify denominator (share of orders from repeat buyers vs cohort survival).`
            : weakCohort
              ? `Empirical cohort retention shows leakage (NRR: ${nrr ?? 'N/A'}%, GRR: ${grr ?? 'N/A'}%).`
              : `Cohort retention aligns cleanly (NRR: ${nrr ?? 'N/A'}%, GRR: ${grr ?? 'N/A'}%, Repeat: ${repeat ?? 'N/A'}%).`,
        quantitativeDetail: `Reported Repeat: ${repeat ?? 'N/A'}% | Cohort NRR: ${nrr ?? 'N/A'}% | Cohort GRR: ${grr ?? 'N/A'}%.`,
        citations: [],
        benignExplanations: [
          '"% of monthly orders from repeat customers" naturally rises as brand ages even when M6/M12 cohort retention is declining.',
        ],
        founderClarificationQuestion:
          classification === 'cleared'
            ? null
            : 'Provide raw monthly cohort survival matrix (M1, M3, M6, M12 dollar & logo retention) separated from blended repeat-order share.',
        requiredMissingDocuments: [],
        linkedDimensions: dims,
      });
    }
  }

  // CHECK 17: Monthly vs Annual Reconciliation
  {
    const monthly = input.latestMonthRevenueOrMrr;
    const annual = input.trailingAnnualRevenue ?? input.netRevenue;
    const dims: FinancialQualityDimensionId[] = ['growth_sustainability', 'reporting_reliability'];
    if (!monthly || !annual) {
      pushMissing(17, 'monthly_vs_annual', 'Monthly Run-Rate vs Trailing Annual Revenue', ['Monthly P&L / MRR series (trailing 12 months)', 'Annual FY revenue statement'], dims);
    } else {
      const mAmt = toNative(monthly, defaultUnit);
      const aAmt = toNative(annual, defaultUnit);
      const annualizedMonthly: NativeMonetaryAmount = {
        ...mAmt,
        rawValue: r2(mAmt.rawValue * 12),
        baseAmount: mAmt.baseAmount * 12,
        nativeMillions: mAmt.nativeMillions * 12,
        nativeCrores: mAmt.nativeCrores !== null ? mAmt.nativeCrores * 12 : null,
        nativeLakhs: mAmt.nativeLakhs !== null ? mAmt.nativeLakhs * 12 : null,
        formattedNative: formatNativeMoney(mAmt.baseAmount * 12, mAmt.currency),
      };
      const cmp = compareMonetaryAmountsWithPolicy(annualizedMonthly, aAmt, fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(17, 'monthly_vs_annual', 'Monthly Run-Rate vs Trailing Annual Revenue', monthly, annual, cmp.missingPair || `${monthly.currency}/${annual.currency}`, cmp.note, dims);
      } else {
        const annM = cmp.valueA ?? 0;
        const fyV = cmp.valueB ?? 0;
        const ratio = fyV > 0 ? r2(annM / fyV) : 0;
        const classification: ForensicClassification =
          ratio > 1.45 || ratio < 0.75
            ? 'reporting_inconsistency'
            : 'cleared';
        const materiality: ForensicMateriality =
          ratio > 1.8 || ratio < 0.6 ? 'high' : classification === 'cleared' ? 'none' : 'medium';
        checks.push({
          checkNumber: 17,
          checkId: 'monthly_vs_annual',
          checkName: 'Monthly Run-Rate vs Trailing Annual Revenue',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Annualized latest-month run-rate (${annualizedMonthly.formattedNative}) is consistent with trailing annual revenue (${aAmt.formattedNative}, ${ratio}x ratio).`
              : ratio > 1.45
                ? `Annualized latest-month run-rate (${annualizedMonthly.formattedNative}) is ${ratio}x trailing annual revenue (${aAmt.formattedNative}) — verify seasonality/festive spike vs sustainable run-rate.`
                : `Annualized latest-month run-rate (${annualizedMonthly.formattedNative}) fell to ${ratio}x trailing annual revenue (${aAmt.formattedNative}) — signals recent deceleration.`,
          quantitativeDetail: `Latest Month ×12 = ${annualizedMonthly.formattedNative} vs Trailing Annual = ${aAmt.formattedNative} (${ratio}x).`,
          citations: [makeCitation(monthly, defaultOrigin, defaultUnit), makeCitation(annual, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'High-growth startups legitimately exhibit exit run-rates 1.3x–1.6x above trailing FY totals; seasonal peaks (Diwali / Q4 enterprise) can amplify single-month annualization.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Share the full 12-month trailing revenue series to distinguish genuine compounding from one-month festive/promotional spikes.',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 18: Cap-Table Ownership Inconsistencies
  {
    const holders = input.capTableStakeholders ?? [];
    const dims: FinancialQualityDimensionId[] = ['reporting_reliability', 'balance_sheet_risk'];
    if (holders.length === 0 && input.deckFounderOwnershipPct == null && input.capTableFounderOwnershipPct == null) {
      pushMissing(18, 'cap_table_ownership_inconsistencies', 'Cap-Table Ownership Consistency', ['Fully diluted Cap Table (XLSX/CSV) + SAFE/Convertible Note register'], dims);
    } else {
      const sumPct = holders.length > 0 ? r2(holders.reduce((a, h) => a + h.ownershipPct, 0)) : 100;
      const sumMismatch = holders.length > 0 && Math.abs(sumPct - 100) > 0.25;
      const founderDiff =
        input.deckFounderOwnershipPct != null && input.capTableFounderOwnershipPct != null
          ? r2(Math.abs(input.deckFounderOwnershipPct - input.capTableFounderOwnershipPct))
          : 0;
      const unmodeledSafes = input.unmodeledSafeOrConvertibleCount ?? 0;

      const classification: ForensicClassification =
        sumMismatch || founderDiff >= 3
          ? 'unresolved_contradiction'
          : unmodeledSafes > 0
            ? 'reporting_inconsistency'
            : 'cleared';
      const materiality: ForensicMateriality =
        sumMismatch || founderDiff >= 5
          ? 'critical'
          : unmodeledSafes > 0 || founderDiff >= 3
            ? 'high'
            : 'none';
      checks.push({
        checkNumber: 18,
        checkId: 'cap_table_ownership_inconsistencies',
        checkName: 'Cap-Table Ownership Consistency',
        classification,
        materiality,
        summary:
          classification === 'cleared'
            ? `Cap table ownership sums to ${sumPct}% with zero unmodeled convertibles or deck inconsistencies.`
            : [
                sumMismatch ? `Ownership sums to ${sumPct}% (expected 100.0%).` : '',
                founderDiff >= 3 ? `Founder ownership differs between deck (${input.deckFounderOwnershipPct}%) and cap table (${input.capTableFounderOwnershipPct}%).` : '',
                unmodeledSafes > 0 ? `${unmodeledSafes} unmodeled SAFE/convertible note(s) excluded from diluted ownership.` : '',
              ]
                .filter(Boolean)
                .join(' '),
        quantitativeDetail: `Sum: ${sumPct}% | Unmodeled SAFEs/Notes: ${unmodeledSafes} | Deck vs Cap-Table Founder Delta: ${founderDiff}pp.`,
        citations: [],
        benignExplanations: [
          'Unallocated ESOP pool or pending SHA conversion of bridge SAFEs frequently explains raw vs fully-diluted ownership gaps.',
        ],
        founderClarificationQuestion:
          classification === 'cleared'
            ? null
            : 'Provide a fully diluted cap table summing to exactly 100.00%, including unallocated ESOP, all SAFEs/CCDs/notes with caps & discounts, and latest MCA/Carta filing.',
        requiredMissingDocuments: [],
        linkedDimensions: dims,
      });
    }
  }

  // CHECK 19: Funding History vs Valuation
  {
    const raised = input.cumulativeCapitalRaised;
    const preMoney = input.currentPreMoneyValuation;
    const priorPost = input.priorRoundPostMoneyValuation;
    const liqPref = input.totalLiquidationPreferenceStack;
    const dims: FinancialQualityDimensionId[] = ['capital_efficiency', 'balance_sheet_risk'];
    if (!raised || !preMoney) {
      pushMissing(19, 'funding_history_vs_valuation', 'Funding History vs Valuation & Preference Overhang', ['Historical funding & valuation ledger', 'Preference stack / SHA summary'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(preMoney, defaultUnit), toNative(raised, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(19, 'funding_history_vs_valuation', 'Funding History vs Valuation & Preference Overhang', preMoney, raised, cmp.missingPair || `${preMoney.currency}/${raised.currency}`, cmp.note, dims);
      } else {
        const valV = cmp.valueA ?? 0;
        const raisedV = cmp.valueB ?? 0;
        const valToRaisedRatio = raisedV > 0 ? r2(valV / raisedV) : 0;
        let downRound = false;
        if (priorPost) {
          const stepCmp = compareMonetaryAmountsWithPolicy(toNative(preMoney, defaultUnit), toNative(priorPost, defaultUnit), fxPolicy);
          if (stepCmp.status !== 'fx_reconciliation_required' && stepCmp.valueA !== null && stepCmp.valueB !== null && stepCmp.valueA < stepCmp.valueB) {
            downRound = true;
          }
        }
        let prefOverhang = false;
        if (liqPref) {
          const prefCmp = compareMonetaryAmountsWithPolicy(toNative(liqPref, defaultUnit), toNative(preMoney, defaultUnit), fxPolicy);
          if (prefCmp.status !== 'fx_reconciliation_required' && prefCmp.valueA !== null && prefCmp.valueB && prefCmp.valueA / prefCmp.valueB >= 0.45) {
            prefOverhang = true;
          }
        }
        const classification: ForensicClassification =
          downRound || prefOverhang || valToRaisedRatio < 2.0 ? 'risk_flag' : 'cleared';
        const materiality: ForensicMateriality =
          downRound || prefOverhang
            ? 'high'
            : valToRaisedRatio < 2.0
              ? 'medium'
              : 'none';
        checks.push({
          checkNumber: 19,
          checkId: 'funding_history_vs_valuation',
          checkName: 'Funding History vs Valuation & Preference Overhang',
          classification,
          materiality,
          summary:
            classification === 'cleared'
              ? `Valuation-to-capital-raised ratio is healthy (${valToRaisedRatio}x) with clean progression.`
              : `Capital-efficiency / structure alert: Valuation is ${valToRaisedRatio}x cumulative capital raised${downRound ? '; flat/down-round vs prior post-money' : ''}${prefOverhang ? '; liquidation preference overhang >=45% of valuation' : ''}.`,
          quantitativeDetail: `Pre-Money ${toNative(preMoney, defaultUnit).formattedNative} vs Cumulative Raised ${toNative(raised, defaultUnit).formattedNative} (${valToRaisedRatio}x).`,
          citations: [makeCitation(raised, defaultOrigin, defaultUnit), makeCitation(preMoney, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'Hardware, deep-tech, or regulated fintech companies often require heavier upfront equity before valuation inflection.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : 'Provide complete historical financing table (round dates, post-money valuations, seniority, participating/non-participating liquidation preferences, anti-dilution ratchets).',
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // CHECK 20: Runway vs Actual Cash Consumption
  {
    const cash = input.unrestrictedCashOnHand;
    const actualBurn = input.actualMonthlyTotalCashOutflow ?? input.reportedMonthlyOperatingBurn;
    const claimedRunway = input.claimedRunwayMonths;
    const dims: FinancialQualityDimensionId[] = ['balance_sheet_risk', 'reporting_reliability'];
    if (!cash || !actualBurn) {
      pushMissing(20, 'runway_vs_actual_cash_consumption', 'Runway vs Actual Cash Consumption', ['Latest bank balance statement', 'Trailing 3-month actual cash outflow schedule'], dims);
    } else {
      const cmp = compareMonetaryAmountsWithPolicy(toNative(cash, defaultUnit), toNative(actualBurn, defaultUnit), fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        pushFxRequired(20, 'runway_vs_actual_cash_consumption', 'Runway vs Actual Cash Consumption', cash, actualBurn, cmp.missingPair || `${cash.currency}/${actualBurn.currency}`, cmp.note, dims);
      } else {
        const cashV = cmp.valueA ?? 0;
        const burnV = Math.abs(cmp.valueB ?? 0);
        const calcRunway = burnV > 0 ? r1(cashV / burnV) : 99;
        const runwayGap = claimedRunway != null ? r1(claimedRunway - calcRunway) : 0;
        const overstatedRunway = claimedRunway != null && runwayGap >= 3.5;
        const lowRunway = calcRunway < 9;

        const classification: ForensicClassification = overstatedRunway
          ? 'unresolved_contradiction'
          : lowRunway
            ? 'risk_flag'
            : 'cleared';
        const materiality: ForensicMateriality =
          calcRunway < 6 || runwayGap >= 6
            ? 'critical'
            : overstatedRunway || lowRunway
              ? 'high'
              : 'none';
        checks.push({
          checkNumber: 20,
          checkId: 'runway_vs_actual_cash_consumption',
          checkName: 'Runway vs Actual Cash Consumption',
          classification,
          materiality,
          summary: overstatedRunway
            ? `Claimed runway (${claimedRunway}m) exceeds calculated runway (${calcRunway}m) by ${runwayGap} months based on actual cash consumption.`
            : lowRunway
              ? `Calculated liquidity runway is tight at ${calcRunway} months based on actual monthly cash consumption.`
              : `Calculated runway (${calcRunway} months) aligns with disclosures${claimedRunway != null ? ` (claimed: ${claimedRunway}m)` : ''}.`,
          quantitativeDetail: `Cash ${toNative(cash, defaultUnit).formattedNative} / Monthly Outflow ${toNative(actualBurn, defaultUnit).formattedNative} = ${calcRunway} months${claimedRunway != null ? ` (Claimed: ${claimedRunway}m)` : ''}.`,
          citations: [makeCitation(cash, 'bank_statement_or_tax_registry', defaultUnit), makeCitation(actualBurn, defaultOrigin, defaultUnit)],
          benignExplanations: [
            'Founders often calculate runway using EBITDA operating burn while excluding CapEx, inventory build, debt repayments, or planned hiring ramp.',
          ],
          founderClarificationQuestion:
            classification === 'cleared'
              ? null
              : `Reconcile claimed runway (${claimedRunway ?? 'N/A'}m) against actual bank cash balance (${toNative(cash, defaultUnit).formattedNative}) and trailing 3-month total cash outflows (${toNative(actualBurn, defaultUnit).formattedNative}/mo).`,
          requiredMissingDocuments: [],
          linkedDimensions: dims,
        });
      }
    }
  }

  // 8-Dimension Institutional Financial Quality Assessment
  const DIMENSION_DEFS: Array<{ id: FinancialQualityDimensionId; label: string }> = [
    { id: 'revenue_quality', label: 'Revenue Quality' },
    { id: 'earnings_quality', label: 'Earnings Quality' },
    { id: 'cash_conversion', label: 'Cash Conversion' },
    { id: 'capital_efficiency', label: 'Capital Efficiency' },
    { id: 'growth_sustainability', label: 'Growth Sustainability' },
    { id: 'reporting_reliability', label: 'Reporting Reliability' },
    { id: 'margin_durability', label: 'Margin Durability' },
    { id: 'balance_sheet_risk', label: 'Balance-Sheet Risk' },
  ];

  const penaltyForCheck = (c: ForensicCheckResult): number => {
    if (c.classification === 'cleared') return 0;
    if (c.classification === 'insufficient_documents') return 0;
    if (c.classification === 'fx_reconciliation_required') return 12;
    if (c.classification === 'accounting_difference') {
      return c.materiality === 'critical' ? 22 : c.materiality === 'high' ? 14 : 8;
    }
    if (c.classification === 'reporting_inconsistency') {
      return c.materiality === 'critical' ? 28 : c.materiality === 'high' ? 18 : 10;
    }
    if (c.classification === 'risk_flag') {
      return c.materiality === 'critical' ? 35 : c.materiality === 'high' ? 24 : 14;
    }
    // unresolved_contradiction
    return c.materiality === 'critical' ? 42 : c.materiality === 'high' ? 30 : 18;
  };

  const scoreToRating = (score: number | null): FinancialQualityDimensionScore['rating'] => {
    if (score === null) return 'insufficient_data';
    if (score >= 80) return 'strong';
    if (score >= 62) return 'acceptable';
    if (score >= 42) return 'caution';
    return 'weak';
  };

  const dimensions: FinancialQualityDimensionScore[] = DIMENSION_DEFS.map((def) => {
    const linked = checks.filter((c) => c.linkedDimensions.includes(def.id));
    const evaluated = linked.filter((c) => c.classification !== 'insufficient_documents');
    if (evaluated.length === 0) {
      return {
        dimensionId: def.id,
        label: def.label,
        score: null,
        rating: 'insufficient_data',
        checksEvaluated: 0,
        checksTotal: linked.length,
        drivers: [],
        gaps: linked.flatMap((c) => c.requiredMissingDocuments),
      };
    }

    const totalPenalty = evaluated.reduce((acc, c) => acc + penaltyForCheck(c), 0);
    // Cap score slightly if documents are not independently verified for reporting_reliability
    const verificationCap =
      def.id === 'reporting_reliability' && rootEpistemic.verificationStatus !== 'independently_verified'
        ? 85
        : 100;
    const rawScore = Math.max(5, Math.min(verificationCap, Math.round(96 - totalPenalty)));
    const drivers = evaluated.map((c) => `[${c.classification}] ${c.checkName}: ${c.summary}`);
    const gaps = linked
      .filter((c) => c.classification === 'insufficient_documents' || c.classification === 'fx_reconciliation_required')
      .flatMap((c) => c.requiredMissingDocuments);

    return {
      dimensionId: def.id,
      label: def.label,
      score: rawScore,
      rating: scoreToRating(rawScore),
      checksEvaluated: evaluated.length,
      checksTotal: linked.length,
      drivers,
      gaps: Array.from(new Set(gaps)),
    };
  });

  const scoredDims = dimensions.filter((d) => d.score !== null);
  const overallScore =
    scoredDims.length > 0
      ? Math.round(scoredDims.reduce((acc, d) => acc + (d.score ?? 0), 0) / scoredDims.length)
      : null;

  const summary: FinancialForensicsV4Result['summary'] = {
    totalChecks: 20,
    evaluatedCount: checks.filter((c) => c.classification !== 'insufficient_documents').length,
    clearedCount: checks.filter((c) => c.classification === 'cleared').length,
    accountingDifferencesCount: checks.filter((c) => c.classification === 'accounting_difference').length,
    reportingInconsistenciesCount: checks.filter((c) => c.classification === 'reporting_inconsistency').length,
    riskFlagsCount: checks.filter((c) => c.classification === 'risk_flag').length,
    unresolvedContradictionsCount: checks.filter((c) => c.classification === 'unresolved_contradiction').length,
    fxReconciliationRequiredCount: checks.filter((c) => c.classification === 'fx_reconciliation_required').length,
    insufficientDocumentsCount: checks.filter((c) => c.classification === 'insufficient_documents').length,
    criticalOrHighCount: checks.filter((c) => c.materiality === 'critical' || c.materiality === 'high').length,
  };

  const founderClarificationPacket = checks
    .filter((c) => c.founderClarificationQuestion && c.classification !== 'cleared')
    .map((c) => ({
      checkId: c.checkId,
      classification: c.classification,
      materiality: c.materiality,
      question: c.founderClarificationQuestion!,
    }));

  return {
    forensicsId: `for_${crypto.randomBytes(5).toString('hex')}`,
    evaluatedAt: new Date().toISOString(),
    dealRoomId: input.dealRoomId,
    companyName: input.companyName,
    reportingCurrency: input.reportingCurrency,
    fxPolicyApplied: fxPolicy,
    epistemicSummary: {
      documentOrigin: defaultOrigin,
      epistemicClass: rootEpistemic.epistemicClass,
      extractionAccuracy: rootEpistemic.extractionAccuracy,
      verificationStatus: rootEpistemic.verificationStatus,
      note: rootEpistemic.explanation,
    },
    checks,
    qualityAssessment: {
      overallScore,
      overallRating: scoreToRating(overallScore),
      dimensions,
    },
    summary,
    missingStatementsChecklist: Array.from(missingDocsSet),
    founderClarificationPacket,
  };
}

/**
 * Persists material forensic findings into normalized `financial_observations` & `evidence_graph_nodes`.
 */
export async function persistForensicsReportV4(
  principal: RequestPrincipal,
  report: FinancialForensicsV4Result,
  restrictedRoomId?: string
): Promise<{ persistedNodeIds: string[]; persistedObservationCount: number }> {
  const db = await getRelationalDb();
  const persistedNodeIds: string[] = [];
  let persistedObservationCount = 0;

  for (const check of report.checks) {
    if (check.classification === 'insufficient_documents') continue;
    const node = await upsertEvidenceGraphNode(principal, {
      entityScopeId: report.dealRoomId,
      restrictedRoomId,
      nodeType: check.classification === 'risk_flag' || check.classification === 'unresolved_contradiction' ? 'risk' : 'claim',
      label: `[Forensics #${check.checkNumber}] ${check.checkName}`,
      content: `${check.summary} (${check.quantitativeDetail})`,
      epistemicClass:
        check.classification === 'fx_reconciliation_required'
          ? 'unknown_information'
          : 'analytical_inference',
      extractionAccuracy: report.epistemicSummary.extractionAccuracy,
      verificationStatus:
        check.classification === 'unresolved_contradiction'
          ? 'disputed_contradicted'
          : report.epistemicSummary.verificationStatus,
      documentLocation: check.citations[0]?.location,
      reliabilityScore: check.classification === 'cleared' ? 85 : 75,
      metadata: {
        decisionRole: 'diligence_finding',
        forensicsId: report.forensicsId,
        checkId: check.checkId,
        classification: check.classification,
        materiality: check.materiality,
      },
    });
    persistedNodeIds.push(node.id);

    for (const cit of check.citations.slice(0, 2)) {
      await db.query(
        `INSERT INTO financial_observations (
          id, org_id, company_id, research_project_id, variable_name, numeric_value,
          range_low, range_high, unit, currency, period_label, geography,
          epistemic_class, extraction_accuracy, verification_status, source_ref,
          document_location, fx_assumption_json, observed_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
        [
          `fobs_${crypto.randomBytes(5).toString('hex')}`,
          principal.orgId,
          report.dealRoomId,
          null,
          check.checkId,
          null,
          null,
          null,
          cit.originalFormatted,
          cit.currency,
          cit.period,
          '',
          cit.epistemicClass,
          cit.extractionAccuracy,
          cit.verificationStatus,
          cit.documentRef,
          cit.location,
          report.fxPolicyApplied ? JSON.stringify(report.fxPolicyApplied) : null,
          report.evaluatedAt,
        ]
      );
      persistedObservationCount += 1;
    }
  }

  return { persistedNodeIds, persistedObservationCount };
}
