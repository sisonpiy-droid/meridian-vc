// What a startup's newest files say that its older files did not. Compares like with like: a deck with an older deck,
// accounts with older accounts. Deck against accounts is a mismatch, and the deal room lists those separately.

import { plainMetric, plainValue } from './plainValue';
import { clearFigures, sameValue, type Figure } from './selfCheck';

export interface ChangeDoc { id: string; fileName: string; docCategory: string; version: number; uploadedAt: string }
export interface ChangeSide { value: string; file: string; date: string; where: string }
export interface StartupChange {
  kind: 'restated' | 'moved' | 'dropped';
  metric: string;
  period: string;
  before: ChangeSide;
  after: ChangeSide | null;
  question: string;
}

const ACCOUNTS = new Set(['financial_model', 'management_accounts']);
// These describe "now", so the newest figure is compared with the last one whatever period each names.
const NOW = new Set(['runway', 'cash_burn', 'customer_count']);
const ORDER = { restated: 0, moved: 1, dropped: 2 };

/** `docs` newest first, as the deal room keeps them. */
export function findChanges(docs: ChangeDoc[], facts: Figure[]): StartupChange[] {
  const oldestFirst = [...docs].reverse();
  const name = (d: ChangeDoc) => (docs.some((o) => o.id !== d.id && o.fileName === d.fileName) ? `${d.fileName} (version ${d.version})` : d.fileName);
  const side = (f: Figure, d: ChangeDoc): ChangeSide => ({
    value: plainValue({ rawValueFormatted: f.nativeAmount?.formattedNative ?? (f.normalizedUnit === 'PCT' ? `${f.normalizedValue}%` : `${f.normalizedValue.toLocaleString('en-IN')}${f.metricCategory === 'runway' ? ' months' : ''}`), inrCrores: f.inrCrores }),
    file: name(d), date: d.uploadedAt.slice(0, 10), where: f.sourceLocation.split(' · ').slice(1).join(' · '),
  });
  const out: StartupChange[] = [];

  for (const books of [false, true]) {
    const group = oldestFirst.filter((d) => ACCOUNTS.has(d.docCategory) === books);
    const last = new Map<string, { f: Figure; d: ChangeDoc }>();
    for (const d of group) {
      const own = facts.filter((f) => f.documentId === d.id);
      const now = [...clearFigures(own)].map(([key, f]) => ({ f, key: NOW.has(f.metricCategory) ? `now|${f.metricCategory}|${f.metricLabel}` : key }));
      for (const { f, key } of now) {
        const prev = last.get(key);
        if (prev && !sameValue(prev.f, f)) {
          const moving = NOW.has(f.metricCategory);
          const [before, after] = [side(prev.f, prev.d), side(f, d)];
          const metric = plainMetric(f.metricCategory, f.metricLabel);
          out.push({
            kind: moving ? 'moved' : 'restated', metric, period: moving ? '' : f.period, before, after,
            question: moving
              ? `${metric} was ${before.value} in ${before.file} and is ${after.value} in ${after.file}. What changed?`
              : `${before.file} gave ${metric.replace(/^[A-Z](?=[a-z])/, (m) => m.toLowerCase())} for ${f.period} as ${before.value}. ${after.file} now gives ${after.value} for the same period. Why did it change?`,
          });
        }
        last.set(key, { f, d });
      }
    }
    // A figure the last deck showed and the newest one leaves out. Founders rarely drop a number that is going well.
    const same = group.filter((d) => d.docCategory === group[group.length - 1]?.docCategory);
    const [prev, newest] = same.slice(-2);
    if (!books && newest && prev) {
      const has = new Set(facts.filter((f) => f.documentId === newest.id).map((f) => f.metricLabel));
      const gone = new Map(facts.filter((f) => f.documentId === prev.id && !has.has(f.metricLabel)).map((f) => [f.metricLabel, f]));
      if (has.size > 0) for (const f of gone.values()) {
        const metric = plainMetric(f.metricCategory, f.metricLabel);
        const before = side(f, prev);
        out.push({ kind: 'dropped', metric, period: f.period, before, after: null, question: `${before.file} showed ${metric.replace(/^[A-Z](?=[a-z])/, (m) => m.toLowerCase())} of ${before.value}. ${name(newest)} no longer shows it. What is it now?` });
      }
    }
  }
  return out.sort((a, b) => ORDER[a.kind] - ORDER[b.kind]);
}
