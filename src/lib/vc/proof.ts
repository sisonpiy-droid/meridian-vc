// Checks the accounts themselves against papers the founder does not write: GST returns and bank statements.
// Everything is arithmetic. A file that does not add up is reported, never guessed at.

import type { ExtractedDocumentFact } from './documentIngestor';

export interface ProofFile { fileName: string; buffer: Uint8Array }
/** One GST number, one month, sales before tax in rupees. */
export interface GstMonth { gstin: string; month: string; sales: number; fileName: string }
export interface BankRow { date: string; narration: string; debit: number; credit: number; balance: number }
export interface BankStatement { account: string; fileName: string; rows: BankRow[]; breaks: Array<{ date: string; gap: number }> }
export interface ProofReading { gst: GstMonth[]; bank: BankStatement[]; problems: string[] }

export interface ProofCheck {
  source: 'GST returns' | 'Bank statements';
  period: string;
  status: 'agrees' | 'differs' | 'cannot';
  accounts: string;
  proof: string;
  /** What was compared, or why it could not be. */
  detail: string;
  question: string | null;
  possibleReason: string | null;
}

type Cell = string | number | Date | null;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const pad = (n: number) => String(n).padStart(2, '0');
const crores = (rupees: number) => `₹${(Math.round(rupees / 100_000) / 100).toLocaleString('en-IN')} Cr`;

function money(v: Cell): number | null {
  if (typeof v === 'number') return v;
  if (typeof v !== 'string') return null;
  const t = v.replace(/₹|inr|rs\.?|,|\s/gi, '');
  const m = t.match(/^(\(|-)?(\d+(?:\.\d+)?)\)?(cr|dr)?\.?$/i);
  return m ? Number(m[2]) * (m[1] || /dr/i.test(m[3] ?? '') ? -1 : 1) : null;
}

/** "03/04/2025", "3-Apr-25", "2025-04-03" -> "2025-04-03". Indian statements put the day first. */
export function readDate(v: Cell): string | null {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v !== 'string') return null;
  const t = v.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  m = t.match(/^(\d{1,2})[\s/.-]+(\d{1,2}|[a-z]{3,9})[\s/.,-]+(\d{4}|\d{2})(?!\d)/i);
  if (!m) return null;
  const month = /^\d/.test(m[2]) ? Number(m[2]) : MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1;
  const day = Number(m[1]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return `${m[3].length === 2 ? `20${m[3]}` : m[3]}-${pad(month)}-${pad(day)}`;
}

