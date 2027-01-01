'use client';

import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Check, Copy, FileSpreadsheet, Landmark, Loader2, Presentation, Printer } from 'lucide-react';
import type { DeckCheckSummary, DeckCheckSide } from '@/lib/vc/deckCheck';
import { ConfirmFigures, type PendingFigures } from './ConfirmFigures';
import { DeckCheckReport } from './DeckCheckReport';

const EXAMPLE = { deck: '/samples/kesar-foods-deck.pptx', accounts: '/samples/kesar-foods-accounts.xlsx', proof: ['/samples/kesar-foods-gst-returns.json', '/samples/kesar-foods-bank-statement.csv'] };

const DECK = /\.(pptx|pdf)$/i;
const ACCOUNTS = /\.(xlsx|csv|pdf)$/i;
const PROOF = /\.(pdf|xlsx|csv|json)$/i;
const MAX_MB = 60;

/** Everything happens on this computer: the files are read here and never uploaded. */
async function checkHere(deck: File, accounts: File[], proof: File[], onProgress: (message: string) => void): Promise<PendingFigures> {
  if (!DECK.test(deck.name)) throw new Error(/\.ppt$/i.test(deck.name) ? 'This is an old PowerPoint file. Save it as .pptx or PDF and add it again.' : 'The deck must be a PowerPoint (.pptx) or PDF file.');
  const odd = accounts.find((a) => !ACCOUNTS.test(a.name));
  if (odd) throw new Error(/\.xls$/i.test(odd.name) ? `${odd.name} is an old Excel file. Save it as .xlsx and add it again.` : `${odd.name} is not an Excel (.xlsx), CSV or PDF file.`);
  const oddProof = proof.find((a) => !PROOF.test(a.name));
  if (oddProof) throw new Error(`${oddProof.name} cannot be read. GST returns and bank statements must be PDF, Excel (.xlsx), CSV or JSON files.`);
  const big = [deck, ...accounts, ...proof].find((f) => f.size > MAX_MB * 1024 * 1024);
  if (big) throw new Error(`${big.name} is over ${MAX_MB} MB. Save a smaller copy and try again.`);

  onProgress('Reading the files');
  const [{ readDeckAndAccounts, fromPicture }, { imagePageReader }] = await Promise.all([
    import('@/lib/vc/deckCheck'),
    import('@/lib/vc/readImagePages'),
  ]);
  const open = async (f: File) => ({ fileName: f.name, buffer: new Uint8Array(await f.arrayBuffer()), mimeType: f.type || undefined });
  const pictures = new Map<string, string>();
  const reading = await readDeckAndAccounts({
    deck: await open(deck),
    accounts: await Promise.all(accounts.map(open)),
    proof: await Promise.all(proof.map(open)),
    readImagePages: imagePageReader((done, total) => onProgress(`Reading picture ${done} of ${total}. This is the slow part`), (key, url) => pictures.set(key, url)),
  });
  for (const doc of [reading.deck, ...reading.accounts]) {
    if (doc.extractionStatus === 'error') throw new Error(`${doc.fileName} could not be opened. It may be damaged or password protected.`);
    if (doc.extractionStatus === 'empty' || doc.extractionStatus === 'scanned_or_unreadable') throw new Error(`No text could be read from ${doc.fileName}. Ask for the original file.`);
  }
  return { reading, pictures, figures: [...reading.deckFacts, ...reading.accountFacts].filter(fromPicture) };
}

