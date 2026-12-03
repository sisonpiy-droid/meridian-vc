import {
  buildNativeMonetaryAmount,
  convertCurrencyWithPolicy,
  type FxPolicy,
  type NativeMonetaryAmount,
  type SupportedCurrency,
} from './currencyPolicy';
import type { DealInput, FundProfile, FundStage } from './types';

// Pure, zero-node-dep pitch-note parser usable on both Client (Quick Mode live preview)
// and Server (POST /api/diligence auto-enrichment).
// ZERO hardcoded FX defaults: non-USD monetary metrics preserve native currency & units and
// require an explicit dated sourced FX rate or user-approved assumption for USD conversion.

export interface ExtractedPitchField {
  key: string;
  label: string;
  value: string;
}

export interface PitchFxReconciliationItem {
  field: string;
  status: 'fx_reconciliation_required';
  originalAmount: NativeMonetaryAmount;
  missingPair: string;
  note: string;
}

export interface PitchParseOutput {
  deal: DealInput;
  extractedFields: ExtractedPitchField[];
  nativeExtractedMetrics: Array<{ key: string; label: string; amount: NativeMonetaryAmount }>;
  fxReconciliationRequired: PitchFxReconciliationItem[];
  inferredFieldsCount: number;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function resolveSymCurrency(currencySym: string | undefined): SupportedCurrency {
  if (!currencySym) return 'USD';
  if (/₹|rs\.?|inr/i.test(currencySym)) return 'INR';
  if (/€|eur/i.test(currencySym)) return 'EUR';
  if (/£|gbp/i.test(currencySym)) return 'GBP';
  return 'USD';
}

function convertTokenToUsdM(
  rawNum: string,
  currencySym: string | undefined,
  unit: string | undefined,
  fxPolicy: FxPolicy | null | undefined,
  defaultUnitWhenUnspecified: 'millions' | 'crores' | 'thousands' | 'raw' = 'millions'
): {
  usdM: number | null;
  nativeAmount: NativeMonetaryAmount | null;
  fxReconciliation?: { missingPair: string; note: string };
} {
  const num = parseFloat(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return { usdM: null, nativeAmount: null };
  const currency = resolveSymCurrency(currencySym);
  const nativeAmount = buildNativeMonetaryAmount({
    rawValue: num,
    unitRaw: unit,
    currency,
    defaultUnitWhenUnspecified: currency === 'INR' && defaultUnitWhenUnspecified === 'millions' ? 'crores' : defaultUnitWhenUnspecified,
  });
  const conv = convertCurrencyWithPolicy(nativeAmount, 'USD', fxPolicy);
  if (conv.status === 'fx_reconciliation_required' || conv.convertedMillions === null) {
    return {
      usdM: null,
      nativeAmount,
      fxReconciliation: {
        missingPair: conv.missingPair || `${currency}/USD`,
        note: conv.note,
      },
    };
  }
  return { usdM: round2(conv.convertedMillions), nativeAmount };
}

function convertTokenToUsdK(
  rawNum: string,
  currencySym: string | undefined,
  unit: string | undefined,
  fxPolicy: FxPolicy | null | undefined
): {
  usdK: number | null;
  nativeAmount: NativeMonetaryAmount | null;
  fxReconciliation?: { missingPair: string; note: string };
} {
  const num = parseFloat(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return { usdK: null, nativeAmount: null };
  const currency = resolveSymCurrency(currencySym);
  const nativeAmount = buildNativeMonetaryAmount({
    rawValue: num,
    unitRaw: unit,
    currency,
    defaultUnitWhenUnspecified: currency === 'INR' ? 'lakhs' : num >= 1000 ? 'raw' : 'thousands',
  });
  const conv = convertCurrencyWithPolicy(nativeAmount, 'USD', fxPolicy);
  if (conv.status === 'fx_reconciliation_required' || conv.convertedBaseAmount === null) {
    return {
      usdK: null,
      nativeAmount,
      fxReconciliation: {
        missingPair: conv.missingPair || `${currency}/USD`,
        note: conv.note,
      },
    };
  }
  return { usdK: round1(conv.convertedBaseAmount / 1000), nativeAmount };
}

function convertTokenToUsdUnit(
  rawNum: string,
  currencySym: string | undefined,
  unit: string | undefined,
  fxPolicy: FxPolicy | null | undefined
): {
  usdUnit: number | null;
  nativeAmount: NativeMonetaryAmount | null;
  fxReconciliation?: { missingPair: string; note: string };
} {
  const num = parseFloat(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(num) || num <= 0) return { usdUnit: null, nativeAmount: null };
  const currency = resolveSymCurrency(currencySym);
  const nativeAmount = buildNativeMonetaryAmount({
    rawValue: num,
    unitRaw: unit,
    currency,
    defaultUnitWhenUnspecified: 'raw',
  });
  const conv = convertCurrencyWithPolicy(nativeAmount, 'USD', fxPolicy);
  if (conv.status === 'fx_reconciliation_required' || conv.convertedBaseAmount === null) {
    return {
      usdUnit: null,
      nativeAmount,
      fxReconciliation: {
        missingPair: conv.missingPair || `${currency}/USD`,
        note: conv.note,
      },
    };
  }
  return { usdUnit: Math.max(1, Math.round(conv.convertedBaseAmount)), nativeAmount };
}

function inferStage(text: string, fallback: FundStage): FundStage {
  if (/\bpre[\s-]?seed\b/i.test(text)) return 'Pre-Seed';
  if (/\bseries\s*a\b/i.test(text)) return 'Series A';
  if (/\b(series\s*[bc]|growth\s+round|growth\s+stage)\b/i.test(text)) return 'Growth';
  if (/\bseed\b/i.test(text)) return 'Seed';
  return fallback;
}

function inferSector(text: string, fallback: string): string {
  const l = text.toLowerCase();
  if (/\b(kirana|wholesale|aggregator|b2b\s+commerce|marketplace|gmv)\b/.test(l)) return 'B2B Commerce Aggregator';
  if (/\b(cooker|appliance|hardware|robot|wearable|iot\s+device|smart\s+home)\b/.test(l)) return 'Consumer Hardware';
  if (/\b(refill|consumable|nutrition|beverage|hydration|fmcg|d2c|skincare|food)\b/.test(l)) return 'Consumable Consumer Brands';
  if (/\b(fintech|treasury|payments?|reconciliation|ledger|banking|underwriting|payroll)\b/.test(l)) return 'FinTech Infra';
  if (/\b(healthcare|hospital|ehr|clinical|claims|payer|biotech|medtech)\b/.test(l)) return 'Vertical AI SaaS';
  if (/\b(devtools?|developer|ci\/cd|observability|kubernetes|infra|database|cloud)\b/.test(l)) return 'Developer Infrastructure';
  if (/\b(supply\s+chain|logistics|freight|3pl|warehouse|procurement)\b/.test(l)) return 'Supply Chain Software';
  if (/\b(cyber|security|soc2|iam|identity)\b/.test(l)) return 'Cybersecurity';
  if (/\b(saas|ai|copilot|agent|workflow|enterprise)\b/.test(l)) return 'Vertical AI SaaS';
  return fallback;
}

function inferRetentionModel(text: string, sector: string): DealInput['retentionModel'] {
  const l = `${text} ${sector}`.toLowerCase();
  if (/\b(one[\s-]off|one[\s-]time|hardware|cooker|appliance|device)\b/.test(l) && !/\b(refill|consumable|cartridge|pod)\b/.test(l)) {
    return 'one-off-hardware';
  }
  if (/\b(refill|consumable|cartridge|pod|subscription\s+box|repeat\s+purchase|fmcg|d2c|nutrition|hydration)\b/.test(l)) {
    return 'consumable-repeat';
  }
  if (/\b(marketplace|aggregator|gmv|wholesale|kirana|take[\s-]rate|two[\s-]sided)\b/.test(l)) {
    return 'marketplace-habit';
  }
  return 'saas-recurring';
}

function inferGeography(text: string, fallback: string): string {
  const l = text.toLowerCase();
  const hasIndia = /\b(india|indian|bengaluru|bangalore|mumbai|delhi|tier\s*[123]|kirana|blinkit|zepto|₹|inr|crore|cr\b)\b/.test(l);
  const hasUs = /\b(us\b|u\.s\.|usa|north america|american|san francisco|new york|enterprise us)\b/.test(l);
  if (hasIndia && hasUs) return 'US & India Enterprise';
  if (hasIndia) return 'India Domestic';
  if (hasUs) return 'US Enterprise';
  if (/\b(europe|eu\b|uk\b|london|germany|dach)\b/.test(l)) return 'Europe & Global';
  return fallback;
}

function extractMoatClause(text: string): string | undefined {
  const explicit = text.match(/(?:moat|defensibility|advantage|barrier)\s*(?:is|:|-|—)\s*([^\n.]{12,220})/i);
  if (explicit?.[1]) return explicit[1].trim();

  // Preserve weak-moat or strong-moat cues directly from pitch text so downstream auditors inspect them faithfully
  const sentences = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);

  const moatSentence = sentences.find((s) =>
    /\b(proprietary|patent|state\s+graph|switching\s+cost|integration|owned\s+mold|formulation|first[\s-]mover|better\s+ui|sleek|high[\s-]quality|premium\s+materials|synergy|network\s+effect|refill)\b/i.test(
      s
    )
  );
  if (moatSentence) return moatSentence.slice(0, 240);
  return undefined;
}

/**
 * Extracts structured DealInput financials & qualitative attributes from raw founder pitch notes,
 * email blurbs, or deck summaries. Any unmentioned fields fall back gracefully to fund-aligned defaults.
 */
export function extractDealMetricsFromPitch(params: {
  companyName?: string;
  companyUrl?: string;
  rawPitchText: string;
  fundProfile?: FundProfile;
  baseDeal?: Partial<DealInput>;
  fxPolicy?: FxPolicy | null;
}): PitchParseOutput {
  const text = (params.rawPitchText || '').trim();
  const fund = params.fundProfile;
  const fxPolicy = params.fxPolicy ?? null;
  const extractedFields: ExtractedPitchField[] = [];
  const nativeExtractedMetrics: Array<{ key: string; label: string; amount: NativeMonetaryAmount }> = [];
  const fxReconciliationRequired: PitchFxReconciliationItem[] = [];

  const trackNativeAndFx = (
    key: string,
    label: string,
    res: { nativeAmount: NativeMonetaryAmount | null; fxReconciliation?: { missingPair: string; note: string } }
  ) => {
    if (res.nativeAmount) {
      nativeExtractedMetrics.push({ key, label, amount: res.nativeAmount });
      if (res.fxReconciliation) {
        fxReconciliationRequired.push({
          field: key,
          status: 'fx_reconciliation_required',
          originalAmount: res.nativeAmount,
          missingPair: res.fxReconciliation.missingPair,
          note: res.fxReconciliation.note,
        });
        extractedFields.push({
          key,
          label: `${label} (Native)`,
          value: `${res.nativeAmount.formattedNative} [FX Reconciliation Required]`,
        });
      }
    }
  };

  // Derive company name if omitted
  let companyName = (params.companyName || params.baseDeal?.companyName || '').trim();
  if (!companyName && text) {
    const nameMatch = text.match(/^([A-Z][A-Za-z0-9&.-]*(?:\s+[A-Z][A-Za-z0-9&.-]*){0,2})\s+(?:is|builds|provides|operates|—|-|:)/);
    if (nameMatch?.[1]) companyName = nameMatch[1].trim();
  }
  if (!companyName && params.companyUrl) {
    companyName = params.companyUrl
      .replace(/^https?:\/\//i, '')
      .replace(/^www\./i, '')
      .split(/[./]/)[0]
      .replace(/^\w/, (c) => c.toUpperCase());
  }
  if (!companyName) companyName = 'Inbound Prospect';

  // Derive live URL from text if omitted
  let companyUrl = (params.companyUrl || params.baseDeal?.companyUrl || '').trim();
  if (!companyUrl && text) {
    const urlMatch = text.match(/https?:\/\/[^\s),]+/i);
    if (urlMatch?.[0]) companyUrl = urlMatch[0];
  }
  if (companyUrl && !/^https?:\/\//i.test(companyUrl)) {
    companyUrl = `https://${companyUrl}`;
  }
  if (!companyUrl) companyUrl = 'https://stripe.com';

  const defaultSector = params.baseDeal?.sector || fund?.targetSectors[0] || 'Vertical AI SaaS';
  const sector = inferSector(text, defaultSector);
  const stage = inferStage(text, params.baseDeal?.stage || fund?.stageFocus || 'Seed');
  const geography = inferGeography(
    text,
    params.baseDeal?.geography || (fund?.currency === 'INR' ? 'India & Global' : 'US & Global')
  );
  const retentionModel = inferRetentionModel(text, sector);

  // 1. ARR ($M) or MRR ($K -> ARR $M)
  let arrM: number | undefined;
  const arrPatterns = [
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|m|mm|mn|k|cr|crore|lakh|l)?\s*(?:in\s+|net\s+|annualized\s+)?arr\b/i,
    /\barr\b[^0-9$₹€£\n]{0,18}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|m|mm|mn|k|cr|crore|lakh|l)?/i,
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|mm|k|cr|crore)?\s*(?:net\s+)?(?:annual(?:ized)?\s+)?revenue\b/i,
  ];
  for (const re of arrPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const res = convertTokenToUsdM(m[2], m[1], m[3], fxPolicy);
      trackNativeAndFx('arrM', 'ARR', res);
      if (res.usdM !== null && res.usdM > 0 && res.usdM < 5000) {
        arrM = res.usdM;
        extractedFields.push({ key: 'arrM', label: 'ARR', value: `$${res.usdM}M` });
      }
      if (res.nativeAmount) break;
    }
  }
  if (arrM === undefined && !nativeExtractedMetrics.some((x) => x.key === 'arrM')) {
    const mrrPatterns = [
      /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|k|l|lakh|cr)?\s*(?:in\s+)?mrr\b/i,
      /\bmrr\b[^0-9$₹€£\n]{0,18}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|k|l|lakh|cr)?/i,
    ];
    for (const re of mrrPatterns) {
      const m = text.match(re);
      if (m?.[2]) {
        const res = convertTokenToUsdK(m[2], m[1], m[3], fxPolicy);
        trackNativeAndFx('arrM', 'ARR (from MRR)', res);
        if (res.usdK !== null && res.usdK > 0) {
          arrM = round2((res.usdK * 12) / 1000);
          extractedFields.push({ key: 'arrM', label: 'ARR (from MRR)', value: `$${arrM}M` });
        }
        if (res.nativeAmount) break;
      }
    }
  }

  // 2. GMV ($M optional)
  let gmvM: number | undefined;
  const gmvPatterns = [
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|m|mm|k|cr|crore)?\s*(?:annual(?:ized)?\s+)?gmv\b/i,
    /\bgmv\b[^0-9$₹€£\n]{0,20}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|m|mm|k|cr|crore)?/i,
  ];
  for (const re of gmvPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const res = convertTokenToUsdM(m[2], m[1], m[3], fxPolicy);
      trackNativeAndFx('gmvM', 'GMV', res);
      if (res.usdM !== null && res.usdM > 0) {
        gmvM = res.usdM;
        extractedFields.push({ key: 'gmvM', label: 'GMV', value: `$${res.usdM}M` });
      }
      if (res.nativeAmount) break;
    }
  }

  // If GMV + take rate mentioned without explicit ARR, compute net ARR from GMV * takeRate
  if (arrM === undefined && gmvM !== undefined) {
    const takeRateMatch = text.match(/(\d+(?:\.\d+)?)\s*%\s*take[\s-]rate/i);
    if (takeRateMatch?.[1]) {
      const tr = parseFloat(takeRateMatch[1]);
      if (Number.isFinite(tr) && tr > 0 && tr <= 100) {
        arrM = round2((gmvM * tr) / 100);
        extractedFields.push({ key: 'arrM', label: 'Net ARR (Take Rate)', value: `$${arrM}M` });
      }
    }
  }

  // 3. Ask / Raising ($M)
  let askAmountM: number | undefined;
  const askPatterns = [
    /\b(?:raising|seeking|ask(?:ing)?|round\s+size|check(?:\s+size)?)\b[^0-9$₹€£\n]{0,20}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|mm|mn|k|cr|crore)?/i,
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|mm|cr|crore)\s+(?:pre[\s-]?seed|seed|series\s*[ab]|round|ask)\b/i,
  ];
  for (const re of askPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const res = convertTokenToUsdM(m[2], m[1], m[3], fxPolicy);
      trackNativeAndFx('askAmountM', 'Ask', res);
      if (res.usdM !== null && res.usdM > 0 && res.usdM <= 500) {
        askAmountM = res.usdM;
        extractedFields.push({ key: 'askAmountM', label: 'Ask', value: `$${res.usdM}M` });
      }
      if (res.nativeAmount) break;
    }
  }

  // 4. Pre-Money Valuation ($M)
  let preMoneyValuationM: number | undefined;
  const valPatterns = [
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|m|mm|mn|cr|crore)?\s*(?:pre[\s-]?money|pre\b|val(?:uation)?|cap\b)/i,
    /\b(?:pre[\s-]?money|valuation|val\s+cap|post[\s-]?money)\b[^0-9$₹€£\n]{0,20}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|m|mm|mn|cr|crore)?/i,
  ];
  for (const re of valPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const res = convertTokenToUsdM(m[2], m[1], m[3], fxPolicy);
      trackNativeAndFx('preMoneyValuationM', 'Pre-Money', res);
      if (res.usdM !== null && res.usdM >= 0.5 && res.usdM <= 10000) {
        preMoneyValuationM = res.usdM;
        extractedFields.push({ key: 'preMoneyValuationM', label: 'Pre-Money', value: `$${res.usdM}M` });
      }
      if (res.nativeAmount) break;
    }
  }

  // 5. Gross Margin (%)
  let grossMarginPct: number | undefined;
  const gmPatterns = [
    /(\d+(?:\.\d+)?)\s*%\s*(?:gross\s+margins?|gm\b)/i,
    /\b(?:gross\s+margins?|gm)\b[^0-9\n]{0,18}(\d+(?:\.\d+)?)\s*%/i,
  ];
  for (const re of gmPatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val) && val >= 0 && val <= 99) {
        grossMarginPct = round1(val);
        extractedFields.push({ key: 'grossMarginPct', label: 'Gross Margin', value: `${grossMarginPct}%` });
        break;
      }
    }
  }

  // 6. Net Contribution Margin (%)
  let netContributionMarginPct: number | undefined;
  const cmPatterns = [
    /([+-]?\d+(?:\.\d+)?)\s*%\s*(?:net\s+)?contribution(?:\s+margin)?/i,
    /\b(?:net\s+contribution(?:\s+margin)?|contribution\s+margin|net\s+cm)\b[^0-9+\-\n]{0,18}([+-]?\d+(?:\.\d+)?)\s*%/i,
  ];
  for (const re of cmPatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const val = parseFloat(m[1]);
      if (Number.isFinite(val) && val >= -100 && val <= 95) {
        netContributionMarginPct = round1(val);
        extractedFields.push({
          key: 'netContributionMarginPct',
          label: 'Net Contrib',
          value: `${netContributionMarginPct}%`,
        });
        break;
      }
    }
  }

  // 7. Monthly Burn ($K)
  let monthlyBurnK: number | undefined;
  const burnPatterns = [
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|k|l|lakh|cr)?\s*(?:\/\s*mo(?:nth)?\s+)?(?:monthly\s+)?(?:net\s+)?burn\b/i,
    /\b(?:monthly\s+)?(?:net\s+)?burn(?:ing|s|\s+rate)?\b[^0-9$₹€£,;.\n]{0,18}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|k|l|lakh|cr)?/i,
  ];
  for (const re of burnPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const res = convertTokenToUsdK(m[2], m[1], m[3], fxPolicy);
      trackNativeAndFx('monthlyBurnK', 'Burn', res);
      if (res.usdK !== null && res.usdK >= 0 && res.usdK <= 10000) {
        monthlyBurnK = res.usdK;
        extractedFields.push({ key: 'monthlyBurnK', label: 'Burn', value: `$${res.usdK}K/mo` });
      }
      if (res.nativeAmount) break;
    }
  }

  // 8. Cash on Hand ($M) or Runway (months)
  let cashOnHandM: number | undefined;
  const cashPatterns = [
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|mm|k|cr|crore)?\s*(?:in\s+)?cash(?:\s+(?:on\s+hand|in\s+the\s+bank|left|balance))?/i,
    /\bcash(?:\s+(?:on\s+hand|in\s+the\s+bank|balance))?\b[^0-9$₹€£\n]{0,18}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(m|mm|k|cr|crore)?/i,
  ];
  for (const re of cashPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const res = convertTokenToUsdM(m[2], m[1], m[3], fxPolicy);
      trackNativeAndFx('cashOnHandM', 'Cash', res);
      if (res.usdM !== null && res.usdM > 0) {
        cashOnHandM = res.usdM;
        extractedFields.push({ key: 'cashOnHandM', label: 'Cash', value: `$${res.usdM}M` });
      }
      if (res.nativeAmount) break;
    }
  }
  if (cashOnHandM === undefined && monthlyBurnK && monthlyBurnK > 0) {
    const runwayMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:months?|mo)\s*(?:of\s+)?runway/i);
    if (runwayMatch?.[1]) {
      const months = parseFloat(runwayMatch[1]);
      if (Number.isFinite(months) && months > 0) {
        cashOnHandM = round2((months * monthlyBurnK) / 1000);
        extractedFields.push({ key: 'cashOnHandM', label: 'Cash (Runway)', value: `$${cashOnHandM}M` });
      }
    }
  }

  // 9. Claimed TAM ($B)
  let claimedTamB: number | undefined;
  const tamPatterns = [
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|billion|t|trillion|m|million|cr|crore)?\s*(?:global\s+|total\s+|addressable\s+)?(?:tam|market(?:\s+opportunity|\s+size)?)\b/i,
    /\btam\b[^0-9$₹€£\n]{0,18}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(b|bn|billion|m|million|cr|crore)?/i,
  ];
  for (const re of tamPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const u = (m[3] || '').toLowerCase();
      const raw = parseFloat(m[2].replace(/,/g, ''));
      if (Number.isFinite(raw) && raw > 0) {
        const effUnit = u === 't' || u === 'trillion' ? 'billions' : m[3] || 'billions';
        const effRaw = u === 't' || u === 'trillion' ? raw * 1000 : raw;
        const res = convertTokenToUsdM(String(effRaw), m[1], effUnit, fxPolicy);
        trackNativeAndFx('claimedTamB', 'Claimed TAM', res);
        if (res.usdM !== null && res.usdM > 0) {
          claimedTamB = round2(Math.max(0.1, res.usdM / 1000));
          extractedFields.push({ key: 'claimedTamB', label: 'Claimed TAM', value: `$${claimedTamB}B` });
        }
        if (res.nativeAmount) break;
      }
    }
  }

  // 10. ACV / Retail Price ($), CAC ($), LTV ($), LTV:CAC ratio, Target Buyers (#)
  let acvUsd: number | undefined;
  const acvPatterns = [
    /([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(k|thousand|l|lakh)?\s*(?:annual\s+)?(?:acv|arpu|ticket|asp)\b/i,
    /\b(?:acv|arpu|retailing\s+at|priced\s+at)\b[^0-9$₹€£\n]{0,14}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(k|thousand|l|lakh)?/i,
  ];
  for (const re of acvPatterns) {
    const m = text.match(re);
    if (m?.[2]) {
      const res = convertTokenToUsdUnit(m[2], m[1], m[3], fxPolicy);
      trackNativeAndFx('acvUsd', 'ACV / Price', res);
      if (res.usdUnit !== null && res.usdUnit > 0) {
        acvUsd = res.usdUnit;
        extractedFields.push({ key: 'acvUsd', label: 'ACV / Price', value: `$${res.usdUnit.toLocaleString('en-US')}` });
      }
      if (res.nativeAmount) break;
    }
  }

  let cacUsd: number | undefined;
  const cacMatch =
    text.match(/\bcac\b[^0-9$₹€£\n]{0,12}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(k)?/i) ||
    text.match(/([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(k)?\s*cac\b/i);
  if (cacMatch?.[2]) {
    const res = convertTokenToUsdUnit(cacMatch[2], cacMatch[1], cacMatch[3], fxPolicy);
    trackNativeAndFx('cacUsd', 'CAC', res);
    if (res.usdUnit !== null && res.usdUnit > 0) cacUsd = res.usdUnit;
  }

  let ltvUsd: number | undefined;
  const ltvMatch =
    text.match(/\bltv\b[^0-9$₹€£\n]{0,12}([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(k)?/i) ||
    text.match(/([$₹€£]|rs\.?\s*)([\d,]+(?:\.\d+)?)\s*(k)?\s*ltv\b/i);
  if (ltvMatch?.[2]) {
    const res = convertTokenToUsdUnit(ltvMatch[2], ltvMatch[1], ltvMatch[3], fxPolicy);
    trackNativeAndFx('ltvUsd', 'LTV', res);
    if (res.usdUnit !== null && res.usdUnit > 0) ltvUsd = res.usdUnit;
  }

  const ltvCacMatch =
    text.match(/(\d+(?:\.\d+)?)\s*x\s*ltv\s*[:/]\s*cac/i) ||
    text.match(/ltv\s*[:/]\s*cac\b[^0-9\n]{0,12}(\d+(?:\.\d+)?)\s*x/i);
  if (ltvCacMatch?.[1]) {
    const ratio = parseFloat(ltvCacMatch[1]);
    if (Number.isFinite(ratio) && ratio > 0) {
      if (cacUsd && !ltvUsd) ltvUsd = Math.round(cacUsd * ratio);
      else if (ltvUsd && !cacUsd) cacUsd = Math.max(1, Math.round(ltvUsd / ratio));
      else if (!cacUsd && !ltvUsd) {
        cacUsd = retentionModel === 'consumable-repeat' ? 15 : retentionModel === 'one-off-hardware' ? 150 : 6000;
        ltvUsd = Math.round(cacUsd * ratio);
      }
      extractedFields.push({ key: 'ltvCac', label: 'LTV:CAC', value: `${ratio}x` });
    }
  }

  let targetBuyersCount: number | undefined;
  const buyersMatch = text.match(
    /(\d[\d,]*(?:\.\d+)?)\s*(m|million|k|thousand)?\s+(?:target\s+)?(?:buyers?|enterprises?|hospitals?|clinics?|companies|smb[s]?|stores?|kiranas?|households?|kitchens?|customers?\s+addressable)/i
  );
  if (buyersMatch?.[1]) {
    const raw = parseFloat(buyersMatch[1].replace(/,/g, ''));
    const u = (buyersMatch[2] || '').toLowerCase();
    if (Number.isFinite(raw) && raw > 0) {
      targetBuyersCount = Math.round(
        u === 'm' || u === 'million' ? raw * 1_000_000 : u === 'k' || u === 'thousand' ? raw * 1000 : raw
      );
    }
  }

  // Smart coherent fallbacks based on fund mandate & retention archetype
  const resolvedAskM = askAmountM ?? params.baseDeal?.askAmountM ?? fund?.targetCheckM ?? 2.0;
  const resolvedPreMoneyM =
    preMoneyValuationM ??
    params.baseDeal?.preMoneyValuationM ??
    round1(
      Math.max(
        resolvedAskM * 3.5,
        resolvedAskM / Math.max(0.06, (fund?.targetOwnershipPct ?? 12.5) / 100) - resolvedAskM
      )
    );

  const resolvedArrM = arrM ?? params.baseDeal?.arrM ?? (stage === 'Series A' ? 3.2 : stage === 'Pre-Seed' ? 0.35 : 1.25);

  const defaultGm =
    gmvM && gmvM / Math.max(0.05, resolvedArrM) >= 5
      ? 18
      : retentionModel === 'saas-recurring'
        ? 79
        : retentionModel === 'consumable-repeat'
          ? 62
          : retentionModel === 'one-off-hardware'
            ? 38
            : 44;
  const resolvedGm = grossMarginPct ?? params.baseDeal?.grossMarginPct ?? defaultGm;

  const defaultNetCm =
    netContributionMarginPct ??
    (grossMarginPct !== undefined
      ? round1(resolvedGm >= 70 ? resolvedGm - 14 : resolvedGm >= 45 ? resolvedGm - 24 : resolvedGm - 20)
      : params.baseDeal?.netContributionMarginPct ??
        (resolvedGm >= 70 ? resolvedGm - 14 : resolvedGm >= 45 ? resolvedGm - 24 : -4));

  const resolvedAcv =
    acvUsd ??
    params.baseDeal?.acvUsd ??
    (retentionModel === 'saas-recurring'
      ? 36000
      : retentionModel === 'consumable-repeat'
        ? 45
        : retentionModel === 'one-off-hardware'
          ? 420
          : 950);

  const resolvedCac =
    cacUsd ??
    params.baseDeal?.cacUsd ??
    (retentionModel === 'saas-recurring'
      ? 7500
      : retentionModel === 'consumable-repeat'
        ? 14
        : retentionModel === 'one-off-hardware'
          ? 180
          : 400);

  const resolvedLtv =
    ltvUsd ??
    params.baseDeal?.ltvUsd ??
    (retentionModel === 'saas-recurring'
      ? 48000
      : retentionModel === 'consumable-repeat'
        ? 64
        : retentionModel === 'one-off-hardware'
          ? 240
          : 550);

  const resolvedBurnK = monthlyBurnK ?? params.baseDeal?.monthlyBurnK ?? Math.round(resolvedAskM * 55);
  const resolvedCashM = cashOnHandM ?? params.baseDeal?.cashOnHandM ?? round1(Math.max(0.8, (resolvedBurnK * 15) / 1000));
  const resolvedTamB = claimedTamB ?? params.baseDeal?.claimedTamB ?? 8.5;

  const resolvedBuyers =
    targetBuyersCount ??
    params.baseDeal?.targetBuyersCount ??
    (retentionModel === 'saas-recurring'
      ? 24000
      : retentionModel === 'consumable-repeat'
        ? 12_000_000
        : retentionModel === 'one-off-hardware'
          ? 400_000
          : 120_000);

  const extractedMoat = extractMoatClause(text);
  const resolvedMoat =
    extractedMoat ??
    params.baseDeal?.claimedMoat ??
    'System-of-record workflow integrations with proprietary operational data graph and high customer switching costs.';

  if (extractedFields.length === 0 && text.length > 0) {
    extractedFields.push({ key: 'sector', label: 'Sector', value: sector });
    extractedFields.push({ key: 'stage', label: 'Stage', value: stage });
  }

  const deal: DealInput = {
    id: params.baseDeal?.id || `deal-quick-${Date.now()}`,
    companyName,
    companyUrl,
    sector,
    stage,
    geography,
    askAmountM: resolvedAskM,
    preMoneyValuationM: resolvedPreMoneyM,
    arrM: resolvedArrM,
    gmvM: gmvM ?? params.baseDeal?.gmvM,
    grossMarginPct: resolvedGm,
    netContributionMarginPct: defaultNetCm,
    cacUsd: resolvedCac,
    ltvUsd: resolvedLtv,
    monthlyBurnK: resolvedBurnK,
    cashOnHandM: resolvedCashM,
    claimedTamB: resolvedTamB,
    targetBuyersCount: resolvedBuyers,
    acvUsd: resolvedAcv,
    retentionModel,
    claimedMoat: resolvedMoat,
    pitchSummary: text || params.baseDeal?.pitchSummary || `${companyName} (${sector}) submitted via Quick Intake.`,
  };

  return {
    deal,
    extractedFields,
    nativeExtractedMetrics,
    fxReconciliationRequired,
    inferredFieldsCount: extractedFields.length,
  };
}

export const QUICK_PITCH_SAMPLES: Array<{
  id: string;
  label: string;
  companyName: string;
  companyUrl: string;
  rawPitch: string;
}> = [
  {
    id: 'qp-saas',
    label: 'High-Margin AI SaaS Pitch',
    companyName: 'LedgerPulse AI',
    companyUrl: 'https://stripe.com',
    rawPitch:
      'LedgerPulse AI is raising $2.5M Seed at $16M pre-money for autonomous treasury reconciliation across 22,000 US mid-market CFO teams ($48,000 ACV). Currently at $1.85M ARR with 83% gross margin, 68% net contribution margin, 6.4x LTV:CAC, $115k monthly burn, and $2.4M cash. Claimed TAM is $6.5B. Moat: proprietary ERP state graph with bi-directional banking integrations creating 16-month switching costs.',
  },
  {
    id: 'qp-trap',
    label: 'GMV Aggregator Pitch (Trap Test)',
    companyName: 'MandiBridge Wholesale',
    companyUrl: 'https://razorpay.com',
    rawPitch:
      'MandiBridge Wholesale is raising $2.5M Seed at $18M pre-money in India Tier 2/3 kirana commerce. Doing $20M annualized GMV at 6% take rate ($1.2M ARR), 15% gross margin, -5% net contribution margin, $240k burn, $1.4M cash. Targeting $120B TAM across 110,000 kirana stores at $900 ACV. Moat: first-mover advantage with sleek mobile UI and disruptive synergy.',
  },
  {
    id: 'qp-india-d2c',
    label: 'India Consumable Brand Pitch',
    companyName: 'PureBrew Refills',
    companyUrl: 'https://linear.app',
    rawPitch:
      'PureBrew Refills is raising $1.5M Seed at $10M pre-money in India Metro quick-commerce. At $2.2M ARR with 65% gross margin, 25% net contribution margin, 4.9x LTV:CAC, $60k monthly burn, $1.6M cash. Priced at ₹349/pack ($42 ACV) targeting 12M urban households ($2.8B TAM). Moat: owned extraction molds and proprietary formulation driving 54% 90-day refill repeat across Blinkit & Zepto.',
  },
];
