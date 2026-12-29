// A first look at a startup from what the founder said. Uses only figures it is given:
// a blank stays blank and becomes a question, never a typical value.

import { buildNativeMonetaryAmount } from './currencyPolicy';
import { readFigures } from './figureReader';

/** Money is in the fund's unit: crores for rupee funds, millions otherwise. */
export interface QuickScreenInput {
  raise: number | null;
  valuation: number | null;
  cheque: number | null;
  revenue: number | null;
  grossMargin: number | null;
  burn: number | null;
  cash: number | null;
  customers: number | null;
  /** Yearly price per customer, in whole rupees or dollars. */
  price: number | null;
}
export const EMPTY_SCREEN: QuickScreenInput = {
  raise: null, valuation: null, cheque: null, revenue: null, grossMargin: null, burn: null, cash: null, customers: null, price: null,
};

/** Share given up to later investors. A stated assumption, shown next to the result that uses it. */
export const LATER_DILUTION = 0.4;

const FIELDS = {
  raise: /\brais(?:e|ing|ed)\b|\bseeking\b|\bround\b/,
  valuation: /\bvaluation\b|\bpre[\s-]?money\b|\bvalued\b/,
  revenue: /\bARR\b|\brevenues?\b|\bsales\b|\bturnover\b|\bMRR\b/,
  burn: /\bburn(?:ing|s)?\b|\bspending\b|\blosing\b/,
  cash: /\bcash\b|\bin the bank\b/,
} as const;

export function readPitch(text: string, currency: string): { found: Partial<QuickScreenInput>; note: string | null } {
  const found: Partial<QuickScreenInput> = {};
  let note: string | null = null;
  const lines = text.split(/\.\s+(?=[A-Z₹$])|[\n;]/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const pitchCurrency = /₹|\brs\b|\binr\b|crore|\bcr\b|lakh/i.test(line) ? 'INR' : /\$|\busd\b/i.test(line) ? 'USD' : null;
    for (const [key, label] of Object.entries(FIELDS) as Array<[keyof typeof FIELDS, RegExp]>) {
      if (found[key] !== undefined) continue;
      const fig = readFigures(line, label, 'money', false)[0];
      if (!fig || fig.value <= 0) continue;
      if (pitchCurrency && pitchCurrency !== currency) {
        note = `The pitch is in ${pitchCurrency === 'INR' ? 'rupees' : 'dollars'} but your fund is in ${currency}, so its figures were not used. Type them in ${currency}.`;
        continue;
      }
      const amount = buildNativeMonetaryAmount({ rawValue: fig.value, unitRaw: fig.unit, currency: currency === 'INR' ? 'INR' : 'USD' });
      let value = currency === 'INR' ? amount.nativeCrores ?? 0 : amount.nativeMillions;
      if (key === 'revenue' && /\bMRR\b|monthly revenue|(?:revenue|sales)[^,]{0,24}(?:a|per|every) month/i.test(line)) value *= 12;
      found[key] = Math.round(value * 1000) / 1000;
    }
    const margin = readFigures(line, /\bgross\s+margins?\b|\bGM\b/, 'pct', false)[0];
    if (margin && found.grossMargin === undefined) found.grossMargin = margin.value;
  }
  return { found, note };
}

export interface ScreenLine { label: string; value: string; sum: string; concern?: string }

