// Compare one pitch deck with one set of accounts. Pure: reads the two files, stores nothing, calls no AI.

import { runContradictionEngine, type ContradictionEngineResult } from './contradictionEngine';
import {
  ingestDocumentBuffer,
  normalizeMonetaryAmount,
  type ExtractedDocumentFact,
  type ImagePageReader,
  type StoredDealDocument,
  type SupportedDocCurrency,
} from './documentIngestor';

export interface DeckCheckFile { fileName: string; buffer: Uint8Array; mimeType?: string }

export interface DeckCheckResult {
  report: ContradictionEngineResult;
  facts: ExtractedDocumentFact[];
  deck: StoredDealDocument;
  accounts: StoredDealDocument[];
  /** Deck figures that describe one part of the business, so they are not compared with company accounts. */
  partOf: Set<string>;
  /** Set when one file never names a currency and the other file's currency was used for it. */
  assumedCurrency: { fileName: string; currency: SupportedDocCurrency } | null;
}

const NAMES_A_CURRENCY = /₹|\$|€|£|\b(?:INR|Rs|USD|EUR|GBP|SGD|AED|JPY|crores?|cr|lakhs?|lacs?)\b/i;
const namesCurrency = (doc: StoredDealDocument) => doc.segments.some((s) => NAMES_A_CURRENCY.test(s.text));

export interface DeckReading {
  deck: StoredDealDocument;
  accounts: StoredDealDocument[];
  deckFacts: ExtractedDocumentFact[];
  accountFacts: ExtractedDocumentFact[];
  assumedCurrency: DeckCheckResult['assumedCurrency'];
}

export const fromPicture = (f: ExtractedDocumentFact): boolean => /read from a picture/.test(f.sourceLocation);

/** Replace a figure with the one a person read off the page. */
export function correctFigure(f: ExtractedDocumentFact, value: number): ExtractedDocumentFact {
  if (!f.nativeAmount) return { ...f, rawValue: value, normalizedValue: value };
  const n = normalizeMonetaryAmount(value, f.rawUnit, f.currency);
  return { ...f, rawValue: value, nativeAmount: n.nativeAmount, normalizedValue: n.normalizedValue, normalizedUnit: n.normalizedUnit, usdMillions: n.usdMillions, inrCrores: n.inrCrores };
}

export async function checkDeckAgainstAccounts(input: Parameters<typeof readDeckAndAccounts>[0]): Promise<DeckCheckResult> {
  return compareDeckWithAccounts(await readDeckAndAccounts(input));
}

/** One deck and one or more accounts files (for example a P&L and a cash report). */
export async function readDeckAndAccounts(input: {
  deck: DeckCheckFile;
  accounts: DeckCheckFile | DeckCheckFile[];
  readImagePages?: ImagePageReader;
}): Promise<DeckReading> {
  const base = { dealRoomId: 'deck-check', orgId: 'none', uploadedBy: 'visitor', readImagePages: input.readImagePages };
  const files = Array.isArray(input.accounts) ? input.accounts : [input.accounts];
  const read = (file: DeckCheckFile, docCategory: 'pitch_deck' | 'financial_model', currencyHint?: SupportedDocCurrency) =>
    ingestDocumentBuffer({ ...base, ...file, docCategory, currencyHint });

  // One at a time: picture pages are memory-hungry.
  let deck = await read(input.deck, 'pitch_deck');
  const books = [];
  for (const file of files) books.push(await read(file, 'financial_model'));

  let assumedCurrency: DeckCheckResult['assumedCurrency'] = null;
  const named = [deck, ...books].find((d) => namesCurrency(d.document));
  if (named) {
    const currency = named.document.detectedCurrency;
    const silent = (d: typeof deck) => !namesCurrency(d.document) && d.document.segments.length > 0;
    if (silent(deck)) {
      deck = await read(input.deck, 'pitch_deck', currency);
      assumedCurrency = { fileName: input.deck.fileName, currency };
    }
    for (const [k, book] of books.entries()) {
      if (!silent(book)) continue;
      books[k] = await read(files[k], 'financial_model', currency);
      assumedCurrency = { fileName: files[k].fileName, currency };
    }
  }

  return { deck: deck.document, accounts: books.map((b) => b.document), deckFacts: deck.facts, accountFacts: books.flatMap((b) => b.facts), assumedCurrency };
}

