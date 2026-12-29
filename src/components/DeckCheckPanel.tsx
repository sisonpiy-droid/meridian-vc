'use client';

import React, { useRef, useState } from 'react';
import { ArrowRight, Check, Copy, FileSpreadsheet, Loader2, Presentation } from 'lucide-react';
import type { DeckCheckSummary, DeckCheckSide } from '@/lib/vc/deckCheck';

const EXAMPLE = { deck: '/samples/kesar-foods-deck.pptx', accounts: '/samples/kesar-foods-accounts.xlsx' };

function FilePick({ label, hint, accept, file, icon: Icon, onPick }: {
  label: string; hint: string; accept: string; file: File | null; icon: typeof Presentation; onPick: (f: File) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files[0]) onPick(e.dataTransfer.files[0]); }}
      className={`flex min-w-0 cursor-pointer items-center gap-3.5 rounded-xl border bg-white px-4 py-4 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0B3B2E] ${over ? 'border-[#0B3B2E] bg-[#ECF3F0]' : 'border-[#CFD3C8] hover:border-[#0B3B2E]'}`}
    >
      <Icon className="h-6 w-6 shrink-0 text-[#0B3B2E]" aria-hidden />
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-[#111715]">{label}</span>
        <span className="block truncate text-sm text-[#4E5A54]">{file ? file.name : hint}</span>
      </span>
      <input type="file" accept={accept} className="sr-only" onChange={(e) => { if (e.target.files?.[0]) onPick(e.target.files[0]); e.target.value = ''; }} />
    </label>
  );
}

function Side({ title, side, strong }: { title: string; side: DeckCheckSide; strong?: boolean }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-[#4E5A54]">{title}</div>
      <div className={`mt-0.5 font-serif text-[30px] leading-tight tabular-nums ${strong ? 'text-[#0B3B2E]' : 'text-[#B91C1C]'}`}>{side.value}</div>
      <div className="mt-1 break-words text-sm text-[#4E5A54]">{side.where}, {side.period}</div>
    </div>
  );
}