export function quickScreen(i: QuickScreenInput, fund: { sizeM: number; currency: string }): { lines: ScreenLine[]; questions: string[] } {
  const inr = fund.currency === 'INR';
  const n = (v: number, d = 1) => v.toLocaleString(inr ? 'en-IN' : 'en-US', { maximumFractionDigits: v < 1 ? 2 : d });
  const money = (v: number) => (inr ? `₹${n(v)} Cr` : `$${n(v)}M`);
  const pos = (v: number | null): v is number => v !== null && Number.isFinite(v) && v > 0;
  const lines: ScreenLine[] = [];
  const questions: string[] = [];

  const post = pos(i.valuation) && pos(i.raise) ? i.valuation + i.raise : null;
  const cheque = pos(i.cheque) ? i.cheque : i.raise;
  const share = post && pos(cheque) ? cheque / post : null;
  if (share !== null && post) {
    lines.push({
      label: 'Your share', value: `${n(share * 100)}%`,
      sum: `${money(cheque!)} out of ${money(post)}, the value after the round${pos(i.cheque) ? '' : '. Assumes you fund the whole round'}`,
      concern: pos(i.cheque) && pos(i.raise) && i.cheque > i.raise ? 'Your cheque is bigger than the round.' : undefined,
    });
  }
  if (post && pos(i.revenue)) {
    const times = post / i.revenue;
    lines.push({
      label: 'Price you pay', value: `${n(times)} times yearly revenue`, sum: `${money(post)} divided by ${money(i.revenue)}`,
      concern: times > 20 ? 'That is a high price. It only works if revenue grows very fast.' : undefined,
    });
  }
  if (pos(i.burn) && pos(i.cash)) {
    const now = i.cash / i.burn;
    lines.push({
      label: 'Cash left today', value: `${n(now, 0)} months`, sum: `${money(i.cash)} divided by ${money(i.burn)} a month`,
      concern: now < 6 ? 'Under six months. The founder needs this round soon.' : undefined,
    });
  }
  if (pos(i.burn) && pos(i.raise)) {
    const after = ((i.cash ?? 0) + i.raise) / i.burn;
    lines.push({
      label: 'Cash after the round', value: `${n(after, 0)} months`,
      sum: `${money((i.cash ?? 0) + i.raise)} divided by ${money(i.burn)} a month${pos(i.cash) ? '' : '. Leaves out cash already in the bank'}`,
      concern: after < 18 ? 'Under 18 months. They may be raising again within a year.' : undefined,
    });
  }
  if (i.grossMargin !== null && Number.isFinite(i.grossMargin)) {
    lines.push({
      label: 'Gross margin', value: `${n(i.grossMargin)}%`, sum: `Keeps ${inr ? '₹' : '$'}${n(i.grossMargin, 0)} of every ${inr ? '₹' : '$'}100 sold, before staff and marketing`,
      concern: i.grossMargin < 30 ? 'Thin. Little is left to pay for staff and marketing.' : undefined,
    });
  }
  if (share !== null && post && fund.sizeM > 0) {
    const sale = fund.sizeM / (share * (1 - LATER_DILUTION));
    lines.push({
      label: 'Sale price that repays your fund', value: money(sale),
      sum: `Your ${money(fund.sizeM)} fund divided by a ${n(share * (1 - LATER_DILUTION) * 100)}% share. Assumes later rounds take ${LATER_DILUTION * 100}% of your stake`,
      concern: sale / post > 20 ? `The company would have to grow to ${n(sale / post, 0)} times today’s value.` : undefined,
    });
  }
  if (pos(i.customers) && pos(i.price)) {
    const market = (i.customers * i.price) / (inr ? 1e7 : 1e6);
    lines.push({
      label: 'Size of the market', value: `${money(market)} a year`, sum: `${n(i.customers, 0)} customers paying ${inr ? '₹' : '$'}${n(i.price, 0)} a year`,
      concern: pos(i.revenue) && i.revenue / market > 0.3 ? 'They already have a large part of it, so check there is room to grow.' : undefined,
    });
  }

  if (!pos(i.raise)) questions.push('How much are you raising?');
  if (!pos(i.valuation)) questions.push('What valuation are you raising at, before the new money?');
  if (!pos(i.revenue)) questions.push('What was your revenue over the last twelve months, after returns and discounts?');
  if (i.grossMargin === null) questions.push('What is your gross margin, and which costs are in it?');
  if (!pos(i.burn)) questions.push('How much cash do you use each month?');
  if (!pos(i.cash)) questions.push('How much cash is in the bank today?');
  if (!pos(i.customers) || !pos(i.price)) questions.push('How many customers could buy this, and what does each pay in a year?');
  return { lines, questions };
}
