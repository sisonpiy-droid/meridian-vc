'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  FileCheck2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Layers,
  Loader2,
  MessageSquareWarning,
  Play,
  Scale,
  ShieldAlert,
  Sliders,
  Sparkles,
  Upload,
  Webhook,
  Zap,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { normalizeDealVoteKey } from '@/lib/storage';
import { extractDealMetricsFromPitch, QUICK_PITCH_SAMPLES } from '@/lib/vc/pitchParser';
import { STARTER_DEALS } from '@/lib/vc/presets';
import type {
  DealInput,
  DiligenceResult,
  FirmIdentity,
  FundProfile,
  FundStage,
  PartnerIcVote,
  PortfolioCompany,
  TeamMember,
  TraceSpan,
} from '@/lib/vc/types';
import {
  copyToClipboard,
  downloadTextFile,
  formatMoic,
  formatMoneyM,
  formatMoneyUnit,
  formatPct,
  formatTamB,
  parseDealCsv,
  SAMPLE_DEAL_CSV,
} from './formatters';
import { PartnerIcVotingCard } from './PartnerIcVotingCard';
import { openEvidenceInspector } from './platform/AscensionPlatformDock';
import {
  FundReturnerWaterfallChart,
  IcConvictionRadarChart,
  UnitEconomicsBridgeChart,
} from './VcCharts';

