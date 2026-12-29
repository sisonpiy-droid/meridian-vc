// Match the numbers on a slide to their labels by where they sit, the way a person does.
// Reading order alone is unsafe: a row of three numbers above a row of three labels would pair the wrong ones.

import { fiscalYearOf, quarterOf, isLabelText, isNumberText } from './figureReader';

/** A piece of text on a page. `y` grows downwards. */
export interface Block { s: string; x: number; y: number; w: number; h: number }

const overlap = (a: Block, b: Block) => Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
const middle = (b: Block) => b.x + b.w / 2;
const sameRow = (a: Block, b: Block) => Math.abs(a.y + a.h / 2 - (b.y + b.h / 2)) <= Math.max(a.h, b.h) * 0.5;

/** Join words into runs of text: words close together on one line are one block. */
export function wordsToBlocks(words: Block[]): Block[] {
  const rows: Block[][] = [];
  for (const w of [...words].filter((k) => k.s.trim()).sort((a, b) => a.y - b.y || a.x - b.x)) {
    const row = rows.find((r) => sameRow(r[0], w));
    if (row) row.push(w); else rows.push([w]);
  }
  return rows.flatMap((row) => {
    const out: Block[] = [];
    for (const w of row.sort((a, b) => a.x - b.x)) {
      const last = out[out.length - 1];
      if (last && w.x - (last.x + last.w) <= Math.max(last.h, w.h) * 0.9) {
        const glued = w.x - (last.x + last.w) < Math.min(last.h, w.h) * 0.12;
        const top = Math.min(last.y, w.y);
        last.h = Math.max(last.y + last.h, w.y + w.h) - top;
        last.y = top;
        last.s = `${last.s}${glued ? '' : ' '}${w.s}`;
        last.w = w.x + w.w - last.x;
      } else out.push({ ...w });
    }
    return out;
  });
}

/** Lines of the form "label: number" for every number that clearly belongs to one label. */
export function pairByPosition(blocks: Block[]): string[] {
  const numbers = blocks.filter((b) => isNumberText(b.s));
  const labels = blocks.filter((b) => isLabelText(b.s));
  const lines: string[] = [];
  const usedNumbers = new Set<Block>();
  const usedLabels = new Set<Block>();

  // Tables name their unit once, above the numbers: "₹ Cr FY24 FY25 FY26".
  const units = blocks.flatMap((b) => {
    const m = b.s.match(/^\(?(?:amounts?\s+|figures?\s+|all\s+)?(?:in\s+)?(?:₹|inr|rs\.?)\s*(?:in\s+)?(cr|crores?|mn|millions?|lakhs?)\.?\)?$/i);
    return m ? [{ y: b.y, unit: m[1] }] : [];
  });
  const withUnit = (label: Block, n: Block) => {
    const unit = units.filter((u) => u.y < n.y).sort((a, b) => b.y - a.y)[0]?.unit;
    if (!unit || /%|margin|growth|days|ratio|#/i.test(label.s)) return n.s;
    const m = n.s.trim().match(/^(\(?)(-?\d[\d,]*(?:\.\d+)?)(\)?)$/);
    return m ? `${m[1]}₹ ${m[2]} ${unit}${m[3]}` : n.s;
  };

  // A label with several numbers beside it is a table row. Use it only when each column names its period.
  for (const label of labels) {
    const row = numbers.filter((n) => sameRow(n, label) && n.x > label.x);
    if (row.length < 2) continue;
    usedLabels.add(label);
    for (const n of row) {
      usedNumbers.add(n);
      const year = blocks
        .filter((b) => b.y < n.y && b.s.length < 24 && fiscalYearOf(b.s) !== null && overlap(b, n) > 0)
        .sort((a, b) => b.y - a.y)[0];
      if (year) lines.push(`${label.s} ${quarterOf(year.s) ?? `FY${String(fiscalYearOf(year.s)).padStart(2, '0')}`}: ${withUnit(label, n)}`);
    }
  }

  // A slide puts its labels all below or all above their numbers. Try both and keep the one that explains more.
  const match = (labelBelow: boolean) => {
    const options: Array<{ n: Block; l: Block; cost: number }> = [];
    for (const n of numbers) for (const l of labels) {
      if (usedNumbers.has(n) || usedLabels.has(l)) continue;
      if (sameRow(n, l)) {
        const gap = Math.max(n.x, l.x) - Math.min(n.x + n.w, l.x + l.w);
        if (gap < 14 * l.h) options.push({ n, l, cost: gap });
        continue;
      }
      if (l.y > n.y !== labelBelow) continue;
      const gap = labelBelow ? l.y - (n.y + n.h) : n.y - (l.y + l.h);
      const aligned = overlap(n, l) > 0 || Math.abs(middle(n) - middle(l)) < Math.max(n.w, l.w) / 2;
      const off = Math.min(Math.abs(n.x - l.x), Math.abs(middle(n) - middle(l)));
      if (aligned && gap < 2.5 * Math.max(n.h, l.h)) options.push({ n, l, cost: Math.max(0, gap) + off * 0.5 });
    }
    const taken = new Set<Block>();
    const pairs: typeof options = [];
    for (const o of options.sort((a, b) => a.cost - b.cost)) {
      if (taken.has(o.n) || taken.has(o.l)) continue;
      taken.add(o.n); taken.add(o.l);
      pairs.push(o);
    }
    return pairs;
  };
  const total = (pairs: ReturnType<typeof match>) => pairs.reduce((t, p) => t + p.cost, 0);
  const [below, above] = [match(true), match(false)];
  const best = below.length !== above.length ? (below.length > above.length ? below : above) : total(below) <= total(above) ? below : above;
  for (const { n, l } of best) lines.push(`${l.s}: ${n.s}`);
  return lines;
}

/** Everything on a slide as lines: matched pairs first, then the sentences. Unmatched bare numbers are dropped. */
export function slideText(blocks: Block[], sentences: string): string {
  const rest = sentences.split(/\r?\n/).filter((l) => l.trim() && !isNumberText(l.replace(/\s+/g, ' ').trim()));
  return [...pairByPosition(blocks), ...rest].join('\n');
}
