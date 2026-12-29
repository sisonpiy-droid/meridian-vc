'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  Download,
  FileSpreadsheet,
  GitCompareArrows,
  Loader2,
  Mail,
  PhoneCall,
  Plus,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { SAMPLE_FOUNDER_UPDATE_EMAILS } from '@/lib/vc/presets';
import type {
  CompanyHealthAssessment,
  FundProfile,
  PortfolioAnalysisResult,
  PortfolioCompany,
  ReserveRecommendation,
  TeamMember,
} from '@/lib/vc/types';
import { AddPortfolioCompanyModal } from './AddPortfolioCompanyModal';
import {
  copyToClipboard,
  downloadTextFile,
  formatMoic,
  formatMoneyK,
  formatMoneyM,
  formatPct,
  parsePortfolioCsv,
  SAMPLE_PORTFOLIO_CSV,
} from './formatters';
import { PortfolioQuadrantChart, ReserveTvpiSimulatorChart } from './VcCharts';

interface PortfolioReserveViewProps {
  fundProfile: FundProfile;
  teamRoster: TeamMember[];
  portfolio: PortfolioCompany[];
  analysis: PortfolioAnalysisResult | null;
  loading: boolean;
  errorMsg: string | null;
  winnerWeightPct: number;
  selectedCompanyId: string | null;
  openUpdateDrawerToken: number;
  onChangeWinnerWeight: (weight: number) => void;
  onSelectCompany: (companyId: string) => void;
  onAddPortfolioCompany: (company: PortfolioCompany) => void;
  onAssignPartnerLead: (companyId: string, partnerId: string) => void;
  onIngestFounderUpdate: (companyId: string, rawEmailText: string) => Promise<void>;
  onImportPortfolioCompanies: (companies: PortfolioCompany[]) => void;
  onRemoveCompany: (companyId: string) => void;
  onNavigateToIc: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

const RECOMMENDATION_BADGE: Record<ReserveRecommendation, { label: string; cls: string }> = {
  DOUBLE_DOWN_LEAD: {
    label: 'DOUBLE-DOWN LEAD',
    cls: 'bg-[#0B3B2E] text-[#D6C39A] border-[#0B3B2E]',
  },
  PRO_RATA_ONLY: {
    label: 'KEEP OUR SHARE',
    cls: 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]',
  },
  MILESTONE_BRIDGE: {
    label: 'MILESTONE BRIDGE',
    cls: 'bg-[#ECF3F0] text-[#0B3B2E] border-[#D6C39A]',
  },
  DO_NOT_FOLLOW_ON: {
    label: 'No more money',
    cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  },
};

const HEALTH_BADGE: Record<CompanyHealthAssessment['healthStatus'], { label: string; cls: string }> = {
  OUTPERFORMER: {
    label: 'Growing fast',
    cls: 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]',
  },
  ON_TRACK: {
    label: 'Can fund itself',
    cls: 'bg-[#F7F7F3] text-[#0B3B2E] border-[#E2E4DD]',
  },
  WATCHLIST: {
    label: 'Keep an eye on',
    cls: 'bg-[#ECF3F0] text-[#0B3B2E] border-[#FDE68A]',
  },
  CRITICAL_CLIFF: {
    label: 'Under 9 months of cash',
    cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  },
};

