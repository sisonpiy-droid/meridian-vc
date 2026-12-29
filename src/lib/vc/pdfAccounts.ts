// Rebuild the profit and loss table from a PDF by where each piece of text sits on the page.
// Scanned filings carry OCR text with misread digits, so a column is only trusted when it adds up.

import { fiscalYearOf } from './figureReader';

export interface PdfText { s: string; x: number; y: number; w: number; h?: number }
export interface PdfTableRow { label: string; values: Array<number | null> }
export interface PdfTable { page: number; standalone: boolean; unit: string; columns: string[]; rows: PdfTableRow[] }

/** "(2.002)" -> -2002, "I 7,292" -> 17292, "16 663" -> 16663, "-" -> 0, "ll30>" -> null */
export function readOcrNumber(raw: string): number | null {
  let t = raw.trim();
  if (/^[-–—]$/.test(t)) return 0;
  const negative = /^[({\[]/.test(t) || /^-/.test(t);
  t = t.replace(/^[({\[-]+|[)}\]]+$/g, '').trim().replace(/^[Il|]\s*(?=\d{1,2}[,.\s]?\d{3}\b)/, '1');
  t = t.replace(/(\d)\s*([,.])\s*(\d{3})(?!\d)/g, '$1,$3').replace(/^(\d{1,3}) (\d{3})$/, '$1,$2');
  if (!/^\d[\d,]*(\.\d{1,2})?$/.test(t)) return null;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? (negative ? -n : n) : null;
}

const QUARTER_BY_MONTH: Record<string, number> = { jun: 1, sep: 2, dec: 3, mar: 4 };

/** "Quarter ended December 31, 2025" -> "Q3 FY26"; "Year ended March 31, 2026" -> "FY26" */
export function periodName(group: string, date: string): string | null {
  const m = date.match(/\b(jun|sep|dec|mar)[a-z]*\b.*?20(\d{2})/i);
  const year = m ? Number(m[2]) : fiscalYearOf(date);
  const month = m?.[1].toLowerCase() ?? 'mar';
  if (year === null) return null;
  const fy = month === 'mar' ? year : year + 1;
  if (/quarter|three\s?months/i.test(group)) return m ? `Q${QUARTER_BY_MONTH[month]} FY${fy}` : null;
  if (/half|(?:six|nine)\s?months/i.test(group)) return `Part of FY${fy}`;
  return `FY${fy}`;
}

export function readPdfPage(page: number, items: PdfText[]): PdfTable | null {
  const text = items.map((i) => i.s).join(' ');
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
  // OCR splits words ("Qua rter ended"), so compare without spaces.
  const squash = (s: string) => s.replace(/\s+/g, '').toLowerCase();
  const groups = heads
    .filter((c) => /^(?:forthe)?(?:quarter|year|half-?year|(?:three|six|nine)months)ended$/.test(squash(c.s)))
    .map((c) => ({ ...c, s: squash(c.s) }));
  const groupAt = new Set(groups.map((g) => `${g.x},${g.y}`));
  // A page that mentions quarters but whose quarter heading was not found could pass a quarter off as a year.
  if (/quarterended/.test(squash(text)) && !groups.some((g) => /quarter/.test(g.s))) return null;
  // Each narrow heading belongs to the column whose centre is closest.
  const centre = (k: { right: number }) => k.right - 14;
  const owner = (c: PdfText) => {
    const at = c.x + c.w / 2;
    const best = cols.map((k, i) => ({ i, d: Math.abs(centre(k) - at) })).sort((a, b) => a.d - b.d)[0];
    return best.d <= 40 ? best.i : -1;
  };
  const names = cols.map((k, i) => {
    const mid = centre(k);
    const near = heads.filter((c) => !groupAt.has(`${c.x},${c.y}`) && c.w < 90 && owner(c) === i).map((c) => c.s).join(' ');
    const group = [...groups].sort((a, b) => Math.abs(a.x + a.w / 2 - mid) - Math.abs(b.x + b.w / 2 - mid))[0]?.s ?? '';
    return periodName(group, near) ?? '';
  });
  // Two columns cannot cover the same period. If they seem to, a heading was misread, so trust neither.
  const columns = names.map((n) => (names.filter((m) => m === n).length > 1 ? '' : n));

  const firstCol = Math.min(...cols.map((k) => k.right)) - 45;
  const table: PdfTableRow[] = [];
  for (const row of rows.slice(firstData)) {
    const label = row.filter((c) => c.x < firstCol).map((c) => c.s).join(' ').replace(/\s+/g, ' ').trim()
      // Statutory rows are numbered with roman numerals.
      .replace(/^[IVXl]{1,5}\.?\s+(?=[A-Z])/, '');
    const values: Array<number | null> = cols.map(() => null);
    for (const c of row) { const i = c.x >= firstCol ? columnOf(c) : -1; if (i >= 0) values[i] = readOcrNumber(c.s); }
    if (label && values.some((v) => v !== null)) table.push({ label, values });
  }
  const unit = /crore|\bcr\b/i.test(text) ? 'INR crore' : /lakh|lacs?\b/i.test(text) ? 'INR lakh' : /million/i.test(text) ? 'INR million' : '';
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