/** "Apr-25", "April 2025", "04/2025", "042025" -> "2025-04" */
function readMonth(v: Cell): string | null {
  if (v instanceof Date) return v.toISOString().slice(0, 7);
  const t = String(v ?? '').trim();
  let m = t.match(/^([a-z]{3,9})[\s'’/-]*(20\d{2}|\d{2})$/i);
  if (m) {
    const k = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    return k < 0 ? null : `${m[2].length === 2 ? `20${m[2]}` : m[2]}-${pad(k + 1)}`;
  }
  m = t.match(/^(0[1-9]|1[0-2])[/-]?(20\d{2})$/);
  return m ? `${m[2]}-${m[1]}` : null;
}

// ---------------------------------------------------------------------------
// GST returns (GSTR-3B)
// ---------------------------------------------------------------------------

const GSTIN = /\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]\b/;

/**
 * The first amount in each lettered row. Row names wrap over several lines with the amount printed beside the middle
 * one, so a row is everything from its letter to the next.
 */
function rowAmounts(section: string, tags: string[]): Map<string, number> {
  const marks = tags.flatMap((tag) => { const at = section.search(new RegExp(`\\(\\s?${tag}\\s?\\)\\s*[A-Z]`, 'i')); return at < 0 ? [] : [{ tag, at }]; }).sort((a, b) => a.at - b.at);
  return new Map(marks.flatMap(({ tag, at }, k) => {
    const n = section.slice(at, marks[k + 1]?.at).match(/(?:^|\s)(-?\d[\d,]*\.\d{2})(?!\d)/);
    return n ? [[tag, Number(n[1].replace(/,/g, ''))] as const] : [];
  }));
}

/** The text of one GSTR-3B, as the GST site prints it. */
export function readGstText(text: string, fileName: string): GstMonth | null {
  const t = text.replace(/\s+/g, ' ');
  if (!/gstr-?\s?3b/i.test(t)) return null;
  const year = t.match(/\byear\s*:?\s*(20\d{2})\s*-\s*(?:20)?\d{2}/i);
  const period = t.match(/\bperiod\s*:?\s*(january|february|march|april|may|june|july|august|september|october|november|december)\b/i);
  const start = t.search(/3\.1\s*(?:\(a\)\s*)?details of outward supplies/i);
  const rest = t.slice(Math.max(0, start));
  const apps = rest.search(/3\.1\.1/);
  const end = rest.search(/3\.2\b/);
  // Rows a, b, c and e are sales. Row d is purchases, so it is left out.
  const own = rowAmounts(rest.slice(0, apps > 0 ? apps : end > 0 ? end : undefined), ['a', 'b', 'c', 'd', 'e']);
  // Sales made through an app that pays the tax itself, such as food delivery.
  const viaApps = apps > 0 ? rowAmounts(rest.slice(apps, end > apps ? end : undefined), ['i', 'ii']).get('ii') ?? 0 : 0;
  if (!year || !period || start < 0 || !own.has('a')) return null;
  const k = MONTHS.indexOf(period[1].slice(0, 3).toLowerCase());
  return {
    gstin: t.match(GSTIN)?.[0] ?? 'unknown',
    month: `${Number(year[1]) + (k < 3 ? 1 : 0)}-${pad(k + 1)}`,
    sales: ['a', 'b', 'c', 'e'].reduce((sum, tag) => sum + (own.get(tag) ?? 0), viaApps),
    fileName,
  };
}

function readGstJson(raw: unknown, fileName: string): GstMonth[] {
  if (Array.isArray(raw)) return raw.flatMap((r) => readGstJson(r, fileName));
  if (!raw || typeof raw !== 'object') return [];
  const r = raw as Record<string, unknown>;
  const sup = r.sup_details as Record<string, { txval?: number }> | undefined;
  const month = readMonth(typeof r.ret_period === 'string' ? r.ret_period : null);
  if (!sup || !month) return Object.values(r).flatMap((v) => (v && typeof v === 'object' ? readGstJson(v, fileName) : []));
  const viaApps = (r.eco_dtls as { eco_reg_sup?: { txval?: number } } | undefined)?.eco_reg_sup?.txval ?? 0;
  const sales = ['osup_det', 'osup_zero', 'osup_nil_exmp', 'osup_nongst'].reduce((n, k) => n + (Number(sup[k]?.txval) || 0), viaApps);
  return [{ gstin: String(r.gstin ?? 'unknown'), month, sales, fileName }];
}

/** A month-by-month summary kept in Excel: one column of months, one of taxable sales. */
function readGstGrid(grid: Cell[][], fileName: string): GstMonth[] {
  const h = grid.findIndex((r) => r.some((c) => /month|period/i.test(String(c ?? ''))) && r.some((c) => /taxable|turnover|outward|sales/i.test(String(c ?? ''))));
  if (h < 0) return [];
  const col = (re: RegExp) => grid[h].findIndex((c) => re.test(String(c ?? '')));
  const [m, s, g] = [col(/month|period/i), col(/taxable|turnover|outward|sales/i), col(/gstin|gst n/i)];
  return grid.slice(h + 1).flatMap((r) => {
    const month = readMonth(r[m]);
    const sales = money(r[s]);
    return month && sales !== null ? [{ gstin: g >= 0 && r[g] ? String(r[g]) : 'unknown', month, sales, fileName }] : [];
  });
}

// ---------------------------------------------------------------------------
// Bank statements
// ---------------------------------------------------------------------------

const HEAD = {
  date: /^(?:txn|transaction|tran|posting|post|value)?\s*\.?\s*date$|^date/i,
  text: /narration|description|particulars|details|remarks/i,
  debit: /debit|withdraw|^dr\.?$|paid out/i,
  credit: /credit|deposit|^cr\.?$|paid in/i,
  balance: /balance/i,
};

/** Rows with a running balance. Kept only when nearly every balance follows from the one before it. */
export function readBankGrid(grid: Cell[][], fileName: string): BankStatement | null {
  const text = (c: Cell) => String(c ?? '').replace(/\s+/g, ' ').trim();
  const h = grid.findIndex((r) => [HEAD.date, HEAD.debit, HEAD.credit, HEAD.balance].every((re) => r.some((c) => re.test(text(c)))));
  if (h < 0) return null;
  const at = (re: RegExp) => grid[h].findIndex((c) => re.test(text(c)));
  const [d, n, dr, cr, b] = [at(HEAD.date), at(HEAD.text), at(HEAD.debit), at(HEAD.credit), at(HEAD.balance)];
  const rows: BankRow[] = [];
  for (const r of grid.slice(h + 1)) {
    const date = readDate(r[d]);
    const balance = money(r[b]);
    if (date && balance !== null) rows.push({ date, narration: n >= 0 ? text(r[n]) : '', debit: Math.abs(money(r[dr]) ?? 0), credit: Math.abs(money(r[cr]) ?? 0), balance });
    else if (!date && rows.length > 0 && n >= 0 && r[n]) rows[rows.length - 1].narration += ` ${text(r[n])}`; // a long narration wraps
  }
  if (rows.length < 3) return null;
  const broken = (list: BankRow[]) => list.flatMap((r, i) => {
    const gap = i === 0 ? 0 : r.balance - (list[i - 1].balance + r.credit - r.debit);
    return Math.abs(gap) > 1 ? [{ date: r.date, gap }] : [];
  });
  // Some banks print the newest row first.
  const [down, up] = [broken(rows), broken([...rows].reverse())];
  const ordered = up.length < down.length ? [...rows].reverse() : rows;
  const breaks = up.length < down.length ? up : down;
  if (breaks.length > Math.max(1, rows.length * 0.1)) return null;
  const top = grid.slice(0, h).flat().map(text).join(' ');
  const account = top.match(/(?:a\/?c|account)\s*(?:no|number|num)?\.?\s*:?\s*([\dx*]{6,20})/i)?.[1] ?? fileName;
  return { account, fileName, rows: ordered, breaks };
}

// ---------------------------------------------------------------------------
// Opening the files
// ---------------------------------------------------------------------------

function csvGrid(text: string): Cell[][] {
  const out: string[][] = [[]];
  let cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',' || c === '\n') { out[out.length - 1].push(cell.replace(/\r$/, '')); cell = ''; if (c === '\n') out.push([]); }
    else cell += c;
  }
  out[out.length - 1].push(cell);
  return out;
}