export async function compareDeckWithAccounts(reading: DeckReading): Promise<DeckCheckResult> {
  const { deckFacts, accountFacts } = reading;
  // When a deck states a group-wide figure, its other figures for that metric and period are parts of the business.
  const whole = /\bconsolidated\b|\bgroup[\s-]level\b/i;
  const partOf = new Set(
    deckFacts
      .filter((f) => !whole.test(f.rawQuote) && deckFacts.some((g) => g.metricCategory === f.metricCategory && g.normalizedUnit === f.normalizedUnit && whole.test(g.rawQuote)))
      .map((f) => f.id)
  );
  const facts = [...deckFacts, ...accountFacts];
  const report = await runContradictionEngine({ dealRoomId: 'deck-check', facts: facts.filter((f) => !partOf.has(f.id)), enableAiEnrichment: false });
  return { partOf, report, facts, deck: reading.deck, accounts: reading.accounts, assumedCurrency: reading.assumedCurrency };
}

// ---------------------------------------------------------------------------
// Plain-language findings for the screen
// ---------------------------------------------------------------------------

export interface DeckCheckSide { value: string; period: string; where: string; quote: string }
export interface DeckCheckMismatch { metric: string; deck: DeckCheckSide; accounts: DeckCheckSide; gap: string; question: string; possibleReason: string | null }
export interface DeckCheckSummary {
  files: { deck: string; accounts: string[] };
  mismatches: DeckCheckMismatch[];
  agreed: Array<{ metric: string; deck: DeckCheckSide; accounts: DeckCheckSide }>;
  notCompared: Array<{ metric: string; deck: DeckCheckSide; why: string }>;
  notes: string[];
}