interface IcDiligenceViewProps {
  firmIdentity: FirmIdentity;
  teamRoster: TeamMember[];
  fundProfile: FundProfile;
  portfolio: PortfolioCompany[];
  activePortfolioLessons: string[];
  diligenceHistory: DiligenceResult[];
  icVotesByDeal: Record<string, PartnerIcVote[]>;
  activeResult: DiligenceResult | null;
  pendingDealInput: DealInput | null;
  running: boolean;
  errorMsg: string | null;
  onClearPendingDeal: () => void;
  onRunDiligence: (deal: DealInput) => Promise<DiligenceResult | null>;
  onSelectResult: (result: DiligenceResult) => void;
  onCommitToPortfolio: (result: DiligenceResult) => void;
  onCastIcVote: (dealKey: string, vote: PartnerIcVote) => void;
  onClearIcVote: (dealKey: string, partnerId: string) => void;
  onOpenIntegrations: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

const EMPTY_DEAL: DealInput = {
  companyName: '',
  companyUrl: '',
  sector: 'Vertical AI SaaS',
  stage: 'Seed',
  geography: 'US & Global',
  askAmountM: 2.0,
  preMoneyValuationM: 14.0,
  arrM: 1.2,
  gmvM: undefined,
  grossMarginPct: 78,
  netContributionMarginPct: 62,
  cacUsd: 7500,
  ltvUsd: 48000,
  monthlyBurnK: 110,
  cashOnHandM: 2.0,
  claimedTamB: 10.0,
  targetBuyersCount: 25000,
  acvUsd: 36000,
  retentionModel: 'saas-recurring',
  claimedMoat:
    'Proprietary system-of-record workflow graph with bi-directional ERP integrations and high switching costs.',
  pitchSummary: '',
};

interface BatchRow {
  deal: DealInput;
  status: 'queued' | 'running' | 'done' | 'error';
  result?: DiligenceResult;
  error?: string;
}

export function IcDiligenceView({
  firmIdentity,
  teamRoster,
  fundProfile,
  portfolio,
  activePortfolioLessons,
  diligenceHistory,
  icVotesByDeal,
  activeResult,
  pendingDealInput,
  running,
  errorMsg,
  onClearPendingDeal,
  onRunDiligence,
  onSelectResult,
  onCommitToPortfolio,
  onCastIcVote,
  onClearIcVote,
  onOpenIntegrations,
  onNotify,
}: IcDiligenceViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const csvFileRef = useRef<HTMLInputElement>(null);

  const initialDeal = pendingDealInput || STARTER_DEALS[0] || EMPTY_DEAL;
  const [intakeMode, setIntakeMode] = useState<'quick' | 'full'>('quick');
  const [form, setForm] = useState<DealInput>(initialDeal);
  const [quickPitchNotes, setQuickPitchNotes] = useState<string>(
    initialDeal.pitchSummary || ''
  );
  const [showCustomizeAssumptions, setShowCustomizeAssumptions] = useState(false);
  const [showBatchCsv, setShowBatchCsv] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [batchRows, setBatchRows] = useState<BatchRow[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);

  const [viewMode, setViewMode] = useState<'executive' | 'telemetry'>('executive');
  const [selectedSpan, setSelectedSpan] = useState<TraceSpan | null>(null);
  const [showFullMemo, setShowFullMemo] = useState(false);

  useEffect(() => {
    if (pendingDealInput) {
      setForm(pendingDealInput);
      setQuickPitchNotes(pendingDealInput.pitchSummary || '');
      onClearPendingDeal();
    }
  }, [pendingDealInput, onClearPendingDeal]);

  useEffect(() => {
    setSelectedSpan(activeResult?.spans?.[0] || null);
  }, [activeResult?.runId]);

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 12,
      duration: 0.44,
      stagger: 0.045,
    });
  }, [activeResult?.runId]);

  // Live auto-extraction preview when in Quick Mode
  const quickParsed = useMemo(() => {
    if (!quickPitchNotes.trim()) return null;
    return extractDealMetricsFromPitch({
      companyName: form.companyName,
      companyUrl: form.companyUrl,
      rawPitchText: quickPitchNotes,
      fundProfile,
      baseDeal: form,
    });
  }, [quickPitchNotes, form, fundProfile]);

  const handleQuickPitchChange = (text: string) => {
    setQuickPitchNotes(text);
    if (!text.trim()) {
      setForm((prev) => ({ ...prev, pitchSummary: '' }));
      return;
    }
    const parsed = extractDealMetricsFromPitch({
      companyName: form.companyName,
      companyUrl: form.companyUrl,
      rawPitchText: text,
      fundProfile,
      baseDeal: form,
    });
    setForm((prev) => ({
      ...parsed.deal,
      companyName: prev.companyName || parsed.deal.companyName,
      companyUrl: prev.companyUrl || parsed.deal.companyUrl,
    }));
  };

  const handleLoadQuickSample = (sample: (typeof QUICK_PITCH_SAMPLES)[number]) => {
    const parsed = extractDealMetricsFromPitch({
      companyName: sample.companyName,
      companyUrl: sample.companyUrl,
      rawPitchText: sample.rawPitch,
      fundProfile,
    });
    setForm(parsed.deal);
    setQuickPitchNotes(sample.rawPitch);
    onNotify(
      `Auto-extracted ${parsed.extractedFields.length} metrics from ${sample.companyName} pitch notes.`,
      'info'
    );
  };

  const handleSubmitSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.companyName.trim()) {
      onNotify('Enter a company name before running IC diligence.', 'warn');
      return;
    }
    const cleanUrl = form.companyUrl.trim()
      ? /^https?:\/\//i.test(form.companyUrl.trim())
        ? form.companyUrl.trim()
        : `https://${form.companyUrl.trim()}`
      : 'https://stripe.com';

    const payloadDeal: DealInput = {
      ...form,
      companyName: form.companyName.trim(),
      companyUrl: cleanUrl,
      pitchSummary:
        (intakeMode === 'quick' ? quickPitchNotes.trim() : form.pitchSummary.trim()) ||
        `${form.companyName.trim()} (${form.sector}) raising ${formatMoneyM(
          form.askAmountM,
          fundProfile.currency,
          1
        )} at ${formatMoneyM(form.preMoneyValuationM, fundProfile.currency, 1)} pre-money.`,
    };

    await onRunDiligence(payloadDeal);
  };

  const handleSelectStarter = (deal: DealInput) => {
    setForm({ ...deal });
    setQuickPitchNotes(deal.pitchSummary);
    void onRunDiligence({ ...deal });
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvText(reader.result);
      }
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  const handleRunBatchCsv = async () => {
    const parsed = parseDealCsv(csvText);
    if (parsed.length === 0) {
      onNotify('No valid deal rows found in CSV. Include a header row + at least 1 deal.', 'warn');
      return;
    }
    setBatchRunning(true);
    const initial: BatchRow[] = parsed.map((d) => ({ deal: d, status: 'queued' }));
    setBatchRows(initial);

    let lastSuccess: DiligenceResult | null = null;
    for (let i = 0; i < parsed.length; i++) {
      setBatchRows((prev) =>
        prev.map((r, idx) => (idx === i ? { ...r, status: 'running' } : r))
      );
      const res = await onRunDiligence(parsed[i]);
      if (res) {
        lastSuccess = res;
        setBatchRows((prev) =>
          prev.map((r, idx) => (idx === i ? { ...r, status: 'done', result: res } : r))
        );
      } else {
        setBatchRows((prev) =>
          prev.map((r, idx) => (idx === i ? { ...r, status: 'error', error: 'Screening failed' } : r))
        );
      }
    }
    setBatchRunning(false);
    if (lastSuccess) {
      onNotify(`Batch CSV triage complete — screened ${parsed.length} inbound deals.`, 'success');
    }
  };

  const alreadyCommitted = Boolean(
    activeResult &&
      portfolio.some(
        (p) => p.companyName.toLowerCase() === activeResult.deal.companyName.toLowerCase()
      )
  );

  const decisionBadge = (decision: DiligenceResult['icDecision']) => {
    if (decision === 'STRONG_INVEST') {
      return {
        label: 'STRONG INVEST',
        cls: 'bg-[#EBF7F5] text-[#0E7A55] border-[#0E7A55]',
      };
    }
    if (decision === 'CONDITIONAL_DILIGENCE') {
      return {
        label: 'CONDITIONAL DILIGENCE',
        cls: 'bg-[#EEF1FD] text-[#1E3FBF] border-[#4A67E8]',
      };
    }
    return {
      label: 'PASS · DECLINE',
      cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#B91C1C]',
    };
  };

  const partnerRoleStyle = (role: DiligenceResult['partnerDebate'][number]['role']) => {
    if (role === 'lead-champion') {
      return {
        title: 'Lead Champion',
        border: 'border-t-4 border-t-[#0E7A55]',
        pill: 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]',
      };
    }
    if (role === 'skeptical-bear') {
      return {
        title: 'Skeptical Bear',
        border: 'border-t-4 border-t-[#B91C1C]',
        pill: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
      };
    }
    return {
      title: 'Fund Economist',
      border: 'border-t-4 border-t-[#4A67E8]',
      pill: 'bg-[#EEF1FD] text-[#1E3FBF] border-[#B8C4F5]',
    };
  };

  const totalSpanMs = Math.max(
    1,
    activeResult?.totalLatencyMs ||
      (activeResult?.spans?.reduce((acc, s) => Math.max(acc, s.startOffsetMs + s.durationMs), 1) ?? 1)
  );

  return (
    <div ref={containerRef} className="space-y-6 pb-12">
      {/* Top Page Header + Mode Switch */}
      <div data-gsap-card="" className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
            Pre-Investment Desk · {fundProfile.fundName}
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#121A2E] mt-0.5">
            IC Diligence &amp; Deal-Flow Triage
          </h1>
          <p className="text-sm text-[#3F4863] mt-1">
            Live URL grounding, bottom-up TAM verification, GMV aggregator audits, 3-partner adversarial IC debate, and
            1-click portfolio onboarding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBatchCsv((v) => !v)}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors ${
              showBatchCsv
                ? 'border-[#0E1A36] bg-[#0E1A36] text-[#FBFBFC]'
                : 'border-[#D9DCE5] bg-white hover:border-[#0E1A36] text-[#121A2E]'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#4A67E8]" />
            Batch Deal-Flow CSV Triage
          </button>

          {activeResult && (
            <div className="inline-flex rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setViewMode('executive')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                  viewMode === 'executive' ? 'bg-[#0E1A36] text-[#FBFBFC]' : 'text-[#3F4863]'
                }`}
              >
                Executive Dossier
              </button>
              <button
                type="button"
                onClick={() => setViewMode('telemetry')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                  viewMode === 'telemetry' ? 'bg-[#0E1A36] text-[#FBFBFC]' : 'text-[#3F4863]'
                }`}
              >
                Deep Telemetry &amp; Spans
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Collapsible Batch Deal-Flow CSV Triage Drawer */}
      {showBatchCsv && (
        <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4 border-l-4 border-l-[#4A67E8]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
                Inbound Deal Pipeline Screening
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                Batch Deal-Flow CSV Triage
              </h2>
              <p className="text-xs text-[#3F4863]">
                Upload or paste a CSV of inbound startups to run MeridianVC&apos;s full IC engine sequentially across
                every company and rank by composite score.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCsvText(SAMPLE_DEAL_CSV)}
                className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white px-3 py-1.5 text-xs font-semibold text-[#121A2E]"
              >
                Load Sample 3-Deal CSV
              </button>
              <input
                ref={csvFileRef}
                type="file"
                accept=".csv,text/csv"
                onChange={handleCsvFile}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => csvFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-white hover:border-[#0E1A36] px-3 py-1.5 text-xs font-semibold text-[#121A2E]"
              >
                <Upload className="w-3.5 h-3.5" /> Upload .csv
              </button>
            </div>
          </div>

          <textarea
            rows={5}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="companyName,companyUrl,sector,stage,askAmountM,preMoneyValuationM,arrM,gmvM,grossMarginPct,netContributionMarginPct,claimedTamB,targetBuyersCount,acvUsd..."
            className="w-full rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 font-mono text-xs text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-[#5E6680]">
              Detected rows: <strong className="font-mono text-[#121A2E]">{parseDealCsv(csvText).length}</strong>
            </span>
            <button
              type="button"
              disabled={batchRunning || !csvText.trim()}
              onClick={handleRunBatchCsv}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] disabled:opacity-50 text-[#FBFBFC] px-4 py-2 text-xs font-semibold"
            >
              {batchRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 text-[#8EA2F7]" />}
              {batchRunning ? 'Screening Pipeline…' : 'Auto-Screen All Deals'}
            </button>
          </div>

          {batchRows.length > 0 && (
            <div className="overflow-x-auto border border-[#E3E6EE] rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FBFBFC] border-b border-[#E3E6EE] text-[10px] font-mono uppercase tracking-wider text-[#5E6680]">
                  <tr>
                    <th className="px-4 py-2.5">Company</th>
                    <th className="px-3 py-2.5">Sector</th>
                    <th className="px-3 py-2.5 text-right">Score</th>
                    <th className="px-3 py-2.5">IC Verdict</th>
                    <th className="px-3 py-2.5">TAM Audit</th>
                    <th className="px-3 py-2.5">Trap Flag</th>
                    <th className="px-3 py-2.5 text-right">Proj. MOIC</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F5]">
                  {batchRows.map((row, idx) => (
                    <tr key={`${row.deal.companyName}-${idx}`} className="hover:bg-[#FBFBFC]/70">
                      <td className="px-4 py-2.5 font-semibold text-[#121A2E]">{row.deal.companyName}</td>
                      <td className="px-3 py-2.5 text-[#3F4863]">{row.deal.sector}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums">
                        {row.result ? `${row.result.scores.compositeScore}/100` : row.status === 'running' ? '…' : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        {row.result ? (
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-mono font-semibold ${
                              decisionBadge(row.result.icDecision).cls
                            }`}
                          >
                            {decisionBadge(row.result.icDecision).label}
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] uppercase text-[#5E6680]">{row.status}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-mono text-[11px] text-[#3F4863]">
                        {row.result ? row.result.tamAudit.verdict : '—'}
                      </td>
                      <td className="px-3 py-2.5">
                        {row.result?.unitEconomics.aggregatorTrapDetected ? (
                          <span className="text-[#B91C1C] font-mono font-semibold">AGGREGATOR TRAP</span>
                        ) : row.result ? (
                          <span className="text-[#0E7A55] font-mono">Clean</span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                        {row.result ? formatMoic(row.result.fundReturner.projectedMoic) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        {row.result && (
                          <button
                            type="button"
                            onClick={() => onSelectResult(row.result!)}
                            className="inline-flex items-center gap-1 rounded-md bg-[#0E1A36] text-[#FBFBFC] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#1C2A52]"
                          >
                            Open Dossier <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Single-Deal Diligence Launcher (2-Mode Intake: Quick Mode vs Full Financial Model) */}
      <form onSubmit={handleSubmitSingle} data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF0F5] pb-4">
          <div className="space-y-1">
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
              Single-Deal Underwriting Desk
            </p>
            <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
              Submit a Live Startup for Full IC Audit
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* 2-Mode Deal Intake Toggle */}
            <div className="inline-flex rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setIntakeMode('quick')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  intakeMode === 'quick'
                    ? 'bg-[#0E1A36] text-[#FBFBFC] shadow-sm'
                    : 'text-[#3F4863] hover:text-[#121A2E]'
                }`}
              >
                <Zap className="w-3.5 h-3.5 text-[#8EA2F7]" />
                Quick Mode
              </button>
              <button
                type="button"
                onClick={() => setIntakeMode('full')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold transition-colors ${
                  intakeMode === 'full'
                    ? 'bg-[#0E1A36] text-[#FBFBFC] shadow-sm'
                    : 'text-[#3F4863] hover:text-[#121A2E]'
                }`}
              >
                <Sliders className="w-3.5 h-3.5 text-[#8EA2F7]" />
                Full Financial Model
              </button>
            </div>
          </div>
        </div>

        {/* Clean Deal Intake Strip (Zero Fictional Pre-Seeded Companies) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {STARTER_DEALS.length > 0 && (
              <>
                <span className="text-[11px] text-[#5E6680] mr-1">Reference Deals:</span>
                {STARTER_DEALS.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    disabled={running}
                    onClick={() => handleSelectStarter(d)}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      form.companyName === d.companyName
                        ? 'border-[#0E1A36] bg-[#0E1A36] text-[#FBFBFC]'
                        : 'border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white hover:border-[#4A67E8] text-[#3F4863]'
                    }`}
                  >
                    {d.companyName.split(' ')[0]}
                  </button>
                ))}
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setForm({ ...EMPTY_DEAL, stage: fundProfile.stageFocus });
                setQuickPitchNotes('');
              }}
              className="rounded-full border border-dashed border-[#C4BBA8] px-2.5 py-1 text-[11px] text-[#5E6680] hover:text-[#121A2E]"
            >
              Clear Form
            </button>
          </div>
          <span className="text-[11px] text-[#5E6680] font-mono">
            Upload real PDF/XLSX/PPTX/DOCX deal packs inside Institutional Deal Rooms →
          </span>
        </div>

        {/* QUICK MODE (DEFAULT — SUPER CLEAN) */}
        {intakeMode === 'quick' ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                  Startup Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  placeholder="e.g., VeriClaim AI or LedgerPulse"
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3.5 py-2.5 text-sm text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="md:col-span-5">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                  Live Company URL (SSRF-Safe Grounding)
                </label>
                <input
                  type="text"
                  value={form.companyUrl}
                  onChange={(e) => setForm({ ...form, companyUrl: e.target.value })}
                  placeholder="https://company.com"
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3.5 py-2.5 text-sm font-mono text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                  Stage
                </label>
                <select
                  value={form.stage}
                  onChange={(e) => setForm({ ...form, stage: e.target.value as FundStage })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2.5 text-sm text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
                >
                  {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as FundStage[]).map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Raw Pitch / Founder Email Notes (Auto-Populates ARR, Ask, Valuation, Margin, Burn &amp; Claimed TAM)
              </label>
              <textarea
                rows={3}
                value={quickPitchNotes}
                onChange={(e) => handleQuickPitchChange(e.target.value)}
                placeholder='Paste raw founder pitch blurb or intro email, e.g. "Raising $2.5M Seed at $16M pre-money. At $1.85M ARR with 83% gross margin, $115k monthly burn, $2.4M cash, targeting $6.5B TAM..."'
                className="w-full rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] px-3.5 py-2.5 text-xs text-[#121A2E] placeholder:text-[#8A8D98] focus:border-[#0E1A36] focus:bg-white focus:outline-none leading-relaxed"
              />
            </div>

            {/* Live Auto-Populated Financial Snapshot Bar */}
            <div className="rounded-xl bg-[#FBFBFC] border border-[#E3E6EE] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                <span className="text-[10px] uppercase tracking-wider text-[#0E7A55] font-bold">
                  Parsed Assumptions:
                </span>
                <span className="rounded bg-white border border-[#D9DCE5] px-2 py-0.5 text-[#121A2E]">
                  ARR <strong>{formatMoneyM(form.arrM, fundProfile.currency, 2)}</strong>
                </span>
                <span className="rounded bg-white border border-[#D9DCE5] px-2 py-0.5 text-[#121A2E]">
                  Ask <strong>{formatMoneyM(form.askAmountM, fundProfile.currency, 1)}</strong>
                </span>
                <span className="rounded bg-white border border-[#D9DCE5] px-2 py-0.5 text-[#121A2E]">
                  Pre <strong>{formatMoneyM(form.preMoneyValuationM, fundProfile.currency, 1)}</strong>
                </span>
                <span className="rounded bg-white border border-[#D9DCE5] px-2 py-0.5 text-[#121A2E]">
                  GM <strong>{form.grossMarginPct}%</strong>
                </span>
                <span className="rounded bg-white border border-[#D9DCE5] px-2 py-0.5 text-[#121A2E]">
                  Burn <strong>${form.monthlyBurnK}K/mo</strong>
                </span>
                <span className="rounded bg-white border border-[#D9DCE5] px-2 py-0.5 text-[#121A2E]">
                  TAM <strong>{formatTamB(form.claimedTamB, fundProfile.currency)}</strong>
                </span>
                {quickParsed && quickParsed.extractedFields.length > 0 && (
                  <span className="text-[10px] text-[#0E7A55]">
                    ({quickParsed.extractedFields.length} auto-detected)
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowCustomizeAssumptions((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#0E1A36] hover:text-[#4A67E8] shrink-0"
              >
                {showCustomizeAssumptions ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                Customize Financial Assumptions
              </button>
            </div>
          </div>
        ) : (
          /* FULL FINANCIAL MODEL MODE — CORE IDENTITY ROW */
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Company Name
              </label>
              <input
                type="text"
                required
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                placeholder="e.g., VeriClaim AI"
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="md:col-span-4">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Live Company URL
              </label>
              <input
                type="text"
                value={form.companyUrl}
                onChange={(e) => setForm({ ...form, companyUrl: e.target.value })}
                placeholder="https://company.com"
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm font-mono text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Sector
              </label>
              <input
                type="text"
                value={form.sector}
                onChange={(e) => setForm({ ...form, sector: e.target.value })}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
              />
            </div>
            <div className="md:col-span-1">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Stage
              </label>
              <select
                value={form.stage}
                onChange={(e) => setForm({ ...form, stage: e.target.value as FundStage })}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2 py-2 text-xs text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
              >
                {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as FundStage[]).map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#3F4863] mb-1">
                Geography
              </label>
              <input
                type="text"
                value={form.geography}
                onChange={(e) => setForm({ ...form, geography: e.target.value })}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-sm text-[#121A2E] focus:border-[#0E1A36] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Granular Financial Assumptions Grid (Shown always in Full Mode, or on-demand in Quick Mode) */}
        {(intakeMode === 'full' || showCustomizeAssumptions) && (
          <div className="border-t border-[#EEF0F5] pt-4 space-y-4">
            {intakeMode === 'quick' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Sector</label>
                  <input
                    type="text"
                    value={form.sector}
                    onChange={(e) => setForm({ ...form, sector: e.target.value })}
                    className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs text-[#121A2E]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Geography</label>
                  <input
                    type="text"
                    value={form.geography}
                    onChange={(e) => setForm({ ...form, geography: e.target.value })}
                    className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs text-[#121A2E]"
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Ask ($M)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.askAmountM}
                  onChange={(e) => setForm({ ...form, askAmountM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Pre-Money ($M)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.preMoneyValuationM}
                  onChange={(e) => setForm({ ...form, preMoneyValuationM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Net ARR ($M)</label>
                <input
                  type="number"
                  step="0.05"
                  value={form.arrM}
                  onChange={(e) => setForm({ ...form, arrM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">GMV ($M opt)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.gmvM ?? ''}
                  onChange={(e) =>
                    setForm({ ...form, gmvM: e.target.value === '' ? undefined : Number(e.target.value) })
                  }
                  placeholder="—"
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Gross Margin %</label>
                <input
                  type="number"
                  step="1"
                  value={form.grossMarginPct}
                  onChange={(e) => setForm({ ...form, grossMarginPct: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Net Contrib. %</label>
                <input
                  type="number"
                  step="1"
                  value={form.netContributionMarginPct}
                  onChange={(e) => setForm({ ...form, netContributionMarginPct: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>

              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">CAC ($)</label>
                <input
                  type="number"
                  value={form.cacUsd}
                  onChange={(e) => setForm({ ...form, cacUsd: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">LTV ($)</label>
                <input
                  type="number"
                  value={form.ltvUsd}
                  onChange={(e) => setForm({ ...form, ltvUsd: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Burn ($K/mo)</label>
                <input
                  type="number"
                  value={form.monthlyBurnK}
                  onChange={(e) => setForm({ ...form, monthlyBurnK: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Cash ($M)</label>
                <input
                  type="number"
                  step="0.1"
                  value={form.cashOnHandM}
                  onChange={(e) => setForm({ ...form, cashOnHandM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Claimed TAM ($B)</label>
                <input
                  type="number"
                  step="0.5"
                  value={form.claimedTamB}
                  onChange={(e) => setForm({ ...form, claimedTamB: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Retention Model</label>
                <select
                  value={form.retentionModel}
                  onChange={(e) =>
                    setForm({ ...form, retentionModel: e.target.value as DealInput['retentionModel'] })
                  }
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2 py-1.5 text-xs text-[#121A2E]"
                >
                  <option value="saas-recurring">SaaS Recurring</option>
                  <option value="consumable-repeat">Consumable Repeat</option>
                  <option value="marketplace-habit">Marketplace Habit</option>
                  <option value="one-off-hardware">One-Off Hardware</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-2">
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Target Buyers (#)</label>
                <input
                  type="number"
                  value={form.targetBuyersCount}
                  onChange={(e) => setForm({ ...form, targetBuyersCount: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Annual ACV ($)</label>
                <input
                  type="number"
                  value={form.acvUsd}
                  onChange={(e) => setForm({ ...form, acvUsd: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs font-mono text-[#121A2E]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Founder Claimed Moat</label>
                <input
                  type="text"
                  value={form.claimedMoat}
                  onChange={(e) => setForm({ ...form, claimedMoat: e.target.value })}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs text-[#121A2E]"
                />
              </div>
              <div className="md:col-span-4">
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Pitch Summary</label>
                <input
                  type="text"
                  value={form.pitchSummary}
                  onChange={(e) => {
                    setForm({ ...form, pitchSummary: e.target.value });
                    setQuickPitchNotes(e.target.value);
                  }}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs text-[#121A2E]"
                />
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EEF0F5]">
          <div className="text-xs text-[#3F4863] flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md bg-[#FBFBFC] border border-[#E3E6EE] px-2 py-1 font-mono text-[11px]">
              <Layers className="w-3 h-3 text-[#4A67E8]" />
              {activePortfolioLessons.length} Live Portfolio Precedents Active
            </span>
            <span className="text-[#5E6680]">
              Negative Thesis Guardrails: <strong className="font-mono">{fundProfile.negativeThesis.length}</strong>
            </span>
          </div>

          <button
            type="submit"
            disabled={running}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] disabled:opacity-60 text-[#FBFBFC] font-semibold px-5 py-2.5 text-sm transition-colors shadow-sm"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin text-[#8EA2F7]" /> : <Sparkles className="w-4 h-4 text-[#8EA2F7]" />}
            {running ? 'Running 6-Node IC Diligence…' : 'Run Full IC Diligence'}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-4 py-2.5 text-xs text-[#B91C1C]">
            {errorMsg}
          </div>
        )}
      </form>

      {/* Recent Screened Deals Strip */}
      {diligenceHistory.length > 0 && (
        <div data-gsap-card="" className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#5E6680] shrink-0">
            Recent Dossiers:
          </span>
          {diligenceHistory.slice(0, 8).map((item) => {
            const isActive = activeResult?.runId === item.runId;
            return (
              <button
                key={item.runId}
                type="button"
                onClick={() => onSelectResult(item)}
                className={`shrink-0 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors ${
                  isActive
                    ? 'border-[#0E1A36] bg-[#0E1A36] text-[#FBFBFC]'
                    : 'border-[#D9DCE5] bg-white hover:border-[#4A67E8] text-[#121A2E]'
                }`}
              >
                <span className="font-medium">{item.deal.companyName}</span>
                <span className={`font-mono text-[11px] ${isActive ? 'text-[#8EA2F7]' : 'text-[#5E6680]'}`}>
                  {item.scores.compositeScore}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* =================================================================== */}
      {/* IMMEDIATELY ENGAGING 1-CLICK DEAL SCREENING DESK (WHEN NO DOSSIER)  */}
      {/* =================================================================== */}
      {!activeResult && (
        <div className="space-y-6">
          {running && (
            <section className="rounded-2xl border-2 border-[#4A67E8] bg-[#0E1A36] text-[#FBFBFC] p-5 flex flex-wrap items-center justify-between gap-4 shadow-md">
              <div className="flex items-start gap-3">
                <Loader2 className="w-5 h-5 animate-spin text-[#8EA2F7] shrink-0 mt-0.5" />
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#B8C4F5] font-semibold">
                    Executing 6-Node Institutional IC Pipeline
                  </p>
                  <h3 className="font-serif text-lg font-semibold text-[#FBFBFC] mt-0.5">
                    Auditing {form.companyName || 'Selected Deal'} against {fundProfile.fundName} Mandate…
                  </h3>
                  <p className="text-xs text-[#B8BCCB] mt-0.5">
                    Running live URL grounding, bottom-up TAM check, GMV trap detection, fund-returner waterfall, 3-partner adversarial debate, and red-team critic.
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#1C2A52] border border-[#4A67E8]/60 px-3 py-1 font-mono text-[10px] text-[#B8C4F5]">
                6-Node Trace Active
              </span>
            </section>
          )}

          {/* Empty State Onboarding when no IC run has been executed yet */}
          <section className="dossier-sheet rounded-2xl p-6 space-y-3 border-t-4 border-t-[#4A67E8]">
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
              Clean Empty Screening Desk · Strict Data Integrity
            </p>
            <h2 className="font-serif text-2xl font-semibold text-[#121A2E]">
              Enter a Real Company Above or Upload Full Deal Packs in V3 Deal Rooms
            </h2>
            <p className="text-xs text-[#3F4863] max-w-3xl leading-relaxed">
              New fund workspaces start with zero pre-seeded fictional startups. Enter a live prospect&apos;s URL and metrics above to run a quantitative IC audit, or switch to the <strong>V3 Institutional Workspace</strong> tab to upload native PDF pitch decks, XLSX P&amp;L statements, PPTX decks, and DOCX memos with exact page/cell citations and Deck-vs-P&amp;L contradiction detection.
            </p>
          </section>

          {/* Armed IC Underwriting Mandate & Live Portfolio Precedents Strip */}
          <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <div className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
                    Active Fund Mandate
                  </p>
                  <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                    {fundProfile.fundName}
                  </h3>
                </div>
                <span className="rounded-full bg-[#0E1A36] text-[#B8C4F5] px-2.5 py-0.5 font-mono text-[10px] font-semibold">
                  {fundProfile.stageFocus}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs tabular-nums">
                <div className="rounded-lg bg-[#FBFBFC] border border-[#E3E6EE] p-2.5">
                  <span className="block text-[9px] uppercase text-[#5E6680]">Fund Size</span>
                  <span className="font-bold text-[#121A2E]">
                    {formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)}
                  </span>
                </div>
                <div className="rounded-lg bg-[#FBFBFC] border border-[#E3E6EE] p-2.5">
                  <span className="block text-[9px] uppercase text-[#5E6680]">Target Check</span>
                  <span className="font-bold text-[#0E1A36]">
                    {formatMoneyM(fundProfile.targetCheckM, fundProfile.currency, 1)}
                  </span>
                </div>
                <div className="rounded-lg bg-[#FBFBFC] border border-[#E3E6EE] p-2.5">
                  <span className="block text-[9px] uppercase text-[#5E6680]">Own / TVPI</span>
                  <span className="font-bold text-[#1E3FBF]">
                    {fundProfile.targetOwnershipPct}% · {fundProfile.targetTvpi}x
                  </span>
                </div>
              </div>
              <p className="text-xs text-[#3F4863] leading-relaxed">{fundProfile.investmentThesis}</p>
            </div>

            <div className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#9E3B2B] font-semibold">
                    Auto-Block Screening Rules
                  </p>
                  <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                    Armed Negative Thesis ({fundProfile.negativeThesis.length})
                  </h3>
                </div>
                <ShieldAlert className="w-4 h-4 text-[#9E3B2B]" />
              </div>
              <ul className="space-y-1.5 text-xs text-[#3F4863]">
                {fundProfile.negativeThesis.map((rule, idx) => (
                  <li key={idx} className="flex items-start gap-2 rounded-lg bg-[#FEF2F2]/60 border border-[#FECACA]/70 px-2.5 py-1.5">
                    <span className="font-mono text-[10px] font-bold text-[#9E3B2B] mt-0.5">0{idx + 1}</span>
                    <span className="leading-snug text-[#7F1D1D]">{rule}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="dossier-sheet rounded-2xl p-5 flex flex-col justify-between gap-3">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#0E7A55] font-semibold">
                      Closed-Loop Portfolio Memory
                    </p>
                    <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                      Live Precedent Lessons ({activePortfolioLessons.length})
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEvidenceInspector('')}
                    className="inline-flex items-center gap-1 rounded-full border border-[#4A67E8]/50 bg-[#EEF1FD] hover:bg-[#0E1A36] hover:text-[#B8C4F5] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#1E3FBF] transition-colors"
                  >
                    <FileCheck2 className="w-3 h-3" />
                    Inspect Provenance
                  </button>
                </div>

                {activePortfolioLessons.length > 0 ? (
                  <ul className="space-y-2 text-xs text-[#3F4863]">
                    {activePortfolioLessons.slice(0, 3).map((lesson, idx) => (
                      <li
                        key={idx}
                        className="rounded-lg bg-[#EEF1FD] border border-[#B8C4F5] px-3 py-2 text-[#1E2A5C] leading-snug"
                      >
                        {lesson}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <div className="rounded-lg bg-[#FBFBFC] border border-[#E3E6EE] p-3 text-xs text-[#4D5670]">
                    Monitoring {portfolio.length} active holdings — portfolio underwriting drift alerts automatically inject as E6 evidence on every IC screen.
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-[#EEF0F5] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#5E6680]">
                <span>IC Quorum: {firmIdentity.icQuorumRequired} Strong Yes</span>
                <span>{teamRoster.length} Voting Partners</span>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* =================================================================== */}
      {/* EXECUTIVE IC DOSSIER                                                */}
      {/* =================================================================== */}
      {activeResult && (
        <div className="space-y-6">
          {/* Dossier Masthead + Killer Closed-Loop Commit CTA */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl overflow-hidden">
            <div className="bg-[#0E1A36] text-[#FBFBFC] p-6 flex flex-wrap items-start justify-between gap-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#A9ADBC]">
                  <span className="rounded bg-[#1C2A52] border border-[#252F52] px-2 py-0.5 text-[#B8C4F5]">
                    {activeResult.traceId}
                  </span>
                  <span>·</span>
                  <span>{activeResult.providerUsed}</span>
                  <span>·</span>
                  <span>{activeResult.totalLatencyMs}ms</span>
                  {activeResult.liveSite && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-[#5EEAD4]">
                        <Globe className="w-3 h-3" />
                        {activeResult.liveSite.fetched
                          ? `Live Site HTTP ${activeResult.liveSite.httpStatus ?? 200} (${activeResult.liveSite.latencyMs}ms)`
                          : activeResult.liveSite.note}
                      </span>
                    </>
                  )}
                </div>
                <h2 className="font-serif text-3xl font-semibold text-[#FBFBFC]">
                  {activeResult.deal.companyName}
                </h2>
                <p className="text-xs text-[#C8CBD6] max-w-2xl">
                  {activeResult.deal.sector} · {activeResult.deal.stage} · {activeResult.deal.geography} · Ask{' '}
                  <strong className="font-mono text-[#FBFBFC]">
                    {formatMoneyM(activeResult.deal.askAmountM, fundProfile.currency, 1)}
                  </strong>{' '}
                  at{' '}
                  <strong className="font-mono text-[#FBFBFC]">
                    {formatMoneyM(activeResult.deal.preMoneyValuationM, fundProfile.currency, 1)}
                  </strong>{' '}
                  pre-money ({formatPct(activeResult.fundReturner.entryOwnershipPct, 1)} entry own)
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                <div className="text-right">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#9BA0B0] block">
                    Composite IC Score
                  </span>
                  <span className="font-mono text-4xl font-bold text-[#8EA2F7] tabular-nums">
                    {activeResult.scores.compositeScore}
                  </span>
                  <span className="font-mono text-xs text-[#9BA0B0]">/100</span>
                </div>

                <div
                  className={`rounded-xl border-2 px-4 py-2 text-center font-mono text-xs font-bold tracking-wider uppercase ${
                    decisionBadge(activeResult.icDecision).cls
                  }`}
                >
                  {decisionBadge(activeResult.icDecision).label}
                </div>
              </div>
            </div>

            {/* Live Partner IC Voting & Decision Ledger right above Commit Check CTA */}
            {(() => {
              const dealVoteKey = normalizeDealVoteKey(activeResult.deal.companyName);
              const dealVotes = icVotesByDeal[dealVoteKey] || [];
              const quorumReq = Math.min(
                Math.max(1, teamRoster.length),
                Math.max(1, firmIdentity.icQuorumRequired || 2)
              );
              const strongYesVotes = dealVotes.filter((v) => v.vote === 'STRONG_YES').length;
              const quorumMet = strongYesVotes >= quorumReq;

              return (
                <>
                  <PartnerIcVotingCard
                    dealKey={dealVoteKey}
                    companyName={activeResult.deal.companyName}
                    teamRoster={teamRoster}
                    firmIdentity={firmIdentity}
                    votes={dealVotes}
                    onCastVote={onCastIcVote}
                    onClearVote={onClearIcVote}
                  />

                  {/* Killer Closed-Loop CTA + Export Ribbon */}
                  <div className="px-6 py-4 bg-[#FBFBFC] border-b border-[#E3E6EE] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        disabled={alreadyCommitted}
                        onClick={() => onCommitToPortfolio(activeResult)}
                        className={`inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold shadow-sm transition-all ${
                          alreadyCommitted
                            ? 'bg-[#EBF7F5] border border-[#9CA8D2] text-[#0E7A55] cursor-default'
                            : quorumMet
                            ? 'bg-[#0E7A55] hover:bg-[#0B5D56] text-white'
                            : 'bg-[#4A67E8] hover:bg-[#4A67E8] text-white'
                        }`}
                      >
                        {alreadyCommitted ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            Committed to Portfolio Ledger ✓
                          </>
                        ) : (
                          <>
                            <Award className="w-4 h-4" />
                            {quorumMet ? 'Quorum Met · ' : ''}Commit Check &amp; Onboard to Portfolio (
                            {formatMoneyM(activeResult.proposedBaseline.checkSizeM, fundProfile.currency, 1)})
                          </>
                        )}
                      </button>
                      <span className="text-[11px] text-[#5E6680] hidden xl:inline">
                        Locks UnderwritingBaseline, assigns Partner Lead &amp; enables live thesis-drift tracking
                      </span>
                    </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    downloadTextFile(
                      `IC-Memo-${activeResult.deal.companyName.replace(/\s+/g, '-')}.html`,
                      activeResult.icMemoHtml,
                      'text/html;charset=utf-8'
                    );
                    onNotify('Downloaded Printable Institutional IC Memo (HTML).', 'success');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-white hover:border-[#0E1A36] px-3 py-1.5 text-xs font-semibold text-[#121A2E]"
                >
                  <Download className="w-3.5 h-3.5 text-[#0E1A36]" /> Printable IC Memo
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await copyToClipboard(activeResult.slackBriefMarkdown);
                    onNotify('Copied IC Slack Brief to clipboard.', 'success');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-white hover:border-[#0E1A36] px-3 py-1.5 text-xs font-semibold text-[#121A2E]"
                >
                  <Copy className="w-3.5 h-3.5" /> Slack Brief
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    await copyToClipboard(
                      activeResult.diligenceQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')
                    );
                    onNotify('Copied Diligence Questions checklist.', 'success');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-white hover:border-[#0E1A36] px-3 py-1.5 text-xs font-semibold text-[#121A2E]"
                >
                  <FileText className="w-3.5 h-3.5" /> Questions ({activeResult.diligenceQuestions.length})
                </button>

                <button
                  type="button"
                  onClick={() => {
                    downloadTextFile(
                      `Affinity-${activeResult.deal.companyName.replace(/\s+/g, '-')}.json`,
                      JSON.stringify(activeResult.affinityDealJson, null, 2),
                      'application/json'
                    );
                    onNotify('Exported Affinity CRM Deal JSON.', 'success');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-white hover:border-[#0E1A36] px-3 py-1.5 text-xs font-semibold text-[#121A2E]"
                >
                  <FileJson className="w-3.5 h-3.5" /> Affinity JSON
                </button>

                <button
                  type="button"
                  onClick={onOpenIntegrations}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-white hover:border-[#4A67E8] px-3 py-1.5 text-xs font-semibold text-[#1E3FBF]"
                >
                  <Webhook className="w-3.5 h-3.5" /> Webhook
                </button>
              </div>
            </div>
                </>
              );
            })()}

            {/* Warning & Live Portfolio Precedent Banners */}
            {(activeResult.unitEconomics.aggregatorTrapDetected ||
              activeResult.unitEconomics.weakMoatDetected ||
              activeResult.unitEconomics.negativeThesisHits.length > 0 ||
              activeResult.unitEconomics.portfolioPrecedentWarnings.length > 0 ||
              activeResult.tamAudit.pricingWallFlag) && (
              <div className="p-5 space-y-2.5 bg-white">
                {activeResult.unitEconomics.aggregatorTrapDetected && (
                  <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 flex items-start gap-3 text-xs text-[#7F1D1D]">
                    <AlertOctagon className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-mono uppercase text-[#B91C1C]">GMV Aggregator Trap Detected:</strong>{' '}
                      GMV-to-Net-Revenue ratio is{' '}
                      <span className="font-mono font-bold">{activeResult.unitEconomics.gmvToNetRevRatio.toFixed(1)}x</span>{' '}
                      with <span className="font-mono font-bold">{formatPct(activeResult.unitEconomics.grossMarginPct, 1)}</span>{' '}
                      gross margin and{' '}
                      <span className="font-mono font-bold">{formatPct(activeResult.unitEconomics.netContributionMarginPct, 1)}</span>{' '}
                      net contribution. Top-line GMV masks cash-burning unit economics.
                    </div>
                  </div>
                )}

                {activeResult.unitEconomics.negativeThesisHits.length > 0 && (
                  <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 flex items-start gap-3 text-xs text-[#7F1D1D]">
                    <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-mono uppercase text-[#B91C1C]">
                        Hard Negative-Thesis Exclusion Hit ({activeResult.unitEconomics.negativeThesisHits.length}):
                      </strong>{' '}
                      {activeResult.unitEconomics.negativeThesisHits.join(' · ')}
                    </div>
                  </div>
                )}

                {activeResult.unitEconomics.weakMoatDetected && (
                  <div className="rounded-xl bg-[#EEF1FD] border border-[#FDE68A] px-4 py-3 flex items-start gap-3 text-xs text-[#78350F]">
                    <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-mono uppercase text-[#1E3FBF]">Weak Moat / Non-Defensible Positioning:</strong>{' '}
                      {activeResult.unitEconomics.weakMoatReasons.join(' · ')}
                    </div>
                  </div>
                )}

                {activeResult.tamAudit.pricingWallFlag && (
                  <div className="rounded-xl bg-[#EEF1FD] border border-[#FDE68A] px-4 py-3 flex items-start gap-3 text-xs text-[#78350F]">
                    <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-mono uppercase text-[#1E3FBF]">Willingness-to-Pay Pricing Wall:</strong>{' '}
                      {activeResult.tamAudit.pricingWallNote}
                    </div>
                  </div>
                )}

                {activeResult.unitEconomics.portfolioPrecedentWarnings.length > 0 && (
                  <div className="rounded-xl bg-[#EEF1FD] border border-[#B8C4F5] px-4 py-3 flex items-start gap-3 text-xs text-[#1E2A5C]">
                    <MessageSquareWarning className="w-4 h-4 text-[#4A67E8] shrink-0 mt-0.5" />
                    <div>
                      <strong className="font-mono uppercase text-[#1E3FBF]">
                        Closed-Loop Live Portfolio Precedent Warning:
                      </strong>{' '}
                      {activeResult.unitEconomics.portfolioPrecedentWarnings.join(' · ')}
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Bottom-Up TAM vs Claimed Top-Down TAM Callout */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
                  Forensic Market Sizing Audit
                </p>
                <h3 className="font-serif text-xl font-semibold text-[#121A2E]">
                  Bottom-Up Addressable TAM vs. Founder Claimed TAM
                </h3>
              </div>
              <span
                className={`inline-flex rounded-full border px-3 py-1 text-xs font-mono font-semibold ${
                  activeResult.tamAudit.verdict === 'REALISTIC'
                    ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                    : activeResult.tamAudit.verdict === 'STRETCHED'
                    ? 'bg-[#EEF1FD] text-[#1E3FBF] border-[#B8C4F5]'
                    : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                }`}
              >
                {activeResult.tamAudit.verdict.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div className="rounded-xl bg-[#FBFBFC] border border-[#E3E6EE] p-3.5">
                <span className="text-[10px] font-mono uppercase text-[#5E6680]">Founder Claimed Top-Down</span>
                <div className="font-mono text-2xl font-bold text-[#121A2E] mt-0.5 tabular-nums">
                  {formatTamB(activeResult.tamAudit.claimedTopDownTamB, fundProfile.currency)}
                </div>
              </div>
              <div className="rounded-xl bg-[#EBF7F5]/60 border border-[#9CA8D2] p-3.5">
                <span className="text-[10px] font-mono uppercase text-[#0E7A55]">Verified Bottom-Up TAM</span>
                <div className="font-mono text-2xl font-bold text-[#0E1A36] mt-0.5 tabular-nums">
                  {formatMoneyM(activeResult.tamAudit.bottomUpAddressableTamM, fundProfile.currency, 0)}
                </div>
                <span className="text-[11px] text-[#3F4863] font-mono">
                  {activeResult.deal.targetBuyersCount.toLocaleString()} buyers ×{' '}
                  {formatMoneyUnit(activeResult.deal.acvUsd, fundProfile.currency)}
                </span>
              </div>
              <div className="rounded-xl bg-[#FBFBFC] border border-[#E3E6EE] p-3.5">
                <span className="text-[10px] font-mono uppercase text-[#5E6680]">TAM Inflation Ratio</span>
                <div
                  className={`font-mono text-2xl font-bold mt-0.5 tabular-nums ${
                    activeResult.tamAudit.inflationRatio > 8
                      ? 'text-[#B91C1C]'
                      : activeResult.tamAudit.inflationRatio > 3
                      ? 'text-[#1E3FBF]'
                      : 'text-[#0E7A55]'
                  }`}
                >
                  {activeResult.tamAudit.inflationRatio.toFixed(1)}x
                </div>
              </div>
              <div className="rounded-xl bg-[#FBFBFC] border border-[#E3E6EE] p-3.5">
                <span className="text-[10px] font-mono uppercase text-[#5E6680]">Live Site Signals</span>
                <div className="text-xs text-[#121A2E] mt-1 font-medium">
                  {activeResult.liveSite.detectedSignals.length > 0
                    ? activeResult.liveSite.detectedSignals.slice(0, 3).join(' · ')
                    : activeResult.liveSite.title || 'Financial-model primary'}
                </div>
              </div>
            </div>
          </section>

          {/* 3 GSAP Institutional Charts */}
          <section data-gsap-card="" className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <IcConvictionRadarChart scores={activeResult.scores} />
            <UnitEconomicsBridgeChart audit={activeResult.unitEconomics} />
            <FundReturnerWaterfallChart
              model={activeResult.fundReturner}
              fundSizeM={fundProfile.fundSizeM}
              currency={fundProfile.currency}
            />
          </section>

          {/* 3-Partner Adversarial IC Debate Arena */}
          <section data-gsap-card="" className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
                  Adversarial Governance · Evidence-Cited Votes
                </p>
                <h3 className="font-serif text-2xl font-semibold text-[#121A2E]">
                  3-Partner Investment Committee Debate Arena
                </h3>
              </div>
              <Scale className="w-5 h-5 text-[#4A67E8]" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {activeResult.partnerDebate.map((voice) => {
                const st = partnerRoleStyle(voice.role);
                return (
                  <div key={voice.role} className={`dossier-sheet rounded-xl p-5 flex flex-col justify-between gap-4 ${st.border}`}>
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-mono uppercase tracking-wider text-[#5E6680] block">
                            {st.title}
                          </span>
                          <h4 className="font-serif text-lg font-semibold text-[#121A2E]">{voice.name}</h4>
                        </div>
                        <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-mono font-bold ${st.pill}`}>
                          {voice.stance.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <p className="text-xs font-semibold text-[#121A2E] leading-snug">{voice.headline}</p>

                      <ul className="space-y-1.5 text-xs text-[#3F4863]">
                        {voice.arguments.map((arg, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#4A67E8] shrink-0 mt-1.5" />
                            <span>{arg}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2.5 pt-3 border-t border-[#EEF0F5]">
                      <div className="rounded-lg bg-[#FBFBFC] border border-[#E3E6EE] p-3 text-xs text-[#1F2433]">
                        <span className="text-[10px] font-mono uppercase text-[#1E3FBF] font-semibold block mb-0.5">
                          Cross-Examination Rebuttal
                        </span>
                        {voice.rebuttal}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono text-[#5E6680]">Cites:</span>
                        {voice.citedEvidenceIds.map((eid) => (
                          <button
                            key={eid}
                            type="button"
                            onClick={() => openEvidenceInspector(activeResult.deal.companyName)}
                            className="rounded bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-1.5 py-0.5 text-[10px] font-mono transition-colors"
                            title="Inspect provenance in Evidence Drawer"
                          >
                            [{eid}]
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Red-Team Critic Buzzword Stripping Progression + Diligence Questions */}
          <section data-gsap-card="" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 dossier-sheet rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
                    Bounded Self-Refinement Loop
                  </p>
                  <h3 className="font-serif text-xl font-semibold text-[#121A2E]">
                    Red-Team Critic &amp; Buzzword Stripping Progression
                  </h3>
                </div>
                <div className="flex items-center gap-1.5 font-mono text-xs">
                  {activeResult.scoreProgression.map((sc, i) => (
                    <React.Fragment key={i}>
                      <span
                        className={`rounded-md px-2 py-0.5 font-semibold ${
                          i === activeResult.scoreProgression.length - 1
                            ? 'bg-[#0E1A36] text-[#8EA2F7]'
                            : 'bg-[#FBFBFC] border border-[#D9DCE5] text-[#3F4863]'
                        }`}
                      >
                        P{i + 1}: {sc}
                      </span>
                      {i < activeResult.scoreProgression.length - 1 && (
                        <ArrowRight className="w-3 h-3 text-[#4A67E8]" />
                      )}
                    </React.Fragment>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                {activeResult.criticPasses.map((pass) => (
                  <div
                    key={pass.iteration}
                    className="rounded-xl border border-[#E3E6EE] bg-[#FBFBFC] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#0E1A36]">
                        Critic Pass #{pass.iteration}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold tabular-nums text-[#121A2E]">
                          Rigor {pass.score}/100
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-mono font-semibold ${
                            pass.passed
                              ? 'bg-[#EBF7F5] text-[#0E7A55] border border-[#9CA8D2]'
                              : 'bg-[#EEF1FD] text-[#1E3FBF] border border-[#FDE68A]'
                          }`}
                        >
                          {pass.passed ? 'APPROVED' : 'RETRY REQUIRED'}
                        </span>
                      </div>
                    </div>

                    {pass.buzzwordsStripped.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[10px] font-mono uppercase text-[#B91C1C]">Stripped Buzzwords:</span>
                        {pass.buzzwordsStripped.map((bw, idx) => (
                          <span
                            key={idx}
                            className="rounded bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 text-[11px] font-mono text-[#B91C1C] line-through"
                          >
                            {bw}
                          </span>
                        ))}
                      </div>
                    )}

                    {pass.unverifiedClaimsCaught.length > 0 && (
                      <div className="text-xs text-[#78350F]">
                        <strong className="font-mono text-[10px] uppercase text-[#1E3FBF]">Unverified Claims: </strong>
                        {pass.unverifiedClaimsCaught.join(' · ')}
                      </div>
                    )}

                    {pass.requiredFixes.length > 0 && (
                      <div className="text-xs text-[#3F4863]">
                        <strong className="font-mono text-[10px] uppercase text-[#0E1A36]">Fixes Applied: </strong>
                        {pass.requiredFixes.join(' · ')}
                      </div>
                    )}

                    <p className="text-xs text-[#1F2433] italic border-l-2 border-[#4A67E8] pl-2.5">
                      {pass.memoExcerpt}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Founder Diligence Questions & Full Memo Toggle */}
            <div className="lg:col-span-5 dossier-sheet rounded-2xl p-6 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
                    Partner Call Preparation
                  </p>
                  <h3 className="font-serif text-xl font-semibold text-[#121A2E]">
                    Sharpened Diligence Questions
                  </h3>
                </div>
                <ol className="space-y-2.5 text-xs text-[#1F2433]">
                  {activeResult.diligenceQuestions.map((q, idx) => (
                    <li key={idx} className="flex items-start gap-2.5 rounded-lg bg-[#FBFBFC] border border-[#E3E6EE] p-3">
                      <span className="font-mono font-bold text-[#4A67E8] shrink-0">0{idx + 1}</span>
                      <span className="leading-relaxed">{q}</span>
                    </li>
                  ))}
                </ol>
              </div>

              <button
                type="button"
                onClick={() => setShowFullMemo((v) => !v)}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white py-2 text-xs font-semibold text-[#0E1A36]"
              >
                {showFullMemo ? 'Hide Raw IC Memo Markdown' : 'Inspect Full IC Memo Markdown'}
              </button>
            </div>
          </section>

          {showFullMemo && (
            <section className="dossier-sheet rounded-2xl p-6">
              <h3 className="font-serif text-lg font-semibold text-[#121A2E] mb-3">Full Institutional IC Memo</h3>
              <pre className="whitespace-pre-wrap rounded-xl bg-[#FBFBFC] border border-[#E3E6EE] p-4 text-xs font-mono text-[#121A2E] leading-relaxed max-h-[420px] overflow-auto">
                {activeResult.icMemoMarkdown}
              </pre>
            </section>
          )}

          {/* OpenTelemetry Trace Waterfall & Evidence Graph (Highlighted in Telemetry Mode, Accessible Always) */}
          <section
            data-gsap-card=""
            className={`dossier-sheet rounded-2xl p-6 space-y-5 ${
              viewMode === 'telemetry' ? 'ring-2 ring-[#4A67E8]' : ''
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
                  OpenTelemetry Execution Observability · {activeResult.traceId}
                </p>
                <h3 className="font-serif text-xl font-semibold text-[#121A2E]">
                  Multi-Agent Trace Waterfall &amp; Evidence Ledger
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-[#3F4863] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Activity className="w-3.5 h-3.5 text-[#0E7A55]" />
                  {activeResult.totalLatencyMs}ms total
                </span>
                <span>~{activeResult.totalTokensEstimate.toLocaleString()} tokens</span>
                <span>${activeResult.totalCostUsd.toFixed(4)} est.</span>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Span Waterfall */}
              <div className="lg:col-span-7 space-y-2">
                {activeResult.spans.map((span) => {
                  const leftPct = Math.min(92, (span.startOffsetMs / totalSpanMs) * 100);
                  const widthPct = Math.max(6, Math.min(100 - leftPct, (span.durationMs / totalSpanMs) * 100));
                  const isSel = selectedSpan?.spanId === span.spanId;
                  return (
                    <button
                      key={span.spanId}
                      type="button"
                      onClick={() => setSelectedSpan(span)}
                      className={`w-full text-left rounded-lg border p-3 transition-colors ${
                        isSel
                          ? 'border-[#0E1A36] bg-[#FBFBFC]'
                          : 'border-[#E3E6EE] bg-white hover:bg-[#FBFBFC]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              span.status === 'ok'
                                ? 'bg-[#0E7A55]'
                                : span.status === 'retry'
                                ? 'bg-[#4A67E8]'
                                : 'bg-[#B91C1C]'
                            }`}
                          />
                          <span className="font-mono font-semibold text-[#121A2E] truncate">{span.nodeName}</span>
                          <span className="text-[11px] text-[#5E6680] truncate hidden sm:inline">({span.agent})</span>
                        </div>
                        <span className="font-mono text-[11px] text-[#3F4863] tabular-nums shrink-0">
                          {span.durationMs}ms · {span.tokensEstimate}t
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#EEF0F5] relative overflow-hidden">
                        <div
                          className={`absolute top-0 bottom-0 rounded-full ${
                            span.status === 'ok'
                              ? 'bg-[#0E1A36]'
                              : span.status === 'retry'
                              ? 'bg-[#4A67E8]'
                              : 'bg-[#B91C1C]'
                          }`}
                          style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-[#5E6680] mt-1.5 truncate">{span.summary}</p>
                    </button>
                  );
                })}
              </div>

              {/* Selected Span JSON Payload Inspector + Evidence Citations */}
              <div className="lg:col-span-5 space-y-4">
                {selectedSpan && (
                  <div className="rounded-xl bg-[#0A0D16] border border-[#1D2540] p-4 text-[#E6E8EF]">
                    <div className="flex items-center justify-between text-[11px] font-mono text-[#8EA2F7] mb-2">
                      <span>SPAN PAYLOAD · {selectedSpan.spanId}</span>
                      <span>{selectedSpan.status.toUpperCase()}</span>
                    </div>
                    <pre className="text-[11px] font-mono overflow-auto max-h-[210px] leading-relaxed text-[#C9CEDD]">
                      {JSON.stringify(selectedSpan.payloadPreview, null, 2)}
                    </pre>
                  </div>
                )}

                <div className="rounded-xl border border-[#E3E6EE] bg-[#FBFBFC] p-4 space-y-2 max-h-[220px] overflow-y-auto">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#5E6680] font-semibold">
                      Grounded Evidence Graph ({activeResult.evidence.length} Nodes)
                    </span>
                    <button
                      type="button"
                      onClick={() => openEvidenceInspector(activeResult.deal.companyName)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#4A67E8]/50 bg-[#EEF1FD] hover:bg-[#0E1A36] hover:text-[#B8C4F5] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#1E3FBF] transition-colors"
                    >
                      <FileCheck2 className="w-2.5 h-2.5" />
                      Inspect Provenance
                    </button>
                  </div>
                  {activeResult.evidence.map((ev) => (
                    <div key={ev.id} className="text-xs border-b border-[#E3E6EE] pb-2 last:border-b-0 last:pb-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEvidenceInspector(activeResult.deal.companyName)}
                          className="rounded bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-1.5 py-0.5 text-[10px] font-mono transition-colors"
                          title="Open Evidence Provenance Inspector"
                        >
                          [{ev.id}]
                        </button>
                        <span className="font-semibold text-[#121A2E]">{ev.label}</span>
                      </div>
                      <p className="text-[11px] text-[#3F4863] mt-0.5">{ev.quote}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
