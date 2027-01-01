import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import { bankReceipts, checkProof, monthsOf, readBankGrid, readDate, readProofFiles } from '../src/lib/vc/proof.ts';
import { clearFigures, findDeckConflicts } from '../src/lib/vc/selfCheck.ts';
import { findChanges } from '../src/lib/vc/changes.ts';
import { ingestDocumentBuffer } from '../src/lib/vc/documentIngestor.ts';
import { refreshRoomMismatches } from '../src/lib/vc/roomMismatches.ts';

const CR = 10_000_000;
const text = (fileName, t) => ({ fileName, buffer: new TextEncoder().encode(t) });
const revenue = (period, inrCrores) => ({ metricCategory: 'revenue', period, inrCrores });
const pdf = async (rowsPerPage) => {
  const doc = await PDFDocument.create();
  for (const rows of rowsPerPage) { const page = doc.addPage([700, 900]); for (const [t, x, y] of rows) page.drawText(t, { x, y, size: 8 }); }
  return doc.save();
};
// Laid out as the GST site prints it: long row names wrap, with the amounts beside the middle line.
const gstPage = (year, period, a, { gstin = '29ABCDE1234F1Z5', zero = '0.00', nil = '0.00', purchases = '77,777.00', viaApp = '0.00' } = {}) => [
  ['Form GSTR-3B', 300, 860], ['[See rule 61(5)]', 300, 848], ['Year', 480, 830], [year, 560, 830], ['Period', 480, 818], [period, 560, 818],
  ['1. GSTIN of the supplier', 40, 800], [gstin, 300, 800], ['2(a). Legal name of the registered person', 40, 788], ['Kesar Foods Private Limited', 300, 788],
  ['3.1 Details of Outward supplies and inward supplies liable to reverse charge', 40, 760], ['Nature of Supplies', 40, 745], ['Total taxable value', 300, 745], ['Integrated tax', 400, 745],
  ['(a) Outward taxable supplies (other than zero rated,', 40, 730], [a, 300, 725], ['100.00', 400, 725], ['nil rated and exempted)', 40, 720],
  ['(b) Outward taxable supplies (zero rated)', 40, 705], [zero, 300, 705], ['0.00', 400, 705],
  ['(c ) Other outward supplies (nil rated, exempted)', 40, 690], [nil, 300, 690],
  ['(d) Inward supplies (liable to reverse charge)', 40, 675], [purchases, 300, 675], ['(e) Non-GST outward supplies', 40, 660], ['0.00', 300, 660],
  ['3.1.1 Details of Supplies notified under section 9(5) of the CGST Act, 2017', 40, 640],
  ['(i) Taxable supplies on which electronic commerce operator pays tax u/s 9(5)', 40, 625], ['0.00', 400, 625],
  ['(ii) Taxable supplies made by registered person through electronic', 40, 610], [viaApp, 400, 605], ['commerce operator, on which operator is required to pay tax u/s 9(5)', 40, 600],
  ['3.2 Of the supplies shown in 3.1 (a) above, details of inter-state supplies', 40, 580], ['5,55,555.00', 400, 565],
];
const PERIODS = ['April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'January', 'February', 'March'];

test('GST returns are read as the GST site prints them, and compared with a full year', async () => {
  const buffer = await pdf(PERIODS.map((p) => gstPage('2025-26', p, '2,00,00,000.00', { nil: '10,00,000.00', viaApp: '5,00,000.00' })));
  const read = await readProofFiles([{ fileName: 'gst.pdf', buffer }]);
  assert.deepEqual(read.problems, []);
  assert.deepEqual(read.gst.map((g) => g.month), monthsOf('FY26'));
  assert.equal(read.gst[0].sales, 21_500_000); // purchases and the interstate table are not sales
  const same = checkProof(read, [revenue('FY26', 25.5)]);
  assert.equal(same.checks[0].status, 'agrees');
  const [gap] = checkProof(read, [revenue('FY26', 40)]).checks;
  assert.equal(gap.status, 'differs');
  assert.match(gap.question, /₹40 Cr of revenue for FY26.*₹25\.8 Cr of sales/);
});

test('GST: missing months, a second GST number and JSON files', async () => {
  const json = (gstin, months, txval) => text(`${gstin}.json`, JSON.stringify(months.map((m) => ({ gstin, ret_period: m, sup_details: { osup_det: { txval }, isup_rev: { txval: 999 }, osup_zero: { txval: 0 } } }))));
  const all = monthsOf('FY26').map((m) => m.slice(5) + m.slice(0, 4));
  const short = await readProofFiles([json('29ABCDE1234F1Z5', all.slice(0, 10), CR)]);
  const [c] = checkProof(short, [revenue('FY26', 12)]).checks;
  assert.equal(c.status, 'cannot');
  assert.match(c.detail, /Missing Feb 2026, Mar 2026/);
  const two = await readProofFiles([json('29ABCDE1234F1Z5', all, CR), json('27ABCDE1234F1Z9', all, CR), json('27ABCDE1234F1Z9', all, CR)]);
  const r = checkProof(two, [revenue('FY26', 24)]);
  assert.equal(r.checks[0].status, 'agrees', 'the same return added twice is counted once');
  assert.match(r.notes.join(' '), /cover 2 GST numbers/);
  assert.equal(checkProof(short, [revenue('FY26', 12), revenue('Q1 FY26', 3)]).checks[0].period, 'Q1 FY26');
});

const statement = (perMonth, extra = []) => {
  let balance = 1_000_000;
  const rows = monthsOf('FY26').flatMap((m, i) => [[`${m}-05`, `NEFT CUSTOMER ${i}`, 0, perMonth], [`${m}-20`, 'SALARY', 400_000, 0], ...extra.filter((e) => e[0].startsWith(m))]);
  return rows.sort((a, b) => a[0].localeCompare(b[0])).map(([d, n, dr, cr]) => { balance += cr - dr; const [y, m, day] = d.split('-'); return [`${day}/${m}/${y}`, n, dr ? dr.toFixed(2) : '', cr ? cr.toFixed(2) : '', balance.toFixed(2)]; });
};
const csv = (rows, account = '001234567890') => [`"Statement for Account No: ${account}"`, 'Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance', ...rows.map((r) => r.map((c) => `"${c}"`).join(','))].join('\n');

test('bank statements: customer money is counted, loans and own transfers are not', async () => {
  const loan = ['2025-06-10', 'LOAN DISBURSAL HDFC', 0, 50_000_000];
  const read = await readProofFiles([text('bank.csv', csv(statement(20_000_000, [loan])))]);
  assert.equal(read.bank[0].account, '001234567890');
  const r = checkProof(read, [revenue('FY26', 21)]);
  assert.equal(r.checks[0].status, 'agrees');
  assert.equal(r.checks[0].proof, '₹24 Cr');
  assert.match(r.notes.join(' '), /₹5 Cr of bank receipts was left out/);
  const [low] = checkProof(read, [revenue('FY26', 42)]).checks;
  assert.equal(low.status, 'differs');
  assert.match(low.question, /only ₹24 Cr reached the bank/);

  const a = { account: 'A', fileName: 'a', breaks: [], rows: [{ date: '2025-04-02', narration: 'x', debit: 500, credit: 0, balance: 1 }] };
  const b = { account: 'B', fileName: 'b', breaks: [], rows: [{ date: '2025-04-02', narration: 'NEFT', debit: 0, credit: 500, balance: 1 }, { date: '2025-04-03', narration: 'NEFT CUSTOMER', debit: 0, credit: 70, balance: 1 }] };
  assert.equal(bankReceipts([a, b]).byMonth.get('2025-04'), 70);
});

test('bank statements: newest first, edited rows and files that do not add up', async () => {
  const rows = statement(20_000_000);
  const reversed = await readProofFiles([text('bank.csv', csv([...rows].reverse()))]);
  assert.equal(reversed.bank[0].rows[0].date, '2025-04-05');
  assert.deepEqual(reversed.bank[0].breaks, []);
  const edited = rows.map((r, i) => (i === 6 ? [r[0], r[1], r[2], '90000000.00', r[4]] : r));
  const e = await readProofFiles([text('bank.csv', csv(edited))]);
  assert.match(checkProof(e, [revenue('FY26', 21)]).notes.join(' '), /balance on 05\/07\/2025 does not follow/);
  const nonsense = rows.map((r, i) => [r[0], r[1], r[2], r[3], String(i * 7)]);
  const n = await readProofFiles([text('bank.csv', csv(nonsense))]);
  assert.equal(n.bank.length, 0);
  assert.match(n.problems[0], /balances do not add up/);
  assert.equal(readBankGrid([['a', 'b']], 'x'), null);
});

test('a bank statement PDF is read by its columns', async () => {
  const head = [['Account Number : 50200012345678', 40, 870], ['Date', 40, 850], ['Narration', 100, 850], ['Withdrawal Amt.', 340, 850], ['Deposit Amt.', 440, 850], ['Closing Balance', 540, 850]];
  const rows = statement(20_000_000);
  const right = (s, edge) => edge - s.length * 4.2;
  const pages = [0, 1].map((k) => [...(k === 0 ? head : []), ...rows.slice(k * 12, k * 12 + 12).flatMap(([d, n, dr, cr, b], i) => {
    const y = 830 - i * 24;
    return [[d, 40, y], [n, 100, y], ['REF 0000123', 100, y - 10], ...(dr ? [[dr, right(dr, 400), y]] : []), ...(cr ? [[cr, right(cr, 495), y]] : []), [b, right(b, 605), y]];
  })]);
  const read = await readProofFiles([{ fileName: 'bank.pdf', buffer: await pdf(pages) }]);
  assert.deepEqual(read.problems, []);
  assert.equal(read.bank[0].rows.length, 24);
  assert.deepEqual(read.bank[0].breaks, []);
  assert.equal(checkProof(read, [revenue('FY26', 21)]).checks[0].proof, '₹24 Cr');
});

test('dates and broken files', async () => {
  assert.deepEqual(['03/04/2025', '3-Apr-25', '2025-04-03', '03.04.2025', '3 April 2025', '45/99/2025'].map(readDate), ['2025-04-03', '2025-04-03', '2025-04-03', '2025-04-03', '2025-04-03', null]);
  const r = await readProofFiles([text('x.json', '{bad'), text('notes.csv', 'hello,there')]);
  assert.equal(r.problems.length, 2);
});

const read = async (fileName, t, docCategory = 'pitch_deck', version = 1, day = 1) => {
  const r = await ingestDocumentBuffer({ dealRoomId: 'd', orgId: 'o', uploadedBy: 'u', fileName, buffer: new TextEncoder().encode(t), docCategory });
  return { doc: { ...r.document, version, uploadedAt: `2026-0${day}-01T00:00:00Z` }, facts: r.facts };
};
const fact = (page, value, quote, over = {}) => ({ id: `${page}${value}`, documentId: 'd', metricCategory: 'profitability', metricLabel: 'EBITDA', sourceLocation: `deck.pdf · Page ${page}`, rawQuote: quote, currency: 'INR', normalizedValue: value, normalizedUnit: 'USD_M', inrCrores: value, period: 'FY26', periodKind: 'fy', accountingBasis: 'EBITDA', ...over });

test('a deck that gives two figures for the same thing is caught, parts of a business are not', () => {
  assert.equal(findDeckConflicts([fact(5, 764, 'EBITDA FY26: ₹ 764 Cr'), fact(22, 640, 'Reported EBITDA FY26: ₹ 640 Cr')]).length, 1);
  const fine = [
    [fact(5, 764, 'EBITDA FY26: ₹ 764 Cr'), fact(18, 1501, 'Total Service EBITDA FY26: ₹ 1,501 Cr')],
    [fact(5, 764, 'EBITDA FY26: ₹ 764 Cr'), fact(6, 760, 'EBITDA of ₹760 Cr in FY26')],
    [fact(5, 764, 'EBITDA FY26'), fact(9, 200, 'EBITDA FY26'), fact(9, 440, 'EBITDA FY26')],
    [fact(5, 764, 'EBITDA FY26'), fact(7, 300, 'EBITDA FY26'), fact(8, 100, 'EBITDA FY26')],
    [fact(5, 764, 'EBITDA FY26'), fact(7, 640, 'EBITDA', { periodStated: false })],
    [fact(5, 764, 'EBITDA FY26'), fact(7, 640, 'Adjusted EBITDA FY26', { accountingBasis: 'Adjusted EBITDA' })],
  ];
  for (const f of fine) assert.deepEqual(findDeckConflicts(f), [], f[1].rawQuote);
  assert.equal(clearFigures(fine[2]).size, 0);
});

test('a new file is compared with the older ones', async () => {
  const v1 = await read('deck.txt', 'FY26 revenue: ₹42 Cr\nRunway: 18 months\nGross margin FY26: 61%', 'pitch_deck', 1, 1);
  const books = await read('pnl.csv', 'Rs Cr,FY26\nNet revenue,28.7', 'financial_model', 1, 2);
  const v2 = await read('deck.txt', 'FY26 revenue: ₹38 Cr\nRunway: 11 months', 'pitch_deck', 2, 3);
  const facts = [...v2.facts, ...books.facts, ...v1.facts];
  const changes = findChanges([v2.doc, books.doc, v1.doc], facts);
  assert.deepEqual(changes.map((c) => c.kind), ['restated', 'moved', 'dropped']);
  assert.match(changes[0].question, /deck\.txt \(version 1\) gave .*₹42 Cr.*now gives ₹38 Cr/);
  assert.match(changes[1].question, /18 months.*11 months/);
  assert.equal(changes[2].metric, 'Gross margin');
  // A deck against the accounts is a mismatch, not a change, and two identical decks say nothing.
  assert.deepEqual(findChanges([books.doc, v1.doc], [...books.facts, ...v1.facts]), []);
  const again = await read('deck-new.txt', 'FY26 revenue: ₹42 Cr\nRunway: 18 months\nGross margin FY26: 61%', 'pitch_deck', 1, 3);
  assert.deepEqual(findChanges([again.doc, v1.doc], [...again.facts, ...v1.facts]), []);
});

test('a deal room checks the newest deck only, and keeps what a person decided', async () => {
  const v1 = await read('deck.txt', 'FY26 revenue: ₹42 Cr\nRunway: 18 months', 'pitch_deck', 1, 1);
  const books = await read('pnl.csv', 'Rs Cr,FY26\nNet revenue,36\nRunway (months),11', 'financial_model', 1, 2);
  const room = { id: 'd', documents: [books.doc, v1.doc], extractedFacts: [...books.facts, ...v1.facts], contradictions: [] };
  await refreshRoomMismatches(room);
  assert.deepEqual(room.contradictions.map((c) => c.metricCategory).sort(), ['revenue', 'runway']);
  room.contradictions.find((c) => c.metricCategory === 'runway').resolution = { status: 'founder_queried' };
  const v2 = await read('new deck.txt', 'FY26 revenue: ₹36 Cr\nRunway: 11 months', 'pitch_deck', 1, 3);
  room.documents.unshift(v2.doc); room.extractedFacts.unshift(...v2.facts);
  await refreshRoomMismatches(room);
  assert.deepEqual(room.contradictions, [], 'the corrected deck settles both');
  // The deck check's caution applies here too: a quarterly line is not set against the year.
  const vague = await read('deck3.txt', 'Highlights of the quarter: revenue grew to INR 9 Cr (+3.6% QoQ)', 'pitch_deck', 1, 4);
  room.documents.unshift(vague.doc); room.extractedFacts.unshift(...vague.facts);
  await refreshRoomMismatches(room);
  assert.deepEqual(room.contradictions, []);
});
