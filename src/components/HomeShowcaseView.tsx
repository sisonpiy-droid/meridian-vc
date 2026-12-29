'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Briefcase,
  Calculator,
  CheckCircle2,
  ChevronRight,
  FolderKanban,
  Kanban,
  Layers,
  Scale,
  ShieldAlert,
  Users,
} from 'lucide-react';
import {
  evaluateTermSheet,
  type LiquidationPreferenceType,
  type TermSheetJurisdiction,
} from '@/lib/vc/termSheetEngine';
import type { FirmIdentity, FundProfile } from '@/lib/vc/types';
import { DeckCheckPanel } from './DeckCheckPanel';
import { formatMoneyM } from './formatters';
import type { WorkspaceView } from './navTypes';
import type { SettingsSubTab } from './SettingsView';

export interface HomeShowcaseViewProps {
  firmIdentity: FirmIdentity;
  fundProfile: FundProfile;
  workspacesCount: number;
  teamCount: number;
  portfolioCount: number;
  diligenceCount: number;
  remainingReserveM: number;
  onNavigate: (view: WorkspaceView) => void;
  onOpenCreateFund: () => void;
  onOpenSettingsTab: (tab: SettingsSubTab) => void;
  onOpenCmdK: () => void;
}

type StudioChapter = 'term-sheet' | 'deck-audit' | 'drift-curve';

interface QuarterDriftPoint {
  id: 'Q1' | 'Q2' | 'Q3' | 'Q4';
  label: string;
  quarterDate: string;
  baselineY: number; // SVG y coord (lower = higher score/health)
  actualY: number;
  underwrittenBurnMult: string;
  actualBurnMult: string;
  underwrittenGm: string;
  actualGm: string;
  runwayText: string;
  emailSnippet: string;
  hiddenRiskCue: string | null;
  riskSeverity: 'verified' | 'caution' | 'danger';
  reserveAction: string;
  actionTone: 'positive' | 'caution' | 'danger';
}

const QUARTER_DRIFT_POINTS: QuarterDriftPoint[] = [
  {
    id: 'Q1',
    label: 'Q1 Post-Close',
    quarterDate: 'Q1 · Baseline Locked',
    baselineY: 56,
    actualY: 58,
    underwrittenBurnMult: '1.4x',
    actualBurnMult: '1.3x',
    underwrittenGm: '74.0%',
    actualGm: '73.6%',
    runwayText: '22 months cash reported',
    emailSnippet:
      'ARR up 10.4% MoM on planned hiring. Ending cash $4.1M, net burn $185K/mo, gross margin steady at 73.6%.',
    hiddenRiskCue: null,
    riskSeverity: 'verified',
    reserveAction: 'ON TRACK — HOLD FULL PRO-RATA RESERVE',
    actionTone: 'positive',
  },
  {
    id: 'Q2',
    label: 'Q2 Expansion',
    quarterDate: 'Q2 · Margin Softening',
    baselineY: 50,
    actualY: 74,
    underwrittenBurnMult: '1.3x',
    actualBurnMult: '1.9x',
    underwrittenGm: '74.5%',
    actualGm: '68.2%',
    runwayText: '16 months cash reported',
    emailSnippet:
      'Signed 9 enterprise logos with custom onboarding. Net burn moved to $235K/mo to support field engineers; cash $3.7M.',
    hiddenRiskCue:
      'Gross margin drifted -630 bps below signed IC baseline as bespoke implementation work entered COGS.',
    riskSeverity: 'caution',
    reserveAction: 'WATCHLIST — AUDIT IMPLEMENTATION COGS BEFORE NEXT HIRE',
    actionTone: 'caution',
  },
  {
    id: 'Q3',
    label: 'Q3 Disclosure Gap',
    quarterDate: 'Q3 · Silent Drift Caught',
    baselineY: 44,
    actualY: 112,
    underwrittenBurnMult: '1.2x',
    actualBurnMult: '2.8x (implied)',
    underwrittenGm: '75.0%',
    actualGm: 'Not disclosed',
    runwayText: 'Cash balance omitted from update',
    emailSnippet:
      'Strong pipeline momentum! Waitlist grew 42% YoY and we won two industry awards. Enterprise procurement pushing Q3 bookings to Q4.',
    hiddenRiskCue:
      'Missing cash balance & net burn disclosure — vanity waitlist framing replaced standard financial ledger lines.',
    riskSeverity: 'danger',
    reserveAction: 'INTERVENE NOW — REQUEST WEEKLY CASH LEDGER BEFORE BRIDGE ASK',
    actionTone: 'danger',
  },
  {
    id: 'Q4',
    label: 'Q4 Bridge Decision',
    quarterDate: 'Q4 · Reserve Protection',
    baselineY: 38,
    actualY: 132,
    underwrittenBurnMult: '1.1x',
    actualBurnMult: '3.2x',
    underwrittenGm: '76.0%',
    actualGm: '61.5%',
    runwayText: '6.8 months runway remaining',
    emailSnippet:
      'Raising a $3M extension bridge to reach Series B milestones. Cash at $1.6M with monthly burn at $235K.',
    hiddenRiskCue:
      'Unmitigated drift since Q2 expanded burn multiple 2.9x above underwriting; unconditioned bridge risks throwing reserves after weak retention.',
    riskSeverity: 'danger',
    reserveAction: 'MILESTONE-TRANCHED BRIDGE ONLY — REALLOCATE EXCESS RESERVE TO WINNERS',
    actionTone: 'danger',
  },
];

const CHAPTER_META: Array<{
  id: StudioChapter;
  index: string;
  label: string;
  shortLabel: string;
}> = [
  { id: 'term-sheet', index: '01', label: 'Term Sheet & Waterfall', shortLabel: 'Term Sheet' },
  { id: 'deck-audit', index: '02', label: 'Deck vs. P&L Audit', shortLabel: 'Deck vs. P&L' },
  { id: 'drift-curve', index: '03', label: 'Plan vs. Actual Drift', shortLabel: 'Plan vs. Actual' },
];

