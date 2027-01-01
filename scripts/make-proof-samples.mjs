// Rebuilds the made-up GST returns and bank statement in public/samples. They fit the accounts, so the example shows
// that the accounts hold up and the deck does not.
import fs from 'node:fs';
const MONTHS = ['042025', '052025', '062025', '072025', '082025', '092025', '102025', '112025', '122025', '012026', '022026', '032026'];
const SALES = [1.9, 1.95, 2.05, 2.1, 2.2, 2.35, 2.9, 2.75, 2.5, 2.4, 2.55, 2.75].map((cr) => Math.round(cr * 1e7)); // 28.4 Cr
const returns = MONTHS.map((ret_period, i) => ({
  gstin: '29AAAAA0000A1Z5', ret_period,
  sup_details: { osup_det: { txval: SALES[i], iamt: Math.round(SALES[i] * 0.12), camt: 0, samt: 0, csamt: 0 }, osup_zero: { txval: 0 }, osup_nil_exmp: { txval: 0 }, isup_rev: { txval: 0 }, osup_nongst: { txval: 0 } },
}));
fs.writeFileSync('public/samples/kesar-foods-gst-returns.json', `${JSON.stringify(returns, null, 1)}\n`);

let balance = 42_000_000;
const rows = [];
const add = (date, text, out, into) => { balance += into - out; rows.push([date, text, out ? out.toFixed(2) : '', into ? into.toFixed(2) : '', balance.toFixed(2)]); };
MONTHS.forEach((m, i) => {
  const [mm, yy] = [m.slice(0, 2), m.slice(2)];
  const paid = Math.round(SALES[i] * 1.12 * 0.97); // customers pay GST on top, and a little is always late
  add(`02/${mm}/${yy}`, 'RENT PEENYA UNIT', 1_200_000, 0);
  add(`07/${mm}/${yy}`, 'NEFT RETAIL DISTRIBUTORS', 0, Math.round(paid * 0.4));
  if (i === 5) add(`12/${mm}/${yy}`, 'LOAN DISBURSAL WORKING CAPITAL', 0, 30_000_000);
  add(`15/${mm}/${yy}`, 'RTGS RAW MATERIAL SUPPLIERS', Math.round(SALES[i] * 0.62), 0);
  add(`21/${mm}/${yy}`, 'UPI AND CARD SETTLEMENT ONLINE STORE', 0, paid - Math.round(paid * 0.4));
  add(`28/${mm}/${yy}`, 'SALARIES AND MARKETING', Math.round(SALES[i] * 0.5), 0);
});
fs.writeFileSync('public/samples/kesar-foods-bank-statement.csv', ['"Kesar Foods (made-up company). Statement for Account No: 000000123456"', 'Date,Narration,Withdrawal Amt.,Deposit Amt.,Closing Balance', ...rows.map((r) => r.join(','))].join('\n'));
