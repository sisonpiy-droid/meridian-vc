// Pure helpers that read figures the way founders actually write them.
// Used by documentIngestor (extraction) and contradictionEngine (year matching).

const MONTHS = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec';
const NUM = String.raw`\d[\d,]*(?:\.\d+)?|\.\d+`;
const UNIT = String.raw`crores?|cr|lakhs?|lacs?|l|million|mn|mm|m|billion|bn|b|thousand|k`;
const CUR = String.raw`₹|rs\.?|inr|\$|usd|€|eur|£|gbp`;

/** Two-digit fiscal year a label refers to (FY26, FY2025-26, 2025-26, "year ended 31 March 2026"), else null. */
export function fiscalYearOf(text: string): number | null {
  const t = text.toLowerCase();
  let m = t.match(/(?:\bfy|financial year|fiscal(?: year)?)\s*['’]?\s*(?:20)?(\d{2})\s*[-–/]\s*(?:20)?(\d{2})(?!\d)/);
  if (m) return Number(m[2]);
  m = t.match(/(?:\bfy|q[1-4]\s?fy|financial year|fiscal(?: year)?)\s*['’]?\s*(?:20)?(\d{2})(?!\d)/);
  if (m) return Number(m[1]);
  m = t.match(/\b20(\d{2})\s*[-–/]\s*(?:20)?(\d{2})\b(?!\s*[-–/]\s*\d)/);
  if (m && (Number(m[1]) + 1) % 100 === Number(m[2])) return Number(m[2]);
  m = t.match(/\b20(\d{2})-03-31\b/) || t.match(/\bmar(?:ch)?\s*(?:31)?(?:st)?\s*[-,.' ]?\s*20(\d{2})\b/) || t.match(/\b31[-\s./]*(?:mar(?:ch)?|0?3)[-\s./,]*(?:20)?(\d{2})\b/);
  return m ? Number(m[1]) : null;
}

/** "Q4FY26", "Q4 FY2026" -> "Q4 FY26" */
export function quarterOf(text: string): string | null {
  const m = text.match(/\bQ([1-4])\s*['’]?\s*FY\s*['’]?(?:20)?(\d{2})(?!\d)/i);
  return m ? `Q${m[1]} FY${m[2]}` : null;
}

/** Part-year periods must never be compared with a full year. */
export function isPartYear(text: string): boolean {
  return new RegExp(String.raw`\bq[1-4]\b|quarter|\bh[12]\b|half[\s-]?year|nine months|\b9m\b|\bytd\b|^\s*(?:${MONTHS})[a-z]*[\s\-'’]*(?:20)?\d{0,2}\s*$`, 'i').test(text);
}

export function isProjected(text: string): boolean {
  return /\d{2}\s*\(?[EPBF]\)?(?![a-z])|project(?:ed|ion)|budget|forecast|estimate|target/i.test(text);
}

const LABEL_WORDS = /revenue|sales|turnover|top\s?line|gmv|gross merchandise|\barr\b|margin|\bgm\b|ebitda|burn|runway|retention|\bnrr\b|\bgrr\b|repeat|growth|customers|clients|\bcac\b/i;
const NUMBER_ONLY = new RegExp(String.raw`^[~+\-(]*\s*(?:${CUR})?\s*-?(?:${NUM})\s*(?:${UNIT}|%|x|months?|mos)?\s*[+)]*$`, 'i');

export const isNumberText = (l: string): boolean => NUMBER_ONLY.test(l.trim()) && !/^20\d{2}$/.test(l.trim());

export const isLabelText = (l: string): boolean =>
  !isNumberText(l) && l.length <= 60 && LABEL_WORDS.test(l) &&
  !/\d/.test(l.replace(/\b(?:FY|CY)?\s*['’]?\d{2,4}\b|\b(?:90|12|30)[\s-]?(?:day|month)/gi, ''));

/**
 * Slides print a big number with its label above or below it. Join each pair into "label: number".
 * Orientation comes from the slide itself: a run that ends in a label is number-first.
 */
export function pairSlideLines(text: string): string[] {
  const raw = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  // Re-join sentences wrapped across lines.
  const lines: string[] = [];
  for (const l of raw) {
    const prev = lines[lines.length - 1];
    if (prev && /(?:\b(?:of|at|to|was|is|by|in|from|with|and|the|a|net|gross|total|annual)|:|₹|rs\.?|inr|\$)$/i.test(prev) && prev.length > 3) {
      lines[lines.length - 1] = `${prev} ${l}`;
    } else lines.push(l);
  }
  const isNum = lines.map(isNumberText);
  const isLabel = lines.map(isLabelText);
  const used = new Set<number>();
  const joined = new Map<number, string>();
  let i = 0;
  while (i < lines.length) {
    if (!isNum[i] && !isLabel[i]) { i++; continue; }
    let j = i;
    while (j < lines.length && (isNum[j] || isLabel[j])) j++;
    const numberFirst = isLabel[j - 1];
    const step = numberFirst ? 1 : -1;
    for (let k = i; k < j; k++) {
      const p = k + step;
      if (isNum[k] && p >= i && p < j && isLabel[p] && !used.has(p)) {
        used.add(p); used.add(k);
        joined.set(Math.min(k, p), `${lines[p]}: ${lines[k]}`);
      }
    }
    i = j;
  }
  return lines.flatMap((l, k) => (joined.has(k) ? [joined.get(k)!] : used.has(k) ? [] : [l]));
}

export interface ReadFigure { value: number; unit?: string; quote: string; fy: number | null; partYear: boolean; runRate: boolean }

const NOT_A_RESULT = /\b(?:tam|sam|som|market|raising|raise|raised|seeking|valuation|ask|funding|target|aim|goal|potential|opportunity|industry)\b/i;

function gapCost(line: string, a: number, b: number): number {
  const gap = line.slice(a, b);
  return gap.length + (gap.match(/[,;|•]|\.\s|\band\b/g)?.length ?? 0) * 12;
}

/**
 * Figures belonging to `label` in one line. `kind` decides what counts as a figure.
 * A line listing several years yields one figure per year.
 * `resultsOnly` ignores amounts being raised, targets and market sizes.
 */
export function readFigures(line: string, label: RegExp, kind: 'money' | 'pct' | 'months', resultsOnly = true): ReadFigure[] {
  line = line.replace(/\bminus\s+(?=[\d₹])/gi, '-');
  const lab = new RegExp(label.source, 'gi');
  const labels = [...line.matchAll(lab)].map((m) => ({ s: m.index!, e: m.index! + m[0].length }));
  if (labels.length === 0) return [];
  const re = kind === 'money'
    ? new RegExp(String.raw`(?<![A-Za-z\d.,])(\(|-)?\s*(${CUR})?\s*(-)?(${NUM})\s*(${UNIT})?(?![\w%])`, 'gi')
    : kind === 'pct'
      ? new RegExp(String.raw`(?<![A-Za-z\d.,])(\(|-)?()(-)?(${NUM})\s*(%|per\s?cent)`, 'gi')
      : new RegExp(String.raw`(?<![A-Za-z\d.,])()()()(${NUM})\s*-?\s*(months?|mos?)\b`, 'gi');
  const figs = [...line.matchAll(re)]
    // Money needs a currency or a unit next to it; a bare number is not evidence.
    .filter((m) => kind !== 'money' || m[2] || (m[5] && m[5].toLowerCase() !== 'l'))
    .map((m) => ({
      s: m.index!, e: m.index! + m[0].length,
      value: Number(m[4].replace(/,/g, '')) * (m[3] || (m[1] === '-' && !/\d\s*$/.test(line.slice(0, m.index!))) || (m[1] === '(' && /^\s*\)/.test(line.slice(m.index! + m[0].length))) ? -1 : 1),
      unit: kind === 'money' ? (m[5]?.toLowerCase() === 'l' ? 'lakh' : m[5]?.toLowerCase()) : undefined,
      quote: m[0].trim(),
    }))
    // "1.1 million orders" is a count, not money.
    .filter((f) => Number.isFinite(f.value) && !(kind === 'money' && /^\s*(?:\w+\s+)?(?:orders|users|customers|transactions|downloads|stores|members|shipments|parcels)\b/i.test(line.slice(f.e))));
  if (figs.length === 0) return [];

  const years = [...line.matchAll(/\b(?:FY\s*['’]?(?:20)?\d{2}(?:\s*[-–]\s*\d{2})?|20\d{2}\s*[-–]\s*\d{2})\s*\(?[EPBF]?\)?(?![\w])/gi)]
    .map((m) => ({ s: m.index!, e: m.index! + m[0].length, fy: fiscalYearOf(m[0]), projected: isProjected(m[0]) || /\bby\s*$/i.test(line.slice(0, m.index!)) }))
    .filter((y) => y.fy !== null);
  const dist = (a: { s: number; e: number }, b: { s: number; e: number }) =>
    // A semicolon starts a new statement, so a label never reaches across one.
    line.slice(Math.min(a.e, b.e), Math.max(a.s, b.s)).includes(';') ? Infinity
      : a.e <= b.s ? gapCost(line, a.e, b.s) : b.e <= a.s ? gapCost(line, b.e, a.s) : 0;

  const partYear = isPartYear(line) || (kind === 'money' && /\bper month\b|\bmonthly\b|\/\s?mo\b/i.test(line));
  const runRate = /run[\s-]?rate|annuali[sz]ed/i.test(line);
  const make = (f: (typeof figs)[number], fy: number | null): ReadFigure =>
    ({ value: f.value, unit: f.unit, quote: line.length <= 220 ? line : line.slice(Math.max(0, f.s - 100), f.e + 100), fy, partYear, runRate });

  if (figs.length > 1 && years.length >= figs.length) {
    // "FY24 3 Cr, FY25 7 Cr" or "from 7 Cr in FY25 to 14 Cr in FY26": pair in reading order.
    return figs.map((f, i) => ({ f, y: years[i] })).filter(({ y }) => !y.projected).map(({ f, y }) => make(f, y.fy));
  }
  let best: { f: (typeof figs)[number]; d: number } | null = null;
  for (const l of labels) for (const f of figs) {
    const d = dist(l, f);
    if (!best || d < best.d) best = { f, d };
  }
  if (!best || best.d > 48) return [];
  const { f } = best;
  const near = years.map((y) => ({ y, d: dist(y, f) })).sort((a, b) => a.d - b.d)[0]?.y;
  if (near?.projected) return [];
  if (!resultsOnly) return [make(f, near?.fy ?? null)];
  if (!near && (isProjected(line) || NOT_A_RESULT.test(line))) return [];
  if (NOT_A_RESULT.test(line.slice(Math.max(0, f.s - 24), f.s)) || /^\s*(?:tam|market)/i.test(line.slice(f.e))) return [];
  return [make(f, near?.fy ?? null)];
}

export const LABELS = {
  // Not "8.4% of net revenue": there the figure is a share of revenue, not revenue itself.
  revenue: /(?<!%\)?\s*(?:of|to|on)\s+)(?<!\bof\s)(?<!\bto\s)\b(?:(?:net|total|annual|recogni[sz]ed|operating)\s+)*(?:revenues?|sales|turnover|top[\s-]?line)\b(?!\s+(?:growth|retention|multiple|team|per|share|mix|channel))/,
  gmv: /\bGMV\b|\bgross merchandise value\b/,
  arr: /\bARR\b(?!\s+growth)|\bannual recurring revenue\b/,
  growth: /\b(?:revenue|arr|yoy|year[\s-]on[\s-]year|sales)\s+growth\b|\bgrowing\b|\bgrew\b|\bYoY\b/,
  grossMargin: /\bgross\s+margins?\b|\bGMs?\b(?!V)/,
  contribution: /\bcontribution\s+margins?\b/,
  ebitdaMargin: /\bEBITDA\s+margins?\b/,
  ebitda: /\b(?:adjusted\s+)?EBITDA\b(?!\s+margin)/,
  burn: /\b(?:monthly\s+)?(?:net\s+)?(?:cash\s+)?burn(?:\s+rate)?\b|\bburning\b/,
  runway: /\b(?:cash\s+)?runway\b/,
} as const;

export interface ColumnChoice { col: number; fy: number | null; part: boolean; total: boolean; quarter: string | null }

/** Work out which spreadsheet columns hold which period. */
export function readPeriodColumns(rows: Array<Array<{ col: number; text: string }>>): { cols: ColumnChoice[]; skip: Set<number>; months: number[] } {
  const skip = new Set<number>();
  for (const row of rows.slice(0, 10)) {
    const cells = row.filter((c) => c.col >= 2 && c.text.trim());
    // A title merged across the sheet repeats the same text in every column.
    if (cells.length > 1 && new Set(cells.map((c) => c.text)).size === 1) continue;
    const hits = cells.filter((c) => c.text.length <= 40 && (fiscalYearOf(c.text) !== null || isPartYear(c.text) || /^20\d{2}-\d{2}-\d{2}$/.test(c.text)));
    if (hits.length === 0) continue;
    const isoMonths = hits.filter((c) => /^20\d{2}-\d{2}-\d{2}$/.test(c.text)).length >= 5;
    const cols: ColumnChoice[] = [];
    const months: number[] = [];
    for (const c of cells) {
      if (/note|growth|change|variance|cagr|yoy|%/i.test(c.text)) { skip.add(c.col); continue; }
      if (isProjected(c.text)) { skip.add(c.col); continue; }
      const total = /total|full[\s-]?year|annual/i.test(c.text);
      const isMonth = !total && (new RegExp(`^\\s*(?:${MONTHS})[a-z]*[\\s\\-'’]*(?:20)?\\d{0,2}\\s*$`, 'i').test(c.text) || (isoMonths && /^20\d{2}-/.test(c.text)));
      if (isMonth) months.push(c.col);
      cols.push({ col: c.col, fy: isMonth ? null : fiscalYearOf(c.text), part: isMonth || (!total && isPartYear(c.text)), total, quarter: total ? null : quarterOf(c.text) });
    }
    return { cols, skip, months };
  }
  return { cols: [], skip, months: [] };
}
