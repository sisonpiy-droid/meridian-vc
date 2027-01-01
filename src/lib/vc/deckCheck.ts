// Compare one pitch deck with one set of accounts. Pure: reads the two files, stores nothing, calls no AI.

import { PLAIN, plainGap, plainMetric, plainValue } from './plainValue';
import { checkProof, readProofFiles, type ProofCheck, type ProofReading } from './proof';
import { findDeckConflicts, type DeckConflict } from './selfCheck';
import { runContradictionEngine, type ContradictionEngineResult } from './contradictionEngine';
import {
  ingestDocumentBuffer,
  normalizeMonetaryAmount,
  type ExtractedDocumentFact,
  type ImagePageReader,
  type StoredDealDocument,
  type SupportedDocCurrency,
} from './documentIngestor';

export { plainMetric };

export interface DeckCheckFile { fileName: string; buffer: Uint8Array; mimeType?: string }

export interface DeckCheckResult {
  report: ContradictionEngineResult;
  facts: ExtractedDocumentFact[];
  deck: StoredDealDocument;
  accounts: StoredDealDocument[];
  /** Deck figures left out of the comparison, and why. */
  notCompared: Map<string, string>;
  /** Set when one file never names a currency and the other file's currency was used for it. */
  assumedCurrency: { fileName: string; currency: SupportedDocCurrency } | null;
  /** Pages of the deck that give two figures for the same thing. */
  conflicts: Array<DeckConflict<ExtractedDocumentFact>>;
  /** The accounts against GST returns and bank statements, when those were added. */
  proof: { checks: ProofCheck[]; notes: string[] };
}

const NAMES_A_CURRENCY = /₹|\$|€|£|\b(?:INR|Rs|USD|EUR|GBP|SGD|AED|JPY|crores?|cr|lakhs?|lacs?)\b/i;
const namesCurrency = (doc: StoredDealDocument) => doc.segments.some((s) => NAMES_A_CURRENCY.test(s.text));

export interface DeckReading {
  deck: StoredDealDocument;
  accounts: StoredDealDocument[];
  deckFacts: ExtractedDocumentFact[];
  accountFacts: ExtractedDocumentFact[];
  assumedCurrency: DeckCheckResult['assumedCurrency'];
  proof: ProofReading | null;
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
  /** GST returns and bank statements. */
  proof?: DeckCheckFile[];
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

  return { deck: deck.document, accounts: books.map((b) => b.document), deckFacts: deck.facts, accountFacts: books.flatMap((b) => b.facts), assumedCurrency, proof: input.proof?.length ? await readProofFiles(input.proof) : null };
}

const near = (a: ExtractedDocumentFact, b: ExtractedDocumentFact, pct = 1, money = 0.035) =>
  a.normalizedUnit === b.normalizedUnit && a.currency === b.currency && b.normalizedValue !== 0 &&
  (a.normalizedUnit === 'PCT' ? Math.abs(a.normalizedValue - b.normalizedValue) < pct : Math.abs(a.normalizedValue / b.normalizedValue - 1) < money);

/**
 * A mismatch is an accusation, so it is made only when the deck is clear about what the figure is.
 * Everything else is listed as not compared, with the reason.
 */
