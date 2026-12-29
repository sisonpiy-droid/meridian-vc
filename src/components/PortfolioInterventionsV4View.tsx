'use client';

// MeridianVC — Project Ascension V4
// Partner-Gated Portfolio Interventions & Chronological Thesis Drift Timeline
// Client-safe (zero node:* imports). Wired to GET/POST /api/portfolio/interventions.
// Enforces: proposed -> approved (Partner+) -> completed -> observed_outcome,
// and strictly separates `reporting_missing` from `thesis_drift`.

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import type { SupportedCurrency } from '@/lib/vc/currencyPolicy';

interface PortfolioCompanyV4View {
  id: string;
  companyName: string;
  sector: string;
  stage: string;
  currency: SupportedCurrency;
  investedAmount: number;
  ownershipPct: number;
  underwriting: {
    targetGrossMarginPct?: number | null;
    targetNrrPct?: number | null;
    targetBurnMultiple?: number | null;
    targetMomGrowthPct?: number | null;
    targetMinRunwayMonths?: number | null;
    coreThesisSummary?: string;
  };
}

interface PortfolioInterventionView {
  id: string;
  portfolioCompanyId: string;
  companyName?: string;
  title: string;
  category: string;
  rationale: string;
  responsiblePartner: string;
  status: 'proposed' | 'approved' | 'completed' | 'observed_outcome';
  approvedBy?: string;
  observedOutcome?: string;
  createdAt: string;
  updatedAt: string;
}

interface ThesisDriftEventView {
  id: string;
  thesisId: string;
  sourceCategory: string;
  whatWeBelieved: string;
  whatWeLearned: string;
  whatChanged: string;
  whyItChanged: string;
  decisionImplication: string;
  materiality: 'low' | 'medium' | 'high' | 'critical';
  createdAt: string;
}

