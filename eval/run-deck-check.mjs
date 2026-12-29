// Scores the deck-against-accounts check. Run: npm run eval:deck
import ExcelJS from 'exceljs';
import PptxGenJS from 'pptxgenjs';
import { checkDeckAgainstAccounts } from '../src/lib/vc/deckCheck.ts';
import { CASES } from './deck-check-cases.mjs';

async function pptx(slides) {
  const p = new PptxGenJS();
  for (const lines of slides) { const s = p.addSlide(); lines.forEach((t, i) => s.addText(t, { x: 0.5, y: 0.3 + i * 0.5, w: 9, h: 0.4 })); }
  return Buffer.from(await p.write({ outputType: 'nodebuffer' }));
}
async function xlsx(sheets) {
  const w = new ExcelJS.Workbook();
  for (const [name, rows] of Object.entries(sheets)) { const s = w.addWorksheet(name); rows.forEach((r) => s.addRow(r)); }
  return Buffer.from(await w.xlsx.writeBuffer());
}
export async function runCase(c) {
  const { report: r, facts } = await checkDeckAgainstAccounts({
    deck: { fileName: 'deck.pptx', buffer: await pptx(c.deck) },
    accounts: { fileName: 'accounts.xlsx', buffer: await xlsx(c.accounts) },
  });
  const found = [...new Set(r.contradictions.map((x) => (x.metricLabel === 'ARR vs Recognized Revenue' ? 'revenue' : x.metricCategory)))];
  return { found, missed: c.expect.filter((e) => !found.includes(e)), falseAlarms: found.filter((f) => !c.expect.includes(f)), facts };
}
export async function score(set) {
  const cases = CASES.filter((c) => !set || c.set === set);
  const out = { cases: cases.length, planted: 0, caught: 0, falseAlarms: 0, problems: [] };
  for (const c of cases) {
    const r = await runCase(c);
    out.planted += c.expect.length; out.caught += c.expect.length - r.missed.length; out.falseAlarms += r.falseAlarms.length;
    if (r.missed.length || r.falseAlarms.length) out.problems.push({ name: c.name, missed: r.missed, falseAlarms: r.falseAlarms, facts: r.facts.map((f) => `${f.docCategory}:${f.metricCategory}=${f.normalizedValue}${f.normalizedUnit}@${f.period}`) });
  }
  return out;
}
if (process.argv[1]?.endsWith('run-deck-check.mjs')) {
  for (const set of [...new Set(CASES.map((c) => c.set))]) {
    const s = await score(set);
    console.log(`${set}: caught ${s.caught}/${s.planted} planted mismatches, ${s.falseAlarms} false alarms, ${s.cases} deals`);
    for (const p of s.problems) console.log('  ', JSON.stringify(p));
  }
}