export async function compareFairly(reading: { dealRoomId: string; deckFacts: ExtractedDocumentFact[]; accountFacts: ExtractedDocumentFact[]; aiNotes?: boolean }) {
  const { accountFacts } = reading;
  const notCompared = new Map<string, string>();
  const adjusted = (f: ExtractedDocumentFact) => /adjusted/i.test(f.accountingBasis);

  const deckFacts = reading.deckFacts.map((f) => {
    if (f.onePart) {
      notCompared.set(f.id, 'It looks like a figure for one part of the business, not the whole company.');
      return f;
    }
    if (f.periodStated !== false) return f;
    // The figure does not name its period. Accept only a close match with one of them, since any will do; never accuse.
    const match = accountFacts.find((a) => a.metricCategory === f.metricCategory && near(f, a, 0.3, 0.01) && !adjusted(f));
    if (match) return { ...f, period: match.period, periodKind: match.periodKind };
    notCompared.set(f.id, 'The deck does not say which period this is for.');
    return f;
  });

  // When a deck states a group-wide figure, its other figures for that metric and period are parts of the business.
  const whole = /\bconsolidated\b|\bgroup[\s-]level\b/i;
  for (const f of deckFacts) {
    if (!whole.test(f.rawQuote) && deckFacts.some((g) => g.metricCategory === f.metricCategory && g.normalizedUnit === f.normalizedUnit && g.period === f.period && whole.test(g.rawQuote))) {
      notCompared.set(f.id, 'It looks like a figure for one part of the business, not the whole company.');
    }
  }

  const facts = [...deckFacts, ...accountFacts];
  const compare = (ai = false) => runContradictionEngine({ dealRoomId: reading.dealRoomId, facts: facts.filter((f) => !notCompared.has(f.id)), enableAiEnrichment: ai });
  let report = await compare();

  // Several different deck figures for one metric and period: if one agrees with the accounts, the others describe
  // something else; if none does, the deck is unclear. Either way it is not a mismatch.
  const byId = new Map(deckFacts.map((f) => [f.id, f]));
  const key = (f: ExtractedDocumentFact) => [f.metricCategory, f.normalizedUnit, f.period, f.metricLabel].join('|');
  const agreedKeys = new Set(report.reconciledMatches.flatMap((m) => { const f = byId.get(m.claimA.factId); return f && !adjusted(f) ? [key(f)] : []; }));
  let changed = false;
  for (const c of report.contradictions) {
    const f = byId.get(c.claimA.factId);
    if (!f || notCompared.has(f.id)) continue;
    const others = deckFacts.filter((g) => g.id !== f.id && key(g) === key(f) && !notCompared.has(g.id) && !near(g, f));
    const why = adjusted(f) && f.normalizedUnit === 'PCT'
      ? 'It is a percentage based on adjusted figures, which the accounts do not show.'
      : agreedKeys.has(key(f))
      ? 'Another page of the deck gives a different figure, and that one matches the accounts.'
      : others.length > 0 ? 'The deck gives several different figures for this, so it is not clear which one to compare.' : null;
    if (why) {
      for (const g of agreedKeys.has(key(f)) ? [f] : [f, ...others]) notCompared.set(g.id, why);
      changed = true;
    }
  }
  if (changed || reading.aiNotes) report = await compare(reading.aiNotes);
  return { notCompared, report, facts, deckFacts };
}

export async function compareDeckWithAccounts(reading: DeckReading): Promise<DeckCheckResult> {
  const { accountFacts } = reading;
  const { notCompared, report, facts, deckFacts } = await compareFairly({ dealRoomId: 'deck-check', deckFacts: reading.deckFacts, accountFacts });
  const conflicts = findDeckConflicts(deckFacts);
  const proof = reading.proof ? checkProof(reading.proof, accountFacts) : { checks: [], notes: [] };
  return { notCompared, report, facts, deck: reading.deck, accounts: reading.accounts, assumedCurrency: reading.assumedCurrency, conflicts, proof };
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
  /** The deck against itself. */
  deckConflicts: Array<{ metric: string; first: DeckCheckSide; second: DeckCheckSide; note: string | null; question: string }>;
  /** The accounts against GST returns and bank statements. */
  proofChecks: ProofCheck[];
  notes: string[];
}