async function excelGrids(buffer: Uint8Array): Promise<Cell[][][]> {
  const { default: ExcelJS } = await import('exceljs');
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(buffer.slice().buffer as ArrayBuffer);
  return book.worksheets.map((s) => {
    const grid: Cell[][] = [];
    s.eachRow({ includeEmpty: false }, (row) => {
      const cells: Cell[] = [];
      row.eachCell({ includeEmpty: true }, (c, k) => {
        const v = c.value as unknown;
        const plain = v && typeof v === 'object' && !(v instanceof Date) && 'result' in v ? (v as { result: unknown }).result : v;
        cells[k - 1] = typeof plain === 'number' || plain instanceof Date || typeof plain === 'string' ? plain : plain ? c.text : null;
      });
      grid.push(Array.from(cells, (c) => c ?? null));
    });
    return grid;
  });
}

/** The PDF's text, and its rows cut into the columns named by the statement's heading line. */
async function readPdf(buffer: Uint8Array): Promise<{ text: string; grid: Cell[][] }> {
  const { getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const lines: Array<Array<{ s: string; x: number; r: number }>> = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const items = (await (await pdf.getPage(p)).getTextContent()).items.flatMap((i) => ('str' in i && i.str.trim() ? [{ s: i.str.trim(), x: i.transform[4] as number, r: (i.transform[4] as number) + i.width, y: i.transform[5] as number }] : []));
    const page: Array<{ y: number; cells: typeof items }> = [];
    for (const it of items.sort((a, b) => b.y - a.y || a.x - b.x)) {
      const line = page.find((l) => Math.abs(l.y - it.y) <= 2.5);
      if (line) line.cells.push(it); else page.push({ y: it.y, cells: [it] });
    }
    lines.push(...page.map((l) => {
      const joined: Array<{ s: string; x: number; r: number }> = [];
      for (const c of l.cells.sort((a, b) => a.x - b.x)) {
        const prev = joined[joined.length - 1];
        if (prev && c.x - prev.r < 4) { prev.s += ` ${c.s}`; prev.r = c.r; } else joined.push({ s: c.s, x: c.x, r: c.r });
      }
      return joined;
    }));
  }
  const text = lines.map((l) => l.map((c) => c.s).join(' ')).join('\n');
  const h = lines.findIndex((l) => [HEAD.date, HEAD.debit, HEAD.credit, HEAD.balance].every((re) => l.some((c) => re.test(c.s))));
  if (h < 0) return { text, grid: [] };
  const heads = lines[h];
  // A cell belongs to the heading it overlaps most, or else the nearest one.
  const columnOf = (c: { x: number; r: number }) => heads
    .map((k, i) => ({ i, d: Math.max(0, Math.max(k.x, c.x) - Math.min(k.r, c.r)) || -Math.min(k.r - c.x, c.r - k.x) / 1000 }))
    .sort((a, b) => a.d - b.d)[0].i;
  const grid = lines.map((l, i) => {
    if (i < h) return l.map((c) => c.s);
    const row: Cell[] = heads.map(() => null);
    for (const c of l) { const k = i === h ? heads.indexOf(c) : columnOf(c); row[k] = row[k] ? `${row[k]} ${c.s}` : c.s; }
    return row;
  });
  return { text, grid };
}

