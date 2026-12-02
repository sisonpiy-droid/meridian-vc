'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CheckCircle2,
  Command,
  Compass,
  FileSpreadsheet,
  GitCompareArrows,
  Globe,
  Mail,
  Scale,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { STARTER_DEALS } from '@/lib/vc/presets';
import type { DealInput, FundProfile, LlmConfig } from '@/lib/vc/types';
import { formatMoneyM, formatPct } from './formatters';
import type { WorkspaceView } from './navTypes';

interface HowToUseViewProps {
  fundProfile: FundProfile;
  llmConfig: LlmConfig;
  hasWorked: boolean;
  portfolioCount: number;
  activeLessonsCount: number;
  onNavigate: (view: WorkspaceView) => void;
  onQuickLaunchCustomDeal: (name: string, url: string, sector: string) => void;
  onQuickLaunchStarterDeal: (deal: DealInput) => void;
  onQuickLaunchFounderUpdate: () => void;
  onOpenCmdK: () => void;
}

const WORKFLOW_STEPS: Array<{
  num: string;
  title: string;
  subtitle: string;
  description: string;
  cta: string;
  target: WorkspaceView;
  badge: string;
}> = [
  {
    num: '01',
    title: 'Configure Your Fund Mandate & Anti-Portfolio',
    subtitle: 'Self-serve USD / INR fund rules',
    description:
      'Set your Fund Name, Size, Reserve Ratio, Stage Focus, Target Ownership, and hard Negative Thesis exclusions. Every IC score, fund-returner waterfall, and reserve plan dynamically recalculates against your mandate.',
    cta: 'Customize Fund Profile',
    target: 'settings',
    badge: 'Mandate Engine',
  },
  {
    num: '02',
    title: 'Run Live IC Diligence or Batch CSV Triage',
    subtitle: 'Live URL fetch + Bottom-Up TAM + 3-Partner Debate',
    description:
      'Enter any live startup URL and financial snapshot — or upload an inbound pipeline CSV. MeridianVC audits bottom-up TAM vs. vendor claims, exposes GMV aggregator traps, runs a 3-partner adversarial IC debate, and strips pitch-deck buzzwords.',
    cta: 'Open IC Diligence',
    target: 'ic',
    badge: 'Pre-Investment',
  },
  {
    num: '03',
    title: 'Commit Check & Lock Underwriting Baseline',
    subtitle: 'Closed-loop handoff to live Portfolio Ledger',
    description:
      'Click "Commit Check & Onboard to Portfolio" on any IC dossier to lock the UnderwritingBaseline (target gross margin, net contribution, burn multiple, exit path), deduct capital from fund cash, and onboard the startup.',
    cta: 'Review IC Pipeline',
    target: 'ic',
    badge: 'Closed Loop',
  },
  {
    num: '04',
    title: 'Ingest Messy Founder Updates & Catch Thesis Drift',
    subtitle: 'NLP extraction + Missing-Disclosure auditor',
    description:
      'Paste raw monthly founder update emails. MeridianVC parses MRR, burn, cash, and margin compression, diffs live performance against original IC underwriting, flags omitted burn/cash disclosures, and feeds active lessons back into IC screening.',
    cta: 'Open Portfolio & Drift',
    target: 'portfolio',
    badge: 'Post-Investment',
  },
  {
    num: '05',
    title: 'Simulate Power-Law Follow-On Reserves & Export LP Briefs',
    subtitle: 'Interactive TVPI lift + Carta / Slack / Affinity sync',
    description:
      'Drag the Winner Concentration slider (30%–95%) to model TVPI lift across breakout leaders vs. bridge checks, export printable HTML IC Memos and Quarterly LP Reports, or dispatch SSRF-safe Slack/Affinity webhooks.',
    cta: 'Simulate Follow-On Reserves',
    target: 'portfolio',
    badge: 'LP Reporting',
  },
];

