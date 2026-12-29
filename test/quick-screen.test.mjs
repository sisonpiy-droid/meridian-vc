import assert from 'node:assert/strict';
import test from 'node:test';
const { readPitch, quickScreen, EMPTY_SCREEN } = await import('../src/lib/vc/quickScreen.ts');

test('quick screen reads a rupee pitch and shows its sums', () => {
  const { found, note } = readPitch('Raising ₹3 Cr at a ₹60 Cr valuation. Revenue ₹4 Cr, 52% gross margin. Burning ₹40 lakh a month with ₹1.6 Cr in the bank.', 'INR');
  assert.equal(note, null);
  assert.deepEqual(found, { raise: 3, valuation: 60, revenue: 4, grossMargin: 52, burn: 0.4, cash: 1.6 });
  const { lines, questions } = quickScreen({ ...EMPTY_SCREEN, ...found, customers: 25000, price: 36000 }, { sizeM: 36, currency: 'INR' });
  const v = Object.fromEntries(lines.map((l) => [l.label, l.value]));
  assert.equal(v['Your share'], '4.8%');
  assert.equal(v['Price you pay'], '15.8 times yearly revenue');
  assert.equal(v['Cash left today'], '4 months');
  assert.equal(v['Size of the market'], '₹90 Cr a year'); // 25,000 x ₹36,000, not ₹900 Cr
  assert.equal(v['Sale price that repays your fund'], '₹1,260 Cr');
  assert.deepEqual(questions, []);
});

test('quick screen never guesses: blanks become questions, and another currency is refused', () => {
  const blank = quickScreen(EMPTY_SCREEN, { sizeM: 36, currency: 'INR' });
  assert.equal(blank.lines.length, 0);
  assert.equal(blank.questions.length, 7);
  const usd = readPitch('Raising $2.5M at a $16M valuation', 'INR');
  assert.deepEqual(usd.found, {});
  assert.match(usd.note, /dollars/);
  assert.deepEqual(readPitch('Raising $2.5M at a $16M valuation. MRR $150k', 'USD').found, { raise: 2.5, valuation: 16, revenue: 1.8 });
});

test('a rupee update lands in the fund in crores and lakhs, not ten times too big', async () => {
  const { parseFounderUpdateEmail, toFundUnits } = await import('../src/lib/vc/portfolio.ts');
  const { formatMoneyK, formatMoneyM } = await import('../src/components/formatters.ts');
  const u = parseFounderUpdateEmail('Monthly revenue crossed ₹1.8 Cr. Monthly net burn was ₹24 Lakhs and cash on hand is INR 12.5 Cr.', 'Kesar');
  const f = toFundUnits(u, 'INR');
  assert.equal(formatMoneyM(f.parsedCashM, 'INR', 1), '₹12.5 Cr');
  assert.equal(formatMoneyK(f.parsedMrrK, 'INR'), '₹1.80 Cr');
  assert.equal(formatMoneyK(f.parsedBurnK, 'INR'), '₹24L');
  assert.equal(toFundUnits(u, 'USD').parsedCashM, undefined);
});
