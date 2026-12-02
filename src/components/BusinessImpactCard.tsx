'use client';

import { useState } from 'react';
import { Calculator, Clock, ShieldCheck, TrendingUp } from 'lucide-react';

export function BusinessImpactCard() {
  const [fundSizeM, setFundSizeM] = useState(50);
  const [portfolioCount, setPortfolioCount] = useState(18);

  const reserveCapitalProtectedM = (fundSizeM * 0.45 * 0.14).toFixed(1);
  const projectedTvpiLift = (0.32 + Math.min(0.35, portfolioCount * 0.012)).toFixed(2);
  const partnerHoursSavedYr = Math.round(portfolioCount * 22 + 180);

  return (
    <section
      data-gsap-card
      className="dossier-sheet rounded-2xl p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E8E2D5] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B251F]/10 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0B251F]">
            <Calculator className="h-3 w-3 text-[#B68D40]" />
            Fund-Level Capital Allocation Impact
          </span>
          <h2 className="mt-2 font-serif text-2xl text-[#0B251F]">
            Quantify Closed-Loop Thesis Drift &amp; Reserve Discipline
          </h2>
          <p className="mt-1 text-xs text-[#4F615A]">
            Model how catching margin compression 4+ months early and reallocating follow-on reserves toward breakout winners compounds fund TVPI.
          </p>
        </div>
        <div className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-right font-mono">
          <div className="text-[10px] uppercase text-[#6B7A74]">28-Case VC Benchmark</div>
          <div className="text-sm font-semibold text-[#0F766E] tabular-nums">
            100% Drift &amp; Trap Catch
          </div>
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#10211B]">Active Fund Size</span>
              <span className="font-mono font-semibold text-[#0B251F] tabular-nums">
                ${fundSizeM}M
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={300}
              step={5}
              value={fundSizeM}
              onChange={(e) => setFundSizeM(Number(e.target.value))}
              className="mt-2 w-full accent-[#0B251F]"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#10211B]">Active Portfolio Companies</span>
              <span className="font-mono font-semibold text-[#B68D40] tabular-nums">
                {portfolioCount} companies
              </span>
            </div>
            <input
              type="range"
              min={6}
              max={45}
              step={1}
              value={portfolioCount}
              onChange={(e) => setPortfolioCount(Number(e.target.value))}
              className="mt-2 w-full accent-[#B68D40]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
          <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-4">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#6B7A74]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0F766E]" />
              Reserve Protected
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#0B251F] tabular-nums">
              ${reserveCapitalProtectedM}M
            </div>
            <p className="mt-1 text-[11px] text-[#4F615A]">
              Redirected from drifting bridge traps into top-decile breakout pro-rata.
            </p>
          </div>

          <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-4">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#6B7A74]">
              <TrendingUp className="h-3.5 w-3.5 text-[#B68D40]" />
              Projected TVPI Lift
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#B68D40] tabular-nums">
              +{projectedTvpiLift}x
            </div>
            <p className="mt-1 text-[11px] text-[#4F615A]">
              Power-law reserve concentration + zero GMV aggregator misallocations.
            </p>
          </div>

          <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-4">
            <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase text-[#6B7A74]">
              <Clock className="h-3.5 w-3.5 text-[#0B251F]" />
              Partner Time Reclaimed
            </div>
            <div className="mt-2 font-mono text-2xl font-bold text-[#10211B] tabular-nums">
              {partnerHoursSavedYr} hrs/yr
            </div>
            <p className="mt-1 text-[11px] text-[#4F615A]">
              Automated IC memo drafting, founder email parsing &amp; quarterly LP letters.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