const PLAIN: Record<string, string> = {
  revenue: 'Revenue', arr: 'Annual recurring revenue', gmv: 'GMV', revenue_growth: 'Revenue growth', gross_margin: 'Gross margin',
  cash_burn: 'Monthly burn', runway: 'Runway', customer_count: 'Customers',
};
export const plainMetric = (category: string, label: string) => PLAIN[category] ?? label.replace(/\s*[(%].*$/, '').replace(/ ([A-Z])([a-z])/g, (_, a, b) => ` ${a.toLowerCase()}${b}`);

export function summariseDeckCheck(result: DeckCheckResult): DeckCheckSummary {
  const { report, facts, deck } = result;
  // "P&L!D5 & P&L!D6" reads as "P&L sheet, cells D5 and D6".
  const plainWhere = (loc: string) => {
    const cells = [...loc.matchAll(/([^!&+]+(?:&[^!&+]+)?)!([A-Z]+\d+)/g)].map((m) => ({ sheet: m[1].trim(), cell: m[2] }));
    if (cells.length === 0) return loc;
    return `${cells[0].sheet} sheet, ${cells.length > 1 ? 'cells' : 'cell'} ${cells.map((x) => x.cell).join(' and ')}`;
  };
  const side = (c: { rawValueFormatted: string; period: string; sourceLocation: string; rawQuote: string; inrCrores: number | null }): DeckCheckSide => ({
    // Both sides in crores, so 42 Cr is never set against 2,870 lakh.
    value: c.inrCrores !== null && Math.abs(c.inrCrores) >= 1 ? `₹${(Math.round(c.inrCrores * 100) / 100).toLocaleString('en-IN')} Cr` : c.rawValueFormatted,
    period: /unspecified/i.test(c.period) ? 'year not stated' : c.period,
    where: plainWhere(c.sourceLocation.split(' · ').slice(1).join(' · ') || c.sourceLocation),
    quote: c.rawQuote,
  });
  const named = (metric: string, basis: string) =>
    /^adjusted/i.test(basis) ? `Adjusted ${metric.replace(/^[A-Z](?=[a-z])/, (m) => m.toLowerCase())}` : metric;
  const seen = new Set<string>();
  const fresh = (key: string) => !seen.has(key) && Boolean(seen.add(key));

  const several = result.accounts.length > 1;
  const settled = new Set(report.reconciledMatches.map((m) => m.claimA.factId));
  const mismatches: DeckCheckMismatch[] = [];
  for (const c of report.contradictions) {
    // Two accounts files can disagree with each other; that is not a claim made by the deck.
    if (c.claimA.documentId !== deck.id || c.claimB.documentId === deck.id) continue;
    if (settled.has(c.claimA.factId) || !fresh(`x|${c.claimA.factId}`)) continue;
    const metric = named(plainMetric(c.metricCategory, c.metricLabel), c.claimA.accountingBasis);
    const d = side(c.claimA);
    const a = side(c.claimB);
    if (several) a.where = `${c.claimB.documentName}, ${a.where}`;
    const gmv = facts.find(
      (f) => f.documentId !== deck.id && f.metricCategory === 'gmv' && c.metricCategory === 'revenue' &&
        f.currency === c.claimA.currency && Math.abs(f.normalizedValue / c.claimA.normalizedValue - 1) < 0.035
    );
    const possibleReason = gmv
      ? 'The deck figure equals GMV in the accounts, which is the value of all orders and not the company’s own revenue.'
      : c.claimA.periodKind === 'run_rate'
        ? 'The deck figure is a run rate (a recent month multiplied up), while the accounts show what was earned over the year.'
        : c.metricCategory === 'gross_margin'
          ? 'The deck may leave out costs such as packaging, delivery or payment fees.'
          : c.metricCategory === 'profitability' && /adjusted/i.test(c.claimA.accountingBasis)
            ? 'The deck uses an adjusted figure, which adds back or removes some costs. Ask for the bridge between the two.'
            : null;
    const q = c.quantitativeDelta;
    const gap = q.unit === 'pp' ? `${q.absDelta} points` : q.unit === 'INR Cr' ? `₹${q.absDelta.toLocaleString('en-IN')} Cr` : q.unit === 'USD M' ? `$${q.absDelta}M` : `${q.absDelta.toLocaleString('en-IN')} ${q.unit}`;
    mismatches.push({
      metric, deck: d, accounts: a, gap, possibleReason,
      question: `${d.where} of your deck gives ${metric.toLowerCase().replace(/gmv|ebitda/, (m) => m.toUpperCase())} as ${d.value}, but the accounts show ${a.value} (${a.where}). What explains the difference of ${gap}?`,
    });
  }
  const order = Object.values(PLAIN);
  const rank = (m: { metric: string }) => (order.indexOf(m.metric) + 1 || order.length + 1);
  mismatches.sort((x, y) => rank(x) - rank(y));

  const agreed = report.reconciledMatches
    .filter((m) => m.claimA.documentId === deck.id && fresh(`a|${m.claimA.factId}`))
    .map((m) => ({ metric: named(plainMetric(m.metricCategory, m.metricLabel), m.claimA.accountingBasis), deck: side(m.claimA), accounts: side(m.claimB) }));

  const compared = new Set([...report.contradictions, ...report.reconciledMatches].map((m) => m.claimA.factId));
  const notCompared = facts
    .filter((f) => f.documentId === deck.id && !compared.has(f.id))
    .map((f) => ({
      metric: named(plainMetric(f.metricCategory, f.metricLabel), f.accountingBasis),
      deck: side({ ...f, rawValueFormatted: f.nativeAmount?.formattedNative ?? `${f.rawValue}${f.rawUnit === '%' ? '%' : ` ${f.rawUnit}`}` }),
      why: result.partOf.has(f.id)
        ? 'It looks like a figure for one part of the business, not the whole company.'
        : report.fxReconciliationRequired.some((x) => x.claimA.factId === f.id || x.claimB.factId === f.id)
        ? 'The deck and the accounts use different currencies.'
        : 'The accounts have no matching figure for the same period.',
    }));

  const notes: string[] = [];
  if (result.assumedCurrency) notes.push(`${result.assumedCurrency.fileName} does not name a currency, so ${result.assumedCurrency.currency} was assumed from the other file.`);
  if (report.reconciledMatches.some((m) => /do not state their unit/.test(m.reconciliationNote))) notes.push('The accounts do not say whether figures are in rupees, lakhs or crores. They match the deck once a unit is assumed, so confirm it.');
  for (const doc of [result.deck, ...result.accounts]) {
    notes.push(...doc.warnings.filter((w) => /could not be read reliably/.test(w)));
    if (doc.extractionStatus === 'partial') notes.push(`Some pages of ${doc.fileName} are images with no readable text, so figures on them were not checked.`);
  }
  if ([deck, ...result.accounts].some((d) => d.segments.some((g) => g.fromImage))) {
    notes.push('Some pages were pictures. Their figures were read automatically and confirmed by eye.');
  }
  return { files: { deck: deck.fileName, accounts: result.accounts.map((a) => a.fileName) }, mismatches, agreed, notCompared, notes };
}