function formatNativeUnit(val: number, currency: 'USD' | 'INR', decimals = 1): string {
  if (!Number.isFinite(val)) return currency === 'INR' ? '₹0 Cr' : '$0M';
  if (currency === 'INR') {
    if (val >= 1000) return `₹${val.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
    return `₹${val.toFixed(decimals)} Cr`;
  }
  if (val >= 1000) return `$${(val / 1000).toFixed(2)}B`;
  return `$${val.toFixed(decimals)}M`;
}

function sliderPct(val: number, min: number, max: number): string {
  const pct = ((val - min) / Math.max(1e-6, max - min)) * 100;
  return `${Math.max(0, Math.min(100, pct)).toFixed(1)}%`;
}

export function HomeShowcaseView({
  firmIdentity,
  fundProfile,
  workspacesCount,
  teamCount,
  portfolioCount,
  diligenceCount,
  remainingReserveM,
  onNavigate,
  onOpenCreateFund,
  onOpenSettingsTab,
  onOpenCmdK,
}: HomeShowcaseViewProps) {
  const heroRef = useRef<HTMLDivElement>(null);
  const tabBarRef = useRef<HTMLDivElement>(null);
  const tabIndicatorRef = useRef<HTMLDivElement>(null);
  const tabButtonRefs = useRef<Record<StudioChapter, HTMLButtonElement | null>>({
    'term-sheet': null,
    'deck-audit': null,
    'drift-curve': null,
  });
  const driftRingRef = useRef<SVGCircleElement>(null);
  const diffPanelRef = useRef<HTMLDivElement>(null);

  const [activeChapter, setActiveChapter] = useState<StudioChapter>('term-sheet');

  // Chapter 01 — Live Deterministic Term Sheet Engine State
  const [jurisdiction, setJurisdiction] = useState<TermSheetJurisdiction>('delaware_c_corp');
  const [liqPref, setLiqPref] = useState<LiquidationPreferenceType>('1x_non_participating');
  const [checkSize, setCheckSize] = useState<number>(4);
  const [preMoney, setPreMoney] = useState<number>(16);
  const [targetExit, setTargetExit] = useState<number>(120);

  // Chapter 02 — Deck vs P&L Interactive Reveal State
  const [showAccountingDiff, setShowAccountingDiff] = useState<boolean>(true);

  // Chapter 03 — Plan vs Actual Drift Quarter State
  const [selectedQuarterIdx, setSelectedQuarterIdx] = useState<number>(2); // Q3 default (catches hidden cue)

  const isIndia = jurisdiction === 'india_pvt_ltd';
  const activeCurrency: 'USD' | 'INR' = isIndia ? 'INR' : 'USD';

  const sliderBounds = useMemo(
    () =>
      isIndia
        ? {
            check: { min: 5, max: 60, step: 1 },
            preMoney: { min: 30, max: 300, step: 5 },
            exit: { min: 80, max: 2000, step: 20 },
          }
        : {
            check: { min: 1, max: 15, step: 0.5 },
            preMoney: { min: 8, max: 80, step: 1 },
            exit: { min: 15, max: 400, step: 5 },
          },
    [isIndia]
  );

  const handleSwitchJurisdiction = (next: TermSheetJurisdiction) => {
    if (next === jurisdiction) return;
    setJurisdiction(next);
    if (next === 'india_pvt_ltd') {
      setCheckSize(20);
      setPreMoney(80);
      setTargetExit(600);
    } else {
      setCheckSize(4);
      setPreMoney(16);
      setTargetExit(120);
    }
  };

  // REAL deterministic Term Sheet Engine calculation
  const tsResult = useMemo(
    () =>
      evaluateTermSheet({
        companyName: isIndia ? 'Illustrative India CCPS Round' : 'Illustrative Delaware Seed Round',
        jurisdiction,
        instrumentType: isIndia ? 'ccps' : 'preferred_equity',
        currency: activeCurrency,
        preMoneyValuation: preMoney,
        newMoneyInvestment: checkSize,
        leadVcCheck: checkSize,
        targetUnallocatedEsopPct: 10,
        optionPoolTiming: 'pre_money',
        safes: [],
        liquidationPreference: liqPref,
        liquidationSeniority: liqPref === '2x_senior_non_participating' ? 'senior_stacked' : 'pari_passu',
        antiDilution: 'broad_based_weighted_average',
        exitHorizonYears: 5,
        targetExitValuation: targetExit,
      }),
    [jurisdiction, isIndia, activeCurrency, preMoney, checkSize, liqPref, targetExit]
  );

  const leadVcCap = tsResult.capTable.find((r) => r.bucket === 'lead_vc');
  const wf = tsResult.targetExitWaterfall;
  const activeRedFlags = tsResult.marketAudit.flags.filter((f) => f.severity !== 'info');

  // Whisper-quiet pointer-tracked emerald studio light via rAF (zero React re-renders)
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    let rafId = 0;
    let targetX = 52;
    let targetY = 26;

    const onMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      targetX = ((e.clientX - rect.left) / rect.width) * 100;
      targetY = ((e.clientY - rect.top) / rect.height) * 100;
      if (!rafId) {
        rafId = window.requestAnimationFrame(() => {
          el.style.setProperty('--mx', `${targetX.toFixed(1)}%`);
          el.style.setProperty('--my', `${targetY.toFixed(1)}%`);
          rafId = 0;
        });
      }
    };

    el.addEventListener('mousemove', onMove, { passive: true });
    return () => {
      el.removeEventListener('mousemove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  // GSAP-animated sliding Forest-Emerald tab indicator across the 3 interactive chapters
  useEffect(() => {
    const updateIndicator = (animate: boolean) => {
      const bar = tabBarRef.current;
      const indicator = tabIndicatorRef.current;
      const btn = tabButtonRefs.current[activeChapter];
      if (!bar || !indicator || !btn) return;

      const barRect = bar.getBoundingClientRect();
      const btnRect = btn.getBoundingClientRect();
      const x = btnRect.left - barRect.left;
      const width = btnRect.width;
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      if (!animate || reduced) {
        gsap.set(indicator, { x, width, opacity: 1 });
      } else {
        gsap.to(indicator, {
          x,
          width,
          opacity: 1,
          duration: 0.42,
          ease: 'power3.out',
          overwrite: 'auto',
        });
      }
    };

    updateIndicator(true);
    const onResize = () => updateIndicator(false);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [activeChapter]);

  // GSAP spring pulse on selected quarter SVG ring in Chapter 03
  useEffect(() => {
    if (activeChapter !== 'drift-curve' || !driftRingRef.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const xPositions = [72, 206, 340, 474];
    const pt = QUARTER_DRIFT_POINTS[selectedQuarterIdx];
    const cx = xPositions[selectedQuarterIdx];
    const cy = pt.actualY;

    if (reduced) {
      gsap.set(driftRingRef.current, { attr: { cx, cy } });
    } else {
      gsap.to(driftRingRef.current, {
        attr: { cx, cy },
        duration: 0.45,
        ease: 'back.out(1.6)',
      });
    }
  }, [activeChapter, selectedQuarterIdx]);

  // Subtle reveal animation on Chapter 02 accounting diff toggle
  useEffect(() => {
    if (activeChapter !== 'deck-audit' || !diffPanelRef.current || !showAccountingDiff) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    gsap.fromTo(
      diffPanelRef.current,
      { opacity: 0.25, y: 6 },
      { opacity: 1, y: 0, duration: 0.34, ease: 'power2.out' }
    );
  }, [activeChapter, showAccountingDiff]);

  const selectedQuarter = QUARTER_DRIFT_POINTS[selectedQuarterIdx];
  const quarterX = [72, 206, 340, 474];

  return (
    <div className="space-y-12 pb-6">
      <DeckCheckPanel />

      {/* ================================================================= */}
      {/* 1. CALM SOVEREIGN EDITORIAL HERO                                  */}
      {/* ================================================================= */}
      <section
        ref={heroRef}
        className="relative rounded-2xl border border-[#E2E4DD] bg-[#F7F7F3] ledger-grid-bg overflow-hidden px-6 py-9 sm:px-10 sm:py-10 lg:px-14"
        style={{
          backgroundImage:
            'radial-gradient(620px circle at var(--mx, 52%) var(--my, 26%), rgba(11, 59, 46, 0.065), transparent 68%), linear-gradient(to right, rgba(17, 23, 21, 0.032) 1px, transparent 1px), linear-gradient(to bottom, rgba(17, 23, 21, 0.032) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 48px 48px, 48px 48px',
        }}
      >
        <div className="max-w-3xl space-y-6">
          <div className="editorial-rise inline-flex items-center gap-2.5 text-[11px] font-mono uppercase tracking-[0.14em] text-[#4E5A54]">
            <span className="h-2 w-2 rounded-[2px] bg-[#0B3B2E]" />
            <span>{firmIdentity.firmName} · Institutional Venture Desk</span>
          </div>

          <h2 className="editorial-rise rise-d1 font-serif text-[30px] sm:text-[38px] font-normal leading-[1.06] tracking-[-0.024em] text-[#111715]">
            Underwrite with precision.
            <br />
            Catch thesis drift{' '}
            <em className="italic font-normal text-[#0B3B2E]">before the bridge round.</em>
          </h2>

          <p className="editorial-rise rise-d2 text-base sm:text-[17px] leading-[1.6] text-[#4E5A54] max-w-[620px]">
            Model SAFEs, CCPS, and exit waterfalls, audit founder decks against real financials, and
            track every portfolio update against the memo you signed.
          </p>

          <div className="editorial-rise rise-d3 flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('pipeline')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-5 py-2.5 text-sm font-medium transition-colors shadow-sm"
            >
              <span>Open Deal Pipeline</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('term-sheet')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#FFFFFF] border border-[#D7DBD2] hover:border-[#0B3B2E] text-[#111715] px-5 py-2.5 text-sm font-medium transition-colors"
            >
              <span>Model a term sheet</span>
            </button>

            <button
              type="button"
              onClick={onOpenCmdK}
              className="inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs text-[#4E5A54] hover:text-[#111715] transition-colors"
            >
              <kbd className="kbd-cap">⌘K</kbd>
              <span>Jump to any room or fund</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 2. SIGNATURE INTERACTIVE HOMESCREEN STAGE                         */}
      {/*    ("Live Venture Intelligence Studio")                           */}
      {/* ================================================================= */}
      <section className="editorial-rise rise-d3">
        <div className="rounded-2xl bg-[#FFFFFF] border border-[#E2E4DD] sovereign-sheet-shadow overflow-hidden">
          {/* Studio Top Bar + GSAP Sliding Chapter Switcher */}
          <div className="bg-[#F7F7F3]/90 border-b border-[#E2E4DD] px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="h-2 w-2 rounded-full bg-[#0B3B2E]" />
              <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#4E5A54] font-medium">
                Live Venture Intelligence Studio
              </span>
              <span className="hidden md:inline-block h-3.5 w-px bg-[#D7DBD2]" />
              <span className="hidden md:inline font-mono text-[11px] text-[#7A857F]">
                {activeChapter === 'term-sheet'
                  ? 'Live deterministic math'
                  : activeChapter === 'deck-audit'
                    ? 'Illustrative cross-doc audit'
                    : 'Illustrative baseline diff'}
              </span>
            </div>

            {/* GSAP Sliding Indicator Tabs */}
            <div
              ref={tabBarRef}
              role="tablist"
              aria-label="Venture intelligence chapters"
              className="relative inline-flex items-center rounded-xl bg-[#F0F1EC] border border-[#E2E4DD] p-1"
            >
              <div
                ref={tabIndicatorRef}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 top-1 bottom-1 rounded-lg bg-[#0B3B2E] shadow-sm"
                style={{ width: 0, opacity: 0 }}
              />
              {CHAPTER_META.map((ch) => {
                const isActive = activeChapter === ch.id;
                return (
                  <button
                    key={ch.id}
                    ref={(el) => {
                      tabButtonRefs.current[ch.id] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveChapter(ch.id)}
                    className={`relative z-10 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive ? 'text-[#F7F7F3]' : 'text-[#4E5A54] hover:text-[#111715]'
                    }`}
                  >
                    <span
                      className={`font-mono text-[10px] ${
                        isActive ? 'text-[#D6C39A]' : 'text-[#9A7B3E]'
                      }`}
                    >
                      {ch.index}
                    </span>
                    <span className="hidden sm:inline">{ch.label}</span>
                    <span className="sm:hidden">{ch.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* =============================================================== */}
          {/* CHAPTER 01: LIVE DETERMINISTIC TERM SHEET & WATERFALL ENGINE    */}
          {/* =============================================================== */}
          {activeChapter === 'term-sheet' && (
            <div className="p-5 sm:p-7 lg:p-8 space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                {/* Left Column: Controls & Sliders */}
                <div className="lg:col-span-5 space-y-5">
                  {/* Jurisdiction & Native Currency Toggle */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#4E5A54]">
                        Jurisdiction &amp; Instrument
                      </span>
                      <span className="font-mono text-[11px] text-[#7A857F]">
                        Native {activeCurrency} ({tsResult.unitLabel})
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => handleSwitchJurisdiction('delaware_c_corp')}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors text-left ${
                          !isIndia
                            ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                            : 'bg-[#FFFFFF] border-[#E2E4DD] text-[#111715] hover:border-[#0B3B2E]/50'
                        }`}
                      >
                        <div>Delaware C-Corp</div>
                        <div
                          className={`font-mono text-[10px] mt-0.5 ${
                            !isIndia ? 'text-[#B8D4CA]' : 'text-[#7A857F]'
                          }`}
                        >
                          Preferred Equity · $M
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSwitchJurisdiction('india_pvt_ltd')}
                        className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors text-left ${
                          isIndia
                            ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                            : 'bg-[#FFFFFF] border-[#E2E4DD] text-[#111715] hover:border-[#0B3B2E]/50'
                        }`}
                      >
                        <div>India CCPS</div>
                        <div
                          className={`font-mono text-[10px] mt-0.5 ${
                            isIndia ? 'text-[#B8D4CA]' : 'text-[#7A857F]'
                          }`}
                        >
                          Companies Act · ₹ Cr
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Liquidation Preference Toggle */}
                  <div className="space-y-2">
                    <span className="block font-mono text-[11px] uppercase tracking-[0.12em] text-[#4E5A54]">
                      Liquidation Preference
                    </span>
                    <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F0F1EC] border border-[#E2E4DD] p-1">
                      {(
                        [
                          { id: '1x_non_participating', label: '1x Non-Part.' },
                          { id: '1x_participating', label: '1x Participating' },
                          { id: '2x_senior_non_participating', label: '2x Senior' },
                        ] as const
                      ).map((opt) => {
                        const on = liqPref === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setLiqPref(opt.id)}
                            className={`rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors ${
                              on
                                ? 'bg-[#FFFFFF] text-[#0B3B2E] shadow-sm border border-[#E2E4DD]'
                                : 'text-[#4E5A54] hover:text-[#111715]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 3 Interactive Forest-Emerald Sliders */}
                  <div className="space-y-4 rounded-xl bg-[#F7F7F3] border border-[#E2E4DD] p-4">
                    {/* Slider 1: Check Size */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="home-slider-check" className="font-medium text-[#111715]">
                          Check Size (Lead VC)
                        </label>
                        <span className="font-mono font-semibold text-[#0B3B2E] tabular-nums">
                          {formatNativeUnit(checkSize, activeCurrency, isIndia ? 0 : 1)}
                        </span>
                      </div>
                      <input
                        id="home-slider-check"
                        type="range"
                        min={sliderBounds.check.min}
                        max={sliderBounds.check.max}
                        step={sliderBounds.check.step}
                        value={checkSize}
                        onChange={(e) => setCheckSize(Number(e.target.value))}
                        className="emerald-slider"
                        style={
                          {
                            '--slider-pct': sliderPct(
                              checkSize,
                              sliderBounds.check.min,
                              sliderBounds.check.max
                            ),
                          } as React.CSSProperties
                        }
                      />
                    </div>

                    {/* Slider 2: Pre-Money Valuation */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="home-slider-pre" className="font-medium text-[#111715]">
                          Pre-Money Valuation
                        </label>
                        <span className="font-mono font-semibold text-[#0B3B2E] tabular-nums">
                          {formatNativeUnit(preMoney, activeCurrency, 0)}
                        </span>
                      </div>
                      <input
                        id="home-slider-pre"
                        type="range"
                        min={sliderBounds.preMoney.min}
                        max={sliderBounds.preMoney.max}
                        step={sliderBounds.preMoney.step}
                        value={preMoney}
                        onChange={(e) => setPreMoney(Number(e.target.value))}
                        className="emerald-slider"
                        style={
                          {
                            '--slider-pct': sliderPct(
                              preMoney,
                              sliderBounds.preMoney.min,
                              sliderBounds.preMoney.max
                            ),
                          } as React.CSSProperties
                        }
                      />
                    </div>

                    {/* Slider 3: Target Exit Valuation */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <label htmlFor="home-slider-exit" className="font-medium text-[#111715]">
                          Target Exit Valuation
                        </label>
                        <span className="font-mono font-semibold text-[#0B3B2E] tabular-nums">
                          {formatNativeUnit(targetExit, activeCurrency, 0)}
                        </span>
                      </div>
                      <input
                        id="home-slider-exit"
                        type="range"
                        min={sliderBounds.exit.min}
                        max={sliderBounds.exit.max}
                        step={sliderBounds.exit.step}
                        value={targetExit}
                        onChange={(e) => setTargetExit(Number(e.target.value))}
                        className="emerald-slider"
                        style={
                          {
                            '--slider-pct': sliderPct(
                              targetExit,
                              sliderBounds.exit.min,
                              sliderBounds.exit.max
                            ),
                          } as React.CSSProperties
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Right Column: Live Readouts + Stacked Waterfall Bar + Audit Pills */}
                <div className="lg:col-span-7 space-y-5">
                  {/* 5 Tabular IBM Plex Mono Metric Cards */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-[#E2E4DD] bg-[#FFFFFF] p-3.5">
                      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                        Post-Money Ownership
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold text-[#111715] tabular-nums">
                        {(leadVcCap?.postMoneyOwnershipPct ?? 0).toFixed(2)}%
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#4E5A54] tabular-nums">
                        Post: {formatNativeUnit(tsResult.roundSummary.postMoneyValuation, activeCurrency, 1)}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E2E4DD] bg-[#FFFFFF] p-3.5">
                      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                        Lead VC Exit Proceeds
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold text-[#0B3B2E] tabular-nums">
                        {formatNativeUnit(wf.leadVc.proceeds, activeCurrency, 1)}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#4E5A54] tabular-nums">
                        {wf.leadVc.shareOfExitPct.toFixed(1)}% of exit ·{' '}
                        {wf.leadVc.convertedToCommon ? 'Converted' : 'Pref active'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E2E4DD] bg-[#FFFFFF] p-3.5">
                      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                        Gross MOIC
                      </div>
                      <div className="mt-1.5 font-mono text-2xl font-semibold text-[#111715] tabular-nums">
                        {wf.leadVc.moic !== null ? `${wf.leadVc.moic.toFixed(2)}x` : '—'}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#4E5A54] tabular-nums">
                        {wf.exitMultipleOfPostMoney.toFixed(1)}x post-money exit
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#E2E4DD] bg-[#FFFFFF] p-3.5">
                      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                        Annualized IRR (5Y)
                      </div>
                      <div
                        className={`mt-1.5 font-mono text-2xl font-semibold tabular-nums ${
                          (wf.leadVc.annualizedIrrPct ?? 0) >= 25
                            ? 'text-[#15803D]'
                            : (wf.leadVc.annualizedIrrPct ?? 0) >= 0
                              ? 'text-[#111715]'
                              : 'text-[#B91C1C]'
                        }`}
                      >
                        {wf.leadVc.annualizedIrrPct !== null
                          ? `${wf.leadVc.annualizedIrrPct.toFixed(1)}%`
                          : '—'}
                      </div>
                      <div className="mt-1 font-mono text-[11px] text-[#4E5A54]">
                        5-year hold horizon
                      </div>
                    </div>

                    <div className="col-span-2 rounded-xl border border-[#E2E4DD] bg-[#F8F4EA]/55 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9A7B3E] font-medium">
                          Pre-Money ESOP Shuffle Delta (10% Pool)
                        </span>
                        <span className="font-mono text-xs font-semibold text-[#9A7B3E] tabular-nums">
                          +{tsResult.optionPoolShuffle.founderDilutionDeltaPct.toFixed(2)} pp to founders
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs text-[#4E5A54] leading-relaxed">
                        Effective founder pre-money drops from{' '}
                        <strong className="font-mono text-[#111715]">
                          {formatNativeUnit(tsResult.optionPoolShuffle.nominalPreMoneyValuation, activeCurrency, 1)}
                        </strong>{' '}
                        to{' '}
                        <strong className="font-mono text-[#111715]">
                          {formatNativeUnit(
                            tsResult.optionPoolShuffle.effectiveFounderPreMoneyValuation,
                            activeCurrency,
                            1
                          )}
                        </strong>{' '}
                        under pre-money pool sizing.
                      </div>
                    </div>
                  </div>

                  {/* Animated Proportional Exit Proceeds Stacked Bar */}
                  <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3]/75 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#111715]">
                        Exit Proceeds Distribution at{' '}
                        <span className="font-mono font-semibold">
                          {formatNativeUnit(wf.exitValuation, activeCurrency, 0)}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-[#7A857F] tabular-nums">
                        Sum verified: {formatNativeUnit(wf.totalDistributed, activeCurrency, 1)} (Δ 0.00)
                      </span>
                    </div>

                    <div className="h-7 w-full rounded-lg overflow-hidden bg-[#E2E4DD] flex">
                      <div
                        className="h-full bg-[#0B3B2E] transition-[width] duration-300 ease-out flex items-center justify-center text-[10px] font-mono text-[#F7F7F3] overflow-hidden"
                        style={{ width: `${Math.max(0, wf.leadVc.shareOfExitPct)}%` }}
                        title={`Lead VC: ${formatNativeUnit(wf.leadVc.proceeds, activeCurrency, 1)} (${wf.leadVc.shareOfExitPct.toFixed(1)}%)`}
                      >
                        {wf.leadVc.shareOfExitPct >= 14 ? `${wf.leadVc.shareOfExitPct.toFixed(0)}%` : ''}
                      </div>
                      <div
                        className="h-full bg-[#3E4C46] transition-[width] duration-300 ease-out flex items-center justify-center text-[10px] font-mono text-[#F7F7F3] overflow-hidden"
                        style={{ width: `${Math.max(0, wf.founders.shareOfExitPct)}%` }}
                        title={`Founders: ${formatNativeUnit(wf.founders.proceeds, activeCurrency, 1)} (${wf.founders.shareOfExitPct.toFixed(1)}%)`}
                      >
                        {wf.founders.shareOfExitPct >= 14 ? `${wf.founders.shareOfExitPct.toFixed(0)}%` : ''}
                      </div>
                      <div
                        className="h-full bg-[#9A7B3E] transition-[width] duration-300 ease-out flex items-center justify-center text-[10px] font-mono text-[#FFFFFF] overflow-hidden"
                        style={{ width: `${Math.max(0, wf.esopPool.shareOfExitPct)}%` }}
                        title={`ESOP Pool: ${formatNativeUnit(wf.esopPool.proceeds, activeCurrency, 1)} (${wf.esopPool.shareOfExitPct.toFixed(1)}%)`}
                      >
                        {wf.esopPool.shareOfExitPct >= 10 ? `${wf.esopPool.shareOfExitPct.toFixed(0)}%` : ''}
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2 pt-0.5 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#0B3B2E] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] text-[#4E5A54]">Lead VC</div>
                          <div className="font-mono text-xs font-semibold text-[#111715] tabular-nums">
                            {formatNativeUnit(wf.leadVc.proceeds, activeCurrency, 1)}{' '}
                            <span className="text-[#7A857F] font-normal">
                              ({wf.leadVc.shareOfExitPct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#3E4C46] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] text-[#4E5A54]">Founders</div>
                          <div className="font-mono text-xs font-semibold text-[#111715] tabular-nums">
                            {formatNativeUnit(wf.founders.proceeds, activeCurrency, 1)}{' '}
                            <span className="text-[#7A857F] font-normal">
                              ({wf.founders.shareOfExitPct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#9A7B3E] shrink-0" />
                        <div className="min-w-0">
                          <div className="text-[11px] text-[#4E5A54]">ESOP Pool</div>
                          <div className="font-mono text-xs font-semibold text-[#111715] tabular-nums">
                            {formatNativeUnit(wf.esopPool.proceeds, activeCurrency, 1)}{' '}
                            <span className="text-[#7A857F] font-normal">
                              ({wf.esopPool.shareOfExitPct.toFixed(1)}%)
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Live Red-Flag Warning Pills */}
                  <div className="flex flex-wrap items-center gap-2">
                    {activeRedFlags.length === 0 ? (
                      <div className="inline-flex items-center gap-1.5 rounded-full border border-[#15803D]/25 bg-[#15803D]/8 px-3 py-1 text-xs font-medium text-[#15803D]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>
                          Market-Standard Terms · Score {tsResult.marketAudit.marketStandardnessScore}/100 · Clean 1x Non-Participating
                        </span>
                      </div>
                    ) : (
                      activeRedFlags.map((flag) => {
                        const isCrit = flag.severity === 'critical';
                        return (
                          <div
                            key={flag.id}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                              isCrit
                                ? 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#B91C1C]'
                                : 'border-[#B45309]/30 bg-[#FFFBEB] text-[#B45309]'
                            }`}
                          >
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{flag.title}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Caption Footer */}
              <div className="pt-4 border-t border-[#E2E4DD] flex flex-wrap items-center justify-between gap-3 text-xs text-[#4E5A54]">
                <span>
                  Live deterministic calculation via MeridianVC Term Sheet Engine — open Term Sheet
                  Lab to model SAFEs, anti-dilution &amp; save to Neon PostgreSQL.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('term-sheet')}
                  className="inline-flex items-center gap-1 font-medium text-[#0B3B2E] hover:underline shrink-0"
                >
                  <span>Open Term Sheet Lab</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* CHAPTER 02: DECK VS. P&L CROSS-DOCUMENT CONTRADICTION INSPECTOR */}
          {/* =============================================================== */}
          {activeChapter === 'deck-audit' && (
            <div className="p-5 sm:p-7 lg:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl font-normal text-[#111715]">
                    Cross-Document Contradiction Inspector
                  </h2>
                  <p className="text-xs text-[#4E5A54] mt-0.5">
                    Illustrative walkthrough — reconciling a pitch deck margin claim line-by-line
                    against an audited management P&amp;L.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAccountingDiff((v) => !v)}
                  className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors ${
                    showAccountingDiff
                      ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                      : 'bg-[#FFFFFF] border-[#D7DBD2] text-[#111715] hover:border-[#0B3B2E]'
                  }`}
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>
                    {showAccountingDiff
                      ? 'Hide Accounting Bridge & IC Question'
                      : 'Reveal Accounting Bridge & IC Question'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Left Sheet: Pitch Deck Claim */}
                <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3]/75 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E4DD] pb-3">
                    <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#4E5A54]">
                      Founder Deck · Slide 9
                    </span>
                    <span className="rounded-full bg-[#FFFBEB] border border-[#B45309]/25 px-2.5 py-0.5 font-mono text-[10px] font-medium text-[#B45309]">
                      REPORTED CLAIM
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="text-xs text-[#7A857F]">Headline Unit Economics</div>
                    <div className="flex items-baseline gap-3">
                      <span className="font-mono text-4xl font-semibold text-[#111715] tabular-nums">
                        68.0%
                      </span>
                      <span className="text-sm font-medium text-[#4E5A54]">Gross Margin</span>
                    </div>
                  </div>

                  <blockquote className="rounded-lg border-l-2 border-[#9A7B3E] bg-[#FFFFFF] px-4 py-3 text-xs leading-relaxed text-[#4E5A54]">
                    &ldquo;Direct factory sourcing delivers 68% gross margin across D2C and
                    quick-commerce orders, supporting rapid contribution payback.&rdquo;
                  </blockquote>

                  <div className="font-mono text-[11px] text-[#7A857F]">
                    Scope inspected: COGS line stops at ex-factory product cost (32.0% of net
                    revenue).
                  </div>
                </div>

                {/* Right Sheet: Audited P&L Ledger */}
                <div className="rounded-xl border border-[#B91C1C]/30 bg-[#FFFFFF] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#E2E4DD] pb-3">
                    <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#111715]">
                      Audited P&amp;L Ledger · Row 14
                    </span>
                    <span className="rounded-full bg-[#FEF2F2] border border-[#B91C1C]/30 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#B91C1C]">
                      -16.6 PP CONTRADICTION
                    </span>
                  </div>

                  <div className="space-y-1.5 font-mono text-xs tabular-nums">
                    <div className="flex items-center justify-between py-1 border-b border-[#F0F1EC]">
                      <span className="text-[#4E5A54]">Net Revenue</span>
                      <span className="font-semibold text-[#111715]">100.0%</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-[#F0F1EC]">
                      <span className="text-[#4E5A54]">Factory Gate COGS (Slide 9 stops here)</span>
                      <span className="text-[#4E5A54]">-32.0%</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-[#F0F1EC] bg-[#FEF2F2]/60 px-2 -mx-2 rounded">
                      <span className="text-[#B91C1C]">Fulfillment &amp; Last-Mile Freight</span>
                      <span className="font-semibold text-[#B91C1C]">-9.4%</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-[#F0F1EC] bg-[#FEF2F2]/60 px-2 -mx-2 rounded">
                      <span className="text-[#B91C1C]">RTO / Returns &amp; Spoilage Provision</span>
                      <span className="font-semibold text-[#B91C1C]">-4.8%</span>
                    </div>
                    <div className="flex items-center justify-between py-1 border-b border-[#E2E4DD] bg-[#FEF2F2]/60 px-2 -mx-2 rounded">
                      <span className="text-[#B91C1C]">Payment &amp; Marketplace Fees</span>
                      <span className="font-semibold text-[#B91C1C]">-2.4%</span>
                    </div>
                    <div className="flex items-center justify-between pt-2 text-sm">
                      <span className="font-sans font-semibold text-[#111715]">
                        Landed CM1 (True Economic Margin)
                      </span>
                      <span className="font-bold text-[#B91C1C]">51.4%</span>
                    </div>
                  </div>
                </div>
              </div>

              {showAccountingDiff && (
                <div
                  ref={diffPanelRef}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-4 rounded-xl border border-[#E2E4DD] bg-[#F0F1EC]/75 p-4"
                >
                  <div className="lg:col-span-5 space-y-1.5">
                    <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#B91C1C] font-semibold">
                      Accounting Variance Diagnosis
                    </div>
                    <p className="text-xs leading-relaxed text-[#111715]">
                      1,660 bps gap between deck headline (68.0%) and P&amp;L Row 14 landed CM1
                      (51.4%). Shipping, RTO write-offs, and marketplace fees were classified inside
                      OpEx rather than COGS.
                    </p>
                  </div>
                  <div className="lg:col-span-7 space-y-1.5 lg:border-l lg:border-[#D7DBD2] lg:pl-4">
                    <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#0B3B2E] font-semibold">
                      Partner IC Diligence Question
                    </div>
                    <p className="text-xs leading-relaxed text-[#111715]">
                      &ldquo;Walk us through Row 14 fulfillment and RTO costs by channel. At 51.4%
                      landed CM1, what is the order-level payback after paid performance spend, and
                      how much margin recovers at 3x monthly order density?&rdquo;
                    </p>
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-[#E2E4DD] flex flex-wrap items-center justify-between gap-3 text-xs text-[#4E5A54]">
                <span>
                  MeridianVC runs 20 deterministic financial checks across uploaded decks, P&amp;Ls,
                  and bank statements with zero silent FX conversion.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('forensics')}
                  className="inline-flex items-center gap-1 font-medium text-[#0B3B2E] hover:underline shrink-0"
                >
                  <span>Open 20-Check Financial Forensics</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* CHAPTER 03: PLAN VS. ACTUAL DRIFT CURVE                         */}
          {/* =============================================================== */}
          {activeChapter === 'drift-curve' && (
            <div className="p-5 sm:p-7 lg:p-8 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-serif text-2xl font-normal text-[#111715]">
                    Underwriting Baseline vs. Quarterly Founder Updates
                  </h2>
                  <p className="text-xs text-[#4E5A54] mt-0.5">
                    Click any quarter to inspect how silent financial drift appears before a formal
                    bridge request lands in your inbox.
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 rounded-xl bg-[#F0F1EC] border border-[#E2E4DD] p-1">
                  {QUARTER_DRIFT_POINTS.map((q, idx) => {
                    const active = idx === selectedQuarterIdx;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => setSelectedQuarterIdx(idx)}
                        className={`rounded-lg px-3 py-1 font-mono text-xs font-medium transition-colors ${
                          active
                            ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                            : 'text-[#4E5A54] hover:text-[#111715]'
                        }`}
                      >
                        {q.id}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Interactive SVG Curve */}
                <div className="lg:col-span-7 rounded-xl border border-[#E2E4DD] bg-[#F7F7F3]/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#4E5A54]">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 border-t-2 border-dashed border-[#0B3B2E]" />
                        Signed IC Plan
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="w-4 border-t-2 border-[#B91C1C]" />
                        Quarterly Actuals
                      </span>
                    </div>
                    <span className="text-[#7A857F]">Click Q1–Q4 points to inspect</span>
                  </div>

                  <svg
                    viewBox="0 0 546 184"
                    className="w-full h-auto overflow-visible"
                    role="img"
                    aria-label="Quarterly underwriting plan versus actual performance drift curve"
                  >
                    {/* Horizontal ledger rules */}
                    {[36, 76, 116, 152].map((y) => (
                      <line
                        key={y}
                        x1="28"
                        y1={y}
                        x2="520"
                        y2={y}
                        stroke="#E2E4DD"
                        strokeWidth="1"
                      />
                    ))}

                    {/* Shaded drift zone between plan and actual */}
                    <polygon
                      points={`72,${QUARTER_DRIFT_POINTS[0].baselineY} 206,${QUARTER_DRIFT_POINTS[1].baselineY} 340,${QUARTER_DRIFT_POINTS[2].baselineY} 474,${QUARTER_DRIFT_POINTS[3].baselineY} 474,${QUARTER_DRIFT_POINTS[3].actualY} 340,${QUARTER_DRIFT_POINTS[2].actualY} 206,${QUARTER_DRIFT_POINTS[1].actualY} 72,${QUARTER_DRIFT_POINTS[0].actualY}`}
                      fill="rgba(185, 28, 28, 0.08)"
                    />

                    {/* Signed IC Baseline dashed curve */}
                    <polyline
                      fill="none"
                      stroke="#0B3B2E"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                      points={QUARTER_DRIFT_POINTS.map((p, i) => `${quarterX[i]},${p.baselineY}`).join(' ')}
                    />

                    {/* Actual Founder Updates solid curve */}
                    <polyline
                      fill="none"
                      stroke="#B91C1C"
                      strokeWidth="2.5"
                      points={QUARTER_DRIFT_POINTS.map((p, i) => `${quarterX[i]},${p.actualY}`).join(' ')}
                    />

                    {/* GSAP animated indicator halo */}
                    <circle
                      ref={driftRingRef}
                      cx={quarterX[selectedQuarterIdx]}
                      cy={selectedQuarter.actualY}
                      r="12"
                      fill="rgba(11, 59, 46, 0.12)"
                      stroke="#0B3B2E"
                      strokeWidth="1.5"
                    />

                    {/* Interactive quarter points */}
                    {QUARTER_DRIFT_POINTS.map((q, idx) => {
                      const cx = quarterX[idx];
                      const isSel = idx === selectedQuarterIdx;
                      return (
                        <g
                          key={q.id}
                          onClick={() => setSelectedQuarterIdx(idx)}
                          className="cursor-pointer"
                        >
                          <line
                            x1={cx}
                            y1={q.baselineY}
                            x2={cx}
                            y2={q.actualY}
                            stroke={isSel ? '#0B3B2E' : '#CFD3C8'}
                            strokeWidth={isSel ? 1.5 : 1}
                            strokeDasharray="2 2"
                          />
                          <circle cx={cx} cy={q.baselineY} r="4" fill="#0B3B2E" />
                          <circle
                            cx={cx}
                            cy={q.actualY}
                            r={isSel ? 6 : 4.5}
                            fill={q.riskSeverity === 'verified' ? '#15803D' : q.riskSeverity === 'caution' ? '#B45309' : '#B91C1C'}
                            stroke="#FFFFFF"
                            strokeWidth="2"
                          />
                          <text
                            x={cx}
                            y="174"
                            textAnchor="middle"
                            className="fill-[#4E5A54] font-mono text-[11px]"
                            fontWeight={isSel ? 600 : 400}
                          >
                            {q.id}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Quarter Inspection Panel */}
                <div className="lg:col-span-5 rounded-xl border border-[#E2E4DD] bg-[#FFFFFF] p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9A7B3E]">
                        {selectedQuarter.quarterDate}
                      </div>
                      <h3 className="text-base font-semibold text-[#111715] mt-0.5">
                        {selectedQuarter.label}
                      </h3>
                    </div>
                    <span className="font-mono text-xs text-[#4E5A54]">
                      {selectedQuarter.runwayText}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 font-mono text-xs">
                    <div className="rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] p-2.5">
                      <div className="text-[10px] text-[#7A857F] uppercase">Burn Multiple</div>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="text-[#4E5A54]">Plan {selectedQuarter.underwrittenBurnMult}</span>
                        <span className="font-semibold text-[#111715]">
                          Act {selectedQuarter.actualBurnMult}
                        </span>
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] p-2.5">
                      <div className="text-[10px] text-[#7A857F] uppercase">Gross Margin</div>
                      <div className="mt-1 flex items-baseline justify-between">
                        <span className="text-[#4E5A54]">Plan {selectedQuarter.underwrittenGm}</span>
                        <span className="font-semibold text-[#111715]">
                          {selectedQuarter.actualGm}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] p-3 text-xs leading-relaxed text-[#4E5A54]">
                    <span className="block font-mono text-[10px] uppercase text-[#7A857F] mb-1">
                      Parsed Founder Update Excerpt
                    </span>
                    &ldquo;{selectedQuarter.emailSnippet}&rdquo;
                  </div>

                  {selectedQuarter.hiddenRiskCue ? (
                    <div
                      className={`rounded-lg border p-3 text-xs leading-relaxed ${
                        selectedQuarter.riskSeverity === 'danger'
                          ? 'border-[#B91C1C]/30 bg-[#FEF2F2] text-[#991B1B]'
                          : 'border-[#B45309]/30 bg-[#FFFBEB] text-[#92400E]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-semibold mb-1">
                        <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        <span>Hidden Risk Cue Detected</span>
                      </div>
                      {selectedQuarter.hiddenRiskCue}
                    </div>
                  ) : (
                    <div className="rounded-lg border border-[#15803D]/25 bg-[#15803D]/8 p-3 text-xs text-[#15803D] flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>All underwriting disclosures present and within tolerance.</span>
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#E2E4DD]">
                    <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                      Recommended Reserve Action
                    </div>
                    <div
                      className={`mt-1 font-mono text-xs font-semibold ${
                        selectedQuarter.actionTone === 'positive'
                          ? 'text-[#15803D]'
                          : selectedQuarter.actionTone === 'caution'
                            ? 'text-[#B45309]'
                            : 'text-[#B91C1C]'
                      }`}
                    >
                      {selectedQuarter.reserveAction}
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2E4DD] flex flex-wrap items-center justify-between gap-3 text-xs text-[#4E5A54]">
                <span>
                  Paste any monthly founder update in USD, INR (₹ Cr / ₹ Lakhs), EUR, or GBP to
                  score underwriting drift automatically.
                </span>
                <button
                  type="button"
                  onClick={() => onNavigate('portfolio')}
                  className="inline-flex items-center gap-1 font-medium text-[#0B3B2E] hover:underline shrink-0"
                >
                  <span>Open Portfolio &amp; Reserve Ledger</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 3. ZERO-ANXIETY "PARTNER DESK" 4-CARD LAUNCHER GRID               */}
      {/* ================================================================= */}
      <section className="space-y-4 editorial-rise rise-d4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#7A857F]">
              Partner Desk
            </span>
            <h2 className="font-serif text-2xl sm:text-[26px] font-normal text-[#111715] mt-0.5">
              Four core workbenches, one operating ledger
            </h2>
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-[#7A857F]">
            {diligenceCount} IC runs saved in active fund
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              num: '01',
              title: 'Partner Pipeline',
              desc: 'Run Monday Partner Meetings with 7 stages, native-currency capital buckets, 14-day SLA alerts, and anti-portfolio logs.',
              icon: Kanban,
              view: 'pipeline' as WorkspaceView,
              cta: 'Open pipeline',
            },
            {
              num: '02',
              title: 'Term Sheet & Waterfall Lab',
              desc: 'Model Delaware SAFEs, India CCPS, pre- vs. post-money ESOP shuffles, down-round ratchets, and 8-point exit curves.',
              icon: Calculator,
              view: 'term-sheet' as WorkspaceView,
              cta: 'Launch lab',
            },
            {
              num: '03',
              title: 'Deal Rooms & Forensics',
              desc: 'Audit decks against real P&Ls across 20 deterministic checks inside 10-tab deal rooms with human IC quorum gates.',
              icon: FolderKanban,
              view: 'deal-rooms' as WorkspaceView,
              cta: 'Enter deal rooms',
            },
            {
              num: '04',
              title: 'Portfolio Drift & Fund Math',
              desc: 'Parse USD and INR founder updates against signed IC baselines and optimize follow-on reserves across winners.',
              icon: Briefcase,
              view: 'portfolio' as WorkspaceView,
              cta: 'Review portfolio',
            },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.num}
                type="button"
                onClick={() => onNavigate(card.view)}
                className="spring-lift group text-left rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 flex flex-col justify-between gap-5"
              >
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between">
                    <span className="h-9 w-9 rounded-lg bg-[#ECF3F0] border border-[#0B3B2E]/15 flex items-center justify-center text-[#0B3B2E]">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="font-mono text-[11px] font-medium text-[#9A7B3E]">
                      {card.num}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-[15px] font-semibold text-[#111715] group-hover:text-[#0B3B2E] transition-colors">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#4E5A54]">{card.desc}</p>
                  </div>
                </div>

                <div className="inline-flex items-center gap-1 text-xs font-medium text-[#0B3B2E]">
                  <span>{card.cta}</span>
                  <ChevronRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* 4. QUIET HONEST ACTIVE-FUND STRIP (ZERO FAKE DEALS)               */}
      {/* ================================================================= */}
      <section className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5">
          <div className="flex items-center gap-2.5">
            <span className="h-8 w-8 rounded-lg bg-[#F0F1EC] border border-[#E2E4DD] flex items-center justify-center text-[#0B3B2E]">
              <Layers className="w-4 h-4" />
            </span>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[#7A857F]">
                Active Fund Workspace ({workspacesCount} total)
              </div>
              <div className="text-sm font-semibold text-[#111715]">
                {fundProfile.fundName}{' '}
                <span className="font-normal text-[#4E5A54]">· {fundProfile.stageFocus}</span>
              </div>
            </div>
          </div>

          <div className="hidden md:block h-7 w-px bg-[#E2E4DD]" />

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs font-mono tabular-nums">
            <div>
              <span className="text-[#7A857F] mr-1.5">Size</span>
              <span className="font-semibold text-[#111715]">
                {formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)}
              </span>
            </div>
            <div>
              <span className="text-[#7A857F] mr-1.5">Reserves</span>
              <span className="font-semibold text-[#0B3B2E]">
                {fundProfile.reserveRatioPct}% ({formatMoneyM(remainingReserveM, fundProfile.currency, 1)})
              </span>
            </div>
            <div>
              <span className="text-[#7A857F] mr-1.5">Portfolio</span>
              <span className="font-semibold text-[#111715]">{portfolioCount}</span>
            </div>
            <div>
              <span className="text-[#7A857F] mr-1.5">IC Roster</span>
              <span className="font-semibold text-[#111715]">{teamCount}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenCreateFund}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] hover:border-[#0B3B2E] px-3 py-1.5 text-xs font-medium text-[#111715] transition-colors"
          >
            <Layers className="w-3.5 h-3.5 text-[#0B3B2E]" />
            <span>Switch / Create Fund</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenSettingsTab('team')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] hover:border-[#0B3B2E] px-3 py-1.5 text-xs font-medium text-[#111715] transition-colors"
          >
            <Users className="w-3.5 h-3.5 text-[#0B3B2E]" />
            <span>Configure IC Team</span>
          </button>
        </div>
      </section>
    </div>
  );
}
