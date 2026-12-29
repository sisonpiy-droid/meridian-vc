// MeridianVC — Project Ascension V3
// Deck-vs-P&L Cross-Document Contradiction Engine
// Reconciles units (Cr / Lakh / $M / $K), currencies (INR / USD), periods (FY vs CY vs Run-Rate),
// and accounting definitions (GMV vs Net Revenue, CM1 vs P&L GM, Adjusted vs GAAP EBITDA)
// BEFORE declaring a contradiction. Supports full analyst/founder resolution workflow.

import crypto from 'node:crypto';
import { callGoogleViaOpenRouter, isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import {
  buildNativeMonetaryAmount,
  compareMonetaryAmountsWithPolicy,
  resolveExplicitFxMultiplier,
  type FxPolicy,
  type NativeMonetaryAmount,
} from './currencyPolicy';
import { fiscalYearOf, quarterOf } from './figureReader';
import type {
  ExtractedDocumentFact,
  FinancialMetricCategory,
} from './documentIngestor';

export type ContradictionMateriality = 'critical' | 'high' | 'medium' | 'low';

export type ContradictionResolutionStatus =
  | 'open'
  | 'founder_queried'
  | 'resolved_benign'
  | 'confirmed_misstatement'
  | 'analyst_override';

export interface ContradictionClaimRef {
  factId: string;
  documentId: string;
  documentName: string;
  documentVersion: number;
  docCategory: ExtractedDocumentFact['docCategory'];
  sourceLocation: string;
  rawQuote: string;
  rawValueFormatted: string;
  normalizedValue: number;
  normalizedUnit: ExtractedDocumentFact['normalizedUnit'];
  usdMillions: number | null;
  inrCrores: number | null;
  currency: ExtractedDocumentFact['currency'];
  period: string;
  periodKind: ExtractedDocumentFact['periodKind'];
  accountingBasis: string;
  formula?: string;
}

export interface ContradictionItem {
  id: string;
  dealRoomId: string;
  metricCategory: FinancialMetricCategory;
  metricLabel: string;
  claimA: ContradictionClaimRef;
  claimB: ContradictionClaimRef;
  quantitativeDelta: {
    absDelta: number;
    pctDelta: number;
    unit: string;
    summary: string;
  };
  reconciliationChecks: {
    unitReconciled: boolean;
    currencyReconciled: boolean;
    fxRateUsed: number | null;
    fxRateSource?: string;
    fxAsOfDate?: string;
    periodMismatchDetected: boolean;
    accountingDefinitionMismatchDetected: boolean;
    notes: string[];
  };
  plausibleBenignExplanations: string[];
  materiality: ContradictionMateriality;
  investigationPrompt: string;
  resolution: {
    status: ContradictionResolutionStatus;
    resolvedBy?: string;
    resolvedAt?: string;
    acceptedBasis?: 'claim_a' | 'claim_b' | 'custom_reconciled';
    resolutionNote?: string;
    founderResponse?: string;
  };
  detectedAt: string;
}

export interface ReconciledMatchRecord {
  id: string;
  metricCategory: FinancialMetricCategory;
  metricLabel: string;
  claimA: ContradictionClaimRef;
  claimB: ContradictionClaimRef;
  reconciliationNote: string;
  pctDifference: number;
}

export interface FxReconciliationRequiredItem {
  id: string;
  status: 'fx_reconciliation_required';
  metricCategory: FinancialMetricCategory;
  metricLabel: string;
  claimA: ContradictionClaimRef;
  claimB: ContradictionClaimRef;
  missingPair: string;
  reason: string;
}

export interface ContradictionEngineResult {
  reconciledAt: string;
  dealRoomId: string;
  /** Null unless an explicit dated sourced FX rate or user-approved assumption was provided. */
  fxInrPerUsd: number | null;
  fxPolicyApplied: FxPolicy | null;
  factsAnalyzed: number;
  contradictions: ContradictionItem[];
  reconciledMatches: ReconciledMatchRecord[];
  fxReconciliationRequired: FxReconciliationRequiredItem[];
  definitionWarnings: Array<{
    id: string;
    title: string;
    claimA: ContradictionClaimRef;
    claimB: ContradictionClaimRef;
    explanation: string;
  }>;
  summary: {
    totalContradictions: number;
    criticalCount: number;
    highCount: number;
    mediumCount: number;
    lowCount: number;
    reconciledMatchesCount: number;
    fxReconciliationRequiredCount: number;
    definitionWarningsCount: number;
    aiEnriched: boolean;
  };
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function isMonetaryMacroUnit(u: ExtractedDocumentFact['normalizedUnit']): boolean {
  return u === 'USD_M' || u === 'INR_CR' || u === 'NATIVE_M';
}

function isMonetaryPerUnit(u: ExtractedDocumentFact['normalizedUnit']): boolean {
  return u === 'USD' || u === 'NATIVE_UNIT';
}

function getFactNativeAmount(f: ExtractedDocumentFact): NativeMonetaryAmount | null {
  if (f.nativeAmount) return f.nativeAmount;
  if (isMonetaryMacroUnit(f.normalizedUnit)) {
    return buildNativeMonetaryAmount({
      rawValue: f.rawValue,
      unitRaw: f.rawUnit,
      currency: f.currency,
      defaultUnitWhenUnspecified: f.currency === 'INR' ? 'crores' : 'millions',
    });
  }
  if (isMonetaryPerUnit(f.normalizedUnit)) {
    return buildNativeMonetaryAmount({
      rawValue: f.rawValue,
      unitRaw: 'raw',
      currency: f.currency,
      defaultUnitWhenUnspecified: 'raw',
    });
  }
  return null;
}

function formatClaimValue(f: ExtractedDocumentFact): string {
  if (f.normalizedUnit === 'PCT') return `${r1(f.rawValue)}%`;
  if (f.normalizedUnit === 'MONTHS') return `${r1(f.rawValue)} months`;
  if (f.normalizedUnit === 'COUNT') return `${Math.round(f.rawValue).toLocaleString('en-US')}`;
  if (f.nativeAmount) {
    if (f.currency === 'INR' && f.usdMillions !== null) {
      return `${f.nativeAmount.formattedNative} ($${r2(f.usdMillions)}M @ explicit FX)`;
    }
    if (f.currency === 'USD' && f.inrCrores !== null) {
      return `${f.nativeAmount.formattedNative} (₹${r2(f.inrCrores)} Cr @ explicit FX)`;
    }
    return f.nativeAmount.formattedNative;
  }
  if (f.normalizedUnit === 'USD') return `$${Math.round(f.normalizedValue).toLocaleString('en-US')}`;
  if (f.currency === 'INR' && f.inrCrores !== null) {
    return `₹${r2(f.inrCrores)} Cr${f.usdMillions !== null ? ` ($${r2(f.usdMillions)}M)` : ''}`;
  }
  return `${f.currency} ${r2(f.normalizedValue)}`;
}

function toClaimRef(f: ExtractedDocumentFact): ContradictionClaimRef {
  return {
    factId: f.id,
    documentId: f.documentId,
    documentName: f.documentName,
    documentVersion: f.documentVersion,
    docCategory: f.docCategory,
    sourceLocation: f.sourceLocation,
    rawQuote: f.rawQuote,
    rawValueFormatted: formatClaimValue(f),
    normalizedValue: f.normalizedValue,
    normalizedUnit: f.normalizedUnit,
    usdMillions: f.usdMillions,
    inrCrores: f.inrCrores,
    currency: f.currency,
    period: f.period,
    periodKind: f.periodKind,
    accountingBasis: f.accountingBasis,
    formula: f.formula,
  };
}

/** Two figures are only evidence against each other when they describe the same stretch of time. */
function isSamePeriodComparable(a: ExtractedDocumentFact, b: ExtractedDocumentFact): boolean {
  const ya = fiscalYearOf(a.period);
  const yb = fiscalYearOf(b.period);
  if (ya !== null && yb !== null && ya !== yb) return false;
  if (a.metricCategory === 'cash_burn' || a.metricCategory === 'runway' || a.metricCategory === 'customer_count') return true;
  const part = (f: ExtractedDocumentFact) => f.periodKind === 'quarter' || f.periodKind === 'monthly';
  return part(a) === part(b) && (!part(a) || a.period === b.period || (quarterOf(a.period) !== null && quarterOf(a.period) === quarterOf(b.period)));
}

/** The accounts never state a unit, and one power of ten makes the two figures equal: a unit gap, not a mismatch. */
function isUnstatedUnitGap(a: ExtractedDocumentFact, b: ExtractedDocumentFact, valA: number, valB: number): boolean {
  const unstated = (f: ExtractedDocumentFact) => isMonetaryMacroUnit(f.normalizedUnit) && f.rawUnit === f.currency;
  if ((!unstated(a) && !unstated(b)) || valA === 0 || valB === 0) return false;
  return [1e-7, 1e-5, 1e-2, 1e2, 1e5, 1e7].some((k) => Math.abs((valA * k) / valB - 1) < 0.035);
}

function isSameMetricComparable(a: ExtractedDocumentFact, b: ExtractedDocumentFact): boolean {
  if (a.documentId === b.documentId) return false;
  if (!isSamePeriodComparable(a, b)) return false;
  // An EBITDA figure and a profit-after-tax figure are different measures, not two versions of one.
  if (a.metricCategory === 'profitability' && /pat|net/i.test(a.accountingBasis) !== /pat|net/i.test(b.accountingBasis)) return false;
  if (a.metricCategory === 'channel_economics' && b.metricCategory === 'channel_economics' && a.metricLabel !== b.metricLabel) return false;
  const bothMacroMoney = isMonetaryMacroUnit(a.normalizedUnit) && isMonetaryMacroUnit(b.normalizedUnit);
  const bothUnitMoney = isMonetaryPerUnit(a.normalizedUnit) && isMonetaryPerUnit(b.normalizedUnit);
  if (!bothMacroMoney && !bothUnitMoney && a.normalizedUnit !== b.normalizedUnit) return false;
  if (a.metricCategory === b.metricCategory) {
    if (a.metricCategory === 'retention' && a.accountingBasis !== b.accountingBasis) {
      const aIsGrr = /grr/i.test(a.accountingBasis);
      const bIsGrr = /grr/i.test(b.accountingBasis);
      if (aIsGrr !== bIsGrr) return false;
    }
    return true;
  }
  if (
    (a.metricCategory === 'arr' && b.metricCategory === 'revenue') ||
    (a.metricCategory === 'revenue' && b.metricCategory === 'arr')
  ) {
    return true;
  }
  return false;
}

function evaluateMateriality(
  category: FinancialMetricCategory,
  absDelta: number,
  pctDelta: number,
  periodMismatch: boolean,
  accountingMismatch: boolean
): { isContradiction: boolean; materiality: ContradictionMateriality } {
  // Growth is itself a ratio: 140% against 138% is rounding, 40% against 20% is not.
  if (category === 'revenue_growth' && pctDelta < 5.0) return { isContradiction: false, materiality: 'low' };
  if (
    category === 'gross_margin' ||
    category === 'retention' ||
    category === 'revenue_growth' ||
    category === 'channel_economics'
  ) {
    if (absDelta < 2.0 && pctDelta < 3.0) {
      return { isContradiction: false, materiality: 'low' };
    }
    if (absDelta >= 8.0) {
      return { isContradiction: true, materiality: periodMismatch || accountingMismatch ? 'high' : 'critical' };
    }
    if (absDelta >= 4.0) return { isContradiction: true, materiality: 'high' };
    return { isContradiction: true, materiality: 'medium' };
  }

  if (category === 'runway') {
    if (pctDelta < 5.0 && absDelta < 1.0) return { isContradiction: false, materiality: 'low' };
    if (pctDelta >= 25.0 || absDelta >= 4.0) return { isContradiction: true, materiality: 'critical' };
    if (pctDelta >= 12.0) return { isContradiction: true, materiality: 'high' };
    return { isContradiction: true, materiality: 'medium' };
  }

  if (pctDelta < 3.5) {
    return { isContradiction: false, materiality: 'low' };
  }
  if (pctDelta >= 20.0) {
    return {
      isContradiction: true,
      materiality: periodMismatch || accountingMismatch ? 'high' : 'critical',
    };
  }
  if (pctDelta >= 10.0) return { isContradiction: true, materiality: 'high' };
  if (pctDelta >= 5.0) return { isContradiction: true, materiality: 'medium' };
  return { isContradiction: true, materiality: 'low' };
}

function buildBenignExplanationsAndPrompt(
  a: ExtractedDocumentFact,
  b: ExtractedDocumentFact,
  periodMismatch: boolean,
  accountingMismatch: boolean,
  pctDelta: number,
  fxNote?: string
): { benign: string[]; prompt: string } {
  const benign: string[] = [];

  if (periodMismatch) {
    benign.push(
      `Period basis differs (${a.period} [${a.periodKind}] vs ${b.period} [${b.periodKind}]): e.g. exit run-rate or CY figure compared against trailing audited FY revenue.`
    );
  }
  if (accountingMismatch) {
    benign.push(
      `Accounting definition differs ("${a.accountingBasis}" vs "${b.accountingBasis}"): e.g. product/CM1 margin excluding logistics/fulfillment or non-recurring services bundled into headline revenue.`
    );
  }
  if (a.currency !== b.currency && fxNote) {
    benign.push(`Cross-currency reporting (${a.currency} vs ${b.currency}): ${fxNote}`);
  }

  if (a.metricCategory === 'revenue' || a.metricCategory === 'arr' || b.metricCategory === 'revenue') {
    benign.push(
      'Deck may quote Gross Billing / GMV / annualized latest-month run-rate, whereas P&L reports GAAP/Ind-AS recognized net revenue after returns, discounts, and GST.'
    );
  } else if (a.metricCategory === 'gross_margin') {
    benign.push(
      'Deck gross margin may reflect CM1 (product landing cost only), whereas P&L COGS includes packaging, warehousing, payment gateway, inference GPU, or fulfillment costs.'
    );
  } else if (a.metricCategory === 'cash_burn' || a.metricCategory === 'runway') {
    benign.push(
      'Operating burn vs total cash burn (including CapEx, inventory build, or debt service) or timing of working-capital collections/payables may cause monthly variance.'
    );
  } else if (a.metricCategory === 'profitability') {
    benign.push(
      'Deck may cite Adjusted EBITDA (adding back ESOP, one-time legal/fundraising fees, or brand marketing) while P&L reports statutory EBITDA / PAT.'
    );
  } else {
    benign.push(
      'Timing cutoff difference between management presentation date and finalized accounting close.'
    );
  }

  const prompt = `Reconcile the ${pctDelta}% discrepancy on ${a.metricLabel}: ${a.sourceLocation} states "${formatClaimValue(a)}" (${a.period}, ${a.accountingBasis}) while ${b.sourceLocation} reports "${formatClaimValue(b)}" (${b.period}, ${b.accountingBasis}). Provide an itemized bridge (period cutoff, returns/discounts, services vs recurring, or COGS line items) tied to audited financials.`;

  return { benign: Array.from(new Set(benign)), prompt };
}

export async function runContradictionEngine(params: {
  dealRoomId: string;
  facts: ExtractedDocumentFact[];
  fxPolicy?: FxPolicy | null;
  enableAiEnrichment?: boolean;
  allowAiEnrichment?: boolean;
}): Promise<ContradictionEngineResult> {
  const fxPolicy = params.fxPolicy && params.fxPolicy.rates.length > 0 ? params.fxPolicy : null;
  const resolvedInrPerUsd = resolveExplicitFxMultiplier('USD', 'INR', fxPolicy);
  const fxInrPerUsd = resolvedInrPerUsd ? Math.round(resolvedInrPerUsd.multiplier * 10000) / 10000 : null;
  const now = new Date().toISOString();
  const facts = params.facts;

  const contradictions: ContradictionItem[] = [];
  const reconciledMatches: ReconciledMatchRecord[] = [];
  const fxReconciliationRequired: FxReconciliationRequiredItem[] = [];
  const definitionWarnings: ContradictionEngineResult['definitionWarnings'] = [];
  const seenPairs = new Set<string>();

  const gmvFacts = facts.filter((f) => f.metricCategory === 'gmv' && isMonetaryMacroUnit(f.normalizedUnit));
  const revFacts = facts.filter(
    (f) => (f.metricCategory === 'revenue' || f.metricCategory === 'arr') && isMonetaryMacroUnit(f.normalizedUnit)
  );

  for (const gf of gmvFacts) {
    for (const rf of revFacts) {
      if (gf.documentId === rf.documentId) continue;
      const gAmt = getFactNativeAmount(gf);
      const rAmt = getFactNativeAmount(rf);
      if (!gAmt || !rAmt) continue;
      const cmp = compareMonetaryAmountsWithPolicy(gAmt, rAmt, fxPolicy);
      if (cmp.status === 'fx_reconciliation_required') {
        fxReconciliationRequired.push({
          id: `fxreq_${crypto.randomBytes(4).toString('hex')}`,
          status: 'fx_reconciliation_required',
          metricCategory: 'gmv',
          metricLabel: 'GMV vs Net Revenue (Cross-Currency)',
          claimA: toClaimRef(gf),
          claimB: toClaimRef(rf),
          missingPair: cmp.missingPair || `${gf.currency}/${rf.currency}`,
          reason: cmp.note,
        });
        continue;
      }
      if (cmp.valueA !== null && cmp.valueB !== null && cmp.valueA > cmp.valueB * 1.4 && cmp.valueA > 0) {
        const takeRate = r1((cmp.valueB / cmp.valueA) * 100);
        definitionWarnings.push({
          id: `def_${crypto.randomBytes(4).toString('hex')}`,
          title: `Accounting Definition Distinction: GMV vs Net Revenue (Implied Take Rate ${takeRate}%)`,
          claimA: toClaimRef(gf),
          claimB: toClaimRef(rf),
          explanation: `${gf.sourceLocation} reports GMV (${formatClaimValue(gf)}) whereas ${rf.sourceLocation} reports Net Revenue (${formatClaimValue(rf)}). Reconciled as distinct accounting definitions (implied net take rate ${takeRate}%) rather than a same-metric misstatement; verify whether pitch deck headlines conflate GMV with revenue.`,
        });
      }
    }
  }

  for (let i = 0; i < facts.length; i++) {
    for (let j = i + 1; j < facts.length; j++) {
      const a = facts[i];
      const b = facts[j];
      if (!isSameMetricComparable(a, b)) continue;

      const pairKey = [a.id, b.id].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const [claimAFact, claimBFact] =
        b.docCategory === 'pitch_deck' && a.docCategory !== 'pitch_deck' ? [b, a] : [a, b];

      let valA = claimAFact.normalizedValue;
      let valB = claimBFact.normalizedValue;
      let absDelta = r2(Math.abs(valA - valB));
      const denom = Math.max(Math.abs(valA), Math.abs(valB), 0.0001);
      let pctDelta = r1((absDelta / denom) * 100);

      let unitReconciled = claimAFact.rawUnit.toLowerCase() !== claimBFact.rawUnit.toLowerCase();
      let currencyReconciled = false;
      let fxRateUsed: number | null = null;
      let fxRateSource: string | undefined;
      let fxAsOfDate: string | undefined;
      let deltaUnit =
        claimAFact.normalizedUnit === 'PCT'
          ? 'pp'
          : claimAFact.normalizedUnit === 'MONTHS'
            ? 'months'
            : claimAFact.normalizedUnit === 'COUNT'
              ? 'customers'
              : claimAFact.currency === 'INR'
                ? 'INR Cr'
                : `${claimAFact.currency} M`;

      const notes: string[] = [];

      if (isMonetaryMacroUnit(claimAFact.normalizedUnit) || isMonetaryPerUnit(claimAFact.normalizedUnit)) {
        const amtA = getFactNativeAmount(claimAFact);
        const amtB = getFactNativeAmount(claimBFact);
        if (amtA && amtB) {
          const cmp = compareMonetaryAmountsWithPolicy(amtA, amtB, fxPolicy);
          if (cmp.status === 'fx_reconciliation_required') {
            fxReconciliationRequired.push({
              id: `fxreq_${crypto.randomBytes(4).toString('hex')}`,
              status: 'fx_reconciliation_required',
              metricCategory: claimAFact.metricCategory,
              metricLabel:
                claimAFact.metricCategory !== claimBFact.metricCategory
                  ? 'ARR vs Recognized Revenue'
                  : claimAFact.metricLabel,
              claimA: toClaimRef(claimAFact),
              claimB: toClaimRef(claimBFact),
              missingPair: cmp.missingPair || `${claimAFact.currency}/${claimBFact.currency}`,
              reason: cmp.note,
            });
            continue;
          }
          valA = cmp.valueA ?? valA;
          valB = cmp.valueB ?? valB;
          absDelta = r2(cmp.absDelta ?? Math.abs(valA - valB));
          pctDelta = cmp.pctDelta ?? pctDelta;
          unitReconciled = cmp.unitReconciled;
          currencyReconciled = cmp.currencyReconciled;
          if (cmp.fxRateApplied) {
            fxRateUsed = cmp.fxRateApplied.effectiveMultiplier;
            fxRateSource = `${cmp.fxRateApplied.basis}: ${cmp.fxRateApplied.source}`;
            fxAsOfDate = cmp.fxRateApplied.asOfDate;
            notes.push(cmp.note);
          } else if (unitReconciled) {
            notes.push(cmp.note);
          }
          deltaUnit =
            cmp.comparableUnit === 'INR_CR'
              ? 'INR Cr'
              : cmp.comparableUnit === 'USD_M'
                ? 'USD M'
                : `${cmp.comparableCurrency ?? claimAFact.currency} M`;
        }
      } else if (unitReconciled) {
        notes.push(
          `Units normalized before comparison: "${claimAFact.rawValue} ${claimAFact.rawUnit}" vs "${claimBFact.rawValue} ${claimBFact.rawUnit}".`
        );
      }

      const periodMismatchDetected =
        claimAFact.periodKind !== 'unspecified' &&
        claimBFact.periodKind !== 'unspecified' &&
        claimAFact.periodKind !== claimBFact.periodKind;
      const accountingDefinitionMismatchDetected =
        claimAFact.accountingBasis.toLowerCase() !== claimBFact.accountingBasis.toLowerCase() ||
        claimAFact.metricCategory !== claimBFact.metricCategory;

      if (periodMismatchDetected) {
        notes.push(
          `Period mismatch flagged prior to severity scoring: ${claimAFact.period} (${claimAFact.periodKind}) vs ${claimBFact.period} (${claimBFact.periodKind}).`
        );
      }
      if (accountingDefinitionMismatchDetected) {
        notes.push(
          `Accounting basis difference detected: "${claimAFact.accountingBasis}" vs "${claimBFact.accountingBasis}".`
        );
      }

      const evalMat = evaluateMateriality(
        claimAFact.metricCategory,
        absDelta,
        pctDelta,
        periodMismatchDetected,
        accountingDefinitionMismatchDetected
      );

      const unitGap = evalMat.isContradiction && isUnstatedUnitGap(claimAFact, claimBFact, valA, valB);
      if (unitGap) notes.push('The accounts do not state their unit; the figures agree once a unit is assumed. Confirm the unit.');
      if (!evalMat.isContradiction || unitGap) {
        reconciledMatches.push({
          id: `match_${crypto.randomBytes(4).toString('hex')}`,
          metricCategory: claimAFact.metricCategory,
          metricLabel: claimAFact.metricLabel,
          claimA: toClaimRef(claimAFact),
          claimB: toClaimRef(claimBFact),
          reconciliationNote:
            notes.length > 0
              ? `Reconciled cleanly within tolerance (${pctDelta}% variance). ${notes.join(' ')}`
              : `Figures corroborate within tolerance (${pctDelta}% variance).`,
          pctDifference: pctDelta,
        });
        continue;
      }

      const { benign, prompt } = buildBenignExplanationsAndPrompt(
        claimAFact,
        claimBFact,
        periodMismatchDetected,
        accountingDefinitionMismatchDetected,
        pctDelta,
        fxRateSource ? `Reconciled via explicit ${fxRateSource} (as of ${fxAsOfDate}).` : undefined
      );

      contradictions.push({
        id: `ctr_${crypto.randomBytes(5).toString('hex')}`,
        dealRoomId: params.dealRoomId,
        metricCategory: claimAFact.metricCategory,
        metricLabel:
          claimAFact.metricCategory !== claimBFact.metricCategory
            ? 'ARR vs Recognized Revenue'
            : claimAFact.metricLabel,
        claimA: toClaimRef(claimAFact),
        claimB: toClaimRef(claimBFact),
        quantitativeDelta: {
          absDelta,
          pctDelta,
          unit: deltaUnit,
          summary: `${absDelta} ${deltaUnit} (${pctDelta}% variance): ${formatClaimValue(claimAFact)} vs ${formatClaimValue(claimBFact)}`,
        },
        reconciliationChecks: {
          unitReconciled,
          currencyReconciled,
          fxRateUsed,
          fxRateSource,
          fxAsOfDate,
          periodMismatchDetected,
          accountingDefinitionMismatchDetected,
          notes,
        },
        plausibleBenignExplanations: benign,
        materiality: evalMat.materiality,
        investigationPrompt: prompt,
        resolution: {
          status: 'open',
        },
        detectedAt: now,
      });
    }
  }

  // If a deck figure agrees with one line of a document, other lines of that document are not a mismatch
  // (for example revenue from operations against total revenue including other income).
  const agreed = new Set(reconciledMatches.map((m) => `${m.claimA.factId}|${m.claimB.documentId}`));
  for (let i = contradictions.length - 1; i >= 0; i--) {
    if (agreed.has(`${contradictions[i].claimA.factId}|${contradictions[i].claimB.documentId}`)) contradictions.splice(i, 1);
  }

  let aiEnriched = false;
  const allowAi = params.enableAiEnrichment !== false && params.allowAiEnrichment !== false;
  if (allowAi && contradictions.length > 0 && isOpenRouterConfigured()) {
    const topItem = contradictions[0];
    const llm = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.default,
      systemPrompt:
        'You are an institutional VC financial diligence auditor. Given two conflicting figures from a company deck and P&L, provide one sharp additional founder diligence question in 1-2 sentences. Do not invent numbers.',
      userPrompt: `Metric: ${topItem.metricLabel}. Claim A (${topItem.claimA.sourceLocation}): ${topItem.claimA.rawValueFormatted}. Claim B (${topItem.claimB.sourceLocation}): ${topItem.claimB.rawValueFormatted}. Delta: ${topItem.quantitativeDelta.summary}.`,
      maxTokens: 140,
      temperature: 0.1,
      timeoutMs: 8000,
    });
    if (llm.ok && llm.text) {
      topItem.investigationPrompt = `${topItem.investigationPrompt} [Gemini Auditor Follow-Up]: ${llm.text.trim()}`;
      aiEnriched = true;
    }
  }

  const rank: Record<ContradictionMateriality, number> = {
    critical: 4,
    high: 3,
    medium: 2,
    low: 1,
  };
  contradictions.sort((x, y) => rank[y.materiality] - rank[x.materiality] || y.quantitativeDelta.pctDelta - x.quantitativeDelta.pctDelta);

  return {
    reconciledAt: now,
    dealRoomId: params.dealRoomId,
    fxInrPerUsd,
    fxPolicyApplied: fxPolicy,
    factsAnalyzed: facts.length,
    contradictions,
    reconciledMatches,
    fxReconciliationRequired,
    definitionWarnings,
    summary: {
      totalContradictions: contradictions.length,
      criticalCount: contradictions.filter((c) => c.materiality === 'critical').length,
      highCount: contradictions.filter((c) => c.materiality === 'high').length,
      mediumCount: contradictions.filter((c) => c.materiality === 'medium').length,
      lowCount: contradictions.filter((c) => c.materiality === 'low').length,
      reconciledMatchesCount: reconciledMatches.length,
      fxReconciliationRequiredCount: fxReconciliationRequired.length,
      definitionWarningsCount: definitionWarnings.length,
      aiEnriched,
    },
  };
}

export function resolveContradictionItem(
  item: ContradictionItem,
  update: {
    status: ContradictionResolutionStatus;
    resolvedBy: string;
    acceptedBasis?: 'claim_a' | 'claim_b' | 'custom_reconciled';
    resolutionNote?: string;
    founderResponse?: string;
  }
): ContradictionItem {
  return {
    ...item,
    resolution: {
      status: update.status,
      resolvedBy: update.resolvedBy,
      resolvedAt: new Date().toISOString(),
      acceptedBasis: update.acceptedBasis ?? item.resolution.acceptedBasis,
      resolutionNote: update.resolutionNote?.trim() || item.resolution.resolutionNote,
      founderResponse: update.founderResponse?.trim() || item.resolution.founderResponse,
    },
  };
}
