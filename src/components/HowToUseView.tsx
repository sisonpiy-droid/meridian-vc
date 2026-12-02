'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BusinessImpactCard } from './BusinessImpactCard';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Building2,
  CalendarClock,
  CheckCircle2,
  Circle,
  Command,
  Compass,
  FileSpreadsheet,
  GitCompareArrows,
  Globe,
  Mail,
  Plus,
  Scale,
  ShieldAlert,
  Sparkles,
  TrendingUp,
  Users,
  Webhook,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { extractDealMetricsFromPitch, QUICK_PITCH_SAMPLES } from '@/lib/vc/pitchParser';
import { STARTER_DEALS } from '@/lib/vc/presets';
import type { DealInput, FirmIdentity, FundProfile, LlmConfig } from '@/lib/vc/types';
import { formatMoneyM, formatPct } from './formatters';
import type { WorkspaceView } from './navTypes';

interface HowToUseViewProps {
  firmIdentity: FirmIdentity;
  fundProfile: FundProfile;
  workspacesCount: number;
  teamCount: number;
  llmConfig: LlmConfig;
  hasWorked: boolean;
  portfolioCount: number;
  activeLessonsCount: number;
  diligenceCount: number;
  checklistStatus: {
    brandedFund: boolean;
    ranFirstWork: boolean;
    teamOrSlackReady: boolean;
  };
  onNavigate: (view: WorkspaceView) => void;
  onOpenSettingsTab: (tab: 'fund' | 'team' | 'models') => void;
  onOpenCreateFund: () => void;
  onQuickLaunchCustomDeal: (deal: DealInput) => void;
  onQuickLaunchStarterDeal: (deal: DealInput) => void;
  onQuickLaunchFounderUpdate: () => void;
  onOpenCmdK: () => void;
}

const WEEKLY_CADENCE: Array<{
  cadence: string;
  title: string;
  owner: string;
  summary: string;
  target: WorkspaceView;
}> = [
  {
    cadence: 'MON · 9:00 AM',
    title: 'Monday Partner Meeting',
    owner: 'Managing Partners & GPs',
    summary:
      'Review live portfolio runway cliffs (<9m), underwriting thesis-drift scores, and open Partner IC Quorum tallies across every active fund.',
    target: 'portfolio',
  },
  {
    cadence: 'TUE–THU · LIVE FLOW',
    title: 'Mid-Week IC Diligence',
    owner: 'Principals & Associates',
    summary:
      'Paste raw founder pitch emails in Quick Mode or batch-upload inbound CSVs. Audit bottom-up TAM, aggregator traps, and collect partner IC votes.',
    target: 'ic',
  },
  {
    cadence: 'MONTH-END · INGESTION',
    title: 'Founder Update Ingestion',
    owner: 'Deal Leads & Platform',
    summary:
      'Drop messy monthly founder emails into NLP extraction to catch missing burn/cash disclosures and pipe active drift lessons back into IC screens.',
    target: 'portfolio',
  },
  {
    cadence: 'QUARTER-END · LP OPS',
    title: 'Quarterly LP Letter',
    owner: 'VP Finance / CFO & GPs',
    summary:
      'Simulate power-law follow-on reserve concentration for TVPI lift, sync partner alerts to Slack/Affinity, and export printable LP Reports & Carta CSVs.',
    target: 'portfolio',
  },
];

