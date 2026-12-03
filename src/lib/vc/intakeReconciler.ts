// MeridianVC — Project Ascension
// Multi-Document Deal Intake, Normalization & Cross-Document Conflict Reconciler
// Extracts metrics with verbatim provenance, detects Deck vs P&L CSV contradictions,
// normalizes currency & period, and flags missing disclosures as 'unknown'.

import crypto from 'node:crypto';
import {
  classifyExtractedDocumentEvidence,
  type EpistemicClassV4,
  type ExtractionAccuracy,
  type VerificationStatus,
} from '@/lib/platform/evidenceGraph';
import type { EvidenceClassification, EvidenceRecord } from '@/lib/platform/types';
import {
  buildNativeMonetaryAmount,
  convertCurrencyWithPolicy,
  detectCurrencyFromText,
  type FxPolicy,
  type NativeMonetaryAmount,
  type SupportedCurrency,
} from './currencyPolicy';
import type { DocumentOrigin } from './documentIngestor';
import type { MetricProvenance } from './financials';

export type { SupportedCurrency };

export type IntakeDocType =
  | 'pitch_deck'
  | 'financial_csv'
  | 'founder_update'
  | 'meeting_transcript'
  | 'reference_note';

export interface IntakeDocument {
  id?: string;
  title: string;
  docType: IntakeDocType;
  documentOrigin?: DocumentOrigin;
  content: string;
  currency?: SupportedCurrency;
  period?: string;
  uploadedAt?: string;
}

export interface ExtractedDocMetric {
  docId: string;
  docTitle: string;
  docType: IntakeDocType;
  metricKey: ReconciledMetricKey;
  metricLabel: string;
  value: number;
  formatted: string;
  unit: string;
  currency?: SupportedCurrency;
  nativeAmount?: NativeMonetaryAmount | null;
  provenance: MetricProvenance;
  classification: EvidenceClassification;
  epistemicClass: EpistemicClassV4;
  extractionAccuracy: ExtractionAccuracy;
  verificationStatus: VerificationStatus;
  sourceType: EvidenceRecord['sourceType'];
  sourceReliability: number;
  excerpt: string;
  sectionRef: string;
  normalizationNote?: string;
}

export type ReconciledMetricKey =
  | 'arrM'
  | 'grossMarginPct'
  | 'contributionMarginPct'
  | 'monthlyBurnK'
  | 'cashOnHandM'
  | 'nrrPct'
  | 'grrPct'
  | 'cacUsd'
  | 'ltvUsd'
  | 'claimedTamB';

export interface ConflictRecord {
  id: string;
  metricKey: ReconciledMetricKey;
  metricLabel: string;
  severity: 'critical' | 'warning';
  docA: {
    docId: string;
    title: string;
    docType: IntakeDocType;
    value: number;
    formatted: string;
    provenance: MetricProvenance;
    excerpt: string;
  };
  docB: {
    docId: string;
    title: string;
    docType: IntakeDocType;
    value: number;
    formatted: string;
    provenance: MetricProvenance;
    excerpt: string;
  };
  deltaAbs: number;
  deltaPct: number;
  recommendedTruthSource: string;
  explanation: string;
}

export interface NormalizedMetricSummary {
  key: ReconciledMetricKey;
  label: string;
  value: number | null;
  formatted: string;
  unit: string;
  provenance: MetricProvenance;
  truthSourceDocTitle: string | null;
  hasConflict: boolean;
  observationsCount: number;
  note?: string;
}

export interface IntakeEvidenceDraft {
  draftId: string;
  claim: string;
  classification: EvidenceClassification;
  epistemicClass: EpistemicClassV4;
  extractionAccuracy: ExtractionAccuracy;
  verificationStatus: VerificationStatus;
  documentRef: string;
  excerpt: string;
  sourceType: EvidenceRecord['sourceType'];
  sourceReliability: number;
  sectionRef: string;
  extractionMethod: string;
  contradictsDraftIds: string[];
  metricKey?: ReconciledMetricKey;
}

export interface IntakeFxReconciliationItem {
  docId: string;
  docTitle: string;
  metricKey: ReconciledMetricKey;
  status: 'fx_reconciliation_required';
  originalAmount: NativeMonetaryAmount;
  targetCurrency: SupportedCurrency;
  missingPair: string;
  note: string;
}

export interface DealIntakeReconciliationResult {
  reconciliationId: string;
  reconciledAt: string;
  companyName: string;
  sector: string;
  currencyNormalizedTo: SupportedCurrency;
  fxPolicyApplied: FxPolicy | null;
  fxReconciliationRequired: IntakeFxReconciliationItem[];
  documentsProcessed: Array<{
    docId: string;
    title: string;
    docType: IntakeDocType;
    detectedCurrency: SupportedCurrency;
    extractedMetricsCount: number;
    notes: string[];
  }>;
  normalizedMetrics: Record<ReconciledMetricKey, NormalizedMetricSummary>;
  conflicts: ConflictRecord[];
  missingDisclosures: Array<{
    metricKey: ReconciledMetricKey;
    label: string;
    severity: 'mandatory' | 'recommended';
    promptToFounder: string;
  }>;
  evidenceDrafts: IntakeEvidenceDraft[];
  confidenceSummary: {
    disclosedCoreMetrics: number;
    totalCoreMetrics: number;
    conflictCount: number;
    criticalConflictCount: number;
    fxReconciliationRequiredCount: number;
    hasAuditedFinancialCsv: boolean;
    auditReadiness: 'CONFLICT_BLOCKED' | 'FX_RECONCILIATION_REQUIRED' | 'DISCLOSURE_GAPS' | 'RECONCILED';
  };
}

const METRIC_META: Record<
  ReconciledMetricKey,
  { label: string; unit: string; format: (v: number) => string; mandatory: boolean; prompt: string }
