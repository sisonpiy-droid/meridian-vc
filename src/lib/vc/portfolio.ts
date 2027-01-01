import crypto from 'node:crypto';
import { ENGINE_VERSION } from './diligence';
import { buildCartaPortfolioCsv, buildLpReportHtml } from './exporter';
import { generateLlmCompletion } from './llm';
import type {
  CompanyHealthAssessment,
  ExtractedUpdateMetrics,
  FundProfile,
  FundStage,
  LlmConfig,
  PortfolioAnalysisResult,
  PortfolioCompany,
  ReserveAllocationPlan,
  ReserveRecommendation,
  ThesisDriftFinding,
  TraceSpan,
} from './types';

export interface RunPortfolioInput {
  fundProfile: FundProfile;
  companies: PortfolioCompany[];
  winnerWeightPct?: number; // 30..95
  rawUpdateEmail?: string;
  targetCompanyId?: string;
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

type UpdateCurrencyCode = 'USD' | 'INR' | 'EUR' | 'GBP';

interface ParsedMoneyValue {
  currency: UpdateCurrencyCode;
  rawValue: number;
  unit: string;
  amountInThousands: number; // Native-currency thousands (K); zero FX conversion
  amountInMillions: number; // Native-currency millions (M); zero FX conversion
  inCrores?: number; // Populated for INR (1 Cr = 10,000,000 INR)
  inLakhs?: number; // Populated for INR (1 Lakh = 100,000 INR)
  formatted: string;
}

const CURRENCY_TOKEN_SRC = '(₹|INR\\b|Rs\\.?|\\$|USD\\b|€|EUR\\b|£|GBP\\b)';
const NUMBER_TOKEN_SRC = '(\\d{1,3}(?:,\\d{2,3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?)';
const UNIT_TOKEN_SRC = '(crores?|cr\\.?|lakhs?|lacs?|millions?|mn|mm|thousands?|[kml])(?![a-z])';
const MONEY_EXPR_SRC = `${CURRENCY_TOKEN_SRC}\\s*${NUMBER_TOKEN_SRC}(?:\\s*${UNIT_TOKEN_SRC})?`;

function normalizeUpdateCurrency(token: string): UpdateCurrencyCode {
  const t = token.trim().toUpperCase();
  if (t === '₹' || t === 'INR' || t.startsWith('RS')) return 'INR';
  if (t === '€' || t === 'EUR') return 'EUR';
  if (t === '£' || t === 'GBP') return 'GBP';
  return 'USD';
}

function currencyPrefix(cur: UpdateCurrencyCode): string {
  if (cur === 'INR') return '₹';
  if (cur === 'EUR') return '€';
  if (cur === 'GBP') return '£';
  return '$';
}

function parseMultiCurrencyAmount(
  currencyToken: string,
  numStr: string,
  unitStr?: string
): ParsedMoneyValue | null {
  const num = parseFloat(numStr.replace(/,/g, ''));
  if (!Number.isFinite(num) || Number.isNaN(num)) return null;

  const currency = normalizeUpdateCurrency(currencyToken);
  const rawUnit = (unitStr || '').trim();
  const u = rawUnit.toLowerCase().replace(/\.$/, '');

  let amountInThousands: number;
  let normalizedUnitLabel = rawUnit || 'raw';

  if (u === 'cr' || u === 'crore' || u === 'crores') {
    // 1 Crore = 10,000,000 INR = 10,000 K = 10 M
    amountInThousands = num * 10_000;
    normalizedUnitLabel = 'Cr';
  } else if (u === 'l' || u === 'lac' || u === 'lacs' || u === 'lakh' || u === 'lakhs') {
    // 1 Lakh = 100,000 INR = 100 K = 0.1 M
    amountInThousands = num * 100;
    normalizedUnitLabel = 'Lakhs';
  } else if (u === 'm' || u === 'mn' || u === 'mm' || u === 'million' || u === 'millions') {
    amountInThousands = num * 1_000;
    normalizedUnitLabel = 'M';
  } else if (u === 'k' || u === 'thousand' || u === 'thousands') {
    amountInThousands = num;
    normalizedUnitLabel = 'K';
  } else {
    // Raw currency amount (e.g. $45,000 -> 45K; $920,000 -> 920K = 0.92M; ₹18,00,000 -> 1800K)
    amountInThousands = num >= 1000 ? num / 1000 : num;
    normalizedUnitLabel = num >= 1000 ? 'raw' : 'K';
  }

  const amountInMillions = amountInThousands / 1000;
  const sym = currencyPrefix(currency);
  const formatted =
    normalizedUnitLabel === 'raw'
      ? `${sym}${num.toLocaleString('en-US')}`
      : `${sym}${num}${normalizedUnitLabel === 'Cr' || normalizedUnitLabel === 'Lakhs' ? ` ${normalizedUnitLabel}` : normalizedUnitLabel}`;

  const result: ParsedMoneyValue = {
    currency,
    rawValue: num,
    unit: normalizedUnitLabel,
    amountInThousands,
    amountInMillions,
    formatted,
  };

  if (currency === 'INR') {
    result.inCrores = round2(amountInThousands / 10_000);
    result.inLakhs = round2(amountInThousands / 100);
  }

  return result;
}

function matchFirstMoney(
  text: string,
  patterns: RegExp[],
  minExclusive = false
): ParsedMoneyValue | null {
  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1] && m?.[2]) {
      const parsed = parseMultiCurrencyAmount(m[1], m[2], m[3]);
      if (
        parsed &&
        (minExclusive ? parsed.amountInThousands > 0 : parsed.amountInThousands >= 0)
      ) {
        return parsed;
      }
    }
  }
  return null;
}

function detectUpdateCurrencyFromText(
  text: string,
  matchedValues: Array<ParsedMoneyValue | null>
): UpdateCurrencyCode {
  for (const mv of matchedValues) {
    if (mv) return mv.currency;
  }
  if (/₹|\bINR\b|\bRs\.?\b|\bcrores?\b|\bCr\b|\blakhs?\b|\blacs?\b/i.test(text)) return 'INR';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  return 'USD';
}

/**
 * Global + Indian Multi-Currency NLP parser for unstructured monthly founder investor update emails.
 * Supports USD ($120K, $1.4M, $45,000), INR (₹1.8 Cr, ₹24 Lakhs, ₹85L, INR 12.5 Cr, Rs. 18L),
 * EUR (€250K, €2.1M) and GBP (£180K, £1.9M) without any hardcoded FX conversion.
 * Extracts MRR/Monthly Revenue, MoM Growth, Net Burn, Cash on Hand, NRR, Gross Margin,
 * subtle hidden risk cues, and missing liquidity disclosures.
 */
