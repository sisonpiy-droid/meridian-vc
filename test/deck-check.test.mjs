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