> = {
  arrM: {
    label: 'Annualized Recurring Revenue (ARR)',
    unit: '$M',
    format: (v) => `$${r2(v)}M`,
    mandatory: true,
    prompt: 'Provide recurring subscription ARR schedule excluding one-time services/implementation fees.',
  },
  grossMarginPct: {
    label: 'Gross Margin',
    unit: '%',
    format: (v) => `${r1(v)}%`,
    mandatory: true,
    prompt: 'Provide P&L COGS breakdown (hosting, GPU/LLM inference, support/HITL ops) to verify Gross Margin.',
  },
  contributionMarginPct: {
    label: 'Contribution Margin',
    unit: '%',
    format: (v) => `${r1(v)}%`,
    mandatory: false,
    prompt: 'Provide contribution margin after variable fulfillment, transaction fees, and paid acquisition.',
  },
  monthlyBurnK: {
    label: 'Monthly Net Burn',
    unit: '$K/mo',
    format: (v) => `$${r1(v)}K/mo`,
    mandatory: true,
    prompt: 'Disclose trailing 3-month average cash net burn ($K/month) reconciled to bank statements.',
  },
  cashOnHandM: {
    label: 'Cash on Hand',
    unit: '$M',
    format: (v) => `$${r2(v)}M`,
    mandatory: true,
    prompt: 'Disclose unrestricted cash & short-term equivalents balance as of latest month-end.',
  },
  nrrPct: {
    label: 'Net Revenue Retention (NRR)',
    unit: '%',
    format: (v) => `${r1(v)}%`,
    mandatory: true,
    prompt: 'Provide 12-month dollar retention cohort table showing expansion, contraction, and churn.',
  },
  grrPct: {
    label: 'Gross Revenue Retention (GRR)',
    unit: '%',
    format: (v) => `${r1(v)}%`,
    mandatory: false,
    prompt: 'Disclose Gross Revenue Retention (GRR) excluding upsell/expansion.',
  },
  cacUsd: {
    label: 'Customer Acquisition Cost (CAC)',
    unit: 'USD',
    format: (v) => `$${Math.round(v).toLocaleString('en-US')}`,
    mandatory: true,
    prompt: 'Provide fully-loaded S&M spend and net new customers acquired over trailing 4 quarters.',
  },
  ltvUsd: {
    label: 'Customer Lifetime Value (LTV)',
    unit: 'USD',
    format: (v) => `$${Math.round(v).toLocaleString('en-US')}`,
    mandatory: true,
    prompt: 'Provide gross-margin-adjusted LTV calculation with empirical cohort churn assumption.',
  },
  claimedTamB: {
    label: 'Claimed Top-Down TAM',
    unit: '$B',
    format: (v) => `$${r2(v)}B`,
    mandatory: false,
    prompt: 'Replace third-party top-down TAM with bottom-up customer count × ACV calculation.',
  },
};

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function detectCurrency(text: string, hint?: SupportedCurrency): SupportedCurrency {
  return detectCurrencyFromText(text, hint);
}

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/[$,€£₹,\s%]/g, '').trim();
  if (!cleaned) return null;
  const val = Number(cleaned);
  return Number.isFinite(val) ? val : null;
}

/**
 * Scales a monetary amount in its native currency and optionally converts to `targetCurrency`
 * ONLY when same-currency OR when an explicit dated sourced FX rate / user-approved assumption
 * exists in `fxPolicy`. NEVER silently divides by a hardcoded FX rate.
 */
function normalizeMoneyToTargetM(
  rawNum: number,
  unitRaw: string | undefined,
  currency: SupportedCurrency,
  targetCurrency: SupportedCurrency,
  fxPolicy?: FxPolicy | null
): {
  status: 'same_currency' | 'converted_with_explicit_fx' | 'fx_reconciliation_required';
  targetM: number | null;
  nativeAmount: NativeMonetaryAmount;
  missingPair?: string;
  note?: string;
} {
  const nativeAmount = buildNativeMonetaryAmount({
    rawValue: rawNum,
    unitRaw,
    currency,
    defaultUnitWhenUnspecified: currency === 'INR' ? 'crores' : Math.abs(rawNum) >= 100_000 ? 'raw' : 'millions',
  });
  const conv = convertCurrencyWithPolicy(nativeAmount, targetCurrency, fxPolicy);
  if (conv.status === 'fx_reconciliation_required') {
    return {
      status: 'fx_reconciliation_required',
      targetM: null,
      nativeAmount,
      missingPair: conv.missingPair,
      note: conv.note,
    };
  }
  const targetVal =
    targetCurrency === 'INR'
      ? (conv.convertedCrores ?? 0)
      : (conv.convertedMillions ?? 0);
  return {
    status: conv.status,
    targetM: Math.round(targetVal * 10000) / 10000,
    nativeAmount,
    note: conv.status === 'converted_with_explicit_fx' ? conv.note : undefined,
  };
}

function normalizeMoneyToTargetUnit(
  rawNum: number,
  unitRaw: string | undefined,
  currency: SupportedCurrency,
  targetCurrency: SupportedCurrency,
  fxPolicy?: FxPolicy | null
): {
  status: 'same_currency' | 'converted_with_explicit_fx' | 'fx_reconciliation_required';
  targetUnit: number | null;
  nativeAmount: NativeMonetaryAmount;
  missingPair?: string;
  note?: string;
} {
  const nativeAmount = buildNativeMonetaryAmount({
    rawValue: rawNum,
    unitRaw,
    currency,
    defaultUnitWhenUnspecified: 'raw',
  });
  const conv = convertCurrencyWithPolicy(nativeAmount, targetCurrency, fxPolicy);
  if (conv.status === 'fx_reconciliation_required' || conv.convertedBaseAmount === null) {
    return {
      status: 'fx_reconciliation_required',
      targetUnit: null,
      nativeAmount,
      missingPair: conv.missingPair,
      note: conv.note,
    };
  }
  return {
    status: conv.status,
    targetUnit: Math.round(conv.convertedBaseAmount),
    nativeAmount,
    note: conv.status === 'converted_with_explicit_fx' ? conv.note : undefined,
  };
}

function splitDelimitedRow(line: string, delimiter: ',' | '\t'): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

function resolveIntakeOrigin(docType: IntakeDocType, explicitOrigin?: DocumentOrigin): DocumentOrigin {
  if (explicitOrigin) return explicitOrigin;
  switch (docType) {
    case 'financial_csv':
      return 'management_accounts_pnl';
    case 'reference_note':
      return 'third_party_customer_evidence';
    case 'founder_update':
    case 'meeting_transcript':
      return 'founder_spreadsheet';
    case 'pitch_deck':
    default:
      return 'pitch_deck';
  }
}

