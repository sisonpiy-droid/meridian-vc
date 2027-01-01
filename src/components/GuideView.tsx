'use client';

import React from 'react';
import { ToolList } from './HomeView';
import type { WorkspaceView } from './navTypes';

const WORDS: Array<[string, string]> = [
  ['Revenue', 'Money the company earns from its own sales.'],
  ['GMV', 'The value of all orders on a marketplace. Usually much bigger than revenue, because sellers keep most of it.'],
  ['Gross margin', 'What is left of each ₹100 of sales after the cost of making the product.'],
  ['EBITDA', 'Operating profit before interest, tax and wear on equipment.'],
  ['Burn', 'How much cash the company loses each month.'],
  ['Runway', 'How many months until the cash runs out.'],
  ['Run rate', 'One recent month multiplied by twelve. It is a guess at a year, not a result.'],
  ['GST return', 'The sales a company declares to the government each month. The form is called GSTR-3B.'],
  ['Term sheet', 'The main terms of an investment, agreed before the legal papers.'],
  ['Dilution', 'How much smaller your share gets when new shares are issued.'],
  ['Investment committee', 'The partners who vote on whether the fund invests.'],
];

export function GuideView({ onNavigate }: { onNavigate: (view: WorkspaceView) => void }) {
  const link = 'font-medium text-[#0B3B2E] underline underline-offset-4';
  return (
    <div className="space-y-14 pb-6 text-[17px] leading-[1.6] text-[#111715]">
      <section>
        <h2 className="font-serif text-[28px]">Your first five minutes</h2>
        <ol className="mt-3 max-w-[68ch] list-decimal space-y-2.5 pl-6 marker:font-semibold marker:text-[#0B3B2E]">
          <li><button type="button" className={link} onClick={() => onNavigate('home')}>Open the deck check</button> and press “Try an example”. You will see three numbers in a made-up startup’s deck that its accounts do not support.</li>
          <li>Do the same with your own files. Nothing is saved.</li>
          <li>If you have the startup’s GST returns or bank statements, add them in the third box. Meridian then checks the accounts themselves.</li>
          <li>If the startup is worth tracking, <button type="button" className={link} onClick={() => onNavigate('pipeline')}>add it to your pipeline</button>.</li>
          <li>To keep files, vote with partners or message founders, sign in from the top right.</li>
        </ol>
      </section>
      <section>
        <h2 className="mb-5 font-serif text-[28px]">Which tool answers your question</h2>
        <ToolList onNavigate={onNavigate} />
      </section>
      <section>
        <h2 className="font-serif text-[28px]">Words you will see</h2>
        <dl className="mt-4 grid gap-x-10 gap-y-4 md:grid-cols-2">
          {WORDS.map(([w, d]) => (
            <div key={w}>
              <dt className="font-semibold">{w}</dt>
              <dd className="max-w-[56ch] text-[#4E5A54]">{d}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h2 className="font-serif text-[28px]">What it will not do</h2>
        <ul className="mt-3 max-w-[68ch] list-disc space-y-2 pl-6 text-[#4E5A54]">
          <li>It never approves an investment. People vote; it only shows what it found.</li>
          <li>It cannot read a chart that does not print its numbers.</li>
          <li>A mismatch is a question to ask, not proof that anyone did something wrong.</li>
        </ul>
      </section>
    </div>
  );
}
