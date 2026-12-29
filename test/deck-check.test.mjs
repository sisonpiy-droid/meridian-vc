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
const { POST: check } = await import('../src/app/api/deck-check/route.ts');
const rooms = await import('../src/app/api/deals/rooms/route.ts');
const ic = await import('../src/app/api/ic-workflow/route.ts');
const { resolvePrincipal } = await import('../src/lib/platform/auth.ts');
const { upsertDomainRecord } = await import('../src/lib/platform/store.ts');

const sample = (n) => new File([fs.readFileSync(`public/samples/${n}`)], n);
const send = (deck, accounts) => {
  const body = new FormData();
  if (deck) body.append('deck', deck);
  if (accounts) body.append('accounts', accounts);
  return check(new NextRequest('http://localhost/api/deck-check', { method: 'POST', body }));
};

test('deck check: every known case still scores in full with no false alarms', async () => {
  const s = await score();
  assert.deepEqual(s.problems, []);
});

test('deck check: the example finds exactly the planted mismatches', async () => {
  const res = await send(sample('kesar-foods-deck.pptx'), sample('kesar-foods-accounts.xlsx'));
  const data = await res.json();
  assert.equal(res.status, 200, data.error);
  assert.deepEqual(data.mismatches.map((m) => m.metric).sort(), ['Gross margin', 'Revenue', 'Runway']);
  assert.match(data.mismatches.find((m) => m.metric === 'Revenue').possibleReason, /GMV/);
  assert.deepEqual(data.agreed.map((m) => m.metric).sort(), ['Contribution margin', 'Customers']);
});

test('deck check: bad input gets a clear message', async () => {
  assert.equal((await send(null, null)).status, 400);
  assert.equal((await send(new File(['x'], 'a.exe'), sample('kesar-foods-accounts.xlsx'))).status, 400);
  assert.equal((await send(new File(['not a deck'], 'a.pptx'), sample('kesar-foods-accounts.xlsx'))).status, 422);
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
  const { readOcrNumber, readPdfPage, untrustedColumns, keepGroupAccounts, periodName } = await import('../src/lib/vc/pdfAccounts.ts');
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
  const parent = { ...good, page: 2, rows: [{ label: 'Revenue from operations', values: [2953, 10899] }] };
  assert.deepEqual(keepGroupAccounts([parent, good]).map((t) => t.page), [1]);
});