const CAPABILITY_CARDS = [
  {
    icon: Globe,
    tag: 'TAM & Web Grounding',
    title: 'Bottom-Up TAM & Pricing Wall Audit',
    desc: 'Fetches live company sites safely, multiplies addressable buyers × ACV, and flags inflated top-down vendor TAMs and emerging-market pricing walls.',
  },
  {
    icon: ShieldAlert,
    tag: 'Forensic Margin Audit',
    title: 'Aggregator Trap & Weak Moat Detection',
    desc: 'Decomposes GMV into net contribution margin, penalizes subsidized low-margin trading loops, and catches "better UI / first-mover" non-moats.',
  },
  {
    icon: Scale,
    tag: 'Adversarial Governance',
    title: '3-Partner IC Debate + Red-Team Critic',
    desc: 'Lead Champion, Skeptical Bear, and Fund Economist argue with cited evidence IDs (E1–En) while a bounded critic loop strips buzzwords.',
  },
  {
    icon: GitCompareArrows,
    tag: 'Closed-Loop Feedback',
    title: 'Underwriting Baseline ↔ Live Portfolio Drift',
    desc: 'Locks IC assumptions at check commit and continuously diffs founder updates against original thesis — piping live lessons back into new deal screens.',
  },
  {
    icon: Mail,
    tag: 'Unstructured Email NLP',
    title: 'Messy Update Parser & Disclosure Traps',
    desc: 'Extracts hidden metrics from casual investor emails and raises crimson alerts when founders boast about waitlists while omitting cash or monthly burn.',
  },
  {
    icon: TrendingUp,
    tag: 'Power-Law Capital Math',
    title: 'Interactive Reserve & TVPI Simulator',
    desc: 'Models follow-on concentration across outperformers vs. milestone bridges, computing live TVPI lift, Net IRR, DPI, and Carta-ready exports.',
  },
];