const BUYER_PERSONAS: Array<{
  role: string;
  badge: string;
  focus: string;
  highlights: string[];
}> = [
  {
    role: 'Managing Partners & GPs',
    badge: 'Capital Governance',
    focus: 'Enforce thesis discipline across multiple funds without drowning in static memos.',
    highlights: [
      'Instant Multi-Fund switching (USD & INR) in the top masthead',
      'Live Partner IC Voting Ledger & quorum tracking before committing checks',
      'Hard anti-portfolio Negative Thesis enforcement on every deal screen',
    ],
  },
  {
    role: 'Principals & Associates',
    badge: '10× Faster Underwriting',
    focus: 'Go from raw founder email blurb to cited IC dossier in under 30 seconds.',
    highlights: [
      'Quick Mode auto-extracts ARR, valuation, ask, margin, burn & TAM from notes',
      'Full Financial Model Mode + Batch CSV triage for deep unit-economics audits',
      'Red-Team Critic strips MBA buzzwords and generates sharpened founder questions',
    ],
  },
  {
    role: 'VP Finance / CFO & Platform',
    badge: 'Portfolio & LP Reporting',
    focus: 'Catch silent cash cliffs early and back every follow-on reserve check with math.',
    highlights: [
      '15-second Add Portfolio Company modal + Partner Lead board ownership tracking',
      'Interactive Power-Law Reserve slider with strict TVPI & Net IRR modeling',
      '1-click Printable Quarterly LP Report HTML & Carta-compatible CSV exports',
    ],
  },
];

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
  firmIdentity,
  fundProfile,
  workspacesCount,
  teamCount,
  llmConfig,
  hasWorked,
  portfolioCount,
  activeLessonsCount,
  diligenceCount,
  checklistStatus,
  onNavigate,
  onOpenSettingsTab,
  onOpenCreateFund,
  onQuickLaunchCustomDeal,
  onQuickLaunchStarterDeal,
  onQuickLaunchFounderUpdate,
  onOpenCmdK,
}: HowToUseViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const quickStartRef = useRef<HTMLElement>(null);

  const [customName, setCustomName] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [rawPitchBlurb, setRawPitchBlurb] = useState('');

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 16,
      duration: 0.48,
      stagger: 0.045,
    });
  }, []);

  const parsedPreview = useMemo(() => {
    if (!rawPitchBlurb.trim() && !customName.trim() && !customUrl.trim()) return null;
    return extractDealMetricsFromPitch({
      companyName: customName,
      companyUrl: customUrl,
      rawPitchText: rawPitchBlurb,
      fundProfile,
    });
  }, [customName, customUrl, rawPitchBlurb, fundProfile]);

  const completedSteps = [
    checklistStatus.brandedFund,
    checklistStatus.ranFirstWork,
    checklistStatus.teamOrSlackReady,
  ].filter(Boolean).length;

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = extractDealMetricsFromPitch({
      companyName: customName,
      companyUrl: customUrl,
      rawPitchText:
        rawPitchBlurb.trim() ||
        `${customName.trim() || 'Inbound Prospect'} raising ${formatMoneyM(
          fundProfile.targetCheckM,
          fundProfile.currency,
          1
        )} ${fundProfile.stageFocus} round in ${fundProfile.targetSectors[0] || 'Vertical AI SaaS'}.`,
      fundProfile,
    });
    onQuickLaunchCustomDeal(parsed.deal);
  };

  const applySampleBlurb = (sample: (typeof QUICK_PITCH_SAMPLES)[number]) => {
    setCustomName(sample.companyName);
    setCustomUrl(sample.companyUrl);
    setRawPitchBlurb(sample.rawPitch);
  };

  const scrollToQuickStart = () => {
    quickStartRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div ref={containerRef} className="space-y-8 pb-12">
      {/* Editorial Hero Panel (Deep Forest Institutional Frame) */}
      <section
        data-gsap-card=""
        className="forest-panel rounded-2xl p-6 sm:p-8 lg:p-9 relative overflow-hidden"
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
              Multi-Fund Venture Operating System · {workspacesCount} Active Funds
            </div>

            <h1 className="font-serif text-3xl sm:text-4xl lg:text-[40px] font-semibold leading-[1.12] tracking-tight text-[#FAF8F3]">
              Unite IC Deal Diligence, Partner Voting &amp; Live Portfolio Drift.
            </h1>

            <p className="text-sm sm:text-base text-[#D3DED9] leading-relaxed max-w-2xl">
              Most venture firms run IC memos in static docs and track portfolio health in scattered spreadsheets —
              losing institutional memory between entry underwriting and follow-on checks.{' '}
              <span className="text-[#FAF8F3] font-medium">MeridianVC</span> closes the loop across every fund in{' '}
              <strong className="text-[#E5D2A3]">{firmIdentity.firmName}</strong>: paste any founder pitch note for
              instant bottom-up TAM &amp; margin audits, capture Partner IC quorum votes, commit winning checks into
              your portfolio ledger, and catch silent cash or margin drift from raw founder emails.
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
                Jump to Portfolio Drift
              </button>
              <button
                type="button"
                onClick={onOpenCreateFund}
                className="inline-flex items-center gap-1.5 rounded-lg border border-transparent hover:border-[#2B5A4D] px-3 py-2.5 text-sm text-[#C8D6D0] hover:text-white transition-colors"
              >
                <Plus className="w-4 h-4 text-[#D4AF37]" />
                Add Another Fund
              </button>
            </div>
          </div>

          {/* Right Live Institutional Mandate Card */}
          <div className="lg:col-span-5">
            <div className="rounded-xl bg-[#071B16]/85 border border-[#1E4A3E] p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-[#183E34] pb-3 gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#9BB0A8]">
                    Active Fund Workspace
                  </p>
                  <p className="font-serif text-lg font-semibold text-[#FAF8F3] truncate">
                    {fundProfile.fundName}
                  </p>
                </div>
                <span className="shrink-0 rounded-md bg-[#13382F] border border-[#25594B] px-2.5 py-1 text-[11px] font-mono text-[#E5D2A3]">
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
                  <span className="text-[10px] uppercase tracking-wider text-[#9BB0A8] block">Portfolio / Team</span>
                  <span className="font-mono text-lg font-semibold text-[#FAF8F3] tabular-nums">
                    {portfolioCount} cos · {teamCount} IC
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
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                  {hasWorked
                    ? 'Workspace active — returning sessions open to IC Desk (How to Use always 1 click away)'
                    : 'Guided onboarding active — stays on How to Use until your first live run'}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* INTERACTIVE 3-STEP FIRM LAUNCH CHECKLIST (SAAS ONBOARDING)        */}
      {/* ================================================================= */}
      <section data-gsap-card="" className="dossier-sheet rounded-2xl p-5 sm:p-6 space-y-4 border-t-4 border-t-[#B68D40]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B251F] text-[#E5D2A3] px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-[0.14em] font-semibold">
                <Sparkles className="w-3 h-3 text-[#D4AF37]" />
                3-Step Firm Launch Checklist
              </span>
              <span className="rounded-full bg-[#FBF6EA] border border-[#E5D2A3] px-2.5 py-0.5 text-[10px] font-mono font-semibold text-[#8E6923]">
                {firmIdentity.planBadge}
              </span>
            </div>
            <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#10211B]">
              Launch {firmIdentity.firmName} on MeridianVC in Under 3 Minutes
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="font-mono text-xs font-bold text-[#0B251F] tabular-nums">
                {completedSteps}/3 Steps Complete
              </div>
              <div className="w-32 h-1.5 rounded-full bg-[#EFECE3] mt-1 overflow-hidden">
                <div
                  className="h-full rounded-full bg-[#0F766E] transition-all duration-300"
                  style={{ width: `${Math.round((completedSteps / 3) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Step 1: Brand Your Fund Workspace */}
          <div
            className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
              checklistStatus.brandedFund
                ? 'border-[#99D5CE] bg-[#EBF7F5]/65'
                : 'border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#B68D40]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {checklistStatus.brandedFund ? (
                <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-5 h-5 text-[#B68D40] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74] font-semibold">
                  Step 01 · {checklistStatus.brandedFund ? 'Completed' : '30 Seconds'}
                </div>
                <h3 className="font-serif text-base font-semibold text-[#10211B]">
                  1. Brand Your Fund Workspace
                </h3>
                <p className="text-xs text-[#475852] leading-relaxed">
                  Set your firm monogram, currency ($/₹), fund size, negative-thesis rules, or add a second fund.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenSettingsTab('fund')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-3 py-1.5 text-xs font-semibold"
              >
                Customize Fund <ArrowRight className="w-3 h-3 text-[#D4AF37]" />
              </button>
              <button
                type="button"
                onClick={onOpenCreateFund}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-white hover:border-[#0B251F] text-[#10211B] px-2.5 py-1.5 text-xs font-semibold"
              >
                <Plus className="w-3 h-3" /> New Fund
              </button>
            </div>
          </div>

          {/* Step 2: Run Your First Live Deal or Founder Update */}
          <div
            className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
              checklistStatus.ranFirstWork
                ? 'border-[#99D5CE] bg-[#EBF7F5]/65'
                : 'border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#B68D40]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {checklistStatus.ranFirstWork ? (
                <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-5 h-5 text-[#B68D40] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74] font-semibold">
                  Step 02 · {checklistStatus.ranFirstWork ? `Completed (${diligenceCount} runs)` : '1 Click'}
                </div>
                <h3 className="font-serif text-base font-semibold text-[#10211B]">
                  2. Run Your First Live Deal or Founder Update
                </h3>
                <p className="text-xs text-[#475852] leading-relaxed">
                  Paste any founder pitch blurb below, screen a sample deal, or drop in a monthly investor email.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={scrollToQuickStart}
                className="inline-flex items-center gap-1 rounded-lg bg-[#B68D40] hover:bg-[#A07A33] text-white px-3 py-1.5 text-xs font-semibold"
              >
                Guided Quick-Start <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={onQuickLaunchFounderUpdate}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-white hover:border-[#0B251F] text-[#10211B] px-2.5 py-1.5 text-xs font-semibold"
              >
                <Mail className="w-3 h-3" /> Update NLP
              </button>
            </div>
          </div>

          {/* Step 3: Invite IC Partners / Connect Slack */}
          <div
            className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
              checklistStatus.teamOrSlackReady
                ? 'border-[#99D5CE] bg-[#EBF7F5]/65'
                : 'border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#B68D40]'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {checklistStatus.teamOrSlackReady ? (
                <CheckCircle2 className="w-5 h-5 text-[#0F766E] shrink-0 mt-0.5" />
              ) : (
                <Circle className="w-5 h-5 text-[#B68D40] shrink-0 mt-0.5" />
              )}
              <div className="space-y-1">
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74] font-semibold">
                  Step 03 · {checklistStatus.teamOrSlackReady ? 'Completed' : `${teamCount} Roster Members`}
                </div>
                <h3 className="font-serif text-base font-semibold text-[#10211B]">
                  3. Invite IC Partners / Connect Slack
                </h3>
                <p className="text-xs text-[#475852] leading-relaxed">
                  Add your GPs, Principals &amp; CFO for live IC quorum voting, and wire Slack/Affinity deal alerts.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => onOpenSettingsTab('team')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-3 py-1.5 text-xs font-semibold"
              >
                <Users className="w-3 h-3 text-[#D4AF37]" /> IC Team Roster
              </button>
              <button
                type="button"
                onClick={() => onNavigate('integrations')}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-white hover:border-[#0B251F] text-[#10211B] px-2.5 py-1.5 text-xs font-semibold"
              >
                <Webhook className="w-3 h-3 text-[#B68D40]" /> Slack Sync
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================= */}
      {/* 1-CLICK GUIDED QUICK-START (PASTE PITCH / SAMPLE DEAL / DRIFT)    */}
      {/* ================================================================= */}
      <section ref={quickStartRef} data-gsap-card="" className="dossier-sheet rounded-2xl p-6 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#EFECE3]">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
              1-Click Guided Quick-Start · Zero Spreadsheets Needed
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#10211B] mt-0.5">
              Paste Any Founder Pitch Blurb, Pick a Sample Deal, or Audit Portfolio Drift
            </h2>
            <p className="text-sm text-[#475852] mt-1">
              Drop in a raw founder email or pitch paragraph — MeridianVC auto-extracts ARR, valuation, ask, gross
              margin, burn &amp; TAM and runs your full IC audit immediately.
            </p>
          </div>
          <button
            type="button"
            onClick={onQuickLaunchFounderUpdate}
            className="inline-flex items-center gap-2 rounded-lg border border-[#0B251F] bg-[#FAF8F3] hover:bg-[#0B251F] hover:text-[#FAF8F3] text-[#0B251F] px-3.5 py-2 text-xs font-semibold transition-colors"
          >
            <Mail className="w-3.5 h-3.5" />
            Jump to Portfolio Drift Analysis
          </button>
        </div>

        {/* Effortless Pitch Blurb / URL Quick Form */}
        <form onSubmit={handleQuickSubmit} className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-[#6B7A74]">Try pasting a sample founder pitch:</span>
            {QUICK_PITCH_SAMPLES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applySampleBlurb(s)}
                className="rounded-full border border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#B68D40] px-3 py-1 text-[11px] font-medium text-[#10211B] transition-colors"
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Startup Name
              </label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="e.g., LedgerPulse AI, Ramp, or Acme Robotics"
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#10211B] placeholder:text-[#8A9891] focus:border-[#0B251F] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
                Live Company URL (Optional · SSRF-Safe)
              </label>
              <input
                type="text"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://company.com"
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2.5 text-sm font-mono text-[#10211B] placeholder:text-[#8A9891] focus:border-[#0B251F] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="md:col-span-3 flex items-end">
              <button
                type="submit"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] font-semibold px-4 py-2.5 text-sm transition-colors shadow-sm"
              >
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                Auto-Extract &amp; Audit
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1">
              Raw Founder Pitch Blurb / Intro Email Notes (Auto-Extracts ARR, Ask, Valuation, Margin, Burn &amp; TAM)
            </label>
            <textarea
              rows={3}
              value={rawPitchBlurb}
              onChange={(e) => setRawPitchBlurb(e.target.value)}
              placeholder='Paste founder email or pitch notes, e.g. "Raising $2.5M Seed at $16M pre-money. At $1.8M ARR with 82% gross margin, $110k burn, $2.4M cash, targeting $8B TAM..."'
              className="w-full rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2.5 text-xs text-[#10211B] placeholder:text-[#8A9891] focus:border-[#0B251F] focus:bg-white focus:outline-none leading-relaxed"
            />
          </div>

          {parsedPreview && parsedPreview.extractedFields.length > 0 && (
            <div className="rounded-xl bg-[#EBF7F5]/70 border border-[#99D5CE] px-3.5 py-2.5 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#0F766E] font-bold">
                Live Auto-Extracted:
              </span>
              {parsedPreview.extractedFields.map((f) => (
                <span
                  key={f.key}
                  className="inline-flex items-center gap-1 rounded-md bg-white border border-[#99D5CE] px-2 py-0.5 text-[11px] font-mono text-[#0B251F]"
                >
                  <span className="text-[#6B7A74]">{f.label}:</span>
                  <strong>{f.value}</strong>
                </span>
              ))}
            </div>
          )}
        </form>

        {/* 4 Curated Institutional Starter Cases */}
        <div className="pt-2 border-t border-[#EFECE3]">
          <div className="flex items-center justify-between mb-3">
            <span className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B7A74] font-semibold">
              Or Launch 1 of 4 Reference Institutional Deals
            </span>
            <span className="text-xs text-[#6B7A74]">Runs full 7-node quant + adversarial debate pipeline</span>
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

      {/* ================================================================= */}
      {/* WHO USES MERIDIANVC & WEEKLY OPERATING CADENCE (COMMERCIAL SAAS)  */}
      {/* ================================================================= */}
      <section data-gsap-card="" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
              Firm Operating System · Weekly to Quarterly Rhythm
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#10211B]">
              Who Uses MeridianVC &amp; Weekly Operating Cadence
            </h2>
          </div>
          <span className="text-xs text-[#6B7A74] inline-flex items-center gap-1.5">
            <CalendarClock className="w-3.5 h-3.5 text-[#B68D40]" />
            Built for daily GP, Principal, Associate &amp; CFO execution
          </span>
        </div>

        {/* 4-Beat Operating Cadence */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {WEEKLY_CADENCE.map((beat, idx) => (
            <button
              key={beat.title}
              type="button"
              onClick={() => onNavigate(beat.target)}
              className="text-left dossier-sheet rounded-xl p-5 flex flex-col justify-between gap-3.5 hover:border-[#0B251F] transition-all group"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded bg-[#0B251F] text-[#D4AF37] px-2 py-0.5 text-[10px] font-mono font-semibold">
                    {beat.cadence}
                  </span>
                  <span className="font-mono text-xs text-[#8A9891]">0{idx + 1}</span>
                </div>
                <h3 className="font-serif text-lg font-semibold text-[#10211B] group-hover:text-[#0B251F]">
                  {beat.title}
                </h3>
                <p className="text-[11px] font-semibold text-[#0F766E]">{beat.owner}</p>
                <p className="text-xs text-[#475852] leading-relaxed">{beat.summary}</p>
              </div>
              <div className="pt-2 border-t border-[#EFECE3] flex items-center justify-between text-xs font-semibold text-[#0B251F]">
                <span>Open Workspace</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#B68D40] group-hover:translate-x-0.5 transition-transform" />
              </div>
            </button>
          ))}
        </div>

        {/* 3 Role / Buyer Persona Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {BUYER_PERSONAS.map((persona) => (
            <div key={persona.role} className="dossier-sheet rounded-xl p-5 space-y-3 border-l-4 border-l-[#0B251F]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-lg font-semibold text-[#10211B]">{persona.role}</h3>
                <span className="rounded-full bg-[#FBF6EA] border border-[#E5D2A3] px-2.5 py-0.5 text-[10px] font-mono font-semibold text-[#8E6923]">
                  {persona.badge}
                </span>
              </div>
              <p className="text-xs text-[#475852] leading-relaxed">{persona.focus}</p>
              <ul className="space-y-1.5 text-xs text-[#1F332C] pt-1">
                {persona.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0F766E] shrink-0 mt-0.5" />
                    <span>{h}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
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

      <BusinessImpactCard />
    </div>
  );
}
