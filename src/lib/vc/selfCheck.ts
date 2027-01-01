// Finds places where one deck gives two different figures for the same thing.

import type { ExtractedDocumentFact } from './documentIngestor';

/** The parts of an extracted figure needed to compare it with another. */
export type Figure = Pick<ExtractedDocumentFact,
  'id' | 'documentId' | 'metricCategory' | 'metricLabel' | 'sourceLocation' | 'rawQuote' | 'currency' | 'nativeAmount' | 'normalizedValue' | 'normalizedUnit' | 'inrCrores' | 'period' | 'periodKind' | 'periodStated' | 'onePart' | 'accountingBasis'>;

export interface DeckConflict<T extends Figure = Figure> { first: T; second: T }

// Growth and contribution margins are quoted for so many parts of a business that two values rarely conflict.
const METRICS = new Set(['revenue', 'arr', 'gmv', 'profitability', 'gross_margin', 'cash_burn', 'runway', 'customer_count']);

const pageOf = (f: Figure) => f.sourceLocation.match(/(?:page|slide)\s+\d+/i)?.[0] ?? f.sourceLocation;

export const sameValue = (a: Figure, b: Figure) =>
  a.normalizedUnit === 'PCT'
    ? Math.abs(a.normalizedValue - b.normalizedValue) < 1
    : Math.abs(a.normalizedValue - b.normalizedValue) <= 0.035 * Math.max(Math.abs(a.normalizedValue), Math.abs(b.normalizedValue));

// Words that do not change what a figure is. "Service EBITDA" keeps "service", so it is never set against "EBITDA".
const NEUTRAL = new Set(('revenue revenues sales turnover net ebitda pat gmv arr profit loss margin margins customers customer clients users paying active burn cash runway months month monthly '
  + 'total reported overall consolidated company annual annually yearly year full quarter for from operations operating services of in at to was is are were the a an our we and with on by as it has have had '
  + 'hit reached crossed closed clocked posted recorded grew rose stood touched delivered generated up over about around nearly almost more than inr rs rupees crore crores cr lakh lakhs lac million mn m k usd '
  + 'fy cy ended ending march adjusted after tax last this').split(' '));
const nameOf = (f: Figure) =>
  [...new Set(f.rawQuote.toLowerCase().replace(/q[1-4]|fy\s*['’]?\d+|['’]s\b/g, ' ').match(/[a-z]{2,}/g) ?? [])].filter((w) => !NEUTRAL.has(w)).sort().join(' ');

function grouped<T extends Figure>(facts: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const f of facts) {
    if (!METRICS.has(f.metricCategory) || f.onePart || f.periodStated === false || f.periodKind === 'run_rate' || /part of/i.test(f.period)) continue;
    const key = [f.metricCategory, f.metricLabel, f.normalizedUnit, f.currency, f.period, /adjusted/i.test(f.accountingBasis), nameOf(f)].join('|');
    groups.set(key, [...(groups.get(key) ?? []), f]);
  }
  return groups;
}

/** Figures one document states once and for all, keyed by what they measure. */
export function clearFigures<T extends Figure>(facts: T[]): Map<string, T> {
  return new Map([...grouped(facts)].filter(([, list]) => list.every((f) => sameValue(f, list[0]))).map(([key, list]) => [key, list[0]]));
}

/**
 * A page that lists several values for one figure is a breakdown by product or segment, so it is left out.
 * So is any figure with three or more different values: that is a deck about parts, not a contradiction.
 */
export function findDeckConflicts<T extends Figure>(deckFacts: T[]): Array<DeckConflict<T>> {
  const out: Array<DeckConflict<T>> = [];
  for (const facts of grouped(deckFacts).values()) {
    if (/unspecified/i.test(facts[0].period)) continue;
    const pages = new Map<string, T[]>();
    for (const f of facts) pages.set(pageOf(f), [...(pages.get(pageOf(f)) ?? []), f]);
    const clear = [...pages.values()].filter((p) => p.every((f) => sameValue(f, p[0]))).map((p) => p[0]);
    const values: T[] = [];
    for (const f of clear) if (!values.some((v) => sameValue(v, f))) values.push(f);
    if (values.length === 2) out.push({ first: values[0], second: values[1] });
  }
  return out;
}