export function HowToUseView({
  fundProfile,
  llmConfig,
  hasWorked,
  portfolioCount,
  activeLessonsCount,
  onNavigate,
  onQuickLaunchCustomDeal,
  onQuickLaunchStarterDeal,
  onQuickLaunchFounderUpdate,
  onOpenCmdK,
}: HowToUseViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [customSector, setCustomSector] = useState(fundProfile.targetSectors[0] || 'Vertical AI SaaS');

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 16,
      duration: 0.48,
      stagger: 0.05,
    });
  }, []);

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedUrl = customUrl.trim();
    const derivedName =
      customName.trim() ||
      (cleanedUrl
        ? cleanedUrl
            .replace(/^https?:\/\//i, '')
            .replace(/^www\./i, '')
            .split(/[./]/)[0]
            .replace(/^\w/, (c) => c.toUpperCase())
        : 'Custom Prospect');
    const finalUrl = cleanedUrl
      ? /^https?:\/\//i.test(cleanedUrl)
        ? cleanedUrl
        : `https://${cleanedUrl}`
      : 'https://stripe.com';
    onQuickLaunchCustomDeal(derivedName, finalUrl, customSector);
  };

  return (
    <div ref={containerRef} className="space-y-8 pb-12">
      {/* Editorial Hero Panel (Deep Forest Institutional Frame) */}
      <section
        data-gsap-card=""
        className="forest-panel rounded-2xl p-6 sm:p-8 lg:p-10 relative overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-20"
          style={{
            backgroundImage:
              'radial-gradient(circle at 85% 20%, #B68D40 0%, transparent 45%), radial-gradient(circle at 12% 90%, #0F766E 0%, transparent 40%)',
          }}
        />
        <div className="relative z-10 grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#B68D40]/40 bg-[#13382F]/80 px-3 py-1 text-[11px] font-mono uppercase tracking-[0.14em] text-[#E5D2A3]">
              <Compass className="w-3.5 h-3.5 text-[#D4AF37]" />
              Closed-Loop Institutional Venture Operating System
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.12] tracking-tight text-[#FAF8F3]">
              Unite IC Deal Diligence with Live Portfolio Thesis Drift.
            </h1>

            <p className="text-sm sm:text-base text-[#D3DED9] leading-relaxed max-w-2xl">
              Most venture teams run investment memos in static docs and track portfolio health in scattered
              spreadsheets — losing institutional memory between entry underwriting and follow-on checks.{' '}
              <span className="text-[#FAF8F3] font-medium">MeridianVC</span> closes the loop: audit any startup
              against <strong className="text-[#E5D2A3]">{fundProfile.fundName}</strong>&apos;s mandate, commit
              winning deals directly to your portfolio ledger, detect silent margin or runway drift from raw founder
              emails, and feed live portfolio lessons straight back into future IC screens.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('ic')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#B68D40] hover:bg-[#C69C4B] text-[#0B251F] font-semibold px-4 py-2.5 text-sm transition-colors shadow-sm"
              >
                Open IC Diligence Desk
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onQuickLaunchFounderUpdate}
                className="inline-flex items-center gap-2 rounded-lg border border-[#2B5A4D] bg-[#13382F]/80 hover:bg-[#19463B] text-[#FAF8F3] font-medium px-4 py-2.5 text-sm transition-colors"
              >
                <Mail className="w-4 h-4 text-[#D4AF37]" />
                Analyze a Founder Update Email
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-transparent hover:border-[#2B5A4D] px-3 py-2.5 text-sm text-[#C8D6D0] hover:text-white transition-colors"
              >
                <Sliders className="w-4 h-4" />
                Configure Fund ({formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)})
              </button>
            </div>
          </div>

          {/* Right Live Institutional Mandate Card */}
          <div className="lg:col-span-5">
            <div className="rounded-xl bg-[#071B16]/85 border border-[#1E4A3E] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#183E34] pb-3">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#9BB0A8]">
                    Active Fund Mandate
                  </p>
                  <p className="font-serif text-lg font-semibold text-[#FAF8F3]">{fundProfile.fundName}</p>
                </div>
                <span className="rounded-md bg-[#13382F] border border-[#25594B] px-2.5 py-1 text-[11px] font-mono text-[#E5D2A3]">
                  {fundProfile.stageFocus} · {fundProfile.currency}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-[#0D2A23] border border-[#1B4237] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-[#9BB0A8] block">Fund Size</span>
                  <span className="font-mono text-lg font-semibold text-[#FAF8F3] tabular-nums">
                    {formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)}
                  </span>
                </div>
                <div className="rounded-lg bg-[#0D2A23] border border-[#1B4237] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-[#9BB0A8] block">Reserve Ratio</span>
                  <span className="font-mono text-lg font-semibold text-[#D4AF37] tabular-nums">
                    {formatPct(fundProfile.reserveRatioPct, 0)}
                  </span>
                </div>
                <div className="rounded-lg bg-[#0D2A23] border border-[#1B4237] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-[#9BB0A8] block">Active Portfolio</span>
                  <span className="font-mono text-lg font-semibold text-[#FAF8F3] tabular-nums">
                    {portfolioCount} cos
                  </span>
                </div>
                <div className="rounded-lg bg-[#0D2A23] border border-[#1B4237] p-3">
                  <span className="text-[10px] uppercase tracking-wider text-[#9BB0A8] block">Live IC Lessons</span>
                  <span className="font-mono text-lg font-semibold text-[#5EEAD4] tabular-nums">
                    {activeLessonsCount} active
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-[#A9BCB5] pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" />
                  {hasWorked ? 'Workspace activated — returning sessions open to IC Desk' : 'Guided mode — stays on Home until your first run'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Inline Try-It-Right-Now Quick-Launcher */}
      <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EFECE3]">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
              Immediate Execution · Zero Setup Required
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#10211B] mt-0.5">
              Run Your First Deal or Founder Update
            </h2>
            <p className="text-sm text-[#475852] mt-1">
              Screen any live startup URL, test one of four realistic institutional deal cases, or jump straight into
              founder update drift analysis.
            </p>
          </div>
          <button
            type="button"
            onClick={onQuickLaunchFounderUpdate}
            className="inline-flex items-center gap-2 rounded-lg border border-[#0B251F] bg-[#FAF8F3] hover:bg-[#0B251F] hover:text-[#FAF8F3] text-[#0B251F] px-3.5 py-2 text-xs font-semibold transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            Jump to Founder Update Drift Analysis
          </button>
        </div>

        {/* Custom Startup Quick Form */}
        <form onSubmit={handleQuickSubmit} className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
              Startup Name
            </label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g., Stripe, Ramp, or Acme AI"
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#10211B] placeholder:text-[#8A9891] focus:border-[#0B251F] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="md:col-span-4">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
              Live Company URL (SSRF-Safe Fetch)
            </label>
            <input
              type="text"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              placeholder="https://example.com"
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2.5 text-sm font-mono text-[#10211B] placeholder:text-[#8A9891] focus:border-[#0B251F] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
              Sector
            </label>
            <input
              type="text"
              value={customSector}
              onChange={(e) => setCustomSector(e.target.value)}
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2.5 text-sm text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
            />
          </div>
          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] font-semibold px-4 py-2.5 text-sm transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
              Screen Deal
            </button>
          </div>
        </form>

        {/* 4 Curated Institutional Starter Cases */}
        <div className="mt-6">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B7A74] font-semibold">
              Or Launch an Institutional Reference Case
            </span>
            <span className="text-xs text-[#6B7A74]">Runs full 6-node quant + adversarial debate pipeline</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {STARTER_DEALS.map((deal) => {
              const isTrap = deal.netContributionMarginPct <= 0 || Boolean(deal.gmvM && deal.grossMarginPct < 25);
              const isPricingWall = deal.retentionModel === 'one-off-hardware';
              const badge = isTrap
                ? { text: 'Aggregator Trap', cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' }
                : isPricingWall
                ? { text: 'Pricing Wall', cls: 'bg-[#FFFBEB] text-[#9A6B16] border-[#FDE68A]' }
                : deal.retentionModel === 'consumable-repeat'
                ? { text: 'Architected Repeat', cls: 'bg-[#EBF7F5] text-[#0F766E] border-[#99D5CE]' }
                : { text: 'High-Conviction AI', cls: 'bg-[#EBF7F5] text-[#0F766E] border-[#99D5CE]' };

              return (
                <button
                  key={deal.id}
                  type="button"
                  onClick={() => onQuickLaunchStarterDeal(deal)}
                  className="text-left group rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#0B251F] p-4 transition-all flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-mono font-medium ${badge.cls}`}>
                        {badge.text}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#8A9891] group-hover:text-[#0B251F] group-hover:translate-x-0.5 transition-all" />
                    </div>
                    <h3 className="font-serif text-base font-semibold text-[#10211B] group-hover:text-[#0B251F]">
                      {deal.companyName}
                    </h3>
                    <p className="text-xs text-[#6B7A74] mt-0.5">{deal.sector} · {deal.geography}</p>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 pt-2.5 border-t border-[#E8E2D5] text-[11px] font-mono tabular-nums">
                    <div>
                      <span className="text-[9px] text-[#6B7A74] block uppercase">Ask</span>
                      <span className="text-[#10211B] font-semibold">
                        {formatMoneyM(deal.askAmountM, fundProfile.currency, 1)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[9px] text-[#6B7A74] block uppercase">GM</span>
                      <span className="text-[#10211B] font-semibold">{deal.grossMarginPct}%</span>
                    </div>
                    <div>
                      <span className="text-[9px] text-[#6B7A74] block uppercase">Net CM</span>
                      <span
                        className={`font-semibold ${
                          deal.netContributionMarginPct <= 0 ? 'text-[#B91C1C]' : 'text-[#0F766E]'
                        }`}
                      >
                        {deal.netContributionMarginPct}%
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5-Step Institutional Workflow Walkthrough */}
      <section data-gsap-card="" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
              Operating Cadence
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#10211B]">
              5-Step Closed-Loop Institutional Workflow
            </h2>
          </div>
          <span className="text-xs text-[#6B7A74]">Every stage is interactive and backed by live math</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.num}
              className="dossier-sheet rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-[#B68D40] transition-colors"
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-serif text-2xl font-bold text-[#B68D40] leading-none">{step.num}</span>
                  <span className="rounded bg-[#FAF8F3] border border-[#E6E0D3] px-2 py-0.5 text-[10px] font-mono uppercase text-[#475852]">
                    {step.badge}
                  </span>
                </div>
                <h3 className="font-serif text-base font-semibold text-[#10211B] leading-snug">
                  {step.title}
                </h3>
                <p className="text-[11px] font-medium text-[#0F766E]">{step.subtitle}</p>
                <p className="text-xs text-[#475852] leading-relaxed">{step.description}</p>
              </div>

              <button
                type="button"
                onClick={() => onNavigate(step.target)}
                className="inline-flex items-center justify-between w-full rounded-lg bg-[#FAF8F3] hover:bg-[#0B251F] hover:text-[#FAF8F3] text-[#10211B] border border-[#DFD9CC] hover:border-[#0B251F] px-3 py-2 text-xs font-semibold transition-colors"
              >
                <span>{step.cta}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 6-Card Capability Matrix */}
      <section data-gsap-card="" className="space-y-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
            Analytical Capabilities
          </p>
          <h2 className="font-serif text-2xl font-semibold text-[#10211B]">
            Six Institutional Engines Working in Concert
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {CAPABILITY_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div key={card.title} className="dossier-sheet rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="w-9 h-9 rounded-lg bg-[#0B251F] text-[#D4AF37] flex items-center justify-center">
                    <Icon className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74]">
                    {card.tag}
                  </span>
                </div>
                <h3 className="font-serif text-lg font-semibold text-[#10211B]">{card.title}</h3>
                <p className="text-xs text-[#475852] leading-relaxed">{card.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Quick Reference Strip */}
      <section data-gsap-card="" className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="dossier-sheet rounded-xl p-5 flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-lg bg-[#FBF6EA] border border-[#E5D2A3] text-[#8E6923] flex items-center justify-center shrink-0">
            <Command className="w-4 h-4" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#10211B]">Command Palette (⌘K)</h3>
            <p className="text-xs text-[#475852]">
              Press <kbd className="px-1.5 py-0.5 rounded bg-[#FAF8F3] border border-[#DFD9CC] font-mono text-[10px]">⌘K</kbd> or{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-[#FAF8F3] border border-[#DFD9CC] font-mono text-[10px]">Ctrl+K</kbd> anytime to jump
              between views, run a starter deal, or inspect a portfolio company.
            </p>
            <button
              type="button"
              onClick={onOpenCmdK}
              className="text-xs font-semibold text-[#0B251F] hover:text-[#B68D40] inline-flex items-center gap-1"
            >
              Open Command Palette <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="dossier-sheet rounded-xl p-5 flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-lg bg-[#EBF7F5] border border-[#99D5CE] text-[#0F766E] flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#10211B]">Self-Serve Fund Profiles</h3>
            <p className="text-xs text-[#475852]">
              Switch between USD Seed AI, India Consumer ₹300 Cr, or Series A $120M templates, edit negative-thesis rules,
              and export/import your full fund JSON.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-semibold text-[#0B251F] hover:text-[#B68D40] inline-flex items-center gap-1"
            >
              Edit Fund Profile <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        <div className="dossier-sheet rounded-xl p-5 flex items-start gap-3.5">
          <div className="w-9 h-9 rounded-lg bg-[#FAF8F3] border border-[#DFD9CC] text-[#0B251F] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div className="space-y-1.5">
            <h3 className="font-serif text-base font-semibold text-[#10211B]">
              {llmConfig.provider === 'local' ? 'Local Quant Engine Active' : `Live BYOK: ${llmConfig.provider.toUpperCase()}`}
            </h3>
            <p className="text-xs text-[#475852]">
              Works out-of-the-box at $0 with deterministic financial math &amp; adversarial audits, or attach a session-only
              Gemini / OpenAI / Anthropic key in Settings.
            </p>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-semibold text-[#0B251F] hover:text-[#B68D40] inline-flex items-center gap-1"
              >
                Model Settings <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('evals')}
                className="text-xs font-semibold text-[#475852] hover:text-[#0B251F] inline-flex items-center gap-1"
              >
                <BookOpen className="w-3 h-3" /> 28-Case Evals
              </button>
              <button
                type="button"
                onClick={() => onNavigate('ic')}
                className="text-xs font-semibold text-[#475852] hover:text-[#0B251F] inline-flex items-center gap-1"
              >
                <FileSpreadsheet className="w-3 h-3" /> CSV Triage
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