export function PortfolioReserveView({
  fundProfile,
  teamRoster,
  portfolio,
  analysis,
  loading,
  errorMsg,
  winnerWeightPct,
  selectedCompanyId,
  openUpdateDrawerToken,
  onChangeWinnerWeight,
  onSelectCompany,
  onAddPortfolioCompany,
  onAssignPartnerLead,
  onIngestFounderUpdate,
  onImportPortfolioCompanies,
  onRemoveCompany,
  onNavigateToIc,
  onNotify,
}: PortfolioReserveViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const csvFileRef = useRef<HTMLInputElement>(null);

  const [showAddCompanyModal, setShowAddCompanyModal] = useState(false);
  const [showEmailDrawer, setShowEmailDrawer] = useState(false);
  const [showCsvImport, setShowCsvImport] = useState(false);
  const [emailCompanyId, setEmailCompanyId] = useState(portfolio[0]?.id || '');
  const [emailText, setEmailText] = useState('');
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [csvText, setCsvText] = useState('');
  const [sortBy, setSortBy] = useState<'drift' | 'runway' | 'arr' | 'moic'>('drift');

  useEffect(() => {
    if (openUpdateDrawerToken > 0) {
      setShowEmailDrawer(true);
      const firstSample = SAMPLE_FOUNDER_UPDATE_EMAILS[0];
      if (firstSample) {
        setEmailCompanyId(firstSample.companyId);
        setEmailText(firstSample.text);
      }
    }
  }, [openUpdateDrawerToken]);

  useEffect(() => {
    if (!emailCompanyId && portfolio[0]?.id) {
      setEmailCompanyId(portfolio[0].id);
    }
  }, [portfolio, emailCompanyId]);

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 12,
      duration: 0.44,
      stagger: 0.045,
    });
  }, []);

  const assessments = analysis?.assessments || [];

  const sortedAssessments = useMemo(() => {
    const list = [...assessments];
    if (sortBy === 'drift') list.sort((a, b) => b.thesisDriftScore - a.thesisDriftScore);
    if (sortBy === 'runway') list.sort((a, b) => a.runwayMonths - b.runwayMonths);
    if (sortBy === 'arr') list.sort((a, b) => b.arrM - a.arrM);
    if (sortBy === 'moic') list.sort((a, b) => b.projectedExitMoic - a.projectedExitMoic);
    return list;
  }, [assessments, sortBy]);

  const activeCompanyId = selectedCompanyId || sortedAssessments[0]?.companyId || portfolio[0]?.id || null;
  const activeAssessment = assessments.find((a) => a.companyId === activeCompanyId) || null;
  const activeCompany = portfolio.find((c) => c.id === activeCompanyId) || null;

  const criticalCount = assessments.filter((a) => a.healthStatus === 'CRITICAL_CLIFF' || a.runwayMonths < 9).length;
  const watchlistCount = assessments.filter((a) => a.healthStatus === 'WATCHLIST').length;
  const defaultAliveCount = assessments.filter((a) => a.defaultAlive).length;
  const avgBurnMultiple =
    assessments.length > 0
      ? assessments.reduce((sum, a) => sum + a.burnMultiple, 0) / assessments.length
      : 0;

  const handleIngestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailText.trim()) {
      onNotify('Paste a founder update email or load one of the 3 sample emails.', 'warn');
      return;
    }
    const targetId = emailCompanyId || portfolio[0]?.id;
    if (!targetId) return;
    setSubmittingEmail(true);
    try {
      await onIngestFounderUpdate(targetId, emailText.trim());
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleLoadSampleEmail = (sample: (typeof SAMPLE_FOUNDER_UPDATE_EMAILS)[number]) => {
    const exists = portfolio.some((c) => c.id === sample.companyId);
    setEmailCompanyId(exists ? sample.companyId : portfolio[0]?.id || sample.companyId);
    setEmailText(sample.text);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setCsvText(reader.result);
    };
    reader.readAsText(f);
    e.target.value = '';
  };

  const handleImportCsvSubmit = () => {
    const parsed = parsePortfolioCsv(csvText);
    if (!parsed.length) {
      onNotify('No valid portfolio rows detected in CSV.', 'warn');
      return;
    }
    onImportPortfolioCompanies(parsed);
    setCsvText('');
    setShowCsvImport(false);
    onNotify(`Imported ${parsed.length} portfolio companies and recalculated reserves.`, 'success');
  };

  return (
    <div ref={containerRef} className="space-y-6 pb-12">
      {/* Page Header + Deliverable Actions */}
      <div data-gsap-card="" className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddCompanyModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-white px-3.5 py-2 text-xs font-bold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Add a company
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEmailDrawer((v) => !v);
              setShowCsvImport(false);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3.5 py-2 text-xs font-semibold shadow-sm"
          >
            <Mail className="w-3.5 h-3.5 text-[#D6C39A]" />
            Paste a founder’s update
          </button>

          <button
            type="button"
            onClick={() => {
              setShowCsvImport((v) => !v);
              setShowEmailDrawer(false);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-white hover:border-[#0B3B2E] text-[#111715] px-3 py-2 text-xs font-semibold"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#0B3B2E]" />
            Import CSV
          </button>

          {analysis && (
            <>
              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `LP-Quarterly-Report-${fundProfile.fundName.replace(/\s+/g, '-')}.html`,
                    analysis.lpReportHtml,
                    'text/html;charset=utf-8'
                  );
                  onNotify('Report downloaded.', 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-white hover:border-[#0B3B2E] text-[#111715] px-3 py-2 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Report for investors
              </button>

              <button
                type="button"
                onClick={() => {
                  downloadTextFile(
                    `Carta-Export-${fundProfile.fundName.replace(/\s+/g, '-')}.csv`,
                    analysis.cartaExportCsv,
                    'text/csv;charset=utf-8'
                  );
                  onNotify('Exported Carta-compatible Portfolio CSV.', 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-white hover:border-[#0B3B2E] text-[#111715] px-3 py-2 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5" /> Download CSV
              </button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      {portfolio.length === 0 && (
        <section className="rounded-2xl border border-[#E2E4DD] bg-white px-6 py-10 sm:px-10">
          <h2 className="font-serif text-2xl text-[#111715]">No companies yet</h2>
          <p className="mt-2 max-w-[60ch] text-[17px] leading-[1.55] text-[#4E5A54]">
            Add a company you have invested in and the plan you agreed with its founder. After that, paste each update email here to see where it is ahead or behind.
          </p>
          <button type="button" onClick={() => setShowAddCompanyModal(true)} className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] transition-colors hover:bg-[#082B21]">
            <Plus className="h-4 w-4" aria-hidden /> Add a company
          </button>
        </section>
      )}

      {/* Top Fund Health Strip (4 KPI Cards) */}
      {portfolio.length > 0 && <section data-gsap-card="" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="dossier-sheet rounded-xl p-4">
          <div className="flex items-center justify-between text-xs text-[#5F6B65]">
            <span>Fund value per ₹1 paid in</span>
            {loading && <Loader2 className="w-3 h-3 animate-spin text-[#0B3B2E]" />}
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <span className="font-mono text-3xl font-bold text-[#0B3B2E] tabular-nums">
              {analysis ? `${analysis.reservePlan.optimizedTvpi.toFixed(2)}x` : '—'}
            </span>
            {analysis && (
              <span className="font-mono text-xs font-semibold text-[#15803D] tabular-nums">
                {analysis.reservePlan.tvpiLiftDelta >= 0 ? '+' : ''}{analysis.reservePlan.tvpiLiftDelta.toFixed(2)} against spreading evenly
              </span>
            )}
          </div>
          <p className="text-xs text-[#4E5A54] mt-1 font-mono tabular-nums">
            Target {fundProfile.targetTvpi.toFixed(1)}x · Net IRR{' '}
            {analysis ? `${analysis.reservePlan.projectedNetIrrPct.toFixed(1)}%` : '—'}
          </p>
        </div>

        <div className="dossier-sheet rounded-xl p-4">
          <span className="text-xs text-[#5F6B65]">
            Invested so far
          </span>
          <div className="font-mono text-2xl font-bold text-[#111715] mt-1 tabular-nums">
            {formatMoneyM(
              analysis?.reservePlan.totalDeployedM ?? fundProfile.deployedCapitalM,
              fundProfile.currency,
              1
            )}{' '}
            <span className="text-sm font-normal text-[#5F6B65]">
              / {formatMoneyM(analysis?.reservePlan.totalReservePoolM ?? (fundProfile.fundSizeM * fundProfile.reserveRatioPct) / 100, fundProfile.currency, 1)} res
            </span>
          </div>
          <p className="text-xs text-[#4E5A54] mt-1 font-mono tabular-nums">
            Left to invest:{' '}
            {formatMoneyM(analysis?.reservePlan.unallocatedDryPowderM ?? 0, fundProfile.currency, 1)}
          </p>
        </div>

        <div className="dossier-sheet rounded-xl p-4">
          <span className="text-xs text-[#5F6B65]">
            Low on cash
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`font-mono text-3xl font-bold tabular-nums ${
                criticalCount > 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
              }`}
            >
              {criticalCount}
            </span>
            <span className="text-xs text-[#0B3B2E] font-mono">{watchlistCount} watchlist</span>
          </div>
          <p className="text-xs text-[#4E5A54] mt-1">
            {criticalCount > 0
              ? 'Immediate founder intervention & bridge gate required'
              : 'Every company has over 9 months of cash'}
          </p>
        </div>

        <div className="dossier-sheet rounded-xl p-4">
          <span className="text-xs text-[#5F6B65]">
            Cash burned per ₹1 of growth
          </span>
          <div className="flex items-baseline gap-2 mt-1">
            <span
              className={`font-mono text-3xl font-bold tabular-nums ${
                avgBurnMultiple <= 1.8 ? 'text-[#15803D]' : avgBurnMultiple <= 3 ? 'text-[#0B3B2E]' : 'text-[#B91C1C]'
              }`}
            >
              {avgBurnMultiple.toFixed(2)}x
            </span>
            <span className="text-xs text-[#4E5A54] font-mono">
              {defaultAliveCount}/{assessments.length} alive
            </span>
          </div>
          <p className="text-xs text-[#4E5A54] mt-1">Lower is better</p>
        </div>
      </section>}

      {/* Closed-Loop Active Portfolio Lessons Banner */}
      {analysis && analysis.activePortfolioLessons.length > 0 && (
        <section
          data-gsap-card=""
          className="rounded-2xl bg-[#0B3B2E] border border-[#202948] text-[#F7F7F3] p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1.5 flex-1 min-w-[260px]">
            <div className="inline-flex items-center gap-2 text-xs text-[#D6C39A] font-semibold">
              <GitCompareArrows className="w-3.5 h-3.5" />
              Lessons used when you screen new deals
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {analysis.activePortfolioLessons.map((lesson, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center rounded-lg bg-[#082B21] border border-[#164E3E] px-3 py-1 text-xs text-[#E5E7EF]"
                >
                  {lesson}
                </span>
              ))}
            </div>
          </div>
          <button
            type="button"
            onClick={onNavigateToIc}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#1A38C0] text-white px-3.5 py-2 text-xs font-bold shrink-0"
          >
            Use in a new screen <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </section>
      )}

      {/* Messy Founder Update Email Ingestor Drawer */}
      {showEmailDrawer && (
        <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4 ">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-[#0B3B2E] font-semibold">
                
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#111715]">
                Paste a founder’s update
              </h2>
              <p className="text-xs text-[#4E5A54]">
                Paste the email as it is. The figures are picked out, compared with the plan, and anything the founder left out is pointed out.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowEmailDrawer(false)}
              className="p-1.5 rounded-lg text-[#5F6B65] hover:bg-[#F7F7F3]"
              aria-label="Close founder update drawer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {SAMPLE_FOUNDER_UPDATE_EMAILS.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#5F6B65] font-medium">Sample emails:</span>
              {SAMPLE_FOUNDER_UPDATE_EMAILS.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleLoadSampleEmail(s)}
                  className="rounded-full border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white hover:border-[#0B3B2E] px-3 py-1 text-xs font-medium text-[#111715] transition-colors"
                >
                  {s.label}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleIngestEmail} className="space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1">
                  Which company?
                </label>
                <select
                  value={emailCompanyId}
                  onChange={(e) => setEmailCompanyId(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3 py-2 text-sm text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                >
                  {portfolio.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.companyName} ({c.sector})
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-2 flex items-end justify-end">
                <button
                  type="submit"
                  disabled={submittingEmail}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] disabled:opacity-60 text-[#F7F7F3] px-5 py-2 text-xs font-semibold"
                >
                  {submittingEmail ? (
                    <Loader2 className="w-4 h-4 animate-spin text-[#D6C39A]" />
                  ) : (
                    <Sparkles className="w-4 h-4 text-[#D6C39A]" />
                  )}
                  {submittingEmail ? 'Reading…' : 'Compare with the plan'}
                </button>
              </div>
            </div>

            <textarea
              rows={6}
              value={emailText}
              onChange={(e) => setEmailText(e.target.value)}
              placeholder="Paste raw founder investor update email here (Subject, MRR, MoM %, burn, cash, qualitative highlights)..."
              className="w-full rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3.5 font-mono text-xs text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none leading-relaxed"
            />
          </form>

          {/* Latest NLP Extraction Result Callout */}
          {analysis?.extractedUpdate && (
            <div className="rounded-xl bg-[#F7F7F3] border border-[#E2E4DD] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#0B3B2E]">
                  NLP Extraction Confirmed · {analysis.extractedUpdate.companyName}
                </span>
                <div className="flex flex-wrap gap-2 font-mono text-xs tabular-nums">
                  {analysis.extractedUpdate.parsedMrrK !== undefined && (
                    <span className="rounded bg-white border border-[#E2E4DD] px-2 py-0.5">
                      MRR {formatMoneyK(analysis.extractedUpdate.parsedMrrK, fundProfile.currency)}
                    </span>
                  )}
                  {analysis.extractedUpdate.parsedMomGrowthPct !== undefined && (
                    <span className="rounded bg-white border border-[#E2E4DD] px-2 py-0.5">
                      MoM {analysis.extractedUpdate.parsedMomGrowthPct > 0 ? '+' : ''}
                      {analysis.extractedUpdate.parsedMomGrowthPct}%
                    </span>
                  )}
                  {analysis.extractedUpdate.parsedBurnK !== undefined && (
                    <span className="rounded bg-white border border-[#E2E4DD] px-2 py-0.5">
                      Burn {formatMoneyK(analysis.extractedUpdate.parsedBurnK, fundProfile.currency)}
                    </span>
                  )}
                  {analysis.extractedUpdate.parsedCashM !== undefined && (
                    <span className="rounded bg-white border border-[#E2E4DD] px-2 py-0.5">
                      Cash {formatMoneyM(analysis.extractedUpdate.parsedCashM, fundProfile.currency, 2)}
                    </span>
                  )}
                  {analysis.extractedUpdate.parsedGrossMarginPct !== undefined && (
                    <span className="rounded bg-white border border-[#E2E4DD] px-2 py-0.5">
                      GM {analysis.extractedUpdate.parsedGrossMarginPct}%
                    </span>
                  )}
                </div>
              </div>

              {analysis.extractedUpdate.missingDisclosures.length > 0 && (
                <div className="rounded-lg bg-[#FEF2F2] border border-[#FECACA] px-3 py-2 text-xs text-[#B91C1C]">
                  <strong className=" ">Left out of the email:</strong>{' '}
                  {analysis.extractedUpdate.missingDisclosures.join(' · ')}
                </div>
              )}

              {analysis.extractedUpdate.hiddenRiskCues.length > 0 && (
                <div className="rounded-lg bg-[#ECF3F0] border border-[#FDE68A] px-3 py-2 text-xs text-[#0B3B2E]">
                  <strong className=" ">Hidden Risk Cues Detected:</strong>{' '}
                  {analysis.extractedUpdate.hiddenRiskCues.join(' · ')}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Collapsible Portfolio CSV Import Drawer */}
      {showCsvImport && (
        <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4 ">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#111715]">Import Portfolio Companies via CSV</h2>
              <p className="text-xs text-[#4E5A54]">
                Add companies from a spreadsheet or a Carta export.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCsvText(SAMPLE_PORTFOLIO_CSV)}
                className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3 py-1.5 text-xs font-semibold text-[#111715]"
              >
                Load Sample CSV
              </button>
              <input ref={csvFileRef} type="file" accept=".csv,text/csv" onChange={handleCsvUpload} className="hidden" />
              <button
                type="button"
                onClick={() => csvFileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-white px-3 py-1.5 text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" /> Upload .csv
              </button>
            </div>
          </div>
          <textarea
            rows={4}
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            placeholder="companyName,sector,stage,investedM,currentValuationM,ownershipPct,mrrK,momGrowthPct,grossMarginPct,monthlyBurnK,cashOnHandM..."
            className="w-full rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3 font-mono text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCsvImport(false)}
              className="rounded-lg border border-[#E2E4DD] px-3 py-1.5 text-xs font-semibold text-[#4E5A54]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImportCsvSubmit}
              className="rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-1.5 text-xs font-semibold"
            >
              Import {parsePortfolioCsv(csvText).length} Companies
            </button>
          </div>
        </section>
      )}

      {/* Interactive Reserve Slider + Chart 5 & Chart 4 Grid */}
      {portfolio.length > 0 && <section data-gsap-card="" className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Interactive Follow-On Reserve Slider + ReserveTvpiSimulatorChart */}
        <div className="lg:col-span-6 space-y-4">
          <div className="dossier-sheet rounded-xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sliders className="w-4 h-4 text-[#0B3B2E]" />
                <span className="font-serif text-base font-semibold text-[#111715]">
                  How much follow-on money goes to your winners?
                </span>
              </div>
              <span className="font-mono text-sm font-bold text-[#0B3B2E] tabular-nums bg-[#ECF3F0] border border-[#D6C39A] px-2.5 py-0.5 rounded-md">
                {winnerWeightPct}% Winners · {100 - winnerWeightPct}% Bridges/Pro-Rata
              </span>
            </div>

            <input
              type="range"
              min={30}
              max={95}
              step={5}
              value={winnerWeightPct}
              onChange={(e) => onChangeWinnerWeight(Number(e.target.value))}
              className="w-full accent-[#0B3B2E] cursor-pointer"
              aria-label="Winner follow-on reserve allocation percentage"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => onChangeWinnerWeight(40)}
                className="rounded-md border border-[#E2E4DD] bg-[#F7F7F3] hover:border-[#0B3B2E] px-2.5 py-1 font-mono text-[#4E5A54]"
              >
                40% Spread evenly
              </button>
              <button
                type="button"
                onClick={() => onChangeWinnerWeight(70)}
                className="rounded-md border border-[#E2E4DD] bg-[#F7F7F3] hover:border-[#0B3B2E] px-2.5 py-1 font-mono text-[#4E5A54]"
              >
                70% Most funds
              </button>
              <button
                type="button"
                onClick={() => onChangeWinnerWeight(90)}
                className="rounded-md border border-[#E2E4DD] bg-[#F7F7F3] hover:border-[#0B3B2E] px-2.5 py-1 font-mono text-[#4E5A54]"
              >
                90% Back the winners
              </button>
            </div>
          </div>

          {analysis && (
            <ReserveTvpiSimulatorChart plan={analysis.reservePlan} currency={fundProfile.currency} />
          )}
        </div>

        {/* Right: Chart 4 Portfolio Quadrant Scatter Plot */}
        <div className="lg:col-span-6">
          <PortfolioQuadrantChart
            assessments={assessments}
            companies={portfolio}
            selectedCompanyId={activeCompanyId}
            onSelectCompany={onSelectCompany}
            currency={fundProfile.currency}
          />
        </div>
      </section>}

      {/* Interactive Portfolio Ledger Table */}
      {portfolio.length > 0 && <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#5F6B65] font-semibold">
              Your companies. Click one to compare it with the plan
            </p>
            <h2 className="font-serif text-xl font-semibold text-[#111715]">
              Your companies ({portfolio.length} Companies)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {analysis && (
              <button
                type="button"
                onClick={async () => {
                  await copyToClipboard(analysis.partnerWatchlistSlack);
                  onNotify('Copied Partner Watchlist Slack Brief.', 'success');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white px-3 py-1.5 text-xs font-semibold text-[#111715]"
              >
                <Copy className="w-3.5 h-3.5" /> Copy list
              </button>
            )}

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'drift' | 'runway' | 'arr' | 'moic')}
              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-1.5 text-xs font-medium text-[#111715]"
            >
              <option value="drift">Furthest off plan first</option>
              <option value="runway">Least cash first</option>
              <option value="arr">Highest revenue first</option>
              <option value="moic">Best expected return first</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#E2E4DD] rounded-xl">
          {portfolio.length === 0 ? (
            <div className="p-8 text-center space-y-3 bg-[#F7F7F3]">
              <p className="font-serif text-lg font-semibold text-[#111715]">
                No portfolio companies in {fundProfile.fundName} yet.
              </p>
              <p className="text-xs text-[#4E5A54] max-w-md mx-auto">
                Add a company to begin.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowAddCompanyModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-2 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5 text-[#D6C39A]" />
                  Add First Portfolio Company
                </button>
                <button
                  type="button"
                  onClick={onNavigateToIc}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-white px-4 py-2 text-xs font-semibold text-[#111715]"
                >
                  Screen a startup
                </button>
              </div>
            </div>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F7F7F3] border-b border-[#E2E4DD] text-xs text-[#5F6B65]">
                <tr>
                  <th className="px-4 py-3">Company</th>
                  <th className="px-3 py-3">Looked after by</th>
                  <th className="px-3 py-3">Health</th>
                  <th className="px-3 py-3 text-right">ARR</th>
                  <th className="px-3 py-3 text-right">Runway</th>
                  <th className="px-3 py-3 text-right">Cash per 1 of growth</th>
                  <th className="px-3 py-3 text-right">Off plan by</th>
                  <th className="px-3 py-3">Invest more?</th>
                  <th className="px-3 py-3 text-right">Suggested cheque</th>
                  <th className="px-4 py-3 text-right">Times money back</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1EC]">
                {sortedAssessments.map((a) => {
                  const comp = portfolio.find((c) => c.id === a.companyId);
                  const leadMember =
                    teamRoster.find((m) => m.id === comp?.partnerLeadId) ||
                    teamRoster.find((m) => m.name === comp?.partnerLeadName);
                  const leadLabel = leadMember?.name || comp?.partnerLeadName || 'Unassigned';
                  const leadInitials =
                    leadMember?.initials ||
                    (comp?.partnerLeadName
                      ? comp.partnerLeadName
                          .split(/\s+/)
                          .map((p) => p[0])
                          .join('')
                          .slice(0, 2)
                          .toUpperCase()
                      : '—');
                  const isSelected = a.companyId === activeCompanyId;
                  const hBadge = HEALTH_BADGE[a.healthStatus];
                  const rBadge = RECOMMENDATION_BADGE[a.recommendation];
                  return (
                    <tr
                      key={a.companyId}
                      onClick={() => onSelectCompany(a.companyId)}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-[#ECF3F0]/80' : 'bg-white hover:bg-[#F7F7F3]'
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-1.5 h-6 rounded-full ${
                              isSelected ? 'bg-[#0B3B2E]' : 'bg-transparent'
                            }`}
                          />
                          <div>
                            <div className="font-semibold text-[#111715] flex items-center gap-1.5">
                              {a.companyName}
                              {comp?.source === 'ic-committed' && (
                                <span className="rounded bg-[#0B3B2E] text-[#D6C39A] px-1.5 py-0.5 text-xs ">
                                  Invested
                                </span>
                              )}
                              {comp?.source === 'manual' && (
                                <span className="rounded bg-[#ECF3F0] border border-[#D6C39A] text-[#0B3B2E] px-1.5 py-0.5 text-xs ">
                                  Added by hand
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-[#5F6B65]">{a.sector}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="w-6 h-6 rounded-full bg-[#0B3B2E] text-[#D6C39A] font-mono text-xs font-bold inline-flex items-center justify-center shrink-0">
                            {leadInitials}
                          </span>
                          <span className="text-xs font-medium text-[#111715]">{leadLabel}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-mono font-semibold ${hBadge.cls}`}>
                          {hBadge.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#111715]">
                        <div>{formatMoneyM(a.arrM, fundProfile.currency, 2)}</div>
                        <div className="text-xs text-[#5F6B65]">{a.annualizedGrowthPct.toFixed(0)}%/yr</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div
                          className={`font-semibold ${
                            a.runwayMonths < 9
                              ? 'text-[#B91C1C]'
                              : a.runwayMonths < 14
                              ? 'text-[#0B3B2E]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {a.runwayMonths.toFixed(1)} mo
                        </div>
                        <div className="text-xs text-[#5F6B65]">{a.cashOutDate}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#111715]">
                        {a.burnMultiple.toFixed(2)}x
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">
                        <span
                          className={`font-bold ${
                            a.thesisDriftScore >= 60
                              ? 'text-[#B91C1C]'
                              : a.thesisDriftScore >= 30
                              ? 'text-[#0B3B2E]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {a.thesisDriftScore}/100
                        </span>
                      </td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-mono font-semibold ${rBadge.cls}`}>
                          {rBadge.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right font-mono font-semibold tabular-nums text-[#0B3B2E]">
                        {a.recommendedFollowOnM > 0
                          ? formatMoneyM(a.recommendedFollowOnM, fundProfile.currency, 1)
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#15803D]">
                        {formatMoic(a.projectedExitMoic)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>}

      {/* Selected Company Detail Drawer: IC Underwriting vs Actual Thesis Drift */}
      {activeAssessment && activeCompany && (
        <section data-gsap-card="" className="dossier-sheet rounded-2xl overflow-hidden border-2 border-[#0B3B2E]/15">
          <div className="bg-[#F7F7F3] border-b border-[#E2E4DD] px-6 py-4 flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-[#0B3B2E] font-semibold">
                  Compared with the plan · Invested {activeCompany.underwriting.committedAt.slice(0, 10)}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-mono font-semibold ${
                    HEALTH_BADGE[activeAssessment.healthStatus].cls
                  }`}
                >
                  {HEALTH_BADGE[activeAssessment.healthStatus].label}
                </span>
                <span
                  className={`rounded-md border px-2 py-0.5 text-xs font-mono font-semibold ${
                    RECOMMENDATION_BADGE[activeAssessment.recommendation].cls
                  }`}
                >
                  {RECOMMENDATION_BADGE[activeAssessment.recommendation].label}
                </span>
              </div>
              <h3 className="font-serif text-2xl font-semibold text-[#111715] mt-1">
                {activeCompany.companyName}{' '}
                <span className="text-sm font-sans font-normal text-[#5F6B65]">
                  · Invested {formatMoneyM(activeCompany.investedM, fundProfile.currency, 1)} · Own{' '}
                  {formatPct(activeCompany.ownershipPct, 1)} · Valuation{' '}
                  {formatMoneyM(activeCompany.currentValuationM, fundProfile.currency, 1)}
                </span>
              </h3>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1">
                <UserCheck className="w-3.5 h-3.5 text-[#0B3B2E]" />
                <span className="text-xs text-[#5F6B65]">Lead:</span>
                <select
                  value={activeCompany.partnerLeadId || ''}
                  onChange={(e) => onAssignPartnerLead(activeCompany.id, e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[#111715] focus:outline-none cursor-pointer"
                  aria-label="Assign Partner Lead"
                >
                  <option value="">Unassigned</option>
                  {teamRoster.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.role})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => {
                  setEmailCompanyId(activeCompany.id);
                  setShowEmailDrawer(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3 py-1.5 text-xs font-semibold"
              >
                <Mail className="w-3.5 h-3.5 text-[#D6C39A]" /> Add an update
              </button>
              {activeCompany.source !== 'seeded' && (
                <button
                  type="button"
                  onClick={() => onRemoveCompany(activeCompany.id)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] px-2.5 py-1.5 text-xs font-semibold"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              )}
            </div>
          </div>

          <div className="p-6 space-y-6">
            {/* Silent-Killer Alerts & Missing Disclosures */}
            {(activeAssessment.silentKillerAlerts.length > 0 ||
              activeAssessment.missingDisclosures.length > 0) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeAssessment.silentKillerAlerts.length > 0 && (
                  <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#B91C1C]">
                      <AlertOctagon className="w-4 h-4" />
                      Silent-Killer Alerts ({activeAssessment.silentKillerAlerts.length})
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#7F1D1D]">
                      {activeAssessment.silentKillerAlerts.map((alert, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#B91C1C] mt-1.5 shrink-0" />
                          <span>{alert}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {activeAssessment.missingDisclosures.length > 0 && (
                  <div className="rounded-xl bg-[#ECF3F0] border border-[#FDE68A] p-4 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0B3B2E]">
                      <AlertTriangle className="w-4 h-4" />
                      Left out by the founder ({activeAssessment.missingDisclosures.length})
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#78350F]">
                      {activeAssessment.missingDisclosures.map((m, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-[#B45309] mt-1.5 shrink-0" />
                          <span>{m}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Underwriting vs Actual Drift Findings Table */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-serif text-lg font-semibold text-[#111715]">
                  Plan against actual
                </h4>
                <span className="font-mono text-xs text-[#5F6B65]">
                  Off plan by:{' '}
                  <strong className="text-[#111715]">{activeAssessment.thesisDriftScore}/100</strong>
                </span>
              </div>

              <div className="overflow-x-auto border border-[#E2E4DD] rounded-xl">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F7F7F3] border-b border-[#E2E4DD] text-xs text-[#5F6B65]">
                    <tr>
                      <th className="px-4 py-2.5">Figure</th>
                      <th className="px-3 py-2.5">Plan</th>
                      <th className="px-3 py-2.5">Actual</th>
                      <th className="px-3 py-2.5">Difference</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Note</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0F1EC]">
                    {activeAssessment.driftFindings.map((f, i) => {
                      const sevCls =
                        f.severity === 'aligned'
                          ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
                          : f.severity === 'watch'
                          ? 'bg-[#ECF3F0] text-[#0B3B2E] border-[#FDE68A]'
                          : f.severity === 'drift'
                          ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                          : 'bg-[#B91C1C] text-white border-[#B91C1C]';
                      return (
                        <tr key={`${f.metric}-${i}`}>
                          <td className="px-4 py-2.5 font-semibold text-[#111715]">{f.metric}</td>
                          <td className="px-3 py-2.5 font-mono text-[#4E5A54]">{f.underwritten}</td>
                          <td className="px-3 py-2.5 font-mono font-semibold text-[#111715]">{f.actual}</td>
                          <td className="px-3 py-2.5 font-mono text-[#4E5A54]">{f.deltaLabel}</td>
                          <td className="px-3 py-2.5">
                            <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-mono uppercase font-semibold ${sevCls}`}>
                              {f.severity}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-[#4E5A54]">{f.explanation}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Founder Call Intervention Agenda + Latest Update Text */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-7 rounded-xl bg-[#F7F7F3] border border-[#E2E4DD] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-[#0B3B2E]" />
                    <h4 className="font-serif text-base font-semibold text-[#111715]">
                      What to raise with the founder
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await copyToClipboard(
                        `Founder Agenda — ${activeCompany.companyName}\n` +
                          activeAssessment.interventionAgenda.map((item, idx) => `${idx + 1}. ${item}`).join('\n')
                      );
                      onNotify('Copied Founder Call Intervention Agenda.', 'success');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B3B2E] hover:text-[#0B3B2E]"
                  >
                    <Copy className="w-3.5 h-3.5" /> Copy
                  </button>
                </div>

                <ol className="space-y-2 text-xs text-[#111715]">
                  {activeAssessment.interventionAgenda.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2.5">
                      <span className="font-mono font-bold text-[#0B3B2E] shrink-0">0{idx + 1}</span>
                      <span className="leading-relaxed">{item}</span>
                    </li>
                  ))}
                </ol>

                {activeAssessment.portfolioLessonTag && (
                  <div className="pt-2.5 border-t border-[#E2E4DD] flex items-center gap-2 text-xs">
                    <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                    <span className="text-[#4E5A54]">
                      Lesson:{' '}
                      <strong className="text-[#0B3B2E]">{activeAssessment.portfolioLessonTag}</strong>
                    </span>
                  </div>
                )}
              </div>

              <div className="lg:col-span-5 rounded-xl bg-white border border-[#E2E4DD] p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#5F6B65] font-semibold">
                    Latest update
                  </span>
                  <span className="font-mono text-xs text-[#5F6B65]">
                    {activeCompany.lastUpdatedAt.slice(0, 10)}
                  </span>
                </div>
                <p className="text-xs text-[#4E5A54] leading-relaxed whitespace-pre-line">
                  {activeCompany.latestUpdateText}
                </p>
                <div className="pt-2 border-t border-[#F0F1EC] flex flex-wrap items-center gap-3 text-xs font-mono text-[#111715]">
                  <span className="inline-flex items-center gap-1">
                    <TrendingUp className="w-3 h-3 text-[#15803D]" />
                    Bessemer Eff: {activeAssessment.bessemerEfficiency.toFixed(2)}
                  </span>
                  <span>NRR: {activeCompany.nrrPct}%</span>
                  <span>Headcount: {activeCompany.headcount}</span>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      <AddPortfolioCompanyModal
        open={showAddCompanyModal}
        fundProfile={fundProfile}
        teamRoster={teamRoster}
        onClose={() => setShowAddCompanyModal(false)}
        onAddCompany={onAddPortfolioCompany}
      />
    </div>
  );
}
