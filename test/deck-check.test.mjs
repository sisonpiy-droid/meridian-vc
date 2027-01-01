import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
process.env.ASCENSION_DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-deck-'));
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;
const { NextRequest } = await import('next/server.js');
const { score } = await import('../eval/run-deck-check.mjs');
const { checkDeckAgainstAccounts, summariseDeckCheck } = await import('../src/lib/vc/deckCheck.ts');
const rooms = await import('../src/app/api/deals/rooms/route.ts');
const ic = await import('../src/app/api/ic-workflow/route.ts');
const { resolvePrincipal } = await import('../src/lib/platform/auth.ts');
const { upsertDomainRecord } = await import('../src/lib/platform/store.ts');

const sample = (n) => ({ fileName: n, buffer: new Uint8Array(fs.readFileSync(`public/samples/${n}`)) });
const text = (n, t) => ({ fileName: n, buffer: new TextEncoder().encode(t) });

test('deck check: every known case still scores in full with no false alarms', async () => {
  const s = await score();
  assert.deepEqual(s.problems, []);
});

test('deck check: the example finds exactly the planted mismatches', async () => {
  const data = summariseDeckCheck(await checkDeckAgainstAccounts({ deck: sample('kesar-foods-deck.pptx'), accounts: sample('kesar-foods-accounts.xlsx') }));
  assert.deepEqual(data.mismatches.map((m) => m.metric).sort(), ['Gross margin', 'Revenue', 'Runway']);
  assert.match(data.mismatches.find((m) => m.metric === 'Revenue').possibleReason, /GMV/);
  assert.deepEqual(data.agreed.map((m) => m.metric).sort(), ['Contribution margin', 'Customers']);
});

test('deck check: several accounts files are read together, and a damaged file is reported', async () => {
  const deck = text('deck.pdf.txt', 'FY26 revenue ₹20 Cr\nRunway of 18 months');
  const accounts = [text('pnl.csv', 'Rs Cr,FY26\nNet revenue,12'), text('cash.csv', 'Rs Cr,FY26\nRunway (months),18')];
  const data = summariseDeckCheck(await checkDeckAgainstAccounts({ deck, accounts }));
  assert.deepEqual(data.mismatches.map((m) => m.metric), ['Revenue']);
  assert.match(data.mismatches[0].accounts.where, /pnl\.csv/);
  assert.deepEqual(data.agreed.map((m) => m.metric), ['Runway']);
  const bad = await checkDeckAgainstAccounts({ deck: text('a.pptx', 'not a deck'), accounts });
  assert.equal(bad.deck.extractionStatus, 'error');
});

test('deck check: a picture page is read when a reader is supplied, and says so', async () => {
  const { PDFDocument, StandardFonts } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  pdf.addPage([600, 400]); // no text at all, like an exported slide
  const p2 = pdf.addPage([600, 400]);
  p2.drawText('A growing snacks company in India', { x: 40, y: 300, size: 14, font: await pdf.embedFont(StandardFonts.Helvetica) });
  const deck = { fileName: 'deck.pdf', buffer: await pdf.save() };
  const accounts = text('pnl.csv', 'Rs Cr,FY26\nNet revenue,12');
  const readImagePages = async (_pdf, pages) => {
    assert.deepEqual(pages, [1]);
    return new Map([[1, [{ s: 'FY26', x: 40, y: 200, w: 30 }, { s: 'revenue', x: 74, y: 200, w: 50 }, { s: '₹20', x: 130, y: 200, w: 30 }, { s: 'Cr', x: 164, y: 200, w: 20 }]]]);
  };
  const data = summariseDeckCheck(await checkDeckAgainstAccounts({ deck, accounts, readImagePages }));
  assert.equal(data.mismatches.length, 1);
  assert.match(data.mismatches[0].deck.where, /read from a picture/);
  assert.ok(data.notes.some((n) => /by eye/.test(n)));
});

