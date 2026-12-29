'use client';

import React, { useMemo, useState } from 'react';
import { AlertTriangle, Check, Copy } from 'lucide-react';
import { EMPTY_SCREEN, quickScreen, readPitch, type QuickScreenInput } from '@/lib/vc/quickScreen';

export interface QuickScreenPrefill { companyName: string; raise: number | null; valuation: number | null }

type Key = keyof QuickScreenInput;

export function QuickScreenPanel({ fundSizeM, currency, prefill, onAddDeal }: {
  fundSizeM: number; currency: string; prefill: QuickScreenPrefill | null; onAddDeal: () => void;
}) {
  const [name, setName] = useState(prefill?.companyName ?? '');
  const [pitch, setPitch] = useState('');
  const [typed, setTyped] = useState<Partial<Record<Key, string>>>(() => ({
    ...(prefill?.raise ? { raise: String(prefill.raise) } : {}),
    ...(prefill?.valuation ? { valuation: String(prefill.valuation) } : {}),
  }));
  const [copied, setCopied] = useState(false);
  const inr = currency === 'INR';
  const unit = inr ? '₹ crore' : '$ million';

  const read = useMemo(() => readPitch(pitch, currency), [pitch, currency]);
  // What someone types always wins over what was read from the pitch.
  const text = (k: Key) => typed[k] ?? (read.found[k] !== undefined ? String(read.found[k]) : '');
  const input = useMemo(() => {
    const out = { ...EMPTY_SCREEN };
    for (const k of Object.keys(out) as Key[]) {
      const raw = typed[k] ?? (read.found[k] !== undefined ? String(read.found[k]) : '');
      const v = Number(raw.replace(/,/g, ''));
      out[k] = raw.trim() !== '' && Number.isFinite(v) && v >= 0 ? v : null;
    }
    return out;
  }, [typed, read]);
  const { lines, questions } = useMemo(() => quickScreen(input, { sizeM: fundSizeM, currency }), [input, fundSizeM, currency]);
  const concerns = lines.filter((l) => l.concern).length;

  const field = (k: Key, label: string, hint: string) => (
    <div>
      <label htmlFor={`qs-${k}`} className="block text-[15px] font-medium text-[#111715]">{label} <span className="font-normal text-[#4E5A54]">({hint})</span></label>
      <input
        id={`qs-${k}`} inputMode="decimal" value={text(k)}
        onChange={(e) => setTyped((t) => ({ ...t, [k]: e.target.value }))}
        className="mt-1 h-11 w-full rounded-lg border border-[#CFD3C8] bg-white px-3 text-[15px] text-[#111715] focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E]"
      />
    </div>
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(questions.map((q, i) => `${i + 1}. ${q}`).join('\n'));
      setCopied(true);
    } catch { setCopied(false); }
  };

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
      <form onSubmit={(e) => e.preventDefault()} className="space-y-5">
        <div>
          <label htmlFor="qs-name" className="block text-[15px] font-medium text-[#111715]">Startup name</label>
          <input id="qs-name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-[#CFD3C8] bg-white px-3 text-[15px] focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E]" />
        </div>
        <div>
          <label htmlFor="qs-pitch" className="block text-[15px] font-medium text-[#111715]">Paste the pitch or email</label>
          <textarea
            id="qs-pitch" rows={4} value={pitch} onChange={(e) => { setPitch(e.target.value); setCopied(false); }}
            aria-describedby="qs-pitch-help"
            className="mt-1 w-full rounded-lg border border-[#CFD3C8] bg-white px-3 py-2.5 text-[15px] leading-[1.55] focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E]"
          />
          <p id="qs-pitch-help" className="mt-1 text-[15px] text-[#4E5A54]">
            Figures in it fill the boxes below. Check them.{' '}
            {pitch === '' ? (
              <button type="button" className="font-medium text-[#0B3B2E] underline underline-offset-4" onClick={() => {
                setName('Kesar Foods (example)');
                setPitch(inr
                  ? 'Raising ₹3 Cr at a ₹60 Cr valuation. Revenue ₹4 Cr, 52% gross margin. Burning ₹40 lakh a month with ₹1.6 Cr in the bank.'
                  : 'Raising $2.5M at a $16M valuation. Revenue $1.8M, 72% gross margin. Burning $110k a month with $0.9M in the bank.');
              }}>Fill in an example</button>
            ) : null}
          </p>
          {read.note ? <p role="status" className="mt-2 text-[15px] text-[#B45309]">{read.note}</p> : null}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {field('raise', 'Raising', unit)}
          {field('valuation', 'Valuation before the round', unit)}
          {field('revenue', 'Yearly revenue', unit)}
          {field('grossMargin', 'Gross margin', '%')}
          {field('burn', 'Cash used each month', unit)}
          {field('cash', 'Cash in the bank', unit)}
          {field('customers', 'Possible customers', 'number')}
          {field('price', 'Each pays per year', inr ? '₹' : '$')}
          {field('cheque', 'Your cheque', `${unit}, optional`)}
        </div>
      </form>

      <section aria-live="polite" aria-labelledby="qs-result">
        <h2 id="qs-result" className="font-serif text-[28px] leading-tight text-[#111715]">
          {lines.length === 0 ? 'Your result appears here' : name.trim() || 'This startup'}
        </h2>
        <p className="mt-1 text-[15px] text-[#4E5A54]">
          {lines.length === 0
            ? 'Paste a pitch or type a few figures. Blanks are never guessed.'
            : concerns === 0 ? 'Nothing stands out in these figures.' : `${concerns} ${concerns === 1 ? 'thing' : 'things'} to look at.`}
        </p>
        {lines.length > 0 ? (
          <dl className="mt-4 divide-y divide-[#E2E4DD] border-y border-[#E2E4DD]">
            {lines.map((l) => (
              <div key={l.label} className="py-3.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                  <dt className="text-[15px] text-[#111715]">{l.label}</dt>
                  <dd className="font-serif text-[22px] text-[#0B3B2E]">{l.value}</dd>
                </div>
                <dd className="mt-0.5 text-[15px] text-[#4E5A54]">{l.sum}.</dd>
                {l.concern ? (
                  <dd className="mt-1.5 flex gap-2 text-[15px] text-[#B45309]"><AlertTriangle className="mt-1 h-4 w-4 shrink-0" aria-hidden />{l.concern}</dd>
                ) : null}
              </div>
            ))}
          </dl>
        ) : null}
        {questions.length > 0 && lines.length > 0 ? (
          <div className="mt-7">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-[17px] font-semibold text-[#111715]">Still to ask the founder</h3>
              <button type="button" onClick={() => void copy()} className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#CFD3C8] bg-white px-3.5 text-[15px] font-medium hover:border-[#0B3B2E]">
                {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}{copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <ul className="mt-2 list-disc space-y-1.5 pl-5 text-[15px] text-[#4E5A54]">{questions.map((q) => <li key={q}>{q}</li>)}</ul>
          </div>
        ) : null}
        {lines.length > 0 ? (
          <button type="button" onClick={onAddDeal} className="mt-7 inline-flex min-h-[44px] items-center rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] hover:bg-[#082B21]">Add to your pipeline</button>
        ) : null}
      </section>
    </div>
  );
}