interface PortfolioInterventionsV4ViewProps {
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

const PIPELINE_STEPS: Array<{
  id: PortfolioInterventionView['status'];
  label: string;
}> = [
  { id: 'proposed', label: '1. Proposed' },
  { id: 'approved', label: '2. Partner Approved' },
  { id: 'completed', label: '3. Completed' },
  { id: 'observed_outcome', label: '4. Observed Outcome' },
];

export function PortfolioInterventionsV4View({ onNotify }: PortfolioInterventionsV4ViewProps) {
  const [companies, setCompanies] = useState<PortfolioCompanyV4View[]>([]);
  const [interventions, setInterventions] = useState<PortfolioInterventionView[]>([]);
  const [timeline, setTimeline] = useState<ThesisDriftEventView[]>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Register Company form
  const [showAddCompany, setShowAddCompany] = useState(false);
  const [coName, setCoName] = useState('');
  const [coSector, setCoSector] = useState('Consumer / D2C');
  const [coStage, setCoStage] = useState('Seed');
  const [coCurrency, setCoCurrency] = useState<SupportedCurrency>('INR');
  const [coInvested, setCoInvested] = useState('');
  const [coOwnership, setCoOwnership] = useState('');
  const [coTargetGm, setCoTargetGm] = useState('60');
  const [coTargetRunway, setCoTargetRunway] = useState('12');
  const [coThesis, setCoThesis] = useState('');

  // Record Metric / Missing Report form
  const [metricPeriod, setMetricPeriod] = useState('Q3 FY26');
  const [metricReportingStatus, setMetricReportingStatus] = useState<
    'submitted' | 'reporting_missing' | 'stale_report'
  >('submitted');
  const [metricSourceType, setMetricSourceType] = useState<
    'founder_update' | 'audited_financials' | 'board_pack' | 'reporting_missing'
  >('founder_update');
  const [metricGm, setMetricGm] = useState('');
  const [metricRunway, setMetricRunway] = useState('');
  const [metricBurnMult, setMetricBurnMult] = useState('');
  const [metricNotes, setMetricNotes] = useState('');

  // Propose Intervention form
  const [intTitle, setIntTitle] = useState('');
  const [intCategory, setIntCategory] = useState('margin_recovery');
  const [intRationale, setIntRationale] = useState('');
  const [intPartner, setIntPartner] = useState('');

  // Outcome recording draft per intervention
  const [outcomeDrafts, setOutcomeDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = selectedCompanyId
        ? `?portfolioCompanyId=${encodeURIComponent(selectedCompanyId)}`
        : '';
      const res = await fetch(`/api/portfolio/interventions${qs}`, { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        companies?: PortfolioCompanyV4View[];
        interventions?: PortfolioInterventionView[];
        timeline?: ThesisDriftEventView[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to load portfolio interventions.');
        return;
      }
      setCompanies(data.companies || []);
      setInterventions(data.interventions || []);
      setTimeline(data.timeline || []);
      if (!selectedCompanyId && data.companies && data.companies.length > 0) {
        setSelectedCompanyId(data.companies[0].id);
      }
    } catch {
      setErrorMsg('Could not load. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  }, [selectedCompanyId]);

  useEffect(() => {
    void loadData();
    const onAuthChanged = () => {
      void loadData();
    };
    window.addEventListener('ascension:auth-changed', onAuthChanged);
    return () => window.removeEventListener('ascension:auth-changed', onAuthChanged);
  }, [loadData]);

  const postAction = async (
    key: string,
    payload: Record<string, unknown>,
    successMsg: string
  ): Promise<boolean> => {
    setBusyKey(key);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/portfolio/interventions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(
          data.error ||
            'Action rejected — verify role permissions (Partner+ required for approvals).'
        );
        onNotify?.(data.error || 'Portfolio intervention action rejected.', 'warn');
        return false;
      }
      await loadData();
      onNotify?.(successMsg, 'success');
      return true;
    } catch {
      setErrorMsg('Could not save. Check your connection and try again.');
      return false;
    } finally {
      setBusyKey(null);
    }
  };

  const handleRegisterCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coName.trim()) return;
    const ok = await postAction(
      'upsert_company',
      {
        action: 'upsert_company',
        companyName: coName.trim(),
        sector: coSector.trim(),
        stage: coStage.trim(),
        currency: coCurrency,
        investedAmount: Number(coInvested) || 0,
        ownershipPct: Number(coOwnership) || 0,
        underwriting: {
          targetGrossMarginPct: coTargetGm ? Number(coTargetGm) : null,
          targetMinRunwayMonths: coTargetRunway ? Number(coTargetRunway) : null,
          coreThesisSummary: coThesis.trim() || undefined,
        },
      },
      `Registered ${coName.trim()} with locked underwriting baseline.`
    );
    if (ok) {
      setCoName('');
      setCoInvested('');
      setCoOwnership('');
      setCoThesis('');
      setShowAddCompany(false);
    }
  };

  const handleRecordMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !metricPeriod.trim()) return;
    const isMissing = metricReportingStatus === 'reporting_missing';
    const ok = await postAction(
      'record_metric',
      {
        action: 'record_metric',
        portfolioCompanyId: selectedCompanyId,
        periodLabel: metricPeriod.trim(),
        reportingStatus: metricReportingStatus,
        sourceType: isMissing ? 'reporting_missing' : metricSourceType,
        metrics: isMissing
          ? { qualitativeNotes: metricNotes.trim() || 'Founder report not yet submitted.' }
          : {
              grossMarginPct: metricGm ? Number(metricGm) : null,
              runwayMonths: metricRunway ? Number(metricRunway) : null,
              burnMultiple: metricBurnMult ? Number(metricBurnMult) : null,
              qualitativeNotes: metricNotes.trim() || undefined,
            },
      },
      isMissing
        ? 'Noted that the founder’s report is missing.'
        : 'Update saved and compared with the plan.'
    );
    if (ok) {
      setMetricGm('');
      setMetricRunway('');
      setMetricBurnMult('');
      setMetricNotes('');
    }
  };

  const handleProposeIntervention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCompanyId || !intTitle.trim() || !intRationale.trim()) return;
    const ok = await postAction(
      'propose',
      {
        action: 'propose',
        portfolioCompanyId: selectedCompanyId,
        title: intTitle.trim(),
        category: intCategory,
        rationale: intRationale.trim(),
        responsiblePartner: intPartner.trim() || 'Partner Lead',
      },
      `Proposed intervention "${intTitle.trim()}" (awaiting Partner+ approval).`
    );
    if (ok) {
      setIntTitle('');
      setIntRationale('');
    }
  };

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={selectedCompanyId}
              onChange={(e) => setSelectedCompanyId(e.target.value)}
              className="rounded-lg border border-[#CFD3C8] bg-white px-3 py-2 text-xs text-[#111715]"
            >
              <option value="">All Portfolio Companies ({companies.length})</option>
              {companies.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.companyName} ({c.currency})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowAddCompany((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-white px-3.5 py-2 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              Add a company
            </button>
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:border-[#0B3B2E] border border-[#CFD3C8] px-3 py-2 text-xs text-[#111715]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C] flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-mono text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Register Holding Form */}
      {showAddCompany && (
        <form onSubmit={handleRegisterCompany} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className=" text-xs text-[#0B3B2E] font-semibold">
            Add a company and the plan you agreed
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 text-xs">
            <input
              type="text"
              required
              value={coName}
              onChange={(e) => setCoName(e.target.value)}
              placeholder="Company Name *"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={coSector}
              onChange={(e) => setCoSector(e.target.value)}
              placeholder="Sector"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={coStage}
              onChange={(e) => setCoStage(e.target.value)}
              placeholder="Stage"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
            />
            <select
              value={coCurrency}
              onChange={(e) => setCoCurrency(e.target.value as SupportedCurrency)}
              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 font-mono"
            >
              <option value="INR">INR (₹ Cr)</option>
              <option value="USD">USD ($M)</option>
              <option value="EUR">EUR (€M)</option>
              <option value="GBP">GBP (£M)</option>
            </select>
            <input
              type="number"
              step="any"
              value={coInvested}
              onChange={(e) => setCoInvested(e.target.value)}
              placeholder="Invested Amount"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 font-mono"
            />
            <input
              type="number"
              step="any"
              value={coOwnership}
              onChange={(e) => setCoOwnership(e.target.value)}
              placeholder="Ownership %"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 font-mono"
            />
            <input
              type="number"
              step="any"
              value={coTargetGm}
              onChange={(e) => setCoTargetGm(e.target.value)}
              placeholder="Target Gross Margin %"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 font-mono"
            />
            <input
              type="number"
              step="any"
              value={coTargetRunway}
              onChange={(e) => setCoTargetRunway(e.target.value)}
              placeholder="Target Min Runway (Mos)"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 font-mono"
            />
          </div>
          <input
            type="text"
            value={coThesis}
            onChange={(e) => setCoThesis(e.target.value)}
            placeholder="Why you invested"
            className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddCompany(false)}
              className="rounded-lg border border-[#E2E4DD] px-3 py-1.5 text-xs"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busyKey === 'upsert_company'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
            >
              {busyKey === 'upsert_company' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save company
            </button>
          </div>
        </form>
      )}

      {companies.length === 0 ? (
        <div className="dossier-sheet rounded-2xl p-10 text-center space-y-2">
          <Building2 className="w-7 h-7 text-[#0B3B2E] mx-auto" />
          <div className="font-serif text-lg font-semibold text-[#111715]">
            No companies yet
          </div>
          <p className="text-xs text-[#4E5A54] max-w-md mx-auto">
            Add a company you have invested in, with the plan you agreed at the time.
          </p>
        </div>
      ) : (
        <>
          {/* Action Forms: Record Periodic Metric / Missing Report & Propose Intervention */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleRecordMetric} className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className=" text-xs text-[#0B3B2E] font-semibold">
                  Record an update
                </span>
                <span className="font-mono text-xs text-[#15803D]">
                  A late report does not mean the company is off plan
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <input
                  type="text"
                  required
                  value={metricPeriod}
                  onChange={(e) => setMetricPeriod(e.target.value)}
                  placeholder="Period (e.g. Q3 FY26)"
                  className="rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-2 font-mono"
                />
                <select
                  value={metricReportingStatus}
                  onChange={(e) =>
                    setMetricReportingStatus(
                      e.target.value as 'submitted' | 'reporting_missing' | 'stale_report'
                    )
                  }
                  className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2"
                >
                  <option value="submitted">Report Submitted</option>
                  <option value="reporting_missing">Report is late</option>
                  <option value="stale_report">Stale Report</option>
                </select>
                <select
                  value={metricSourceType}
                  disabled={metricReportingStatus === 'reporting_missing'}
                  onChange={(e) =>
                    setMetricSourceType(
                      e.target.value as
                        | 'founder_update'
                        | 'audited_financials'
                        | 'board_pack'
                        | 'reporting_missing'
                    )
                  }
                  className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 disabled:opacity-50"
                >
                  <option value="founder_update">Founder Update</option>
                  <option value="board_pack">Board Pack</option>
                  <option value="audited_financials">Audited accounts</option>
                </select>
              </div>
              {metricReportingStatus !== 'reporting_missing' && (
                <div className="grid grid-cols-3 gap-2.5 text-xs">
                  <input
                    type="number"
                    step="any"
                    value={metricGm}
                    onChange={(e) => setMetricGm(e.target.value)}
                    placeholder="Gross Margin %"
                    className="rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                  />
                  <input
                    type="number"
                    step="any"
                    value={metricRunway}
                    onChange={(e) => setMetricRunway(e.target.value)}
                    placeholder="Runway (Mos)"
                    className="rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                  />
                  <input
                    type="number"
                    step="any"
                    value={metricBurnMult}
                    onChange={(e) => setMetricBurnMult(e.target.value)}
                    placeholder="Burn Multiple (x)"
                    className="rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                  />
                </div>
              )}
              <input
                type="text"
                value={metricNotes}
                onChange={(e) => setMetricNotes(e.target.value)}
                placeholder="Context / founder commentary…"
                className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-1.5 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!selectedCompanyId || busyKey === 'record_metric'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {busyKey === 'record_metric' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Evaluate &amp; Log Period
                </button>
              </div>
            </form>

            <form
              onSubmit={handleProposeIntervention}
              className="dossier-sheet rounded-2xl p-5 space-y-3"
            >
              <div className=" text-xs text-[#0B3B2E] font-semibold">
                Propose Portfolio Intervention (Requires Partner+ Approval)
              </div>
              <input
                type="text"
                required
                value={intTitle}
                onChange={(e) => setIntTitle(e.target.value)}
                placeholder="Intervention Title (e.g., Shift 40% ad spend off low-CM3 marketplace)"
                className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <select
                  value={intCategory}
                  onChange={(e) => setIntCategory(e.target.value)}
                  className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2"
                >
                  <option value="margin_recovery">Margin Recovery</option>
                  <option value="runway_extension">Runway Extension</option>
                  <option value="executive_hire">Executive Hire / Board Support</option>
                  <option value="follow_on_reserve">Follow-On Reserve Decision</option>
                  <option value="reporting_governance">How often they report</option>
                </select>
                <input
                  type="text"
                  value={intPartner}
                  onChange={(e) => setIntPartner(e.target.value)}
                  placeholder="Responsible Partner Name"
                  className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
                />
              </div>
              <textarea
                rows={2}
                required
                value={intRationale}
                onChange={(e) => setIntRationale(e.target.value)}
                placeholder="Evidence-backed rationale and expected measurable impact…"
                className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={!selectedCompanyId || busyKey === 'propose'}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-white px-4 py-1.5 text-xs font-bold disabled:opacity-50"
                >
                  {busyKey === 'propose' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  Propose Intervention
                </button>
              </div>
            </form>
          </div>

          {/* Partner-Gated Interventions Pipeline */}
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1EC] pb-3">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-[#15803D]" />
                <h3 className="font-serif text-xl font-semibold text-[#0B3B2E]">
                  Partner-Gated Interventions ({interventions.length})
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 font-mono text-xs text-[#5F6B65]">
                {PIPELINE_STEPS.map((s, idx) => (
                  <React.Fragment key={s.id}>
                    <span>{s.label}</span>
                    {idx < PIPELINE_STEPS.length - 1 && <ArrowRight className="w-3 h-3" />}
                  </React.Fragment>
                ))}
              </div>
            </div>

            {interventions.length === 0 ? (
              <p className="text-xs text-[#4E5A54] py-4 text-center">
                No portfolio interventions proposed yet.
              </p>
            ) : (
              <div className="space-y-3">
                {interventions.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#0B3B2E] text-[#D6C39A] px-2 py-0.5 text-xs ">
                            {item.status.replace(/_/g, ' ')}
                          </span>
                          <span className=" text-xs text-[#0B3B2E] ">
                            {item.category.replace(/_/g, ' ')}
                          </span>
                          {item.companyName && (
                            <span className="font-semibold text-xs text-[#0B3B2E]">
                              · {item.companyName}
                            </span>
                          )}
                        </div>
                        <h4 className="font-serif text-base font-semibold text-[#111715] mt-1">
                          {item.title}
                        </h4>
                        <p className="text-xs text-[#4E5A54] mt-0.5">{item.rationale}</p>
                      </div>
                      <div className="text-right font-mono text-xs text-[#5F6B65]">
                        <div>Lead: {item.responsiblePartner}</div>
                        {item.approvedBy && (
                          <div className="text-[#15803D]">Approved by: {item.approvedBy}</div>
                        )}
                      </div>
                    </div>

                    {item.observedOutcome && (
                      <div className="rounded-lg border border-[#B9CFC6] bg-[#ECF3F0] px-3 py-2 text-xs text-[#15803D]">
                        <strong className=" text-xs mr-2">
                          Observed Outcome:
                        </strong>
                        {item.observedOutcome}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      {item.status === 'proposed' && (
                        <button
                          type="button"
                          disabled={busyKey === `approve-${item.id}`}
                          onClick={() =>
                            void postAction(
                              `approve-${item.id}`,
                              { action: 'approve', interventionId: item.id },
                              `Partner approved "${item.title}".`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-[#D6C39A]" />
                          Approve (Partner+ Gate)
                        </button>
                      )}

                      {item.status === 'approved' && (
                        <button
                          type="button"
                          disabled={busyKey === `complete-${item.id}`}
                          onClick={() =>
                            void postAction(
                              `complete-${item.id}`,
                              { action: 'complete', interventionId: item.id },
                              `Marked "${item.title}" completed.`
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] hover:bg-[#0D625B] text-white px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Mark Completed
                        </button>
                      )}

                      {item.status === 'completed' && (
                        <div className="w-full flex flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={outcomeDrafts[item.id] ?? ''}
                            onChange={(e) =>
                              setOutcomeDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="What happened?"
                            className="flex-1 min-w-[240px] rounded-lg border border-[#E2E4DD] bg-white px-3 py-1.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={
                              !(outcomeDrafts[item.id] ?? '').trim() ||
                              busyKey === `outcome-${item.id}`
                            }
                            onClick={() =>
                              void postAction(
                                `outcome-${item.id}`,
                                {
                                  action: 'record_outcome',
                                  interventionId: item.id,
                                  observedOutcome: (outcomeDrafts[item.id] ?? '').trim(),
                                  materiality: 'medium',
                                },
                                `Recorded observed outcome for "${item.title}".`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                          >
                            Record Observed Outcome
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Chronological Thesis Drift Timeline */}
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-[#F0F1EC] pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#0B3B2E]" />
                <h3 className="font-serif text-xl font-semibold text-[#0B3B2E]">
                  Timeline ({timeline.length})
                </h3>
              </div>
              <span className=" text-xs text-[#5F6B65] ">
                Believed → Learned → Changed → Why → Implication
              </span>
            </div>

            {timeline.length === 0 ? (
              <p className="text-xs text-[#4E5A54] py-4 text-center">
                Nothing yet. Record an update above.
              </p>
            ) : (
              <div className="space-y-3">
                {timeline.map((ev) => {
                  const isMissing = ev.sourceCategory === 'reporting_missing';
                  const isDrift = ev.sourceCategory === 'thesis_drift';
                  return (
                    <article
                      key={ev.id}
                      className={`rounded-xl border p-4 space-y-2.5 text-xs ${
                        isDrift
                          ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                          : isMissing
                            ? 'border-[#FDE68A] bg-[#ECF3F0]/70'
                            : 'border-[#E2E4DD] bg-[#F7F7F3]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {isMissing ? (
                            <FileWarning className="w-4 h-4 text-[#92400E]" />
                          ) : isDrift ? (
                            <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4 text-[#15803D]" />
                          )}
                          <span className=" text-xs font-bold text-[#0B3B2E]">
                            {ev.sourceCategory.replace(/_/g, ' ')}
                          </span>
                          <span className="rounded-full bg-white border border-[#E2E4DD] px-2 py-0.5 text-xs text-[#4E5A54]">
                            {ev.materiality}
                          </span>
                        </div>
                        <span className="font-mono text-xs text-[#5F6B65]">
                          {ev.createdAt.slice(0, 19).replace('T', ' ')} UTC
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-5 gap-2">
                        {[
                          { label: 'What We Believed', val: ev.whatWeBelieved },
                          { label: 'What We Learned', val: ev.whatWeLearned },
                          { label: 'What Changed', val: ev.whatChanged },
                          { label: 'Why It Changed', val: ev.whyItChanged },
                          { label: 'Decision Implication', val: ev.decisionImplication },
                        ].map((c) => (
                          <div
                            key={c.label}
                            className="rounded-lg bg-white border border-[#F0F1EC] p-2.5 space-y-0.5"
                          >
                            <div className=" text-xs text-[#0B3B2E] font-semibold">
                              {c.label}
                            </div>
                            <p className="text-xs text-[#111715]">{c.val}</p>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
