'use client';

import React from 'react';
import { LogIn } from 'lucide-react';
import { openOrgAuthDrawer } from './platform/AscensionPlatformDock';
import type { ViewInfo } from './viewInfo';

export function PageIntro({ info, children }: { info: ViewInfo; children?: React.ReactNode }) {
  return (
    <header className="mb-7">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-[34px] font-normal leading-tight text-[#111715] sm:text-[40px]">{info.title}</h1>
          <p className="mt-1.5 max-w-[68ch] text-[17px] leading-[1.55] text-[#4E5A54]">{info.what}</p>
        </div>
        {children}
      </div>
      {info.steps ? (
        <ol className="mt-5 flex flex-col gap-2 text-[15px] text-[#111715] sm:flex-row sm:flex-wrap sm:gap-x-8">
          {info.steps.map((s, i) => (
            <li key={s} className="flex items-center gap-2.5">
              <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#ECF3F0] text-sm font-semibold text-[#0B3B2E]">{i + 1}</span>
              {s}
            </li>
          ))}
        </ol>
      ) : null}
    </header>
  );
}

export function SignInToUse({ info, onTryDeckCheck }: { info: ViewInfo; onTryDeckCheck: () => void }) {
  return (
    <section className="rounded-2xl border border-[#E2E4DD] bg-white px-6 py-10 sm:px-10">
      <h2 className="font-serif text-2xl text-[#111715]">Sign in to use {info.title.toLowerCase()}</h2>
      <p className="mt-2 max-w-[60ch] text-[17px] leading-[1.55] text-[#4E5A54]">
        This page saves deal files and decisions, so it needs an account to keep them private to you and your team. Creating one is free.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={() => openOrgAuthDrawer('register')} className="inline-flex min-h-[44px] items-center rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] transition-colors hover:bg-[#082B21]">
          Create an account
        </button>
        <button type="button" onClick={() => openOrgAuthDrawer('login')} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-[#CFD3C8] bg-white px-5 text-[15px] font-medium text-[#111715] transition-colors hover:border-[#0B3B2E]">
          <LogIn className="h-4 w-4" aria-hidden /> Sign in
        </button>
        <button type="button" onClick={onTryDeckCheck} className="inline-flex min-h-[44px] items-center px-2 text-[15px] font-medium text-[#0B3B2E] underline underline-offset-4">
          Check a deck without signing in
        </button>
      </div>
    </section>
  );
}