test('signed-out visitors can neither save nor see stored deals', async () => {
  const req = (url, body) => new NextRequest(`http://localhost${url}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json' } });
  assert.equal((await rooms.POST(req('/api/deals/rooms', { companyName: 'Leaky Co' }))).status, 403);
  assert.equal((await ic.POST(req('/api/ic-workflow', { action: 'cast_human_vote', dealRoomId: 'x', vote: 'approve', rationale: 'y' }))).status, 403);
  const guest = await resolvePrincipal();
  await assert.rejects(upsertDomainRecord(guest, 'deal_room', 'x', {}), /UNAUTHORIZED/);
  assert.deepEqual((await (await rooms.GET(new NextRequest('http://localhost/api/deals/rooms'))).json()).rooms, []);
});

test('PDF accounts: scanned digits are repaired, wrong ones are caught, and the group is preferred', async () => {
  const { dropUnprovenExpenses, readOcrNumber, readPdfPage, untrustedColumns, keepGroupAccounts, periodName } = await import('../src/lib/vc/pdfAccounts.ts');
  assert.equal(readOcrNumber('I 7,292'), 17292);
  assert.equal(readOcrNumber('(2.002)'), -2002);
  assert.equal(readOcrNumber('16 663'), 16663);
  assert.equal(readOcrNumber('ll30>'), null);
  assert.equal(periodName('Quarter ended', 'December 31, 2025'), 'Q3 FY26');
  assert.equal(periodName('quarterended', 'March 31, 2026'), 'Q4 FY26');
  assert.equal(periodName('Year ended', 'March 31, 2026'), 'FY26');
  // Figures from a public quarterly filing, laid out as its scan is.
  const page = (rev) => {
    const at = (s, right, y) => ({ s, x: right - 4 * s.length, y, w: 4 * s.length });
    const rows = [['Revenue from operations', rev, '54,364'], ['Other income', '342', '1.396'], ['Total income (I+II)', '17.634', '55 760'], ['Finance costs', '132', '392'], ['Depreciation and amortisation', '468', '1,597'], ['Total expenses', '17,406', '55, 145'], ['Profit before exceptional items and tax', '228', '615']];
    return [{ s: 'INR crore', x: 500, y: 760, w: 36 }, { s: 'Qua rter ended', x: 280, y: 720, w: 40 }, { s: 'Year ended', x: 440, y: 720, w: 36 }, at('March 31,', 320, 710), at('2026', 316, 702), at('March 31,', 478, 710), at('2026', 470, 702),
      ...rows.flatMap(([label, a, b], i) => [{ s: label, x: 60, y: 680 - i * 8, w: 100 }, at(a, 322, 680 - i * 8), at(b, 490, 680 - i * 8)])];
  };
  const good = readPdfPage(1, page('I 7,292'));
  assert.deepEqual(good.columns, ['Q4 FY26', 'FY26']);
  assert.deepEqual(good.rows[0].values, [17292, 54364]);
  assert.deepEqual(untrustedColumns(good), []);
  assert.deepEqual(untrustedColumns(readPdfPage(1, page('7,292'))), [0]);
  // An expense table that does not add up cannot be used to work out profit.
  const costs = (depreciation) => dropUnprovenExpenses({ ...good, columns: ['FY26'], rows: [['Total income', 100], ['Employee costs', 60], ['Finance costs', 5], ['Depreciation', depreciation], ['Total expenses', 75]].map(([label, v]) => ({ label, values: [v] })) }).rows[3].values[0];
  assert.equal(costs(10), 10);
  assert.equal(costs(1000), null);
  const parent = { ...good, page: 2, rows: [{ label: 'Revenue from operations', values: [2953, 10899] }] };
  assert.deepEqual(keepGroupAccounts([parent, good]).map((t) => t.page), [1]);
});

test('slide layout: numbers go to the label they sit with, and tables need a year', async () => {
  const { pairByPosition } = await import('../src/lib/vc/slideLayout.ts');
  const b = (s, x, y, w = 90, h = 20) => ({ s, x, y, w, h });
  // Three numbers in a row above three labels: reading order would give "Revenue: 18 months".
  assert.deepEqual(
    pairByPosition([b('₹42 Cr', 0, 0), b('61%', 200, 0), b('18 months', 400, 0), b('Revenue', 0, 28), b('Gross margin', 200, 28), b('Runway', 400, 28)]).sort(),
    ['Gross margin: 61%', 'Revenue: ₹42 Cr', 'Runway: 18 months']
  );
  assert.deepEqual(pairByPosition([b('Revenue', 0, 60), b('₹3 Cr', 200, 60), b('₹7 Cr', 400, 60), b('FY25', 200, 20), b('FY26', 400, 20)]), ['Revenue FY25: ₹3 Cr', 'Revenue FY26: ₹7 Cr']);
  assert.deepEqual(pairByPosition([b('Revenue', 0, 60), b('₹3 Cr', 200, 60), b('₹7 Cr', 400, 60)]), []);
  // One unit for the whole table, and quarters kept apart from years.
  assert.deepEqual(pairByPosition([b('₹ Cr', 0, 20), b('EBITDA', 0, 60), b('764', 200, 60), b('(231)', 400, 60), b('FY26', 200, 20), b('Q4FY26', 400, 20)]), ['EBITDA FY26: ₹ 764 Cr', 'EBITDA Q4 FY26: (₹ 231 Cr)']);
});

test('a figure corrected by hand is the one compared', async () => {
  const { readDeckAndAccounts, compareDeckWithAccounts, correctFigure } = await import('../src/lib/vc/deckCheck.ts');
  // "₹28.7 Cr" misread as 328.7: the tenfold false alarm the confirm step exists to stop.
  const reading = await readDeckAndAccounts({ deck: text('deck.txt', 'FY26 revenue: ₹328.7 Cr'), accounts: text('pnl.csv', 'Rs Cr,FY26\nNet revenue,28.7') });
  assert.equal(summariseDeckCheck(await compareDeckWithAccounts(reading)).mismatches.length, 1);
  const fixed = { ...reading, deckFacts: reading.deckFacts.map((f) => correctFigure(f, 28.7)) };
  const after = summariseDeckCheck(await compareDeckWithAccounts(fixed));
  assert.equal(after.mismatches.length, 0);
  assert.equal(after.agreed.length, 1);
});

test('numbers scanned from real filings are read, or refused when unclear', async () => {
  const { readOcrNumber } = await import('../src/lib/vc/pdfAccounts.ts');
  const cases = { '85,479 .44': 85479.44, '24,7 55.26': 24755.26, '1,26,263 48': 126263.48, '188:78': 188.78, '1,635,78': 1635.78, '5,10998': 5109.98, '1.266 43': 1266.43, '(2.002)': -2002, '16 663': 16663, '1,396': 1396, 'll30>': null };
  for (const [raw, value] of Object.entries(cases)) assert.equal(readOcrNumber(raw), value, raw);
});

test('a deck is accused only of what it clearly says', async () => {
  const accounts = text('pnl.csv', 'Rs Cr,FY25,FY26\nRevenue from operations,40,50\nOther income,2,3\nTotal income,42,53\nEmployee costs,20,24\nFinance costs,1,1\nDepreciation,2,2\nOther expenses,15,20\nTotal expenses,38,47\nProfit before tax,4,6');
  const check = async (deck) => summariseDeckCheck(await checkDeckAgainstAccounts({ deck: text('deck.txt', deck), accounts }));
  // Real wordings that each caused a false accusation once.
  for (const deck of [
    'Highlights of the quarter, FY26\nRevenue grew to INR 14 Cr (+3.6% QoQ)',
    'Business segment wise performance, FY26: Revenue: INR 18 Cr',
    'FY26 Adjusted EBITDA margin of our food business: 3.3%',
    'FY26 performance\nGOV grew 33% year-on-year; Net Revenue (Ex-KSA) follows',
    'FY26 update\nEBITDA improved after 1.1 million orders',
  ]) assert.deepEqual((await check(deck)).mismatches, [], deck);
  // A page that opens with its quarter and names an older one to compare: "QoQ" belongs to the first.
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage();
  ['How was the business performance in Q4 FY26?', 'Revenue grew 6% QoQ to INR 20 crore.', 'Losses narrowed from Q3 FY26.'].forEach((line, i) => page.drawText(line, { x: 50, y: 700 - i * 40, size: 12 }));
  const letter = summariseDeckCheck(await checkDeckAgainstAccounts({ deck: { fileName: 'letter.pdf', buffer: await pdf.save() }, accounts: text('pnl.csv', 'Rs Cr,Q4 FY26,FY26\nRevenue from operations,14,50') }));
  assert.deepEqual(letter.mismatches.map((x) => x.accounts.value), ['₹14 Cr']);
  // EBITDA in the accounts is 6 + 1 + 2 - 3 = 6; a deck saying 9 has counted other income.
  const [m] = (await check('FY26 results\nEBITDA: INR 9 Cr')).mismatches;
  assert.match(m.possibleReason, /include other income of ₹3 Cr/);
  assert.equal((await check('FY26 results\nRevenue: INR 62 Cr')).mismatches.length, 1);
  // Some filings list finance costs and depreciation below total expenses: 50 + 3 - 44 - 1 - 2 = 6, so EBITDA is still 6.
  const below = text('pnl.csv', 'Rs Cr,FY26\nRevenue from operations,50\nOther income,3\nTotal income,53\nOther expenses,44\nTotal expenses,44\nFinance costs,1\nDepreciation,2\nProfit before tax,6');
  const same = summariseDeckCheck(await checkDeckAgainstAccounts({ deck: text('deck.txt', 'FY26 results\nEBITDA: INR 6 Cr'), accounts: below }));
  assert.equal(same.agreed.length, 1);
});

test('a number on a picture slide survives a badly read rupee sign', async () => {
  const { readOcrWord } = await import('../src/lib/vc/readImagePages.ts');
  const word = (confidence, ...symbols) => ({ text: symbols.map(([t]) => t).join(''), confidence, symbols: symbols.map(([text, c]) => ({ text, confidence: c })) });
  // Scores as the reader gave them for "₹42", "₹28.7", "₹142" and "₹7Cr" in common fonts.
  assert.equal(readOcrWord(word(44, ['¥', 92], ['4', 97], ['2', 98])), '₹42');
  assert.equal(readOcrWord(word(90, ['X', 98], ['2', 98], ['8', 99], ['.', 99], ['7', 99])), '₹28.7');
  assert.equal(readOcrWord(word(35, ['?', 90], ['1', 98], ['4', 98], ['2', 98])), '₹142');
  assert.equal(readOcrWord(word(40, ['X', 97], ['7', 98], ['C', 98], ['r', 98])), '₹7Cr');
  assert.equal(readOcrWord(word(42, ['4', 91], ['2', 99])), '42');
  assert.equal(readOcrWord(word(30, ['x', 40], ['7', 50])), null);
});

test('a founder update in everyday Indian English is read in full', async () => {
  const { parseFounderUpdateEmail } = await import('../src/lib/vc/portfolio.ts');
  const u = parseFounderUpdateEmail('Monthly revenue Rs 2.1 Cr, growth 3% month on month. Gross margin slipped to 44%. Burn Rs 60 lakh a month, Rs 4.8 Cr in the bank, 8 months of runway.');
  assert.equal(u.parsedMomGrowthPct, 3);
  assert.equal(u.parsedCashM, 48);
  assert.deepEqual(u.missingDisclosures, []);
  assert.equal(parseFounderUpdateEmail('Revenue fell 4% month on month.').parsedMomGrowthPct, -4);
  assert.match(parseFounderUpdateEmail('Burn Rs 60 lakh. Gross margin 40%. 8 months of runway.').missingDisclosures.join(), /lasts 8 months/);
});

test('the investor report keeps a rupee fund in rupees', async () => {
  const { buildLpReportHtml } = await import('../src/lib/vc/exporter.ts');
  const a = { companyName: 'Kesar', sector: 'Snacks', arrM: 25.2, annualizedGrowthPct: 40, runwayMonths: 8, burnMultiple: 1, thesisDriftScore: 28, healthStatus: 'WATCHLIST', recommendation: 'DO_NOT_FOLLOW_ON', recommendedFollowOnM: 0, interventionAgenda: [] };
  const html = buildLpReportHtml({ fund: { fundName: 'F', currency: 'INR', stageFocus: 'Seed', targetTvpi: 3 }, createdAt: '2027-01-02', engineVersion: '1', runId: 'r', traceId: 't', activePortfolioLessons: [], assessments: [a],
    reservePlan: { winnerWeightPct: 75, totalFundSizeM: 36, totalReservePoolM: 14.4, optimizedTvpi: 0.9, baselineTvpi: 1.02, tvpiLiftDelta: -0.12, projectedDpi: 0.5, projectedNetIrrPct: -1.6, powerLawConcentrationPct: 100, allocatedToWinnersM: 0, allocatedToBridgesM: 0, unallocatedDryPowderM: 14.4 } });
  assert.match(html, /₹36\.0 Cr/);
  assert.match(html, /₹25\.2 Cr/);
  assert.doesNotMatch(html.replace(/<style>[\s\S]*<\/style>/, ''), /\$|\+-/);
});
