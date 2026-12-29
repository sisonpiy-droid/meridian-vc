'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { DeckCheckPanel } from './DeckCheckPanel';
import type { WorkspaceView } from './navTypes';
import { VIEW_INFO } from './viewInfo';

type Tool = Exclude<WorkspaceView, 'home'>;

export const TOOL_GROUPS: Array<{ title: string; tools: Array<{ id: Tool; ask: string }> }> = [
  {
    title: 'Before you invest',
    tools: [
      { id: 'pipeline', ask: 'Which startups am I looking at?' },
      { id: 'ic', ask: 'Is this one worth a closer look?' },
      { id: 'deal-rooms', ask: 'Where do its files and our votes go?' },
      { id: 'founder-portal', ask: 'What do I still need from the founder?' },
    ],
  },
  {
    title: 'Work out the numbers',
    tools: [
      { id: 'term-sheet', ask: 'Who gets what if the company is sold?' },
      { id: 'fund-lab', ask: 'How many companies can the fund back?' },
      { id: 'forensics', ask: 'Do the accounts hold up?' },
    ],
  },
  {
    title: 'After you invest',
    tools: [
      { id: 'portfolio', ask: 'Which companies are off plan?' },
      { id: 'interventions', ask: 'What did we do about it?' },
      { id: 'memory', ask: 'Have we seen this before?' },
    ],
  },
];

export function ToolList({ onNavigate }: { onNavigate: (view: WorkspaceView) => void }) {
  return (
    <div className="grid gap-x-10 gap-y-8 md:grid-cols-3">
      {TOOL_GROUPS.map((g) => (
        <div key={g.title}>
          <h3 className="text-[17px] font-semibold text-[#111715]">{g.title}</h3>
          <ul className="mt-2 divide-y divide-[#E2E4DD] border-y border-[#E2E4DD]">
            {g.tools.map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onNavigate(t.id)} className="group flex w-full items-center justify-between gap-3 py-3 text-left">
                  <span>
                    <span className="block text-[15px] font-medium text-[#0B3B2E] group-hover:underline group-hover:underline-offset-4">{VIEW_INFO[t.id].title}</span>
                    <span className="block text-[15px] text-[#4E5A54]">{t.ask}</span>
                  </span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-[#5F6B65] transition-transform group-hover:translate-x-0.5" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function HomeView({ onNavigate, onAddDeal }: { onNavigate: (view: WorkspaceView) => void; onAddDeal: () => void }) {
  return (
    <div className="space-y-14 pb-6">
      <DeckCheckPanel onAddDeal={onAddDeal} />
      <section aria-labelledby="more-tools">
        <h2 id="more-tools" className="font-serif text-[30px] leading-tight text-[#111715]">The rest of the deal, when you need it</h2>
        <p className="mb-7 mt-1.5 max-w-[62ch] text-[17px] leading-[1.55] text-[#4E5A54]">
          Pick the question you have. New here?{' '}
          <button type="button" onClick={() => onNavigate('guide')} className="font-medium text-[#0B3B2E] underline underline-offset-4">Read the short guide</button>.{' '}
          At a fund? <Link href="/for-funds" className="font-medium text-[#0B3B2E] underline underline-offset-4">See how a trial works</Link>.
        </p>
        <ToolList onNavigate={onNavigate} />
      </section>
    </div>
  );
}