function FilePick({ label, hint, accept, files, many, icon: Icon, onPick }: {
  label: string; hint: string; accept: string; files: File[]; many?: number; icon: typeof Presentation; onPick: (f: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <label
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) onPick([...e.dataTransfer.files].slice(0, many ?? 1)); }}
      className={`flex min-w-0 cursor-pointer items-center gap-3.5 rounded-xl border bg-white px-4 py-4 transition-colors focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0B3B2E] ${over ? 'border-[#0B3B2E] bg-[#ECF3F0]' : 'border-[#CFD3C8] hover:border-[#0B3B2E]'}`}
    >
      <Icon className="h-6 w-6 shrink-0 text-[#0B3B2E]" aria-hidden />
      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-[#111715]">{label}</span>
        <span className="block truncate text-sm text-[#4E5A54]">{files.length > 2 ? `${files.length} files` : files.length > 0 ? files.map((f) => f.name).join(', ') : hint}</span>
      </span>
      <input type="file" accept={accept} multiple={Boolean(many)} className="sr-only" onChange={(e) => { if (e.target.files?.length) onPick([...e.target.files].slice(0, many ?? 1)); e.target.value = ''; }} />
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
  const [accounts, setAccounts] = useState<File[]>([]);
  const [proof, setProof] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [pending, setPending] = useState<PendingFigures | null>(null);
  const [company, setCompany] = useState('');
  const [preparedBy, setPreparedBy] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DeckCheckSummary | null>(null);
  const [isExample, setIsExample] = useState(false);
  const [copied, setCopied] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);

  const changed = () => { setPending(null); setResult(null); setError(null); setIsExample(false); };

  const compare = async (reading: PendingFigures['reading']) => {
    const { compareDeckWithAccounts, summariseDeckCheck } = await import('@/lib/vc/deckCheck');
    setResult(summariseDeckCheck(await compareDeckWithAccounts(reading)));
    setPending(null);
    requestAnimationFrame(() => { resultRef.current?.focus({ preventScroll: true }); resultRef.current?.scrollIntoView({ block: 'start' }); });
  };

  const run = async (d: File, a: File[], g: File[], example: boolean) => {
    setBusy(true); setError(null); setPending(null); setResult(null); setCopied(false); setIsExample(example);
    if (example) setCompany('Kesar Foods (made-up example)');
    try {
      const read = await checkHere(d, a, g, setProgress);
      if (read.figures.length > 0) setPending(read); else await compare(read.reading);
    } catch (e) {
      setError(e instanceof Error && e.message ? e.message : 'The check could not run. Please try again.');
    } finally {
      setBusy(false); setProgress('');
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
      const [d, a, ...g] = await Promise.all([EXAMPLE.deck, EXAMPLE.accounts, ...EXAMPLE.proof].map(get));
      setDeck(d); setAccounts([a]); setProof(g);
      await run(d, [a], g, true);
    } catch {
      setBusy(false);
      setError('The example could not be loaded. Please try again.');
    }
  };

  const questions = result ? [...result.mismatches.map((m) => m.question), ...result.deckConflicts.map((c) => c.question), ...result.proofChecks.flatMap((c) => c.question ?? [])] : [];

  const copyQuestions = async () => {
    try {
      await navigator.clipboard.writeText(questions.map((q, i) => `${i + 1}. ${q}`).join('\n'));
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
        Add a startup’s deck and its accounts. You get the numbers that disagree, where each one appears, and what to ask the founder. Add GST returns or bank statements to check the accounts themselves.
      </p>

      <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:max-w-5xl lg:grid-cols-3">
        <FilePick label="Pitch deck" hint="PowerPoint or PDF" accept=".pptx,.pdf" files={deck ? [deck] : []} icon={Presentation} onPick={([f]) => { setDeck(f); changed(); }} />
        <FilePick label="Accounts" hint="Excel, CSV or PDF. Add up to six" accept=".xlsx,.csv,.pdf" many={6} files={accounts} icon={FileSpreadsheet} onPick={(f) => { setAccounts(f); changed(); }} />
        <FilePick label="GST returns, bank statements" hint="Optional. Add every month you have" accept=".pdf,.xlsx,.csv,.json" many={60} files={proof} icon={Landmark} onPick={(f) => { setProof(f); changed(); }} />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!deck || accounts.length === 0 || busy}
          onClick={() => deck && void run(deck, accounts, proof, isExample)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] transition-colors hover:bg-[#082B21] disabled:cursor-not-allowed disabled:bg-[#CFD3C8] disabled:text-[#4E5A54]"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
          {busy ? 'Checking' : 'Check the numbers'}
          {busy ? null : <ArrowRight className="h-4 w-4" aria-hidden />}
        </button>
        <button type="button" disabled={busy} onClick={() => void runExample()} className="inline-flex min-h-[44px] items-center rounded-lg border border-[#CFD3C8] bg-white px-5 text-[15px] font-medium text-[#111715] transition-colors hover:border-[#0B3B2E] disabled:opacity-60">
          Try an example
        </button>
        <p role="status" className="max-w-[46ch] text-sm text-[#4E5A54]">{busy && progress ? `${progress}…` : 'Your files stay on this computer. Nothing is uploaded.'}</p>
      </div>

      <p className="mt-7 max-w-[72ch] text-[15px] leading-[1.6] text-[#4E5A54]">
        <span className="font-semibold text-[#111715]">Tried on a real filing.</span> In Eternal’s (Zomato’s parent) results for January to March 2026, the
        shareholder letter quotes adjusted EBITDA of ₹429 Cr, while the results table works out to ₹486 Cr. Eternal says its adjusted figure takes out
        rent and adds back share-based pay. Revenue agreed within 3%.{' '}
        <a href="https://nsearchives.nseindia.com/corporate/ZOMATO_28042026151721_SHLSigned.pdf" target="_blank" rel="noreferrer" className="font-medium text-[#0B3B2E] underline underline-offset-4">Read the filing</a>
      </p>

      {error ? <p role="alert" className="mt-5 max-w-[60ch] rounded-lg border border-[#B91C1C]/40 bg-white px-4 py-3 text-[15px] text-[#B91C1C]">{error}</p> : null}

      {pending ? <ConfirmFigures pending={pending} onDone={(r) => void compare(r)} /> : null}

      {result ? (
        <div ref={resultRef} tabIndex={-1} aria-live="polite" className="mt-10 border-t border-[#CFD3C8] pt-8 scroll-mt-24 focus-visible:!outline-none">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-[30px] leading-tight text-[#111715]">
                {read === 0 ? 'No figures could be read from the deck' : n === 0 ? (result.agreed.length < 3 ? 'Not enough to go on' : 'No mismatches found') : `${n} ${n === 1 ? 'number does' : 'numbers do'} not match`}
              </h2>
              <p className="mt-1.5 max-w-[62ch] text-[15px] text-[#4E5A54]">
                {read === 0
                  ? 'The figures may be inside charts. Try the original PowerPoint file.'
                  : `${read} ${read === 1 ? 'figure was' : 'figures were'} read from the deck: ${n} differ, ${result.agreed.length} agree, ${result.notCompared.length} had nothing to compare with.${n === 0 && result.agreed.length < 3 ? ' That is too few to say the deck is right.' : ''}`}
                {result.deckConflicts.length > 0 ? ` ${result.deckConflicts.length === 1 ? 'One figure appears' : `${result.deckConflicts.length} figures appear`} twice with different values.` : ''}
                {isExample ? ' Kesar Foods is a made-up company.' : ''}
              </p>
            </div>
            {questions.length > 0 ? (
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

          {result.deckConflicts.length > 0 ? (
            <section aria-labelledby="self-title" className="mt-8">
              <h3 id="self-title" className="font-serif text-[24px] leading-tight text-[#111715]">The deck disagrees with itself</h3>
              <ul className="mt-4 divide-y divide-[#E2E4DD] rounded-xl border border-[#E2E4DD] bg-white">
                {result.deckConflicts.map((c, i) => (
                  <li key={i} className="grid gap-6 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-10">
                    <div>
                      <h4 className="text-[17px] font-semibold text-[#111715]">{c.metric}</h4>
                      <div className="mt-3 grid grid-cols-2 gap-5"><Side title="One page says" side={c.first} /><Side title="Another says" side={c.second} /></div>
                    </div>
                    <div className="text-[15px] leading-[1.6]">
                      <div className="text-sm text-[#4E5A54]">Ask the founder</div>
                      <p className="mt-0.5 max-w-[60ch] text-[#111715]">{c.question}</p>
                      {c.note ? <p className="mt-3 max-w-[60ch] text-[#4E5A54]">{c.note}</p> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {result.proofChecks.length > 0 ? (
            <section aria-labelledby="proof-title" className="mt-8">
              <h3 id="proof-title" className="font-serif text-[24px] leading-tight text-[#111715]">Can the accounts be trusted?</h3>
              <ul className="mt-4 divide-y divide-[#E2E4DD] rounded-xl border border-[#E2E4DD] bg-white">
                {result.proofChecks.map((c, i) => (
                  <li key={i} className="grid gap-6 px-5 py-6 sm:px-7 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-10">
                    <div>
                      <h4 className="text-[17px] font-semibold text-[#111715]">Revenue, {c.period}</h4>
                      <div className="mt-3 grid grid-cols-2 gap-5">
                        {[['Accounts show', c.accounts, 'text-[#0B3B2E]'], [c.source, c.proof, c.status === 'differs' ? 'text-[#B91C1C]' : c.status === 'cannot' ? 'text-[#4E5A54]' : 'text-[#0B3B2E]']].map(([title, value, tone]) => (
                          <div key={title} className="min-w-0">
                            <div className="text-sm text-[#4E5A54]">{title}</div>
                            <div className={`mt-0.5 font-serif leading-tight tabular-nums ${c.status === 'cannot' && title === c.source ? 'text-[22px]' : 'text-[30px]'} ${tone}`}>{value}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="text-[15px] leading-[1.6]">
                      <div className="text-sm text-[#4E5A54]">{c.status === 'agrees' ? 'These fit together' : c.status === 'differs' ? 'Ask the founder' : 'Could not be compared yet'}</div>
                      {c.question ? <p className="mt-0.5 max-w-[60ch] text-[#111715]">{c.question}</p> : null}
                      <p className={`max-w-[60ch] ${c.question ? 'mt-3 text-[#4E5A54]' : 'mt-0.5 text-[#111715]'}`}>{c.detail}</p>
                      {c.possibleReason ? <p className="mt-3 max-w-[60ch] text-[#4E5A54]">Possible reason: {c.possibleReason}</p> : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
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
          <section aria-labelledby="report-title" className="mt-8 rounded-xl border border-[#E2E4DD] bg-white px-5 py-6 sm:px-7">
            <h3 id="report-title" className="text-[17px] font-semibold text-[#111715]">Send it to your partners</h3>
            <p className="mt-1 text-[15px] text-[#4E5A54]">A short report with the mismatches and the questions to ask. Choose “Save as PDF” in the print window.</p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <label className="block text-[15px] font-medium">Startup
                <input value={company} onChange={(e) => setCompany(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-[#CFD3C8] px-3 font-normal focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E]" />
              </label>
              <label className="block text-[15px] font-medium">Prepared by <span className="font-normal text-[#4E5A54]">(optional)</span>
                <input value={preparedBy} onChange={(e) => setPreparedBy(e.target.value)} className="mt-1 h-11 w-full rounded-lg border border-[#CFD3C8] px-3 font-normal focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E]" />
              </label>
              <label className="block text-[15px] font-medium sm:col-span-2">Your view <span className="font-normal text-[#4E5A54]">(optional)</span>
                <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className="mt-1 w-full rounded-lg border border-[#CFD3C8] px-3 py-2 font-normal focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E]" />
              </label>
            </div>
            <button type="button" onClick={() => window.print()} className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] transition-colors hover:bg-[#082B21]">
              <Printer className="h-4 w-4" aria-hidden /> Save the report
            </button>
            {typeof document === 'undefined' ? null : createPortal(<DeckCheckReport result={result} company={company} preparedBy={preparedBy} note={note} />, document.body)}
          </section>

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