export function parseFounderUpdateEmail(
  rawText: string,
  fallbackCompanyName = 'Portfolio Company'
): ExtractedUpdateMetrics {
  const text = (rawText || '').trim();
  const lower = text.toLowerCase();

  // Attempt company name extraction from Subject line if fallback not specific
  let companyName = fallbackCompanyName;
  const subjMatch = text.match(/subject:\s*([A-Za-z0-9 &.-]{2,40}?)(?:\s*[—\-:|]|\s+(?:november|december|january|february|march|april|may|june|july|august|september|october|q[1-4]|monthly|investor|update))/i);
  if (subjMatch?.[1] && fallbackCompanyName === 'Portfolio Company') {
    companyName = subjMatch[1].trim();
  }

  // A figure belongs to its own sentence: "revenue was 1.8 Cr. Net burn was 24 lakh" is two facts.
  const sentences = text.replace(/\.\s+(?=[A-Z])/g, ';\n');

  // 1. MRR / Monthly Revenue (in native currency K)
  const mrrPatterns = [
    new RegExp(`${MONEY_EXPR_SRC}\\s*(?:in\\s+|of\\s+)?mrr\\b`, 'i'),
    new RegExp(`\\bmrr\\b(?:(?!\\.\\s)[^,\\n;]){0,34}?${MONEY_EXPR_SRC}`, 'i'),
    new RegExp(
      `${MONEY_EXPR_SRC}\\s*(?:in\\s+|of\\s+)?(?:monthly\\s+(?:net\\s+)?revenue|monthly\\s+sales)\\b`,
      'i'
    ),
    new RegExp(
      `\\b(?:monthly\\s+(?:net\\s+)?revenue|net\\s+monthly\\s+revenue|revenue\\s+for\\s+the\\s+month|monthly\\s+sales)\\b(?:(?!\\.\\s)[^,\\n;]){0,34}?${MONEY_EXPR_SRC}`,
      'i'
    ),
    new RegExp(
      `(?<!annual\\s)(?<!fy\\d\\d\\s)\\brevenue\\b(?!\\s*(?:arr|annual|run[-\\s]?rate|fy\\d\\d))(?:(?!\\.\\s)[^,\\n;]){0,28}?${MONEY_EXPR_SRC}`,
      'i'
    ),
  ];
  const mrrMatch = matchFirstMoney(sentences, mrrPatterns, true);
  const parsedMrrK = mrrMatch ? round1(mrrMatch.amountInThousands) : undefined;

  // 2. MoM Growth (%)
  let parsedMomGrowthPct: number | undefined;
  const momPatterns = [
    /([+-]?\d+(?:\.\d+)?)\s*%\s*mom\b/i,
    /mom\s*(?:growth|up|down)?[^0-9+-]{0,16}([+-]?\d+(?:\.\d+)?)\s*%/i,
    /([+-]?\d+(?:\.\d+)?)\s*%\s*(?:m-?o-?m|m\/m|month[\s-]+(?:on|over)[\s-]+month|(?:a|per|this|over last)\s+month)\b/i,
  ];
  for (const re of momPatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const val = parseFloat(m[1]);
      if (!Number.isNaN(val)) {
        const falling = /\b(?:down|fell|fallen|declin\w+|dropp?\w*|shr[aiu]nk|decreas\w+)\b[^.;\n]{0,20}$/i.test(text.slice(0, m.index! + m[0].search(/[+-]?\d/)));
        parsedMomGrowthPct = round1(falling ? -Math.abs(val) : val);
        break;
      }
    }
  }

  // 3. Monthly Net Burn (in native currency K) — BEFORE-keyword checked first so "$38,500 monthly burn, and $1.4M cash" binds cleanly
  const burnPatterns = [
    new RegExp(
      `${MONEY_EXPR_SRC}\\s*(?:in\\s+|of\\s+)?(?:monthly\\s+)?(?:net\\s+)?(?:cash\\s+)?burn\\b`,
      'i'
    ),
    new RegExp(
      `(?:monthly\\s+)?(?:net\\s+)?(?:cash\\s+)?burn(?:ing|ed|\\s+rate)?\\b(?:(?!\\.\\s)[^,\\n;]){0,34}?${MONEY_EXPR_SRC}`,
      'i'
    ),
  ];
  const burnMatch = matchFirstMoney(sentences, burnPatterns, false);
  const parsedBurnK = burnMatch ? round1(burnMatch.amountInThousands) : undefined;

  // 4. Cash on Hand (in native currency M)
  const cashPatterns = [
    new RegExp(`${MONEY_EXPR_SRC}\\s*(?:left\\s+)?(?:in|at)\\s+(?:the\\s+|our\\s+)?bank\\b`, 'i'),
    new RegExp(`\\bbank\\s+balance\\b(?:(?!\\.\\s)[^,\\n;]){0,20}?${MONEY_EXPR_SRC}`, 'i'),
    new RegExp(
      `${MONEY_EXPR_SRC}\\s*(?:in\\s+|of\\s+)?cash\\b(?!\\s*(?:burn|outflow|flow|out\\b))(?:\\s+(?:on\\s+hand|in\\s+the\\s+bank|left|remaining|balance|reserves?))?`,
      'i'
    ),
    new RegExp(
      `\\bcash\\b(?!\\s*(?:burn|outflow|flow|out\\b))(?:\\s+(?:on\\s+hand|in\\s+the\\s+bank|balance|reserves?|down\\s+to|left|is|at|of))?(?:(?!\\.\\s)[^,\\n;]){0,28}?${MONEY_EXPR_SRC}`,
      'i'
    ),
  ];
  const cashMatch = matchFirstMoney(sentences, cashPatterns, false);
  const parsedCashM = cashMatch ? round2(cashMatch.amountInMillions) : undefined;

  const detectedCurrency = detectUpdateCurrencyFromText(text, [mrrMatch, burnMatch, cashMatch]);
  const toNativeMetric = (mv: ParsedMoneyValue | null) =>
    mv
      ? {
          rawValue: mv.rawValue,
          unit: mv.unit,
          formatted: mv.formatted,
          ...(mv.inCrores !== undefined ? { inCrores: mv.inCrores } : {}),
          ...(mv.inLakhs !== undefined ? { inLakhs: mv.inLakhs } : {}),
        }
      : undefined;

  // 5. NRR (%)
  let parsedNrrPct: number | undefined;
  const nrrPatterns = [
    /\b(?:nrr|ndr|net\s+(?:revenue|dollar)\s+retention)\b[^0-9\n]{0,20}(\d+(?:\.\d+)?)\s*%/i,
  ];
  for (const re of nrrPatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const val = parseFloat(m[1]);
      if (!Number.isNaN(val) && val > 0 && val <= 300) {
        parsedNrrPct = round1(val);
        break;
      }
    }
  }

  // 6. Gross Margin (%)
  let parsedGrossMarginPct: number | undefined;
  const gmPatterns = [
    /\b(?:gross\s+margins?|gm)\b[^0-9\n]{0,24}(\d+(?:\.\d+)?)\s*%/i,
  ];
  for (const re of gmPatterns) {
    const m = text.match(re);
    if (m?.[1]) {
      const val = parseFloat(m[1]);
      if (!Number.isNaN(val) && val >= 0 && val <= 100) {
        parsedGrossMarginPct = round1(val);
        break;
      }
    }
  }

  // 7. Subtle hidden risk cues
  const hiddenRiskCues: string[] = [];
  const cueMatchers: Array<{ re: RegExp; msg: string }> = [
    { re: /\b(bridge|insider\s+bridge|extending\s+bridge|bridge\s+round|bridge\s+financing)\b/i, msg: 'Bridge / insider extension financing signal detected' },
    { re: /\b(pivoting\s+icp|pivot(?:ing|ed)?|repositioning\s+icp)\b/i, msg: 'ICP pivot / go-to-market repositioning detected' },
    { re: /\b(delayed\s+receivables|overdue|collections?\s+delay|working\s+capital\s+crunch)\b/i, msg: 'Delayed receivables / working capital stress detected' },
    { re: /\b(layoff|layoffs|rif\b|headcount\s+reduction|restructuring|furlough)\b/i, msg: 'Workforce reduction / restructuring cue detected' },
    { re: /\b(down\s+round|flat\s+round|recap|pay[\s-]to[\s-]play)\b/i, msg: 'Down-round / valuation compression cue detected' },
    { re: /\b(churned|logo\s+churn|lost\s+\w+\s+(?:customers?|accounts?|logos?)|downgraded?)\b/i, msg: 'Customer logo churn / contraction detected' },
    { re: /\b(manual\s+ops|ops\s+analysts|subsidized|discounting|margin\s+(?:compressed|slipped))\b/i, msg: 'Manual-ops / subsidy gross-margin compression cue detected' },
    { re: /\b(co-?founder\s+(?:left|leaving|stepped)|cfo\s+(?:left|departed)|vp\s+sales\s+(?:left|departed))\b/i, msg: 'Executive or co-founder departure signal detected' },
  ];
  for (const cm of cueMatchers) {
    if (cm.re.test(text)) {
      hiddenRiskCues.push(cm.msg);
    }
  }

  // 8. Missing Disclosures Detection (critical VC diligence catch!)
  const missingDisclosures: string[] = [];
  if (parsedBurnK === undefined) {
    missingDisclosures.push('Monthly net burn omitted from founder update');
  }
  if (parsedCashM === undefined) {
    const runway = text.match(/(\d+(?:\.\d+)?)\s*months?(?:'|’)?\s*(?:of\s+)?(?:runway|cash)|runway\b[^0-9\n.]{0,20}(\d+(?:\.\d+)?)\s*months?/i);
    missingDisclosures.push(runway ? `Cash in the bank not given. They say it lasts ${runway[1] ?? runway[2]} months` : 'Cash on hand / runway liquidity omitted from founder update');
  }
  if (
    parsedBurnK === undefined &&
    parsedCashM === undefined &&
    /\b(award|waitlist|exciting|marquee|redesigned|press|signups|gmv|momentum)\b/.test(lower)
  ) {
    missingDisclosures.push(
      'Selective vanity-metric disclosure trap: celebrates top-line momentum/awards while omitting Burn and Cash on hand'
    );
  }
  if (parsedGrossMarginPct === undefined && parsedNrrPct === undefined && text.length > 40) {
    missingDisclosures.push('Unit-economics quality metrics (Gross Margin & NRR) omitted');
  }

  return {
    companyName,
    detectedCurrency,
    nativeUnitSummary: {
      currency: detectedCurrency,
      mrr: toNativeMetric(mrrMatch),
      burn: toNativeMetric(burnMatch),
      cash: toNativeMetric(cashMatch),
    },
    parsedMrrK,
    parsedMomGrowthPct,
    parsedBurnK,
    parsedCashM,
    parsedNrrPct,
    parsedGrossMarginPct,
    hiddenRiskCues,
    missingDisclosures,
    rawSnippet: text.slice(0, 260),
  };
}

/**
 * The parser reports rupees in thousands and millions. A rupee fund keeps amounts in crores (and monthly
 * amounts in thousandths of a crore), which are ten times larger units. Money in another currency than the
 * fund's is dropped, because no exchange rate is assumed.
 */
export function toFundUnits(extracted: ExtractedUpdateMetrics, fundCurrency: string): ExtractedUpdateMetrics {
  const cur = extracted.detectedCurrency;
  if (cur && cur !== fundCurrency) return { ...extracted, parsedMrrK: undefined, parsedBurnK: undefined, parsedCashM: undefined };
  if (fundCurrency !== 'INR') return extracted;
  const tenth = (n: number | undefined) => (n === undefined ? undefined : Math.round(n * 10) / 100);
  return { ...extracted, parsedMrrK: tenth(extracted.parsedMrrK), parsedBurnK: tenth(extracted.parsedBurnK), parsedCashM: tenth(extracted.parsedCashM) };
}

/**
 * Applies parsed metrics from an ingested founder email update onto a PortfolioCompany record.
 */
export function applyExtractedUpdateToCompany(
  company: PortfolioCompany,
  extracted: ExtractedUpdateMetrics,
  rawEmail: string
): PortfolioCompany {
  const nextGrossMargin = extracted.parsedGrossMarginPct ?? company.grossMarginPct;
  const marginDelta = nextGrossMargin - company.grossMarginPct;
  const nextNetContrib =
    extracted.parsedGrossMarginPct !== undefined
      ? round1(company.netContributionMarginPct + marginDelta)
      : company.netContributionMarginPct;

  return {
    ...company,
    mrrK: extracted.parsedMrrK ?? company.mrrK,
    momGrowthPct: extracted.parsedMomGrowthPct ?? company.momGrowthPct,
    monthlyBurnK: extracted.parsedBurnK ?? company.monthlyBurnK,
    cashOnHandM: extracted.parsedCashM ?? company.cashOnHandM,
    nrrPct: extracted.parsedNrrPct ?? company.nrrPct,
    grossMarginPct: nextGrossMargin,
    netContributionMarginPct: nextNetContrib,
    latestUpdateText: rawEmail.trim(),
    lastUpdatedAt: new Date().toISOString(),
  };
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

/**
 * Parses Carta / spreadsheet CSV into typed PortfolioCompany[] records.
 */
export function parsePortfolioCsv(csvText: string): PortfolioCompany[] {
  const lines = (csvText || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const colIdx = (aliases: string[]): number =>
    headers.findIndex((h) => aliases.some((a) => h === a || h.includes(a)));

  const idxName = colIdx(['companyname', 'company', 'name']);
  const idxSector = colIdx(['sector', 'category', 'vertical']);
  const idxStage = colIdx(['stage']);
  const idxInvested = colIdx(['investedm', 'invested', 'check']);
  const idxVal = colIdx(['currentvaluationm', 'valuation']);
  const idxOwn = colIdx(['ownershippct', 'ownership']);
  const idxMrr = colIdx(['mrrk', 'mrr']);
  const idxMom = colIdx(['momgrowthpct', 'momgrowth', 'mom']);
  const idxGm = colIdx(['grossmarginpct', 'grossmargin', 'gm']);
  const idxNet = colIdx(['netcontributionmarginpct', 'netcontribution', 'netmargin']);
  const idxBurn = colIdx(['monthlyburnk', 'burn']);
  const idxCash = colIdx(['cashonhandm', 'cash']);
  const idxNrr = colIdx(['nrrpct', 'nrr']);
  const idxHeadcount = colIdx(['headcount', 'employees']);

  const numAt = (row: string[], idx: number, fallback: number): number => {
    if (idx < 0 || !row[idx]) return fallback;
    const cleaned = row[idx].replace(/[$,%]/g, '').trim();
    const n = parseFloat(cleaned);
    return Number.isNaN(n) ? fallback : n;
  };

  const validStage = (raw?: string): FundStage => {
    const s = (raw || '').toLowerCase();
    if (s.includes('pre')) return 'Pre-Seed';
    if (s.includes('series a') || s === 'a') return 'Series A';
    if (s.includes('growth') || s.includes('series b')) return 'Growth';
    return 'Seed';
  };

  const parsed: PortfolioCompany[] = [];
  for (let i = 1; i < lines.length; i++) {
    const row = splitCsvLine(lines[i]);
    const name = idxName >= 0 ? row[idxName] : row[0];
    if (!name) continue;

    const investedM = numAt(row, idxInvested, 1.5);
    const currentValuationM = numAt(row, idxVal, 15);
    const ownershipPct = numAt(row, idxOwn, 10);
    const mrrK = numAt(row, idxMrr, 100);
    const momGrowthPct = numAt(row, idxMom, 7);
    const grossMarginPct = numAt(row, idxGm, 72);
    const netContributionMarginPct = numAt(row, idxNet, Math.max(10, grossMarginPct - 18));
    const monthlyBurnK = numAt(row, idxBurn, 130);
    const cashOnHandM = numAt(row, idxCash, 2.0);
    const nrrPct = numAt(row, idxNrr, 112);
    const headcount = Math.max(1, Math.round(numAt(row, idxHeadcount, 15)));
    const stage = validStage(idxStage >= 0 ? row[idxStage] : 'Seed');

    parsed.push({
      id: `csv-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${i}`,
      companyName: name,
      sector: (idxSector >= 0 && row[idxSector]) || 'Vertical AI SaaS',
      stage,
      investedM,
      currentValuationM,
      ownershipPct,
      mrrK,
      momGrowthPct,
      grossMarginPct,
      netContributionMarginPct,
      monthlyBurnK,
      cashOnHandM,
      nrrPct,
      headcount,
      latestUpdateText: `CSV import: MRR $${mrrK}k (+${momGrowthPct}% MoM), Gross Margin ${grossMarginPct}%, NRR ${nrrPct}%, monthly burn $${monthlyBurnK}k, cash $${cashOnHandM}M.`,
      lastUpdatedAt: new Date().toISOString(),
      source: 'csv-imported',
      underwriting: {
        committedAt: new Date().toISOString(),
        checkSizeM: investedM,
        entryOwnershipPct: ownershipPct,
        entryValuationM: currentValuationM,
        targetGrossMarginPct: Math.max(70, grossMarginPct),
        targetNetContributionPct: Math.max(45, netContributionMarginPct),
        targetBurnMultiple: 1.6,
        targetArrGrowthMoMPct: 8.0,
        targetExitValuationM: Math.max(250, currentValuationM * 12),
        keyThesisDrivers: ['Imported CSV underwriting baseline'],
        watchedRisks: ['Burn multiple & margin durability'],
      },
    });
  }

  return parsed;
}

function estimateCashOutDate(runwayMonths: number): string {
  if (runwayMonths >= 60) return 'Cash-Flow Positive (60+ mo)';
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() + Math.floor(runwayMonths), 1);
  const year = target.getFullYear();
  const month = String(target.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

function isDefaultAlive(c: PortfolioCompany, runwayMonths: number): boolean {
  if (c.monthlyBurnK <= 0) return true;
  if (c.momGrowthPct <= 0) return false;

  // Paul Graham Default-Alive simulation: constant OpEx vs compounding gross profit over remaining runway
  const monthlyGpStart = c.mrrK * (Math.max(0, c.grossMarginPct) / 100);
  const monthlyOpex = c.monthlyBurnK + monthlyGpStart;
  let cashK = c.cashOnHandM * 1000;
  let mrrK = c.mrrK;
  const maxMonths = Math.min(36, Math.ceil(runwayMonths) + 2);

  for (let m = 1; m <= maxMonths; m++) {
    mrrK *= 1 + c.momGrowthPct / 100;
    const netCashFlow = mrrK * (Math.max(0, c.grossMarginPct) / 100) - monthlyOpex;
    if (netCashFlow >= 0 && cashK > 0) return true;
    cashK += netCashFlow;
    if (cashK <= 0) return false;
  }
  return false;
}

function assessCompanyHealth(c: PortfolioCompany): {
  assessment: CompanyHealthAssessment;
  existingProjectedProceedsM: number;
  followOnMoic: number;
} {
  const arrM = round2((c.mrrK * 12) / 1000);
  const annualizedGrowthPct = round1((Math.pow(1 + c.momGrowthPct / 100, 12) - 1) * 100);
  const runwayMonths =
    c.monthlyBurnK <= 0 ? 99 : round1(clamp((c.cashOnHandM * 1000) / c.monthlyBurnK, 0, 99));
  const cashOutDate = estimateCashOutDate(runwayMonths);

  // Canonical David Sacks Burn Multiple: Monthly Net Burn / Monthly Net New ARR
  const netNewArrMonthlyK = c.mrrK * (c.momGrowthPct / 100) * 12;
  let burnMultiple: number;
  let bessemerEfficiency: number;
  if (c.monthlyBurnK <= 0) {
    burnMultiple = 0;
    bessemerEfficiency = 5.0;
  } else if (netNewArrMonthlyK <= 0) {
    burnMultiple = 12.0;
    bessemerEfficiency = 0;
  } else {
    burnMultiple = round2(clamp(c.monthlyBurnK / netNewArrMonthlyK, 0.05, 12.0));
    bessemerEfficiency = round2(clamp(netNewArrMonthlyK / c.monthlyBurnK, 0, 5.0));
  }

  const defaultAlive = isDefaultAlive(c, runwayMonths);

  // Parse company's latest update for hidden risk cues & missing disclosures
  const parsedNote = parseFounderUpdateEmail(c.latestUpdateText, c.companyName);

  // --- Closed-Loop Thesis Drift Diff against Underwriting Baseline ---
  const u = c.underwriting;
  const driftFindings: ThesisDriftFinding[] = [];

  // 1. Gross Margin Drift
  const gmDelta = round1(c.grossMarginPct - u.targetGrossMarginPct);
  const gmSev: ThesisDriftFinding['severity'] =
    gmDelta <= -15 ? 'critical' : gmDelta <= -7 ? 'drift' : gmDelta <= -3 ? 'watch' : 'aligned';
  driftFindings.push({
    metric: 'Gross Margin',
    underwritten: `${u.targetGrossMarginPct}%`,
    actual: `${c.grossMarginPct}%`,
    deltaLabel: `${gmDelta >= 0 ? '+' : ''}${gmDelta} pts`,
    severity: gmSev,
    explanation:
      gmSev === 'aligned'
        ? 'Gross margin tracking or outperforming entry underwriting.'
        : `Gross margin compressed ${Math.abs(gmDelta)} pts below entry thesis (${u.targetGrossMarginPct}%), indicating COGS/manual-ops drag.`,
  });

  // 2. Net Contribution Margin Drift
  const ncDelta = round1(c.netContributionMarginPct - u.targetNetContributionPct);
  const ncSev: ThesisDriftFinding['severity'] =
    ncDelta <= -20 || c.netContributionMarginPct < 0
      ? 'critical'
      : ncDelta <= -10
        ? 'drift'
        : ncDelta <= -4
          ? 'watch'
          : 'aligned';
  driftFindings.push({
    metric: 'Net Contribution Margin',
    underwritten: `${u.targetNetContributionPct}%`,
    actual: `${c.netContributionMarginPct}%`,
    deltaLabel: `${ncDelta >= 0 ? '+' : ''}${ncDelta} pts`,
    severity: ncSev,
    explanation:
      ncSev === 'aligned'
        ? 'Contribution margin preserving unit-level payback assumptions.'
        : `Net contribution sits ${Math.abs(ncDelta)} pts under plan (${c.netContributionMarginPct}% vs ${u.targetNetContributionPct}%).`,
  });

  // 3. Burn Multiple Drift
  const bmDelta = round2(burnMultiple - u.targetBurnMultiple);
  const bmSev: ThesisDriftFinding['severity'] =
    burnMultiple >= Math.max(4.5, u.targetBurnMultiple * 2.5)
      ? 'critical'
      : burnMultiple >= u.targetBurnMultiple * 1.5
        ? 'drift'
        : burnMultiple > u.targetBurnMultiple * 1.08
          ? 'watch'
          : 'aligned';
  driftFindings.push({
    metric: 'Burn Multiple',
    underwritten: `${u.targetBurnMultiple.toFixed(1)}x`,
    actual: `${burnMultiple.toFixed(2)}x`,
    deltaLabel: `${bmDelta >= 0 ? '+' : ''}${bmDelta.toFixed(2)}x`,
    severity: bmSev,
    explanation:
      bmSev === 'aligned'
        ? 'Capital efficiency outperforming underwritten burn budget.'
        : `Uses ${burnMultiple.toFixed(2)} of cash for every 1 of new yearly revenue. The plan was ${u.targetBurnMultiple.toFixed(1)}.`,
  });

  // 4. MoM Growth Pace Drift
  const momDelta = round1(c.momGrowthPct - u.targetArrGrowthMoMPct);
  const momSev: ThesisDriftFinding['severity'] =
    c.momGrowthPct <= 0 || momDelta <= -5
      ? 'critical'
      : momDelta <= -2.5
        ? 'drift'
        : momDelta <= -1.0
          ? 'watch'
          : 'aligned';
  driftFindings.push({
    metric: 'MoM ARR Growth',
    underwritten: `${u.targetArrGrowthMoMPct}%/mo`,
    actual: `${c.momGrowthPct}%/mo`,
    deltaLabel: `${momDelta >= 0 ? '+' : ''}${momDelta} pts`,
    severity: momSev,
    explanation:
      momSev === 'aligned'
        ? 'Compounding revenue velocity ahead of underwriting pace.'
        : `Growth decelerated ${Math.abs(momDelta)} pts below ${u.targetArrGrowthMoMPct}% MoM target.`,
  });

  const severityPoints: Record<ThesisDriftFinding['severity'], number> = {
    aligned: 0,
    watch: 7,
    drift: 17,
    critical: 24,
  };
  const rawDrift =
    driftFindings.reduce((acc, f) => acc + severityPoints[f.severity], 0) +
    parsedNote.hiddenRiskCues.length * 4;
  const thesisDriftScore = Math.round(clamp(rawDrift, 0, 100));

  // Silent Killer Alerts
  const silentKillerAlerts = [...parsedNote.hiddenRiskCues];
  if (runwayMonths < 6.5) {
    silentKillerAlerts.push(`Liquidity cliff: only ${runwayMonths} months runway (cash-out ~${cashOutDate})`);
  }
  if (c.nrrPct < 95) {
    silentKillerAlerts.push(`Net revenue contraction (NRR ${c.nrrPct}% < 95%)`);
  }
  if (c.netContributionMarginPct < 0) {
    silentKillerAlerts.push(`Negative unit contribution margin (${c.netContributionMarginPct}%) — growth accelerates cash bleed`);
  }

  const missingDisclosures = parsedNote.missingDisclosures;
  const hasLiquidityOmission = missingDisclosures.some((m) => /burn|cash/i.test(m));

  // Health Status classification
  let healthStatus: CompanyHealthAssessment['healthStatus'] = 'ON_TRACK';
  if (runwayMonths < 6.5 || thesisDriftScore >= 70 || (c.momGrowthPct < 0 && runwayMonths < 12)) {
    healthStatus = 'CRITICAL_CLIFF';
  } else if (
    runwayMonths < 12 ||
    thesisDriftScore >= 25 ||
    silentKillerAlerts.length >= 2 ||
    hasLiquidityOmission
  ) {
    healthStatus = 'WATCHLIST';
  } else if (
    defaultAlive &&
    thesisDriftScore <= 12 &&
    c.momGrowthPct >= u.targetArrGrowthMoMPct &&
    c.nrrPct >= 120
  ) {
    healthStatus = 'OUTPERFORMER';
  }

  // Reserve Recommendation
  let recommendation: ReserveRecommendation;
  if (healthStatus === 'OUTPERFORMER') {
    recommendation = 'DOUBLE_DOWN_LEAD';
  } else if (healthStatus === 'ON_TRACK') {
    recommendation = 'PRO_RATA_ONLY';
  } else if (healthStatus === 'WATCHLIST' && thesisDriftScore < 55 && c.grossMarginPct >= 55) {
    recommendation = 'MILESTONE_BRIDGE';
  } else {
    recommendation = 'DO_NOT_FOLLOW_ON';
  }

  // Projected Exit Valuation & Follow-On Return Multiple
  let projectedExitValM: number;
  let futureDilution: number;
  let followOnMoic: number;

  if (healthStatus === 'OUTPERFORMER') {
    const outperfBoost = clamp(1 + (c.momGrowthPct - u.targetArrGrowthMoMPct) * 0.04, 1.0, 1.35);
    projectedExitValM = Math.max(u.targetExitValuationM * outperfBoost, c.currentValuationM * 6.5);
    futureDilution = c.stage === 'Series A' ? 0.22 : 0.28;
    followOnMoic = round2(clamp((projectedExitValM / Math.max(10, c.currentValuationM * 1.35)) * 0.9, 4.4, 7.2));
  } else if (healthStatus === 'ON_TRACK') {
    projectedExitValM = Math.max(u.targetExitValuationM * 0.85, c.currentValuationM * 4.0);
    futureDilution = 0.3;
    followOnMoic = 2.6;
  } else if (healthStatus === 'WATCHLIST') {
    projectedExitValM = Math.max(u.targetExitValuationM * 0.55, c.currentValuationM * 2.2);
    futureDilution = 0.35;
    followOnMoic = 1.35;
  } else {
    // CRITICAL_CLIFF — distressed M&A / acqui-hire
    projectedExitValM = Math.max(arrM * 2.5, c.currentValuationM * 0.55);
    futureDilution = 0.15;
    followOnMoic = 0.35;
  }

  const existingProjectedProceedsM = round2(
    projectedExitValM * (c.ownershipPct / 100) * (1 - futureDilution)
  );
  const projectedExitMoic = round2(existingProjectedProceedsM / Math.max(0.1, c.investedM));

  // Board / Partner Intervention Agenda
  const interventionAgenda: string[] = [];
  if (healthStatus === 'OUTPERFORMER') {
    interventionAgenda.push(
      `Pre-empt Series ${c.stage === 'Seed' ? 'A' : 'B'} super pro-rata allocation to lock ownership above ${c.ownershipPct.toFixed(1)}%.`
    );
    interventionAgenda.push(
      `Introduce 2–3 Tier-1 follow-on syndicate leads and fortify enterprise sales leadership ahead of next inflection.`
    );
  } else if (healthStatus === 'CRITICAL_CLIFF') {
    interventionAgenda.push(
      `Decline unpriced insider bridge; convene emergency board session to enforce immediate 35–45% OpEx reduction.`
    );
    interventionAgenda.push(
      `Initiate parallel strategic M&A / acqui-hire soft-landing outreach before ${cashOutDate} liquidity cliff.`
    );
  } else if (healthStatus === 'WATCHLIST') {
    if (hasLiquidityOmission) {
      interventionAgenda.push(
        `Mandate full monthly financial package (P&L, net burn, cash balance, 13-week cash forecast) within 48 hours.`
      );
    }
    interventionAgenda.push(
      `Gate any bridge tranche on restoring Burn Multiple below ${u.targetBurnMultiple.toFixed(1)}x and Gross Margin above ${u.targetGrossMarginPct - 4}%.`
    );
  } else {
    interventionAgenda.push(
      `Track quarterly milestone execution toward ${u.targetArrGrowthMoMPct}% MoM pace; maintain standard pro-rata reserve.`
    );
  }

  if (parsedNote.hiddenRiskCues.length > 0) {
    interventionAgenda.push(`Audit founder risk cue directly: ${parsedNote.hiddenRiskCues[0]}.`);
  }

  // Closed-Loop Portfolio Lesson Tag (fed back into Pre-Investment IC Engine!)
  let portfolioLessonTag: string | undefined;
  if (thesisDriftScore >= 50 || healthStatus === 'CRITICAL_CLIFF') {
    if (
      c.netContributionMarginPct <= 0 ||
      /\b(gmv|subsidized|commerce|retail)\b/i.test(`${c.sector} ${c.latestUpdateText}`)
    ) {
      portfolioLessonTag = `GMV_SUBSIDY_TRAP (${c.companyName}): ${c.grossMarginPct}% GM & ${c.netContributionMarginPct}% net contrib proved GMV-heavy commerce with subsidized onboarding erodes venture margins.`;
    } else if (gmDelta <= -15) {
      portfolioLessonTag = `MARGIN_COMPRESSION_MANUAL_OPS (${c.companyName}): Gross margin drifted from ${u.targetGrossMarginPct}% to ${c.grossMarginPct}% due to manual ops/service delivery drag in ${c.sector}.`;
    } else {
      portfolioLessonTag = `HIGH_BURN_EFFICIENCY_CLIFF (${c.companyName}): Burn multiple hit ${burnMultiple}x with ${runwayMonths}m runway — enforce stricter entry burn guardrails.`;
    }
  }

  const assessment: CompanyHealthAssessment = {
    companyId: c.id,
    companyName: c.companyName,
    sector: c.sector,
    runwayMonths,
    cashOutDate,
    arrM,
    annualizedGrowthPct,
    burnMultiple,
    bessemerEfficiency,
    defaultAlive,
    healthStatus,
    thesisDriftScore,
    driftFindings,
    silentKillerAlerts,
    missingDisclosures,
    recommendation,
    recommendedFollowOnM: 0, // populated by Reserve Optimizer
    projectedExitMoic,
    interventionAgenda: interventionAgenda.slice(0, 3),
    portfolioLessonTag,
  };

  return { assessment, existingProjectedProceedsM, followOnMoic };
}

/**
 * Closed-Loop Post-Investment Portfolio, Thesis-Drift & Follow-On Reserve Engine.
 */
export async function runPortfolioAnalysis(
  input: RunPortfolioInput
): Promise<PortfolioAnalysisResult> {
  const runStart = Date.now();
  const runId = makeId('port');
  const traceId = makeId('tr');
  const createdAt = new Date().toISOString();
  const { fundProfile, llmConfig } = input;
  const winnerWeightPct = Math.round(clamp(input.winnerWeightPct ?? 75, 30, 95));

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

  // Clone companies array & ingest optional rawUpdateEmail
  let companies = input.companies.map((c) => ({ ...c }));
  let extractedUpdate: ExtractedUpdateMetrics | undefined;

  const s1Start = Date.now();
  if (input.rawUpdateEmail && input.rawUpdateEmail.trim().length > 0) {
    let targetIdx = -1;
    if (input.targetCompanyId) {
      targetIdx = companies.findIndex((c) => c.id === input.targetCompanyId);
    }
    if (targetIdx < 0) {
      const lowerMail = input.rawUpdateEmail.toLowerCase();
      targetIdx = companies.findIndex((c) =>
        lowerMail.includes(c.companyName.toLowerCase().split(' ')[0])
      );
    }
    const targetCompany = targetIdx >= 0 ? companies[targetIdx] : undefined;
    extractedUpdate = toFundUnits(
      parseFounderUpdateEmail(input.rawUpdateEmail, targetCompany?.companyName ?? 'Portfolio Company'),
      input.fundProfile.currency
    );
    if (targetIdx >= 0 && targetCompany) {
      companies[targetIdx] = applyExtractedUpdateToCompany(
        targetCompany,
        extractedUpdate,
        input.rawUpdateEmail
      );
    }
  }
  recordSpan(
    'node_1_nlp_update_ingestor',
    'UpdateParser',
    Math.max(2, Date.now() - s1Start),
    340,
    extractedUpdate && extractedUpdate.missingDisclosures.length > 0 ? 'warn' : 'ok',
    extractedUpdate
      ? `Parsed update for ${extractedUpdate.companyName} (${extractedUpdate.hiddenRiskCues.length} risk cues, ${extractedUpdate.missingDisclosures.length} missing disclosures)`
      : `Analyzed existing updates across ${companies.length} portfolio holdings`,
    { ingestedEmail: Boolean(extractedUpdate), companyCount: companies.length }
  );

  // Node 2 & 3: Health, Runway, Burn Multiple, Default-Alive & Thesis Drift Auditor
  const s2Start = Date.now();
  const evaluated = companies.map((c) => assessCompanyHealth(c));
  const assessments = evaluated.map((e) => e.assessment);

  const criticalCount = assessments.filter((a) => a.healthStatus === 'CRITICAL_CLIFF').length;
  const watchlistCount = assessments.filter((a) => a.healthStatus === 'WATCHLIST').length;
  const outperformerCount = assessments.filter((a) => a.healthStatus === 'OUTPERFORMER').length;

  recordSpan(
    'node_2_health_thesis_drift_auditor',
    'DriftAuditor',
    Math.max(3, Date.now() - s2Start),
    620,
    criticalCount > 0 ? 'warn' : 'ok',
    `${outperformerCount} Outperformers, ${watchlistCount} Watchlist, ${criticalCount} Critical Cliff holdings audited against entry underwriting`,
    { outperformerCount, watchlistCount, criticalCount }
  );

  // Closed-Loop Active Portfolio Lessons (deduplicated)
  const activePortfolioLessons = Array.from(
    new Set(
      assessments
        .map((a) => a.portfolioLessonTag)
        .filter((t): t is string => Boolean(t && t.trim().length > 0))
    )
  );

  // Node 4: Follow-On Reserve Power-Law Optimizer (monotonically responds to winnerWeightPct 30-95%)
  const s3Start = Date.now();
  const totalFundSizeM = Math.max(1, fundProfile.fundSizeM);
  const totalDeployedM = round2(fundProfile.deployedCapitalM);
  const remainingFundCapacityM = Math.max(0, totalFundSizeM - totalDeployedM);
  const totalReservePoolM = round2(
    Math.min(remainingFundCapacityM, totalFundSizeM * (fundProfile.reserveRatioPct / 100))
  );

  // Hold 10% dry powder buffer; deploy 90% of reserve pool across winners vs secondary/bridges
  const dryPowderBufferM = round2(totalReservePoolM * 0.1);
  const deployableReserveM = Math.max(0, totalReservePoolM - dryPowderBufferM);

  const winnerItems = evaluated.filter(
    (e) => e.assessment.recommendation === 'DOUBLE_DOWN_LEAD'
  );
  const secondaryItems = evaluated.filter(
    (e) =>
      e.assessment.recommendation === 'PRO_RATA_ONLY' ||
      e.assessment.recommendation === 'MILESTONE_BRIDGE'
  );

  const rawWinnerBudgetM = deployableReserveM * (winnerWeightPct / 100);
  const rawSecondaryBudgetM = deployableReserveM * ((100 - winnerWeightPct) / 100);

  let allocatedToWinnersM = 0;
  let allocatedToBridgesM = 0;

  if (winnerItems.length > 0) {
    const totalWinnerWeight = winnerItems.reduce(
      (sum, item) => sum + Math.max(1, item.followOnMoic * (1 + item.assessment.arrM * 0.15)),
      0
    );
    for (const item of winnerItems) {
      const share =
        Math.max(1, item.followOnMoic * (1 + item.assessment.arrM * 0.15)) / totalWinnerWeight;
      const alloc = round2(rawWinnerBudgetM * share);
      item.assessment.recommendedFollowOnM = alloc;
      allocatedToWinnersM += alloc;
    }
  }

  if (secondaryItems.length > 0) {
    const totalSecWeight = secondaryItems.reduce(
      (sum, item) => sum + Math.max(0.5, item.followOnMoic),
      0
    );
    for (const item of secondaryItems) {
      const share = Math.max(0.5, item.followOnMoic) / totalSecWeight;
      const alloc = round2(rawSecondaryBudgetM * share);
      item.assessment.recommendedFollowOnM = alloc;
      allocatedToBridgesM += alloc;
    }
  }

  // Note: DO_NOT_FOLLOW_ON companies explicitly receive $0.00M in optimized plan!
  allocatedToWinnersM = round2(allocatedToWinnersM);
  allocatedToBridgesM = round2(allocatedToBridgesM);
  const unallocatedDryPowderM = round2(
    Math.max(0, totalReservePoolM - allocatedToWinnersM - allocatedToBridgesM)
  );

  // Compute Baseline Equal-Weight Spray TVPI vs Optimized Power-Law TVPI
  const existingTotalProceedsM = evaluated.reduce((s, e) => s + e.existingProjectedProceedsM, 0);

  const equalPerCompanyM = companies.length > 0 ? deployableReserveM / companies.length : 0;
  const baselineReserveProceedsM = evaluated.reduce(
    (s, e) => s + equalPerCompanyM * e.followOnMoic,
    0
  );
  const baselineTotalValueM = existingTotalProceedsM + baselineReserveProceedsM + dryPowderBufferM;
  const baselineTvpi = round2(baselineTotalValueM / totalFundSizeM);

  const optimizedReserveProceedsM = evaluated.reduce(
    (s, e) => s + e.assessment.recommendedFollowOnM * e.followOnMoic,
    0
  );
  const optimizedTotalValueM =
    existingTotalProceedsM + optimizedReserveProceedsM + unallocatedDryPowderM;
  const optimizedTvpi = round2(optimizedTotalValueM / totalFundSizeM);
  const tvpiLiftDelta = round2(optimizedTvpi - baselineTvpi);

  // Projected DPI (realized cash distribution proxy ~62% of mature TVPI at year 8) & Net IRR
  const projectedDpi = round2(optimizedTvpi * 0.62);
  const netMultipleAfterCarry =
    optimizedTvpi > 1 ? 1 + (optimizedTvpi - 1) * 0.8 : optimizedTvpi;
  const projectedNetIrrPct = round1(
    clamp((Math.pow(Math.max(0.2, netMultipleAfterCarry), 1 / 6.5) - 1) * 100, -15, 65)
  );

  // Power-Law Concentration (% of total projected portfolio proceeds from top 2 holdings)
  const companyTotalProceeds = evaluated
    .map(
      (e) =>
        e.existingProjectedProceedsM + e.assessment.recommendedFollowOnM * e.followOnMoic
    )
    .sort((a, b) => b - a);
  const sumAllCompanyProceeds = companyTotalProceeds.reduce((s, v) => s + v, 0);
  const top2Proceeds = (companyTotalProceeds[0] ?? 0) + (companyTotalProceeds[1] ?? 0);
  const powerLawConcentrationPct =
    sumAllCompanyProceeds > 0 ? round1((top2Proceeds / sumAllCompanyProceeds) * 100) : 0;

  const reservePlan: ReserveAllocationPlan = {
    totalFundSizeM,
    totalDeployedM,
    totalReservePoolM,
    allocatedToWinnersM,
    allocatedToBridgesM,
    unallocatedDryPowderM,
    winnerWeightPct,
    baselineTvpi,
    optimizedTvpi,
    tvpiLiftDelta,
    projectedDpi,
    projectedNetIrrPct,
    powerLawConcentrationPct,
  };

  recordSpan(
    'node_3_reserve_power_law_optimizer',
    'ReserveOptimizer',
    Math.max(2, Date.now() - s3Start),
    480,
    'ok',
    `WinnerWeight ${winnerWeightPct}% -> TVPI ${baselineTvpi}x baseline -> ${optimizedTvpi}x optimized (+${tvpiLiftDelta}x lift)`,
    { winnerWeightPct, baselineTvpi, optimizedTvpi, tvpiLiftDelta, powerLawConcentrationPct }
  );

  // Node 4: LP Quarterly Report, Watchlist Slack & Carta CSV Packager
  const s4Start = Date.now();
  let mode: PortfolioAnalysisResult['mode'] = 'local-quant-engine';
  let llmLpNote = '';
  if (llmConfig && llmConfig.provider !== 'local') {
    const llmRes = await generateLlmCompletion({
      config: llmConfig,
      systemPrompt:
        'You are a Venture Capital Managing Partner writing a crisp 3-sentence LP quarterly letter executive opening. Use precise financial metrics only, zero buzzwords.',
      userPrompt: `Fund: ${fundProfile.fundName} ($${totalFundSizeM}M). Optimized TVPI: ${optimizedTvpi}x (vs ${baselineTvpi}x equal-weight). Outperformers: ${outperformerCount}, Watchlist: ${watchlistCount}, Critical Cliff: ${criticalCount}. Winner Reserve Allocation: $${allocatedToWinnersM}M (${winnerWeightPct}%).`,
      maxTokens: 220,
      timeoutMs: 9000,
    });
    if (llmRes.ok && llmRes.text) {
      mode = 'live-llm';
      llmLpNote = llmRes.text.trim();
    }
  }

  const lpReportMarkdown = [
    `# Quarterly LP Portfolio Letter — ${fundProfile.fundName}`,
    `**Date:** ${createdAt.slice(0, 10)} | **Fund Size:** $${totalFundSizeM}M | **Reserve Pool:** $${totalReservePoolM}M | **Winner Weight:** ${winnerWeightPct}%`,
    '',
    llmLpNote ? `## Managing Partner Executive Summary\n${llmLpNote}\n` : '',
    `## Fund Return & Reserve Allocation Highlights`,
    `- **Optimized TVPI:** ${optimizedTvpi.toFixed(2)}x vs ${baselineTvpi.toFixed(2)}x equal-weight baseline (**${tvpiLiftDelta >= 0 ? '+' : ''}${tvpiLiftDelta.toFixed(2)}x lift**)`,
    `- **Projected DPI / Net IRR:** ${projectedDpi.toFixed(2)}x DPI | ${projectedNetIrrPct.toFixed(1)}% Net IRR | Top-2 Power-Law Share: ${powerLawConcentrationPct.toFixed(1)}%`,
    `- **Capital Discipline:** $${allocatedToWinnersM.toFixed(2)}M concentrated into \`DOUBLE_DOWN_LEAD\` outperformers; $${allocatedToBridgesM.toFixed(2)}M selective pro-rata/milestone bridges; $0.00M to \`DO_NOT_FOLLOW_ON\` critical-cliff holdings.`,
    '',
    `## Portfolio Health & Thesis-Drift Summary`,
    ...assessments.map(
      (a) =>
        `- **${a.companyName}** (${a.healthStatus}): $${a.arrM.toFixed(2)}M ARR, ${a.runwayMonths}m runway, ${a.burnMultiple}x burn multiple, Drift **${a.thesisDriftScore}/100** -> **${a.recommendation}** ($${a.recommendedFollowOnM.toFixed(2)}M)`
    ),
    '',
    `## Closed-Loop Institutional Lessons Fed Back Into IC Screening`,
    ...(activePortfolioLessons.length > 0
      ? activePortfolioLessons.map((l) => `- ${l}`)
      : ['- All portfolio companies currently aligned with entry underwriting baselines.']),
  ]
    .filter(Boolean)
    .join('\n');

  const partnerWatchlistSlack = [
    `*MeridianVC Partner Watchlist — ${fundProfile.fundName}*`,
    `• *Optimized TVPI:* ${optimizedTvpi.toFixed(2)}x (${tvpiLiftDelta >= 0 ? '+' : ''}${tvpiLiftDelta.toFixed(2)}x vs equal-weight) | *Winner Weight:* ${winnerWeightPct}%`,
    ...assessments
      .filter((a) => a.healthStatus === 'CRITICAL_CLIFF' || a.healthStatus === 'WATCHLIST')
      .map(
        (a) =>
          `• *${a.companyName}* [${a.healthStatus}] — Runway ${a.runwayMonths}m | Drift ${a.thesisDriftScore}/100 | Action: \`${a.recommendation}\`${
            a.missingDisclosures.length > 0 ? ` | Missing: ${a.missingDisclosures[0]}` : ''
          }`
      ),
  ].join('\n');

  const cartaExportCsv = buildCartaPortfolioCsv(companies, assessments);

  recordSpan(
    'node_4_lp_deliverable_packager',
    'LPPackager',
    Math.max(2, Date.now() - s4Start),
    360,
    'ok',
    `Generated LP Quarterly Report (MD + printable HTML), Partner Watchlist Slack brief & Carta CSV`,
    { activePortfolioLessonsCount: activePortfolioLessons.length, csvRows: companies.length }
  );

  const totalLatencyMs = Math.max(1, Date.now() - runStart);

  const partialResult: Omit<PortfolioAnalysisResult, 'lpReportHtml'> = {
    runId,
    traceId,
    engineVersion: ENGINE_VERSION,
    mode,
    createdAt,
    fund: fundProfile,
    assessments,
    reservePlan,
    extractedUpdate,
    activePortfolioLessons,
    lpReportMarkdown,
    partnerWatchlistSlack,
    cartaExportCsv,
    spans,
    totalLatencyMs,
  };

  const lpReportHtml = buildLpReportHtml(partialResult);

  return {
    ...partialResult,
    lpReportHtml,
  };
}