export async function readProofFiles(files: ProofFile[]): Promise<ProofReading> {
  const out: ProofReading = { gst: [], bank: [], problems: [] };
  for (const { fileName, buffer } of files) {
    try {
      let gst: GstMonth[] = [];
      let bank: BankStatement[] = [];
      if (/\.json$/i.test(fileName)) gst = readGstJson(JSON.parse(new TextDecoder().decode(buffer)), fileName);
      else if (/\.pdf$/i.test(fileName)) {
        const { text, grid } = await readPdf(buffer);
        // One PDF can hold several months, each starting with the form's name.
        gst = text.split(/(?=form\s+gstr-?\s?3b)/i).flatMap((part) => readGstText(part, fileName) ?? []);
        const b = gst.length === 0 && grid.length > 0 ? readBankGrid(grid, fileName) : null;
        if (b) bank = [b];
      } else {
        const grids = /\.csv$/i.test(fileName) ? [csvGrid(new TextDecoder().decode(buffer))] : await excelGrids(buffer);
        bank = grids.flatMap((g) => readBankGrid(g, fileName) ?? []);
        if (bank.length === 0) gst = grids.flatMap((g) => readGstGrid(g, fileName));
      }
      if (gst.length + bank.length === 0) out.problems.push(`${fileName} could not be read as a GST return or a bank statement, or its balances do not add up. It was not used.`);
      out.gst.push(...gst);
      out.bank.push(...bank);
    } catch (e) {
      const locked = e instanceof Error && /password/i.test(`${e.name} ${e.message}`);
      out.problems.push(locked ? `${fileName} is locked with a password. Open it, save a copy without the password and add that.` : `${fileName} could not be opened. It was not used.`);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// Comparing
// ---------------------------------------------------------------------------

/** "FY26" -> April 2025 to March 2026; "Q1 FY26" -> April to June 2025. */
export function monthsOf(period: string): string[] {
  const m = period.match(/^(?:Q([1-4]) )?FY(\d{2})$/);
  if (!m) return [];
  const start = m[1] ? (Number(m[1]) - 1) * 3 : 0;
  return Array.from({ length: m[1] ? 3 : 12 }, (_, i) => {
    const k = start + i + 3;
    return `${2000 + Number(m[2]) - 1 + Math.floor(k / 12)}-${pad((k % 12) + 1)}`;
  });
}

const monthName = (m: string) => `${MONTHS[Number(m.slice(5)) - 1].replace(/^./, (c) => c.toUpperCase())} ${m.slice(0, 4)}`;
const listMonths = (ms: string[]) => (ms.length > 4 ? `${ms.length} months, from ${monthName(ms[0])}` : ms.map(monthName).join(', '));

// Money that comes in without a sale.
const NOT_SALES = /\b(?:loan|od|overdraft|disburs\w*|reversal|reversed|rev|returned|refund|interest|int|fd|fixed deposit|mutual fund|redemption|share (?:capital|application)|equity|ccps|capital|investment|self|own a\/?c|own account|sweep|contra)\b/i;

/** Money received from sales each month. Transfers between the company's own accounts are left out. */
export function bankReceipts(statements: BankStatement[]): { months: Set<string>; byMonth: Map<string, number>; leftOut: number } {
  const seen = new Set<string>();
  const rows = statements.flatMap((s) => s.rows.flatMap((r) => {
    const key = [s.account, r.date, r.debit, r.credit, r.balance, r.narration].join('|');
    if (seen.has(key)) return []; // the same rows in two overlapping files
    seen.add(key);
    return [{ ...r, account: s.account }];
  }));
  const paidOut = rows.filter((r) => r.debit > 0);
  const used = new Set<(typeof rows)[number]>();
  const byMonth = new Map<string, number>();
  let leftOut = 0;
  for (const r of rows.filter((x) => x.credit > 0)) {
    const own = paidOut.find((p) => p.account !== r.account && p.date === r.date && p.debit === r.credit && !used.has(p));
    if (own) used.add(own);
    if (own || NOT_SALES.test(r.narration)) { leftOut += r.credit; continue; }
    byMonth.set(r.date.slice(0, 7), (byMonth.get(r.date.slice(0, 7)) ?? 0) + r.credit);
  }
  // A month counts as covered when it lies between the first and last entry of an account.
  const months = new Set<string>();
  for (const s of statements) {
    const last = s.rows[s.rows.length - 1].date.slice(0, 7);
    let [y, m] = s.rows[0].date.split('-').map(Number);
    while (`${y}-${pad(m)}` <= last) { months.add(`${y}-${pad(m)}`); m += 1; if (m > 12) { m = 1; y += 1; } }
  }
  return { months, byMonth, leftOut };
}

export function checkProof(proof: ProofReading, accountFacts: ExtractedDocumentFact[]): { checks: ProofCheck[]; notes: string[] } {
  const checks: ProofCheck[] = [];
  const notes = [...proof.problems];
  if (proof.gst.length + proof.bank.length === 0) return { checks, notes };

  const revenue = new Map<string, number>();
  for (const f of accountFacts) {
    if (f.metricCategory === 'revenue' && f.inrCrores !== null && f.inrCrores > 0 && monthsOf(f.period).length > 0 && !revenue.has(f.period)) revenue.set(f.period, f.inrCrores * 10_000_000);
  }
  if (revenue.size === 0) notes.push('The accounts give no rupee revenue for a full year or quarter, so GST returns and bank statements had nothing to be compared with.');

  const add = (source: ProofCheck['source'], covered: Set<string>, total: (months: string[]) => number, judge: (rev: number, sum: number, period: string) => Omit<ProofCheck, 'source' | 'period' | 'accounts' | 'proof'>) => {
    // The fullest year first; quarters only where no year is covered.
    const ready = [...revenue].filter(([p]) => monthsOf(p).every((m) => covered.has(m)));
    const years = ready.filter(([p]) => p.startsWith('FY'));
    for (const [period, rev] of years.length > 0 ? years : ready) {
      const sum = total(monthsOf(period));
      checks.push({ source, period, accounts: crores(rev), proof: crores(sum), ...judge(rev, sum, period) });
    }
    if (ready.length > 0) return;
    const best = [...revenue].map(([p, rev]) => ({ p, rev, missing: monthsOf(p).filter((m) => !covered.has(m)) })).sort((a, b) => a.missing.length - b.missing.length)[0];
    if (best) checks.push({ source, period: best.p, status: 'cannot', accounts: crores(best.rev), proof: 'not complete', detail: `Missing ${listMonths(best.missing)}. Ask for these to compare ${best.p}.`, question: null, possibleReason: null });
  };

  if (proof.gst.length > 0) {
    // A revised or repeated return for the same number and month replaces the earlier one.
    const latest = new Map(proof.gst.map((g) => [`${g.gstin}|${g.month}`, g]));
    const numbers = [...new Set([...latest.values()].map((g) => g.gstin))];
    const months = [...new Set([...latest.values()].map((g) => g.month))];
    const covered = new Set(months.filter((m) => numbers.every((n) => latest.has(`${n}|${m}`))));
    add('GST returns', covered, (ms) => [...latest.values()].filter((g) => ms.includes(g.month)).reduce((n, g) => n + g.sales, 0), (rev, sum, period) => {
      const gap = sum / rev - 1;
      const detail = `Sales declared in ${monthsOf(period).length} months of GST returns, before tax.`;
      if (Math.abs(gap) <= 0.08) return { status: 'agrees', detail, question: null, possibleReason: null };
      return {
        status: 'differs', detail,
        question: `Your accounts show ${crores(rev)} of revenue for ${period}, but your GST returns add up to ${crores(sum)} of sales. What explains the difference of ${crores(Math.abs(sum - rev))}?`,
        possibleReason: gap < 0
          ? 'A GST number may be missing, or some income is not covered by GST. If not, the accounts may show sales that were never declared.'
          : 'GST counts stock sent to the company’s own branches in other states, and sales before some discounts and returns.',
      };
    });
    notes.push(`The GST returns cover ${numbers.length} GST ${numbers.length === 1 ? 'number' : 'numbers'}. Ask whether the company has others.`);
  }

  if (proof.bank.length > 0) {
    const { months, byMonth, leftOut } = bankReceipts(proof.bank);
    add('Bank statements', months, (ms) => ms.reduce((n, m) => n + (byMonth.get(m) ?? 0), 0), (rev, sum, period) => {
      const detail = `Money received from customers over ${monthsOf(period).length} months. This includes the GST they paid, so it should be higher than revenue.`;
      if (sum >= rev * 0.9 && sum <= rev * 1.6) return { status: 'agrees', detail, question: null, possibleReason: null };
      const low = sum < rev;
      return {
        status: 'differs', detail,
        question: low
          ? `Your accounts show ${crores(rev)} of revenue for ${period}, but only ${crores(sum)} reached the bank. Where is the other ${crores(rev - sum)}?`
          : `${crores(sum)} came into the bank in ${period}, far more than the ${crores(rev)} of revenue in your accounts. What is the rest?`,
        possibleReason: low
          ? 'Another bank account may be missing, customers may not have paid yet, or marketplaces kept their fees before paying out.'
          : 'It may be customers’ money passed on to sellers, or loans and investments the statement does not name.',
      };
    });
    if (leftOut > 0) notes.push(`${crores(leftOut)} of bank receipts was left out because it looks like loans, refunds, interest, investment or transfers between the company’s own accounts.`);
    for (const s of proof.bank) for (const b of s.breaks) {
      notes.push(`In ${s.fileName}, the balance on ${b.date.split('-').reverse().join('/')} does not follow from the row before it (off by ₹${Math.abs(Math.round(b.gap)).toLocaleString('en-IN')}). A row may be missing or changed, so look at the original.`);
    }
  }
  return { checks, notes };
}