function docMetadata(docType: IntakeDocType, explicitOrigin?: DocumentOrigin): {
  sourceType: EvidenceRecord['sourceType'];
  classification: EvidenceClassification;
  epistemicClass: EpistemicClassV4;
  extractionAccuracy: ExtractionAccuracy;
  verificationStatus: VerificationStatus;
  reliability: number;
  provenance: MetricProvenance;
} {
  const origin = resolveIntakeOrigin(docType, explicitOrigin);
  const confMap: Record<IntakeDocType, number> = {
    financial_csv: 0.95,
    reference_note: 0.85,
    founder_update: 0.82,
    meeting_transcript: 0.74,
    pitch_deck: 0.72,
  };
  // Audit Finding #6: strictly separate extraction accuracy from independent verification!
  const cls = classifyExtractedDocumentEvidence({
    documentOrigin: origin,
    extractionConfidence: confMap[docType],
  });
  const classification: EvidenceClassification =
    cls.verificationStatus === 'independently_verified'
      ? 'verified_fact'
      : cls.epistemicClass === 'company_reported_information' || cls.epistemicClass === 'primary_source_statement'
        ? 'reported_claim'
        : 'founder_provided';

  switch (docType) {
    case 'financial_csv':
      return {
        sourceType: 'financial_model',
        classification,
        epistemicClass: cls.epistemicClass,
        extractionAccuracy: cls.extractionAccuracy,
        verificationStatus: cls.verificationStatus,
        reliability: 92,
        provenance: 'independently_calculated',
      };
    case 'founder_update':
      return {
        sourceType: 'email_update',
        classification,
        epistemicClass: cls.epistemicClass,
        extractionAccuracy: cls.extractionAccuracy,
        verificationStatus: cls.verificationStatus,
        reliability: 82,
        provenance: 'company_reported',
      };
    case 'reference_note':
      return {
        sourceType: 'crm_record',
        classification,
        epistemicClass: cls.epistemicClass,
        extractionAccuracy: cls.extractionAccuracy,
        verificationStatus: cls.verificationStatus,
        reliability: 85,
        provenance: 'company_reported',
      };
    case 'meeting_transcript':
      return {
        sourceType: 'uploaded_document',
        classification,
        epistemicClass: cls.epistemicClass,
        extractionAccuracy: cls.extractionAccuracy,
        verificationStatus: cls.verificationStatus,
        reliability: 74,
        provenance: 'company_reported',
      };
    case 'pitch_deck':
    default:
      return {
        sourceType: 'uploaded_document',
        classification,
        epistemicClass: cls.epistemicClass,
        extractionAccuracy: cls.extractionAccuracy,
        verificationStatus: cls.verificationStatus,
        reliability: 65,
        provenance: 'company_reported',
      };
  }
}

function formatMetricForCurrency(key: ReconciledMetricKey, v: number, targetCurrency: SupportedCurrency): string {
  if (key === 'grossMarginPct' || key === 'contributionMarginPct' || key === 'nrrPct' || key === 'grrPct') {
    return `${r1(v)}%`;
  }
  if (targetCurrency === 'INR') {
    if (key === 'arrM' || key === 'cashOnHandM') return `₹${r2(v)} Cr`;
    if (key === 'monthlyBurnK') return `₹${r1(v)}L/mo`;
    if (key === 'cacUsd' || key === 'ltvUsd') return `₹${Math.round(v).toLocaleString('en-IN')}`;
    if (key === 'claimedTamB') return `₹${r2(v)} Cr`;
  }
  return METRIC_META[key].format(v);
}