export function summariseDeckCheck(result: DeckCheckResult): DeckCheckSummary {
  const { report, facts, deck } = result;
  // "P&L!D5 & P&L!D6" reads as "P&L sheet, cells D5 and D6".
  const plainWhere = (loc: string) => {
    const cells = [...loc.matchAll(/([^!&+]+(?:&[^!&+]+)?)!([A-Z]+\d+)/g)].map((m) => ({ sheet: m[1].trim(), cell: m[2] }));
    if (cells.length === 0) return loc;
    return `${cells[0].sheet} sheet, ${cells.length > 1 ? 'cells' : 'cell'} ${cells.map((x) => x.cell).join(' and ')}`;
  };
  const side = (c: { rawValueFormatted: string; period: string; sourceLocation: string; rawQuote: string; inrCrores: number | null }): DeckCheckSide => ({
    value: plainValue(c),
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
    const otherIncome = facts.find((f) => f.id === c.claimB.factId)?.otherIncomeCrores;
    const includesOtherIncome = otherIncome && c.claimA.inrCrores && c.claimB.inrCrores !== null && Math.abs((c.claimB.inrCrores + otherIncome) / c.claimA.inrCrores - 1) < 0.01;
    const possibleReason = includesOtherIncome
      ? `The deck’s EBITDA appears to include other income of ₹${otherIncome.toLocaleString('en-IN')} Cr, such as interest on deposits. That is not earned by the business itself.`
      : gmv
      ? 'The deck figure equals GMV in the accounts, which is the value of all orders and not the company’s own revenue.'
      : c.claimA.periodKind === 'run_rate'
        ? 'The deck figure is a run rate (a recent month multiplied up), while the accounts show what was earned over the year.'
        : c.metricCategory === 'gross_margin'
          ? 'The deck may leave out costs such as packaging, delivery or payment fees.'
          : /adjusted/i.test(c.claimA.accountingBasis)
            ? 'The deck uses an adjusted figure, which adds back or removes some costs. Ask for the bridge between the two.'
            : null;
    const gap = plainGap(c.quantitativeDelta);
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

  const shown = (f: ExtractedDocumentFact) => side({ ...f, rawValueFormatted: f.nativeAmount?.formattedNative ?? `${f.rawValue}${f.rawUnit === '%' ? '%' : ` ${f.rawUnit}`}` });
  const deckConflicts = result.conflicts.map(({ first, second }) => {
    const metric = named(plainMetric(first.metricCategory, first.metricLabel), first.accountingBasis);
    const [a, b] = [shown(first), shown(second)];
    const right = [first, second].findIndex((f) => settled.has(f.id));
    return {
      metric, first: a, second: b,
      note: right < 0 ? null : `The accounts match ${(right === 0 ? a : b).where}.`,
      question: `${a.where} of your deck gives ${metric.replace(/^[A-Z](?=[a-z])/, (m) => m.toLowerCase())} for ${a.period} as ${a.value}, and ${b.where} gives ${b.value}. Which one is right, and why do they differ?`,
    };
  });
  const inConflict = new Set(result.conflicts.flatMap((c) => [c.first.id, c.second.id]));

  const compared = new Set([...report.contradictions, ...report.reconciledMatches].map((m) => m.claimA.factId));
  const notCompared = facts
    .filter((f) => f.documentId === deck.id && !compared.has(f.id) && !inConflict.has(f.id))
    .map((f) => ({
      metric: named(plainMetric(f.metricCategory, f.metricLabel), f.accountingBasis),
      deck: shown(f),
      why: result.notCompared.get(f.id)
        ?? (report.fxReconciliationRequired.some((x) => x.claimA.factId === f.id || x.claimB.factId === f.id)
        ? 'The deck and the accounts use different currencies.'
        : 'The accounts have no matching figure for the same period.'),
    }));

  const notes: string[] = [...result.proof.notes];
  if (result.assumedCurrency) notes.push(`${result.assumedCurrency.fileName} does not name a currency, so ${result.assumedCurrency.currency} was assumed from the other file.`);
  if (report.reconciledMatches.some((m) => /do not state their unit/.test(m.reconciliationNote))) notes.push('The accounts do not say whether figures are in rupees, lakhs or crores. They match the deck once a unit is assumed, so confirm it.');
  for (const doc of [result.deck, ...result.accounts]) {
    notes.push(...doc.warnings.filter((w) => /could not be read reliably/.test(w)));
    if (doc.extractionStatus === 'partial') notes.push(`Some pages of ${doc.fileName} are images with no readable text, so figures on them were not checked.`);
  }
  if ([deck, ...result.accounts].some((d) => d.segments.some((g) => g.fromImage))) {
    notes.push('Some pages were pictures. Their figures were read automatically and confirmed by eye.');
  }
  return { files: { deck: deck.fileName, accounts: result.accounts.map((a) => a.fileName) }, mismatches, agreed, notCompared, deckConflicts, proofChecks: result.proof.checks, notes };
}
