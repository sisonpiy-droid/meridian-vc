// MeridianVC — Project Ascension V3
// Deck-vs-P&L Cross-Document Contradiction Engine
// Reconciles units (Cr / Lakh / $M / $K), currencies (INR / USD), periods (FY vs CY vs Run-Rate),
// and accounting definitions (GMV vs Net Revenue, CM1 vs P&L GM, Adjusted vs GAAP EBITDA)
// BEFORE declaring a contradiction. Supports full analyst/founder resolution workflow.

import crypto from 'node:crypto';
import { callGoogleViaOpenRouter, isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import {
  DEFAULT_FX_INR_PER_USD,
  type ExtractedDocumentFact,
  type FinancialMetricCategory,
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
    fxRateUsed: number;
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

export interface ContradictionEngineResult {
  reconciledAt: string;
  dealRoomId: string;
  fxInrPerUsd: number;
  factsAnalyzed: number;
  contradictions: ContradictionItem[];
  reconciledMatches: ReconciledMatchRecord[];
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

function formatClaimValue(f: ExtractedDocumentFact): string {
  if (f.normalizedUnit === 'PCT') return `${r1(f.rawValue)}%`;
  if (f.normalizedUnit === 'MONTHS') return `${r1(f.rawValue)} months`;
  if (f.normalizedUnit === 'COUNT') return `${Math.round(f.rawValue).toLocaleString('en-US')}`;
  if (f.normalizedUnit === 'USD') return `$${Math.round(f.normalizedValue).toLocaleString('en-US')}`;
  if (f.currency === 'INR' && f.inrCrores !== null) {
    return `₹${r2(f.inrCrores)} Cr ($${r2(f.usdMillions ?? 0)}M)`;
  }
  return `$${r2(f.usdMillions ?? f.normalizedValue)}M${f.inrCrores !== null ? ` (₹${r2(f.inrCrores)} Cr)` : ''}`;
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

function isSameMetricComparable(a: ExtractedDocumentFact, b: ExtractedDocumentFact): boolean {
  if (a.documentId === b.documentId) return false;
  if (a.normalizedUnit !== b.normalizedUnit) return false;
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
  pctDelta: number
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
  if (a.currency !== b.currency) {
    benign.push(
      `Cross-currency reporting (${a.currency} vs ${b.currency}): FX rate assumption differences versus the ${DEFAULT_FX_INR_PER_USD} INR/USD normalization rate may explain minor variance.`
    );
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
  fxInrPerUsd?: number;
  enableAiEnrichment?: boolean;
}): Promise<ContradictionEngineResult> {
  const fx = params.fxInrPerUsd && params.fxInrPerUsd > 0 ? params.fxInrPerUsd : DEFAULT_FX_INR_PER_USD;
  const now = new Date().toISOString();
  const facts = params.facts;

  const contradictions: ContradictionItem[] = [];
  const reconciledMatches: ReconciledMatchRecord[] = [];
  const definitionWarnings: ContradictionEngineResult['definitionWarnings'] = [];
  const seenPairs = new Set<string>();

  const gmvFacts = facts.filter((f) => f.metricCategory === 'gmv' && f.usdMillions !== null);
  const revFacts = facts.filter((f) => (f.metricCategory === 'revenue' || f.metricCategory === 'arr') && f.usdMillions !== null);

  for (const gf of gmvFacts) {
    for (const rf of revFacts) {
      if (gf.documentId === rf.documentId) continue;
      if (gf.usdMillions && rf.usdMillions && gf.usdMillions > rf.usdMillions * 1.4) {
        const takeRate = r1((rf.usdMillions / gf.usdMillions) * 100);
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

      const valA = claimAFact.normalizedValue;
      const valB = claimBFact.normalizedValue;
      const absDelta = r2(Math.abs(valA - valB));
      const denom = Math.max(Math.abs(valA), Math.abs(valB), 0.0001);
      const pctDelta = r1((absDelta / denom) * 100);

      const unitReconciled = claimAFact.rawUnit.toLowerCase() !== claimBFact.rawUnit.toLowerCase();
      const currencyReconciled = claimAFact.currency !== claimBFact.currency;
      const periodMismatchDetected =
        claimAFact.periodKind !== 'unspecified' &&
        claimBFact.periodKind !== 'unspecified' &&
        claimAFact.periodKind !== claimBFact.periodKind;
      const accountingDefinitionMismatchDetected =
        claimAFact.accountingBasis.toLowerCase() !== claimBFact.accountingBasis.toLowerCase() ||
        claimAFact.metricCategory !== claimBFact.metricCategory;

      const notes: string[] = [];
      if (unitReconciled) {
        notes.push(
          `Units normalized before comparison: "${claimAFact.rawValue} ${claimAFact.rawUnit}" vs "${claimBFact.rawValue} ${claimBFact.rawUnit}".`
        );
      }
      if (currencyReconciled) {
        notes.push(
          `Currencies reconciled (${claimAFact.currency} vs ${claimBFact.currency}) at ${fx} INR/USD.`
        );
      }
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

      if (!evalMat.isContradiction) {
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
        pctDelta
      );

      const deltaUnit =
        claimAFact.normalizedUnit === 'PCT'
          ? 'pp'
          : claimAFact.normalizedUnit === 'MONTHS'
            ? 'months'
            : claimAFact.normalizedUnit === 'COUNT'
              ? 'customers'
              : claimAFact.currency === 'INR' && claimBFact.currency === 'INR'
                ? 'INR Cr'
                : 'USD M';

      const displayAbsDelta =
        deltaUnit === 'INR Cr' && claimAFact.inrCrores !== null && claimBFact.inrCrores !== null
          ? r2(Math.abs(claimAFact.inrCrores - claimBFact.inrCrores))
          : absDelta;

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
          absDelta: displayAbsDelta,
          pctDelta,
          unit: deltaUnit,
          summary: `${displayAbsDelta} ${deltaUnit} (${pctDelta}% variance): ${formatClaimValue(claimAFact)} vs ${formatClaimValue(claimBFact)}`,
        },
        reconciliationChecks: {
          unitReconciled,
          currencyReconciled,
          fxRateUsed: fx,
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

  let aiEnriched = false;
  if (params.enableAiEnrichment !== false && contradictions.length > 0 && isOpenRouterConfigured()) {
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
    fxInrPerUsd: fx,
    factsAnalyzed: facts.length,
    contradictions,
    reconciledMatches,
    definitionWarnings,
    summary: {
      totalContradictions: contradictions.length,
      criticalCount: contradictions.filter((c) => c.materiality === 'critical').length,
      highCount: contradictions.filter((c) => c.materiality === 'high').length,
      mediumCount: contradictions.filter((c) => c.materiality === 'medium').length,
      lowCount: contradictions.filter((c) => c.materiality === 'low').length,
      reconciledMatchesCount: reconciledMatches.length,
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