function parseFinancialCsvDocument(
  docId: string,
  doc: IntakeDocument,
  currency: SupportedCurrency,
  targetCurrency: SupportedCurrency,
  fxPolicy?: FxPolicy | null
): { observations: ExtractedDocMetric[]; notes: string[]; fxRequired: IntakeFxReconciliationItem[] } {
  const observations: ExtractedDocMetric[] = [];
  const notes: string[] = [];
  const fxRequired: IntakeFxReconciliationItem[] = [];
  const meta = docMetadata('financial_csv', doc.documentOrigin);

  const rawLines = doc.content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (rawLines.length === 0) return { observations, notes, fxRequired };

  const delimiter: ',' | '\t' = rawLines[0].includes('\t') ? '\t' : ',';
  const rows = rawLines.map((l) => splitDelimitedRow(l, delimiter));

  const headerText = rows[0].join(' ').toLowerCase();
  const headerUnitHint = /\(\$k|in thousands|\bk\b/.test(headerText)
    ? 'k'
    : /\(\$m|in millions|\b\$m\b/.test(headerText)
      ? 'm'
      : /\bcr\b|crore/.test(headerText)
        ? 'cr'
        : /\blakh|lakhs/.test(headerText)
          ? 'lakh'
          : '';

  let subscriptionArrM: number | null = null;
  let totalRevM: number | null = null;
  let oneTimeServicesM: number | null = null;
  let totalCogsM = 0;
  let hasCogsRow = false;
  let explicitGmPct: number | null = null;
  let explicitCmPct: number | null = null;
  let monthlyBurnK: number | null = null;
  let cashM: number | null = null;
  let nrrPct: number | null = null;
  let grrPct: number | null = null;
  let cacVal: number | null = null;
  let ltvVal: number | null = null;

  const excerpts: Record<string, { text: string; rowNum: number }> = {};

  const recordFxReq = (metricKey: ReconciledMetricKey, nativeAmount: NativeMonetaryAmount, missingPair?: string, note?: string) => {
    fxRequired.push({
      docId,
      docTitle: doc.title,
      metricKey,
      status: 'fx_reconciliation_required',
      originalAmount: nativeAmount,
      targetCurrency,
      missingPair: missingPair || `${nativeAmount.currency}/${targetCurrency}`,
      note: note || `FX reconciliation required between ${nativeAmount.currency} and ${targetCurrency}.`,
    });
  };

  rows.forEach((cols, idx) => {
    if (cols.length < 2) return;
    const label = cols[0].toLowerCase().trim();
    let rawValStr = '';
    let parsedVal: number | null = null;
    for (let c = cols.length - 1; c >= 1; c--) {
      const candidate = cols[c];
      const match = candidate.match(/(-?[\d,.]+)\s*(b|bn|m|mn|mm|k|cr|crore|lakh|%)?/i);
      if (match) {
        const n = parseNumericToken(match[1]);
        if (n !== null) {
          rawValStr = candidate;
          parsedVal = n;
          break;
        }
      }
    }
    if (parsedVal === null) return;

    const unitMatch = rawValStr.match(/(b|bn|m|mn|mm|k|cr|crore|lakh|%)\b/i);
    const cellUnit = unitMatch ? unitMatch[1].toLowerCase() : headerUnitHint;
    const rowNum = idx + 1;
    const rawLineText = cols.join(' | ');

    if (/\b(subscription\s+arr|recurring\s+arr|recognized\s+arr|saas\s+arr|subscription\s+revenue)\b/.test(label)) {
      const norm = normalizeMoneyToTargetM(parsedVal, cellUnit, currency, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('arrM', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        subscriptionArrM = norm.targetM;
        excerpts.arr = { text: rawLineText, rowNum };
        if (norm.note) notes.push(norm.note);
      }
    } else if (/\b(mrr|monthly\s+recurring\s+revenue)\b/.test(label)) {
      const norm = normalizeMoneyToTargetM(parsedVal, cellUnit || (parsedVal > 1000 ? '' : 'k'), currency, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('arrM', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        subscriptionArrM = r2(norm.targetM * 12);
        excerpts.arr = { text: `${rawLineText} (annualized ×12)`, rowNum };
        notes.push(`Annualized CSV MRR row to ARR (${formatMetricForCurrency('arrM', subscriptionArrM, targetCurrency)}).`);
      }
    } else if (/\b(one[\s-]?time|implementation|onboarding\s+services|professional\s+services|non[\s-]?recurring)\b/.test(label)) {
      const norm = normalizeMoneyToTargetM(parsedVal, cellUnit, currency, targetCurrency, fxPolicy);
      if (norm.targetM !== null) {
        oneTimeServicesM = r2((oneTimeServicesM ?? 0) + norm.targetM);
        notes.push(`Excluded ${norm.targetM} non-recurring services (${cols[0]}) from recurring ARR.`);
      }
    } else if (/\b(total\s+revenue|annual\s+revenue|recognized\s+revenue|net\s+revenue|^arr$)\b/.test(label)) {
      const norm = normalizeMoneyToTargetM(parsedVal, cellUnit, currency, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('arrM', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        totalRevM = norm.targetM;
        if (!excerpts.arr) excerpts.arr = { text: rawLineText, rowNum };
      }
    } else if (/\b(cogs|cost\s+of\s+goods|cost\s+of\s+revenue|inference\s+cost|gpu\s+inference|hosting\s+cost|hitl\s+qa)\b/.test(label) && !/margin|%/.test(label)) {
      const norm = normalizeMoneyToTargetM(Math.abs(parsedVal), cellUnit, currency, targetCurrency, fxPolicy);
      if (norm.targetM !== null) {
        totalCogsM = Math.round((totalCogsM + Math.abs(norm.targetM)) * 10000) / 10000;
        hasCogsRow = true;
        excerpts.cogs = {
          text: excerpts.cogs ? `${excerpts.cogs.text}; ${rawLineText}` : rawLineText,
          rowNum,
        };
      }
    } else if (/\b(gross\s+margin|gm\s*%)\b/.test(label)) {
      explicitGmPct = r1(parsedVal);
      excerpts.gm = { text: rawLineText, rowNum };
    } else if (/\b(contribution\s+margin|net\s+contribution)\b/.test(label)) {
      explicitCmPct = r1(parsedVal);
      excerpts.cm = { text: rawLineText, rowNum };
    } else if (/\b(monthly\s+burn|net\s+burn|monthly\s+net\s+burn|cash\s+burn)\b/.test(label)) {
      const norm = normalizeMoneyToTargetM(parsedVal, cellUnit || (parsedVal < 2000 ? 'k' : ''), currency, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('monthlyBurnK', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        monthlyBurnK = targetCurrency === 'INR' ? r1(norm.targetM * 100) : r1(norm.targetM * 1000);
        excerpts.burn = { text: rawLineText, rowNum };
      }
    } else if (/\b(cash\s+on\s+hand|cash\s+balance|ending\s+cash|unrestricted\s+cash)\b/.test(label)) {
      const norm = normalizeMoneyToTargetM(parsedVal, cellUnit, currency, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('cashOnHandM', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        cashM = norm.targetM;
        excerpts.cash = { text: rawLineText, rowNum };
      }
    } else if (/\b(nrr|net\s+revenue\s+retention|net\s+dollar\s+retention)\b/.test(label)) {
      nrrPct = r1(parsedVal);
      excerpts.nrr = { text: rawLineText, rowNum };
    } else if (/\b(grr|gross\s+revenue\s+retention)\b/.test(label)) {
      grrPct = r1(parsedVal);
      excerpts.grr = { text: rawLineText, rowNum };
    } else if (/\b(cac|customer\s+acquisition\s+cost)\b/.test(label)) {
      const norm = normalizeMoneyToTargetUnit(parsedVal, cellUnit || 'raw', currency, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('cacUsd', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetUnit !== null) {
        cacVal = norm.targetUnit;
        excerpts.cac = { text: rawLineText, rowNum };
      }
    } else if (/\b(ltv|lifetime\s+value)\b/.test(label)) {
      const norm = normalizeMoneyToTargetUnit(parsedVal, cellUnit || 'raw', currency, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('ltvUsd', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetUnit !== null) {
        ltvVal = norm.targetUnit;
        excerpts.ltv = { text: rawLineText, rowNum };
      }
    }
  });

  let resolvedArrM: number | null = subscriptionArrM;
  if (resolvedArrM === null && totalRevM !== null) {
    resolvedArrM = oneTimeServicesM !== null ? r2(Math.max(0, totalRevM - oneTimeServicesM)) : totalRevM;
  }

  if (resolvedArrM !== null) {
    observations.push({
      docId,
      docTitle: doc.title,
      docType: 'financial_csv',
      metricKey: 'arrM',
      metricLabel: METRIC_META.arrM.label,
      value: resolvedArrM,
      formatted: formatMetricForCurrency('arrM', resolvedArrM, targetCurrency),
      unit: targetCurrency === 'INR' ? '₹ Cr' : '$M',
      currency: targetCurrency,
      provenance: 'independently_calculated',
      classification: meta.classification,
      epistemicClass: meta.epistemicClass,
      extractionAccuracy: meta.extractionAccuracy,
      verificationStatus: meta.verificationStatus,
      sourceType: meta.sourceType,
      sourceReliability: meta.reliability,
      excerpt:
        oneTimeServicesM !== null
          ? `${excerpts.arr?.text || ''} (Excluded ${oneTimeServicesM} non-recurring services)`
          : excerpts.arr?.text || `Recurring ARR: ${formatMetricForCurrency('arrM', resolvedArrM, targetCurrency)}`,
      sectionRef: `CSV Row ${excerpts.arr?.rowNum ?? 1}`,
      normalizationNote: oneTimeServicesM !== null ? `Excluded ${oneTimeServicesM} one-time services.` : undefined,
    });
  }

  // Independently calculate Gross Margin from Revenue and COGS — strictly preserves extraction vs independent verification!
  const revForGm = subscriptionArrM ?? totalRevM;
  if (revForGm !== null && revForGm > 0 && hasCogsRow) {
    const calcGm = r1(((revForGm - totalCogsM) / revForGm) * 100);
    observations.push({
      docId,
      docTitle: doc.title,
      docType: 'financial_csv',
      metricKey: 'grossMarginPct',
      metricLabel: METRIC_META.grossMarginPct.label,
      value: calcGm,
      formatted: `${calcGm}%`,
      unit: '%',
      currency: targetCurrency,
      provenance: 'independently_calculated',
      classification: meta.classification,
      epistemicClass: meta.epistemicClass,
      extractionAccuracy: meta.extractionAccuracy,
      verificationStatus: meta.verificationStatus,
      sourceType: 'financial_model',
      sourceReliability: meta.reliability,
      excerpt: `Calculated GM = (${revForGm} rev - ${totalCogsM} COGS) / ${revForGm} = ${calcGm}% [${excerpts.cogs?.text || ''}]`,
      sectionRef: `CSV Row ${excerpts.cogs?.rowNum ?? 1} (Independent P&L Math)`,
      normalizationNote: `Calculated deterministically from ${meta.epistemicClass}; verification status: ${meta.verificationStatus}.`,
    });
  } else if (explicitGmPct !== null) {
    observations.push({
      docId,
      docTitle: doc.title,
      docType: 'financial_csv',
      metricKey: 'grossMarginPct',
      metricLabel: METRIC_META.grossMarginPct.label,
      value: explicitGmPct,
      formatted: `${explicitGmPct}%`,
      unit: '%',
      currency: targetCurrency,
      provenance: 'company_reported',
      classification: meta.classification,
      epistemicClass: meta.epistemicClass,
      extractionAccuracy: meta.extractionAccuracy,
      verificationStatus: meta.verificationStatus,
      sourceType: 'financial_model',
      sourceReliability: 85,
      excerpt: excerpts.gm?.text || `Gross Margin: ${explicitGmPct}%`,
      sectionRef: `CSV Row ${excerpts.gm?.rowNum ?? 1}`,
    });
  }

  const pushSimple = (
    key: ReconciledMetricKey,
    val: number | null,
    excerptInfo?: { text: string; rowNum: number }
  ) => {
    if (val === null) return;
    observations.push({
      docId,
      docTitle: doc.title,
      docType: 'financial_csv',
      metricKey: key,
      metricLabel: METRIC_META[key].label,
      value: val,
      formatted: formatMetricForCurrency(key, val, targetCurrency),
      unit: METRIC_META[key].unit,
      currency: targetCurrency,
      provenance: 'independently_calculated',
      classification: meta.classification,
      epistemicClass: meta.epistemicClass,
      extractionAccuracy: meta.extractionAccuracy,
      verificationStatus: meta.verificationStatus,
      sourceType: 'financial_model',
      sourceReliability: meta.reliability,
      excerpt: excerptInfo?.text || `${METRIC_META[key].label}: ${formatMetricForCurrency(key, val, targetCurrency)}`,
      sectionRef: `CSV Row ${excerptInfo?.rowNum ?? 1}`,
    });
  };

  pushSimple('contributionMarginPct', explicitCmPct, excerpts.cm);
  pushSimple('monthlyBurnK', monthlyBurnK, excerpts.burn);
  pushSimple('cashOnHandM', cashM, excerpts.cash);
  pushSimple('nrrPct', nrrPct, excerpts.nrr);
  pushSimple('grrPct', grrPct, excerpts.grr);
  pushSimple('cacUsd', cacVal, excerpts.cac);
  pushSimple('ltvUsd', ltvVal, excerpts.ltv);

  return { observations, notes, fxRequired };
}

function extractLineSnippet(text: string, matchIndex: number): string {
  const start = Math.max(0, text.lastIndexOf('\n', matchIndex) + 1);
  const endRaw = text.indexOf('\n', matchIndex);
  const end = endRaw === -1 ? text.length : endRaw;
  return text.slice(start, end).trim().slice(0, 220);
}

function parseUnstructuredDocument(
  docId: string,
  doc: IntakeDocument,
  currency: SupportedCurrency,
  targetCurrency: SupportedCurrency,
  fxPolicy?: FxPolicy | null
): { observations: ExtractedDocMetric[]; notes: string[]; fxRequired: IntakeFxReconciliationItem[] } {
  const observations: ExtractedDocMetric[] = [];
  const notes: string[] = [];
  const fxRequired: IntakeFxReconciliationItem[] = [];
  const meta = docMetadata(doc.docType, doc.documentOrigin);
  const text = doc.content;

  const recordFxReq = (metricKey: ReconciledMetricKey, nativeAmount: NativeMonetaryAmount, missingPair?: string, note?: string) => {
    fxRequired.push({
      docId,
      docTitle: doc.title,
      metricKey,
      status: 'fx_reconciliation_required',
      originalAmount: nativeAmount,
      targetCurrency,
      missingPair: missingPair || `${nativeAmount.currency}/${targetCurrency}`,
      note: note || `FX reconciliation required between ${nativeAmount.currency} and ${targetCurrency}.`,
    });
  };

  const addObs = (
    metricKey: ReconciledMetricKey,
    value: number,
    excerpt: string,
    sectionRef: string,
    normalizationNote?: string,
    nativeAmount?: NativeMonetaryAmount | null
  ) => {
    observations.push({
      docId,
      docTitle: doc.title,
      docType: doc.docType,
      metricKey,
      metricLabel: METRIC_META[metricKey].label,
      value,
      formatted: formatMetricForCurrency(metricKey, value, targetCurrency),
      unit: METRIC_META[metricKey].unit,
      currency: targetCurrency,
      nativeAmount: nativeAmount ?? null,
      provenance: meta.provenance,
      classification: meta.classification,
      epistemicClass: meta.epistemicClass,
      extractionAccuracy: meta.extractionAccuracy,
      verificationStatus: meta.verificationStatus,
      sourceType: meta.sourceType,
      sourceReliability: meta.reliability,
      excerpt,
      sectionRef,
      normalizationNote,
    });
  };

  // ARR patterns
  const arrMatch =
    text.match(/(?:[$€£₹]\s*|INR\s+|USD\s+)?([\d,.]+)\s*(M|Mn|MM|K|Cr|Crore|B)\s*(?:recognized\s+|recurring\s+|annualized\s+)?ARR\b/i) ||
    text.match(/\bARR\s*(?:of|is|:|at|reached|hit)?\s*(?:[$€£₹]\s*|INR\s+|USD\s+)?([\d,.]+)\s*(M|Mn|MM|K|Cr|Crore|B)?\b/i);
  if (arrMatch) {
    const raw = parseNumericToken(arrMatch[1]);
    if (raw !== null && raw > 0) {
      const unitStr = arrMatch[2] || (raw >= 100_000 ? '' : 'M');
      const localCur: SupportedCurrency = /₹|INR|Cr|Crore/i.test(arrMatch[0]) ? 'INR' : /\$|USD/i.test(arrMatch[0]) ? 'USD' : currency;
      const norm = normalizeMoneyToTargetM(raw, unitStr, localCur, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('arrM', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        if (norm.note) notes.push(norm.note);
        addObs('arrM', norm.targetM, extractLineSnippet(text, arrMatch.index ?? 0), doc.period || 'Text Extract', norm.note, norm.nativeAmount);
      }
    }
  } else {
    const mrrMatch =
      text.match(/(?:[$€£₹]\s*|INR\s+)?([\d,.]+)\s*(K|M|Cr|Lakh)?\s*MRR\b/i) ||
      text.match(/\bMRR\s*(?:of|is|:|at|hit|reached)?\s*(?:[$€£₹]\s*|INR\s+)?([\d,.]+)\s*(K|M|Cr|Lakh)?\b/i);
    if (mrrMatch) {
      const raw = parseNumericToken(mrrMatch[1]);
      if (raw !== null && raw > 0) {
        const unitStr = mrrMatch[2] || (raw < 5000 ? 'k' : '');
        const localCur: SupportedCurrency = /₹|INR|Cr|Lakh/i.test(mrrMatch[0]) ? 'INR' : /\$|USD/i.test(mrrMatch[0]) ? 'USD' : currency;
        const norm = normalizeMoneyToTargetM(raw, unitStr, localCur, targetCurrency, fxPolicy);
        if (norm.status === 'fx_reconciliation_required') {
          recordFxReq('arrM', norm.nativeAmount, norm.missingPair, norm.note);
        } else if (norm.targetM !== null) {
          const annualized = r2(norm.targetM * 12);
          const pNote = `Normalized monthly MRR (${mrrMatch[0].trim()}) × 12 -> ${formatMetricForCurrency('arrM', annualized, targetCurrency)}.${norm.note ? ` ${norm.note}` : ''}`;
          notes.push(pNote);
          addObs('arrM', annualized, extractLineSnippet(text, mrrMatch.index ?? 0), doc.period || 'MRR Annualized', pNote, norm.nativeAmount);
        }
      }
    }
  }

  // Gross Margin %
  const gmMatch =
    text.match(/([\d.]+)\s*%\s*(?:software\s+|saas\s+|blended\s+)?(?:gross\s+margin|GM)\b/i) ||
    text.match(/\b(?:gross\s+margin|GM)\s*(?:of|is|:|at|around|~)?\s*([\d.]+)\s*%/i);
  if (gmMatch) {
    const val = parseNumericToken(gmMatch[1]);
    if (val !== null && val >= 0 && val <= 100) {
      addObs('grossMarginPct', r1(val), extractLineSnippet(text, gmMatch.index ?? 0), 'Unit Economics');
    }
  }

  // Contribution Margin %
  const cmMatch =
    text.match(/(-?[\d.]+)\s*%\s*(?:net\s+)?contribution\s+margin\b/i) ||
    text.match(/\b(?:net\s+)?contribution\s+margin\s*(?:of|is|:|at)?\s*(-?[\d.]+)\s*%/i);
  if (cmMatch) {
    const val = parseNumericToken(cmMatch[1]);
    if (val !== null && val >= -100 && val <= 100) {
      addObs('contributionMarginPct', r1(val), extractLineSnippet(text, cmMatch.index ?? 0), 'Unit Economics');
    }
  }

  // Monthly Burn
  const burnMatch =
    text.match(/\b(?:monthly\s+)?(?:net\s+)?burn\s*(?:rate)?\s*(?:of|is|:|at|~)?\s*(?:[$€£₹]\s*|INR\s+)?(\d[\d,.]*)\s*(K|M|Cr|Lakh)?(?:\/mo|\/month|\s*per\s+month)?/i) ||
    text.match(/(?:[$€£₹]\s*)(\d[\d,.]*)\s*(K|M)\s*(?:monthly\s+)?(?:net\s+)?burn\b/i);
  if (burnMatch) {
    const raw = parseNumericToken(burnMatch[1]);
    if (raw !== null && raw >= 0) {
      const unitStr = burnMatch[2] || (raw < 2000 ? 'k' : '');
      const localCur: SupportedCurrency = /₹|INR|Cr|Lakh/i.test(burnMatch[0]) ? 'INR' : /\$|USD/i.test(burnMatch[0]) ? 'USD' : currency;
      const norm = normalizeMoneyToTargetM(raw, unitStr, localCur, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('monthlyBurnK', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        const burnScaled = targetCurrency === 'INR' ? r1(norm.targetM * 100) : r1(norm.targetM * 1000);
        addObs('monthlyBurnK', burnScaled, extractLineSnippet(text, burnMatch.index ?? 0), 'Cash & Burn', norm.note, norm.nativeAmount);
      }
    }
  }

  // Cash on Hand
  const cashMatch =
    text.match(/\b(?:cash\s+(?:on\s+hand|balance|in\s+bank|reserves)|ending\s+cash)\s*(?:of|is|:|at)?\s*(?:[$€£₹]\s*|INR\s+)?([\d,.]+)\s*(M|Mn|K|Cr|Crore)?\b/i) ||
    text.match(/(?:[$€£₹]\s*)([\d,.]+)\s*(M|Mn|Cr)\s*(?:in\s+)?cash(?:\s+on\s+hand|\s+in\s+the\s+bank)?\b/i);
  if (cashMatch) {
    const raw = parseNumericToken(cashMatch[1]);
    if (raw !== null && raw >= 0) {
      const unitStr = cashMatch[2] || 'M';
      const localCur: SupportedCurrency = /₹|INR|Cr|Crore/i.test(cashMatch[0]) ? 'INR' : /\$|USD/i.test(cashMatch[0]) ? 'USD' : currency;
      const norm = normalizeMoneyToTargetM(raw, unitStr, localCur, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('cashOnHandM', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetM !== null) {
        addObs('cashOnHandM', norm.targetM, extractLineSnippet(text, cashMatch.index ?? 0), 'Liquidity', norm.note, norm.nativeAmount);
      }
    }
  }

  // NRR %
  const nrrMatch =
    text.match(/([\d.]+)\s*%\s*(?:NRR|net\s+revenue\s+retention|net\s+dollar\s+retention)\b/i) ||
    text.match(/\b(?:NRR|net\s+revenue\s+retention|net\s+dollar\s+retention)\s*(?:of|is|:|at)?\s*([\d.]+)\s*%/i);
  if (nrrMatch) {
    const val = parseNumericToken(nrrMatch[1]);
    if (val !== null && val > 0 && val < 300) {
      addObs('nrrPct', r1(val), extractLineSnippet(text, nrrMatch.index ?? 0), 'Retention');
    }
  }

  // GRR %
  const grrMatch =
    text.match(/([\d.]+)\s*%\s*(?:GRR|gross\s+revenue\s+retention)\b/i) ||
    text.match(/\b(?:GRR|gross\s+revenue\s+retention)\s*(?:of|is|:|at)?\s*([\d.]+)\s*%/i);
  if (grrMatch) {
    const val = parseNumericToken(grrMatch[1]);
    if (val !== null && val > 0 && val <= 100) {
      addObs('grrPct', r1(val), extractLineSnippet(text, grrMatch.index ?? 0), 'Retention');
    }
  }

  // CAC
  const cacMatch = text.match(/\bCAC\s*(?:of|is|:|at|~)?\s*([$€£₹])?\s*([\d,.]+)\s*(K)?\b/i);
  if (cacMatch) {
    const raw = parseNumericToken(cacMatch[2]);
    if (raw !== null && raw > 0) {
      const localCur: SupportedCurrency = cacMatch[1] === '₹' ? 'INR' : cacMatch[1] === '$' ? 'USD' : currency;
      const norm = normalizeMoneyToTargetUnit(raw, cacMatch[3] || 'raw', localCur, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('cacUsd', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetUnit !== null) {
        addObs('cacUsd', norm.targetUnit, extractLineSnippet(text, cacMatch.index ?? 0), 'Unit Economics', norm.note, norm.nativeAmount);
      }
    }
  }

  // LTV
  const ltvMatch = text.match(/\bLTV\s*(?:of|is|:|at|~)?\s*([$€£₹])?\s*([\d,.]+)\s*(K)?\b/i);
  if (ltvMatch) {
    const raw = parseNumericToken(ltvMatch[2]);
    if (raw !== null && raw > 0) {
      const localCur: SupportedCurrency = ltvMatch[1] === '₹' ? 'INR' : ltvMatch[1] === '$' ? 'USD' : currency;
      const norm = normalizeMoneyToTargetUnit(raw, ltvMatch[3] || 'raw', localCur, targetCurrency, fxPolicy);
      if (norm.status === 'fx_reconciliation_required') {
        recordFxReq('ltvUsd', norm.nativeAmount, norm.missingPair, norm.note);
      } else if (norm.targetUnit !== null) {
        addObs('ltvUsd', norm.targetUnit, extractLineSnippet(text, ltvMatch.index ?? 0), 'Unit Economics', norm.note, norm.nativeAmount);
      }
    }
  }

  // Claimed TAM ($B)
  const tamMatch =
    text.match(/(?:[$€£₹]\s*)([\d,.]+)\s*(B|Bn|Billion|T)\s*(?:global\s+|healthcare\s+|ai\s+|enterprise\s+|market\s+)?TAM\b/i) ||
    text.match(/\bTAM\s*(?:of|is|:|at)?\s*(?:[$€£₹]\s*)([\d,.]+)\s*(B|Bn|Billion|T)\b/i);
  if (tamMatch) {
    const raw = parseNumericToken(tamMatch[1]);
    if (raw !== null && raw > 0) {
      const valB = /^t$/i.test(tamMatch[2]) ? r2(raw * 1000) : r2(raw);
      addObs('claimedTamB', valB, extractLineSnippet(text, tamMatch.index ?? 0), 'Market Sizing');
    }
  }

  return { observations, notes, fxRequired };
}

function isDiscrepancySignificant(key: ReconciledMetricKey, a: number, b: number): {
  conflict: boolean;
  severity: 'critical' | 'warning';
  deltaAbs: number;
  deltaPct: number;
} {
  const deltaAbs = r2(Math.abs(a - b));
  const denom = Math.max(Math.abs(a), Math.abs(b), 0.0001);
  const deltaPct = r1((deltaAbs / denom) * 100);

  switch (key) {
    case 'grossMarginPct':
    case 'contributionMarginPct':
      return {
        conflict: deltaAbs >= 2.0,
        severity: deltaAbs >= 4.0 ? 'critical' : 'warning',
        deltaAbs,
        deltaPct,
      };
    case 'nrrPct':
    case 'grrPct':
      return {
        conflict: deltaAbs >= 3.0,
        severity: deltaAbs >= 8.0 ? 'critical' : 'warning',
        deltaAbs,
        deltaPct,
      };
    case 'arrM':
      return {
        conflict: deltaPct >= 3.0 && deltaAbs >= 0.05,
        severity: deltaPct >= 5.0 || deltaAbs >= 0.15 ? 'critical' : 'warning',
        deltaAbs,
        deltaPct,
      };
    case 'monthlyBurnK':
    case 'cashOnHandM':
      return {
        conflict: deltaPct >= 8.0,
        severity: deltaPct >= 15.0 ? 'critical' : 'warning',
        deltaAbs,
        deltaPct,
      };
    case 'cacUsd':
    case 'ltvUsd':
      return {
        conflict: deltaPct >= 12.0,
        severity: deltaPct >= 25.0 ? 'critical' : 'warning',
        deltaAbs,
        deltaPct,
      };
    case 'claimedTamB':
      return {
        conflict: deltaPct >= 20.0,
        severity: 'warning',
        deltaAbs,
        deltaPct,
      };
  }
}

/**
 * Pure multi-document reconciler: extracts metrics per document, normalizes currency/period,
 * flags cross-document discrepancies with contradicting EvidenceDraft links, and leaves missing metrics as 'unknown'.
 */
export function reconcileDealDocuments(input: {
  companyName: string;
  sector: string;
  documents: IntakeDocument[];
  targetCurrency?: SupportedCurrency;
  fxPolicy?: FxPolicy | null;
}): DealIntakeReconciliationResult {
  const reconciliationId = `rec_${crypto.randomBytes(4).toString('hex')}`;
  const reconciledAt = new Date().toISOString();
  const fxPolicy = input.fxPolicy && input.fxPolicy.rates.length > 0 ? input.fxPolicy : null;

  const detectedCurrencies = input.documents.map((doc) => detectCurrency(doc.content, doc.currency));
  const uniqueCurrencies = Array.from(new Set(detectedCurrencies));
  const targetCurrency: SupportedCurrency =
    input.targetCurrency ?? (uniqueCurrencies.length === 1 ? uniqueCurrencies[0] : 'USD');

  const allObservations: ExtractedDocMetric[] = [];
  const allFxRequired: IntakeFxReconciliationItem[] = [];
  const documentsProcessed: DealIntakeReconciliationResult['documentsProcessed'] = [];

  input.documents.forEach((doc, idx) => {
    const docId = doc.id || `doc_${idx + 1}_${crypto.randomBytes(3).toString('hex')}`;
    const detectedCurrency = detectedCurrencies[idx];
    const parsed =
      doc.docType === 'financial_csv'
        ? parseFinancialCsvDocument(docId, doc, detectedCurrency, targetCurrency, fxPolicy)
        : parseUnstructuredDocument(docId, doc, detectedCurrency, targetCurrency, fxPolicy);

    allObservations.push(...parsed.observations);
    allFxRequired.push(...parsed.fxRequired);
    documentsProcessed.push({
      docId,
      title: doc.title,
      docType: doc.docType,
      detectedCurrency,
      extractedMetricsCount: parsed.observations.length,
      notes: parsed.notes,
    });
  });

  // Create draft evidence items keyed by observation index
  const obsToDraftId = new Map<ExtractedDocMetric, string>();
  const evidenceDrafts: IntakeEvidenceDraft[] = allObservations.map((obs, i) => {
    const draftId = `draft_${i + 1}_${obs.metricKey}`;
    obsToDraftId.set(obs, draftId);
    return {
      draftId,
      claim: `${input.companyName} ${obs.metricLabel}: ${obs.formatted} (${obs.provenance.replace(/_/g, ' ')}) per ${obs.docTitle}.`,
      classification: obs.classification,
      epistemicClass: obs.epistemicClass,
      extractionAccuracy: obs.extractionAccuracy,
      verificationStatus: obs.verificationStatus,
      documentRef: obs.docTitle,
      excerpt: obs.excerpt,
      sourceType: obs.sourceType,
      sourceReliability: obs.sourceReliability,
      sectionRef: obs.sectionRef,
      extractionMethod:
        obs.docType === 'financial_csv'
          ? 'deterministic-csv-reconciler'
          : `${obs.docType}-claim-extractor`,
      contradictsDraftIds: [],
      metricKey: obs.metricKey,
    };
  });

  const draftById = new Map(evidenceDrafts.map((d) => [d.draftId, d]));

  // Detect cross-document conflicts per metric
  const conflicts: ConflictRecord[] = [];
  const byMetric = new Map<ReconciledMetricKey, ExtractedDocMetric[]>();
  for (const obs of allObservations) {
    const list = byMetric.get(obs.metricKey) ?? [];
    list.push(obs);
    byMetric.set(obs.metricKey, list);
  }

  for (const [metricKey, obsList] of byMetric.entries()) {
    if (obsList.length < 2) continue;
    for (let i = 0; i < obsList.length; i++) {
      for (let j = i + 1; j < obsList.length; j++) {
        const a = obsList[i];
        const b = obsList[j];
        if (a.docId === b.docId) continue;
        const diff = isDiscrepancySignificant(metricKey, a.value, b.value);
        if (!diff.conflict) continue;

        // Truth source preference: independently_calculated / higher sourceReliability wins
        const preferred =
          a.provenance === 'independently_calculated' && b.provenance !== 'independently_calculated'
            ? a
            : b.provenance === 'independently_calculated' && a.provenance !== 'independently_calculated'
              ? b
              : a.sourceReliability >= b.sourceReliability
                ? a
                : b;

        const idA = obsToDraftId.get(a);
        const idB = obsToDraftId.get(b);
        if (idA && idB) {
          const dA = draftById.get(idA);
          const dB = draftById.get(idB);
          if (dA && !dA.contradictsDraftIds.includes(idB)) dA.contradictsDraftIds.push(idB);
          if (dB && !dB.contradictsDraftIds.includes(idA)) dB.contradictsDraftIds.push(idA);
        }

        conflicts.push({
          id: `conf_${crypto.randomBytes(4).toString('hex')}`,
          metricKey,
          metricLabel: METRIC_META[metricKey].label,
          severity: diff.severity,
          docA: {
            docId: a.docId,
            title: a.docTitle,
            docType: a.docType,
            value: a.value,
            formatted: a.formatted,
            provenance: a.provenance,
            excerpt: a.excerpt,
          },
          docB: {
            docId: b.docId,
            title: b.docTitle,
            docType: b.docType,
            value: b.value,
            formatted: b.formatted,
            provenance: b.provenance,
            excerpt: b.excerpt,
          },
          deltaAbs: diff.deltaAbs,
          deltaPct: diff.deltaPct,
          recommendedTruthSource: `${preferred.docTitle} (${preferred.formatted}, ${preferred.provenance.replace(/_/g, ' ')})`,
          explanation: `${a.docTitle} reports ${a.formatted} while ${b.docTitle} yields ${b.formatted} (${diff.deltaAbs} ${METRIC_META[metricKey].unit} / ${diff.deltaPct}% discrepancy). Prioritize ${preferred.docTitle} and require written founder reconciliation.`,
        });
      }
    }
  }

  // Build normalized metrics table — NEVER fabricate missing disclosures!
  const normalizedMetrics = {} as Record<ReconciledMetricKey, NormalizedMetricSummary>;
  const missingDisclosures: DealIntakeReconciliationResult['missingDisclosures'] = [];

  (Object.keys(METRIC_META) as ReconciledMetricKey[]).forEach((key) => {
    const meta = METRIC_META[key];
    const obsList = byMetric.get(key) ?? [];
    if (obsList.length === 0) {
      normalizedMetrics[key] = {
        key,
        label: meta.label,
        value: null,
        formatted: 'Unknown',
        unit: meta.unit,
        provenance: 'unknown',
        truthSourceDocTitle: null,
        hasConflict: false,
        observationsCount: 0,
        note: 'Not disclosed in any uploaded document; explicitly held as Unknown.',
      };
      missingDisclosures.push({
        metricKey: key,
        label: meta.label,
        severity: meta.mandatory ? 'mandatory' : 'recommended',
        promptToFounder: meta.prompt,
      });
      return;
    }

    const sorted = [...obsList].sort((x, y) => {
      const px = x.provenance === 'independently_calculated' ? 1 : 0;
      const py = y.provenance === 'independently_calculated' ? 1 : 0;
      return py - px || y.sourceReliability - x.sourceReliability;
    });
    const best = sorted[0];
    const hasConflict = conflicts.some((c) => c.metricKey === key);

    normalizedMetrics[key] = {
      key,
      label: meta.label,
      value: best.value,
      formatted: best.formatted,
      unit: meta.unit,
      provenance: best.provenance,
      truthSourceDocTitle: best.docTitle,
      hasConflict,
      observationsCount: obsList.length,
      note: hasConflict
        ? `Cross-document conflict detected; anchored to highest-reliability source (${best.docTitle}).`
        : best.normalizationNote,
    };
  });

  const coreKeys: ReconciledMetricKey[] = [
    'arrM',
    'grossMarginPct',
    'monthlyBurnK',
    'cashOnHandM',
    'nrrPct',
    'cacUsd',
    'ltvUsd',
  ];
  const disclosedCoreMetrics = coreKeys.filter((k) => normalizedMetrics[k].value !== null).length;
  const criticalConflictCount = conflicts.filter((c) => c.severity === 'critical').length;
  const hasAuditedFinancialCsv = input.documents.some(
    (d) => d.docType === 'financial_csv' && (d.documentOrigin === 'audited_statutory_filing' || d.documentOrigin === 'bank_statement_or_tax_registry')
  );

  const auditReadiness: DealIntakeReconciliationResult['confidenceSummary']['auditReadiness'] =
    criticalConflictCount > 0 || conflicts.length > 0
      ? 'CONFLICT_BLOCKED'
      : allFxRequired.length > 0
        ? 'FX_RECONCILIATION_REQUIRED'
        : disclosedCoreMetrics < 5
          ? 'DISCLOSURE_GAPS'
          : 'RECONCILED';

  return {
    reconciliationId,
    reconciledAt,
    companyName: input.companyName,
    sector: input.sector,
    currencyNormalizedTo: targetCurrency,
    fxPolicyApplied: fxPolicy,
    fxReconciliationRequired: allFxRequired,
    documentsProcessed,
    normalizedMetrics,
    conflicts,
    missingDisclosures,
    evidenceDrafts,
    confidenceSummary: {
      disclosedCoreMetrics,
      totalCoreMetrics: coreKeys.length,
      conflictCount: conflicts.length,
      criticalConflictCount,
      fxReconciliationRequiredCount: allFxRequired.length,
      hasAuditedFinancialCsv,
      auditReadiness,
    },
  };
}
