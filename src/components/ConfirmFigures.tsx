'use client';

import React, { useState } from 'react';
import { correctFigure, plainMetric, type DeckReading } from '@/lib/vc/deckCheck';
import type { ExtractedDocumentFact } from '@/lib/vc/documentIngestor';

export interface PendingFigures {
  reading: DeckReading;
  /** Page pictures, keyed by "file name|page". */
  pictures: Map<string, string>;
  figures: ExtractedDocumentFact[];
}

const pageOf = (f: ExtractedDocumentFact) => Number(f.sourceLocation.match(/Page (\d+)/)?.[1] ?? 0);
const unitOf = (f: ExtractedDocumentFact) =>
  f.rawUnit === '%' ? '%' : f.nativeAmount ? `${f.currency === 'INR' ? '₹' : f.currency} ${f.rawUnit === f.currency ? '' : f.rawUnit}`.trim() : f.rawUnit;

/** Figures read from pictures can be wrong by a digit, so a person checks each one before anything is compared. */
export function ConfirmFigures({ pending, onDone }: { pending: PendingFigures; onDone: (reading: DeckReading) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(pending.figures.map((f) => [f.id, String(f.rawValue)])));
  const [left, setLeft] = useState<Set<string>>(new Set());

  const pages = [...new Set(pending.figures.map((f) => `${f.documentName}|${pageOf(f)}`))];
  const valid = pending.figures.every((f) => left.has(f.id) || (values[f.id].trim() !== '' && Number.isFinite(Number(values[f.id]))));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const fix = (facts: ExtractedDocumentFact[]) =>
      facts.filter((f) => !left.has(f.id)).map((f) => (f.id in values && Number(values[f.id]) !== f.rawValue ? correctFigure(f, Number(values[f.id])) : f));
    onDone({ ...pending.reading, deckFacts: fix(pending.reading.deckFacts), accountFacts: fix(pending.reading.accountFacts) });
  };

  return (
    <form onSubmit={submit} className="mt-10 scroll-mt-24 border-t border-[#CFD3C8] pt-8">
      <h2 className="font-serif text-[30px] leading-tight text-[#111715]">Are these figures right?</h2>
      <p className="mt-1.5 max-w-[66ch] text-[15px] leading-[1.6] text-[#4E5A54]">
        These pages are pictures, so the figures were read by software. It often mistakes the ₹ sign for a digit. Compare each one with the page and correct it.
      </p>
      <div className="mt-6 space-y-8">
        {pages.map((key) => {
          const [file, page] = key.split('|');
          return (
            <div key={key} className="grid items-start gap-5 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- a picture made in this browser */}
              <img src={pending.pictures.get(key)} alt={`Page ${page} of ${file}`} className="w-full rounded-lg border border-[#CFD3C8] bg-white" />
              <fieldset>
                <legend className="text-[15px] text-[#4E5A54]">{file}, page {page}</legend>
                <ul className="mt-3 space-y-4">
                  {pending.figures.filter((f) => `${f.documentName}|${pageOf(f)}` === key).map((f) => {
                    const off = left.has(f.id);
                    return (
                      <li key={f.id}>
                        <label htmlFor={`fig-${f.id}`} className="block text-[15px] font-medium text-[#111715]">
                          {plainMetric(f.metricCategory, f.metricLabel)}, {f.period} <span className="font-normal text-[#4E5A54]">({unitOf(f)})</span>
                        </label>
                        <div className="mt-1 flex items-center gap-3">
                          <input
                            id={`fig-${f.id}`} inputMode="decimal" disabled={off} value={values[f.id]}
                            onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value.replace(/,/g, '') }))}
                            className="h-11 w-32 rounded-lg border border-[#CFD3C8] bg-white px-3 text-[17px] text-[#111715] focus:border-[#0B3B2E] focus:outline-none focus:ring-1 focus:ring-[#0B3B2E] disabled:text-[#4E5A54] disabled:line-through"
                          />
                          <label className="flex items-center gap-2 text-[15px] text-[#4E5A54]">
                            <input type="checkbox" className="h-4 w-4 accent-[#0B3B2E]" checked={off} onChange={() => setLeft((s) => { const next = new Set(s); if (!next.delete(f.id)) next.add(f.id); return next; })} />
                            Leave out
                          </label>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </fieldset>
            </div>
          );
        })}
      </div>
      <button type="submit" disabled={!valid} className="mt-7 inline-flex min-h-[44px] items-center rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] transition-colors hover:bg-[#082B21] disabled:bg-[#CFD3C8] disabled:text-[#4E5A54]">
        They are right, compare them
      </button>
    </form>
  );
}