export function DeckCheckPanel({ onAddDeal }: { onAddDeal: () => void }) {
  const [deck, setDeck] = useState<File | null>(null);
  const [accounts, setAccounts] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DeckCheckSummary | null>(null);
  const [isExample, setIsExample] = useState(false);
  const [copied, setCopied] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const pick = (set: (f: File) => void) => (f: File) => { set(f); setResult(null); setError(null); setIsExample(false); };

  const run = async (d: File, a: File, example: boolean) => {
    setBusy(true); setError(null); setResult(null); setCopied(false); setIsExample(example);
    try {
      const body = new FormData();
      body.append('deck', d);
      body.append('accounts', a);
      const res = await fetch('/api/deck-check', { method: 'POST', body });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data) throw new Error(data?.error || (res.status === 413 ? 'The two files together must be under 4 MB.' : 'The check could not run. Please try again.'));
      setResult(data as DeckCheckSummary);
      requestAnimationFrame(() => { resultRef.current?.focus({ preventScroll: true }); resultRef.current?.scrollIntoView({ block: 'start' }); });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The check could not run. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const runExample = async () => {
    setBusy(true); setError(null);
    try {
      const get = async (url: string) => {
        const r = await fetch(url);
        if (!r.ok) throw new Error();
        return new File([await r.blob()], url.split('/').pop()!);
      };
      const [d, a] = await Promise.all([get(EXAMPLE.deck), get(EXAMPLE.accounts)]);
      setDeck(d); setAccounts(a);
      await run(d, a, true);
    } catch {
      setBusy(false);
      setError('The example could not be loaded. Please try again.');
    }
  };

  const copyQuestions = async () => {
    try {
      await navigator.clipboard.writeText(result!.mismatches.map((m, i) => `${i + 1}. ${m.question}`).join('\n'));
      setCopied(true);
    } catch {
      setError('Copying was blocked by the browser. Select the questions and copy them by hand.');
    }
  };

  const n = result?.mismatches.length ?? 0;
  const read = result ? n + result.agreed.length + result.notCompared.length : 0;

  return (
    <section aria-labelledby="deck-check-title" className="rounded-2xl border border-[#E2E4DD] bg-[#F7F7F3] px-5 py-9 sm:px-10 sm:py-12 lg:px-14">
      <h1 id="deck-check-title" className="max-w-[18ch] font-serif text-[38px] font-normal leading-[1.06] tracking-[-0.024em] text-[#111715] sm:text-[52px]">
        Does the pitch deck match the accounts?
      </h1>
      <p className="mt-5 max-w-[58ch] text-[17px] leading-[1.6] text-[#4E5A54]">
        Add a startup’s deck and its accounts. You get every number that disagrees, where each one appears, and what to ask the founder.
      </p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:max-w-4xl">
        <FilePick label="Pitch deck" hint="PowerPoint or PDF" accept=".pptx,.pdf" file={deck} icon={Presentation} onPick={pick(setDeck)} />
        <FilePick label="Accounts" hint="Excel, CSV or PDF" accept=".xlsx,.csv,.pdf" file={accounts} icon={FileSpreadsheet} onPick={pick(setAccounts)} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!deck || !accounts || busy}
          onClick={() => deck && accounts && void run(deck, accounts, isExample)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] transition-colors hover:bg-[#082B21] disabled:cursor-not-allowed disabled:bg-[#CFD3C8] disabled:text-[#4E5A54]"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {busy ? 'Checking' : 'Check the numbers'}
          {busy ? null : <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
        <button type="button" disabled={busy} onClick={() => void runExample()} className="inline-flex min-h-[44px] items-center rounded-lg border border-[#CFD3C8] bg-white px-5 text-[15px] font-medium text-[#111715] transition-colors hover:border-[#0B3B2E] disabled:opacity-60">
          Try an example
        </button>
        <p className="text-sm text-[#4E5A54]">Your files are read once and never saved.</p>
      </div>

      <p className="mt-7 max-w-[72ch] text-[15px] leading-[1.6] text-[#4E5A54]">
        <span className="font-semibold text-[#111715]">Tried on a real filing.</span> In Eternal’s (Zomato’s parent) results for January to March 2026, the
        shareholder letter quotes adjusted EBITDA of ₹429 Cr, while the results table works out to ₹486 Cr. Eternal says its adjusted figure takes out
        rent and adds back share-based pay. Revenue agreed within 3%.{' '}
        <a href="https://nsearchives.nseindia.com/corporate/ZOMATO_28042026151721_SHLSigned.pdf" target="_blank" rel="noreferrer" className="font-medium text-[#0B3B2E] underline underline-offset-4">Read the filing</a>
      </p>

      {error ? <p role="alert" className="mt-5 max-w-[60ch] rounded-lg border border-[#B91C1C]/40 bg-white px-4 py-3 text-[15px] text-[#B91C1C]">{error}</p> : null}

      {result ? (
        <div ref={resultRef} tabIndex={-1} aria-live="polite" className="mt-10 border-t border-[#CFD3C8] pt-8 scroll-mt-24 focus-visible:!outline-none">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-[30px] leading-tight text-[#111715]">
                {read === 0 ? 'No figures could be read from the deck' : n === 0 ? 'No mismatches found' : `${n} ${n === 1 ? 'number does' : 'numbers do'} not match`}
              </h2>
              <p className="mt-1.5 max-w-[62ch] text-[15px] text-[#4E5A54]">
                {read === 0
                  ? 'The numbers may be inside images or charts. Try the original PowerPoint file.'
                  : `${read} figures read from the deck: ${n} differ, ${result.agreed.length} agree, ${result.notCompared.length} had nothing to compare with.`}
                {isExample ? ' Kesar Foods is a made-up company.' : ''}
              </p>
            </div>
            {n > 0 ? (
              <button type="button" onClick={() => void copyQuestions()} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#CFD3C8] bg-white px-4 text-[15px] font-medium text-[#111715] transition-colors hover:border-[#0B3B2E]">
                {copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copied ? 'Copied' : 'Copy founder questions'}
              </button>
            ) : null}
          </div>

          {n > 0 ? (
            <ul className="mt-6 divide-y divide-[#E2E4DD] rounded-xl border border-[#E2E4DD] bg-white">
              {result.mismatches.map((m, i) => (
                <li key={i} className="grid gap-6 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-10">
                  <div>
                    <h3 className="text-[17px] font-semibold text-[#111715]">{m.metric}</h3>
                    <div className="mt-3 grid grid-cols-2 gap-5">
                      <Side title="Deck says" side={m.deck} />
                      <Side title="Accounts show" side={m.accounts} strong />
                    </div>
                  </div>
                  <div className="text-[15px] leading-[1.6]">
                    <div className="text-sm text-[#4E5A54]">Ask the founder</div>
                    <p className="mt-0.5 max-w-[60ch] text-[#111715]">{m.question}</p>
                    {m.possibleReason ? <p className="mt-3 max-w-[60ch] text-[#4E5A54]">Possible reason: {m.possibleReason}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          ) : null}

          {result.agreed.length + result.notCompared.length > 0 ? (
            <div className="mt-6 grid gap-x-10 gap-y-6 text-[15px] md:grid-cols-2">
              {result.agreed.length > 0 ? (
                <div>
                  <h3 className="font-semibold text-[#111715]">These agree</h3>
                  <ul className="mt-2 space-y-1.5 text-[#4E5A54]">
                    {result.agreed.map((a, i) => <li key={i}>{a.metric}: {a.deck.value}{a.deck.value === a.accounts.value ? '' : ` in the deck, ${a.accounts.value} in the accounts`} ({a.deck.where}, {a.accounts.where})</li>)}
                  </ul>
                </div>
              ) : null}
              {result.notCompared.length > 0 ? (
                <div>
                  <h3 className="font-semibold text-[#111715]">Nothing to compare with</h3>
                  <ul className="mt-2 space-y-1.5 text-[#4E5A54]">
                    {result.notCompared.map((u, i) => <li key={i}>{u.metric}: {u.deck.value} ({u.deck.where}). {u.why}</li>)}
                  </ul>
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-[#CFD3C8] pt-6">
            <p className="text-[15px] text-[#4E5A54]">{isExample ? 'Now try it with your own files, or' : 'Worth following up?'}</p>
            <button type="button" onClick={onAddDeal} className="inline-flex min-h-[44px] items-center rounded-lg border border-[#CFD3C8] bg-white px-4 text-[15px] font-medium text-[#111715] transition-colors hover:border-[#0B3B2E]">
              Add a startup to your pipeline
            </button>
          </div>
          {result.notes.map((t) => <p key={t} className="mt-4 max-w-[70ch] text-[15px] text-[#4E5A54]">{t}</p>)}
        </div>
      ) : null}
    </section>
  );
}
