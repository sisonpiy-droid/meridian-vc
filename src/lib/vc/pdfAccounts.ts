// Rebuild the profit and loss table from a PDF by where each piece of text sits on the page.
// Scanned filings carry OCR text with misread digits, so a column is only trusted when it adds up.

import { fiscalYearOf, quarterOf } from './figureReader';

export interface PdfText { s: string; x: number; y: number; w: number; h?: number }
export interface PdfTableRow { label: string; values: Array<number | null> }
export interface PdfTable { page: number; standalone: boolean; unit: string; columns: string[]; rows: PdfTableRow[] }

/**
 * "(2.002)" -> -2002, "I 7,292" -> 17292, "16 663" -> 16663, "85,479 .44" -> 85479.44, "188:78" -> 188.78,
 * "1,635,78" -> 1635.78, "5,10998" -> 5109.98, "-" -> 0. Returns null when it is not clearly a number ("ll30>").
 */
export function readOcrNumber(raw: string): number | null {
  let t = raw.trim();
  if (/^[-–—]$/.test(t)) return 0;
  const negative = /^[({\[]/.test(t) || /^-/.test(t);
  t = t.replace(/^[({\[-]+|[)}\]]+$/g, '').trim().replace(/^[Il|]\s*(?=\d{1,2}[,.\s]?\d{3}\b)/, '1');
  // "24,7 55.26" is a clean number once the stray gap is closed.
  const closed = t.replace(/\s/g, '');
  if (/^\d{1,3}(,\d{2,3})*,\d{3}\.\d{2}$/.test(closed)) t = closed;
  t = t.replace(/(\d):(?=\d{2}$)/, '$1.');
  // Five digits after a comma are three digits and two paise with the point lost.
  t = t.replace(/^(\d[\d,]*,\d{3})(\d{2})$/, '$1.$2');
  // The last two digits after a gap, a stray comma or a loose point are paise: Indian grouping never ends in a pair.
  t = t.replace(/^(\d[\d,\s]*?)\s*[.,]\s*(\d{2})$/, '$1.$2').replace(/^(\d{1,3}(?:\s?[,.]\d{2,3})+|\d{3,}) (\d{2})$/, '$1.$2');
  let [whole, paise = ''] = t.split(/\.(?=\d{1,2}$)/);
  // What is left should be groups of digits, however they were separated.
  whole = whole.replace(/\s*[,.\s]\s*/g, ',');
  if (!/^\d+$/.test(whole) && !/^\d{1,3}(,\d{2,3})*,\d{3}$/.test(whole.replace(/(\d),(\d),(?=\d{3}$)/, '$1$2,'))) return null;
  if (!/^\d{0,2}$/.test(paise)) return null;
  const n = Number(`${whole.replace(/,/g, '')}.${paise || '0'}`);
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

const QUARTER_BY_MONTH: Record<string, number> = { jun: 1, sep: 2, dec: 3, mar: 4 };

/** "Quarter ended December 31, 2025" -> "Q3 FY26"; "Year ended March 31, 2026" -> "FY26" */
export function periodName(group: string, date: string): string | null {
  // Column headings such as "Q4FY26" name the period themselves.
  const own = quarterOf(date);
  if (own) return own;
  const m = date.match(/\b(jun|sep|dec|mar)[a-z]*\b.*?20(\d{2})/i) ?? date.match(/\b(jun|sep|dec|mar)[a-z]*[-'’\s]+(\d{2})\b/i);
  // A misread month is still a quarter end: of March and December, only December is spelled with a D.
  const blurred = !m && /\b31\b/.test(date) ? date.match(/20(\d{2})/) : null;
  const year = m ? Number(m[2]) : blurred ? Number(blurred[1]) : fiscalYearOf(date);
  const month = m?.[1].toLowerCase() ?? (blurred && /d.{0,2}c|ember/i.test(date) ? 'dec' : 'mar');
  if (year === null) return null;
  const fy = month === 'mar' ? year : year + 1;
  if (/quarter|three\s?months/i.test(group)) return m || blurred ? `Q${QUARTER_BY_MONTH[month]} FY${fy}` : null;
  if (/half|(?:six|nine)\s?months/i.test(group)) return `Part of FY${fy}`;
  return `FY${fy}`;
}

export function readPdfPage(page: number, items: PdfText[]): PdfTable | null {
  const text = items.map((i) => i.s).join(' ');
  const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();
  if (!/revenue/i.test(text) || !/total\s+(?:inc|exp)/i.test(text)) return null;

  const lines: PdfText[][] = [];
  for (const it of [...items].filter((i) => i.s.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.find((l) => Math.abs(l[0].y - it.y) <= 2.5);
    if (line) line.push(it); else lines.push([it]);
  }
  const rows = lines.map((l) => {
    const cells: PdfText[] = [];
    for (const it of l.sort((a, b) => a.x - b.x)) {
      const prev = cells[cells.length - 1];
      // Pieces of one number or phrase sit within a few points of each other.
      if (prev && it.x - (prev.x + prev.w) < 5) { prev.s = `${prev.s} ${it.s}`; prev.w = it.x + it.w - prev.x; } else cells.push({ ...it });
    }
    return cells;
  });

  const isYear = (s: string) => /^20\d{2}$/.test(s.trim());
  const numeric = (c: PdfText) => !isYear(c.s) && readOcrNumber(c.s) !== null;
  const edges: Array<{ right: number; n: number }> = [];
  for (const row of rows) for (const c of row.slice(1)) {
    if (!numeric(c) || /^[-–—]$/.test(c.s.trim())) continue;
    const right = c.x + c.w;
    const e = edges.find((k) => Math.abs(k.right - right) <= 9);
    if (e) { e.right = (e.right * e.n + right) / (e.n + 1); e.n += 1; } else edges.push({ right, n: 1 });
  }
  const cols = edges.filter((e) => e.n >= 4).sort((a, b) => a.right - b.right);
  if (cols.length === 0) return null;

  const columnOf = (c: PdfText) => cols.findIndex((k) => Math.abs(k.right - (c.x + c.w)) <= 12);
  const firstData = rows.findIndex((r) => /revenue/i.test(r.map((c) => c.s).join(' ')) && r.some((c, i) => i > 0 && numeric(c) && columnOf(c) >= 0));
  if (firstData < 0) return null;

  const heads = rows.slice(0, firstData).flat();
  // OCR splits words ("Qua rter ended") and misreads the Q, so compare loosely.
  const groups = heads
    .filter((c) => /^(?:forthe)?(?:[qo0]uarter|year|half-?year|(?:three|six|nine)months)ended$/.test(squash(c.s)))
    .map((c) => ({ ...c, s: squash(c.s).replace(/[qo0]uarter/, 'quarter') }));
  const groupAt = new Set(groups.map((g) => `${g.x},${g.y}`));
  // A page that mentions quarters but whose quarter heading was not found could pass a quarter off as a year.
  if (/[qo0]uarterended/.test(squash(text)) && !groups.some((g) => /quarter/.test(g.s))) return null;
  // Each narrow heading belongs to the column whose centre is closest.
  const centre = (k: { right: number }) => k.right - 14;
  const owner = (c: PdfText) => {
    const at = c.x + c.w / 2;
    const best = cols.map((k, i) => ({ i, d: Math.abs(centre(k) - at) })).sort((a, b) => a.d - b.d)[0];
    return best.d <= 40 ? best.i : -1;
  };
  const near = cols.map((_, i) => heads.filter((c) => !groupAt.has(`${c.x},${c.y}`) && c.w < 90 && owner(c) === i).map((c) => c.s).join(' '));
  const nameWith = (group: (i: number) => string) => near.map((n, i) => periodName(group(i), n) ?? '');
  const distinct = (n: string[]) => new Set(n.filter(Boolean)).size;
  const ordered = [...groups].sort((a, b) => a.x - b.x);
  let names = nameWith((i) => [...groups].sort((a, b) => Math.abs(a.x + a.w / 2 - centre(cols[i])) - Math.abs(b.x + b.w / 2 - centre(cols[i])))[0]?.s ?? '');
  if (ordered.length === 2 && distinct(names) < cols.length) {
    // "Quarter ended" covers the columns on the left and "Year ended" those on the right: find the split that names each once.
    for (let k = 1; k < cols.length; k++) {
      const tried = nameWith((i) => ordered[i < k ? 0 : 1].s);
      if (distinct(tried) > distinct(names)) names = tried;
    }
  }
  // Two columns cannot cover the same period. If they seem to, a heading was misread, so trust neither.
  const columns = names.map((n) => (names.filter((m) => m === n).length > 1 ? '' : n));

  // Labels end where the first column of numbers begins.
  const firstCol = Math.min(...rows.flatMap((r) => r.slice(1).filter((c) => numeric(c) && columnOf(c) === 0 && !/^[-–—]$/.test(c.s.trim())).map((c) => c.x)), cols[0].right - 20) - 4;
  const table: PdfTableRow[] = [];
  let carried = '';
  for (const row of rows.slice(firstData)) {
    const label = row.filter((c) => c.x < firstCol).map((c) => c.s).join(' ').replace(/\s+/g, ' ').trim()
      // Statutory rows are numbered with roman numerals.
      .replace(/^[IVXl]{1,5}\.?\s+(?=[A-Z])/, '')
      .replace(/^\(?[a-z0-9]{1,3}\)\s*/i, '');
    const values: Array<number | null> = cols.map(() => null);
    for (const c of row) { const i = c.x >= firstCol ? columnOf(c) : -1; if (i >= 0) values[i] = readOcrNumber(c.s); }
    const filled = values.some((v) => v !== null);
    // A long label can wrap: "Changes in inventories of finished goods and work in" / "progress  (249.79)".
    if (label && filled) table.push({ label: carried && /^[a-z]/.test(label) ? `${carried} ${label}` : label, values });
    carried = label && !filled ? label : '';
  }
  // The unit the page declares for its table beats one mentioned in a headline.
  const flat = squash(text);
  const said = flat.match(/(?:amounts?|figures?|rs\.?|inr|₹|rupees|indian[a-z,;]*)[^a-z0-9]{0,3}(?:in|\()?(?:rs\.?|inr|₹|indianr[a-z,;]*)?[^a-z0-9]{0,2}(?:in)?(crore|cr\b|lakh|lac|million|mn|mio)/)?.[1] ?? flat.match(/crore|lakh|million/)?.[0] ?? '';
  const unit = /^cr/.test(said) ? 'INR crore' : /^la/.test(said) ? 'INR lakh' : /^m/.test(said) ? 'INR million' : '';
  return { page, standalone: /stand\s?alone/i.test(text), unit, columns, rows: table };
}

/**
 * Filings print the whole group and the parent company alone, on near-identical pages.
 * Where two pages cover the same period, keep the group: it is the one with the larger revenue.
 */
export function keepGroupAccounts(tables: PdfTable[]): PdfTable[] {
  const revenue = (t: PdfTable) => Math.max(0, ...(t.rows.find((r) => /revenue\s+from\s+oper|^(?:net\s+)?(?:revenue|sales)/i.test(r.label))?.values ?? []).map((v) => v ?? 0));
  const kept: PdfTable[] = [];
  for (const t of [...tables].sort((a, b) => Number(a.standalone) - Number(b.standalone) || revenue(b) - revenue(a))) {
    if (!kept.some((k) => k.columns.some((c) => c && t.columns.includes(c)))) kept.push(t);
  }
  return kept.sort((a, b) => a.page - b.page);
}

/** Columns where revenue + other income does not equal total income contain a misread digit somewhere. */
export function untrustedColumns(t: PdfTable): number[] {
  const row = (re: RegExp) => t.rows.find((r) => re.test(r.label));
  const revenue = row(/revenue\s+from\s+oper|^(?:net\s+)?(?:revenue|sales)/i);
  const other = row(/^other\s+inc/i);
  const total = row(/^total\s+(?:inc|rev)/i);
  if (!revenue || !total) return [];
  return t.columns.flatMap((_, i) => {
    const r = revenue.values[i];
    const sum = total.values[i];
    if (r === null || sum === null) return [i];
    return Math.abs(r + (other?.values[i] ?? 0) - sum) <= Math.max(2, Math.abs(sum) * 0.001) ? [] : [i];
  });
}

/**
 * Expense lines should add up to total expenses. Where they do not, one was misread, so finance costs and
 * depreciation are blanked for that column: a profit worked out from them would be wrong.
 */
export function dropUnprovenExpenses(t: PdfTable): PdfTable {
  const end = t.rows.findIndex((r) => /total\s+exp/i.test(r.label));
  const start = t.rows.findIndex((r) => /total\s+(?:income|revenue)/i.test(r.label));
  if (end < 0 || start < 0 || end <= start) return t;
  const lines = t.rows.slice(start + 1, end);
  const proven = t.columns.map((_, i) => {
    const total = t.rows[end].values[i];
    const sum = lines.reduce((n, r) => n + (r.values[i] ?? 0), 0);
    return total !== null && Math.abs(sum - total) <= Math.max(2, Math.abs(total) * 0.005);
  });
  return { ...t, rows: t.rows.map((r) => (/^(?:\W|[a-z]\W)*(?:finance\s+co|depreciation)/i.test(r.label) ? { ...r, values: r.values.map((v, i) => (proven[i] ? v : null)) } : r)) };
}
