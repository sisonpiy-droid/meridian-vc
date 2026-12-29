'use client';

// MeridianVC — Project Ascension V3
// Real Measured & User-Supplied Outcome Ledger Card (Wired to /api/outcomes)
// STRICT POLICY: ZERO fabricated TVPI lift, ZERO fake reserve protected claims, ZERO guessed ROI multipliers.

import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, CheckCircle2, ClipboardCheck, Loader2, Plus, RefreshCw } from 'lucide-react';
import type { ImpactSummary } from '@/lib/platform/outcomes';
import type { MetricBasis, OutcomeRecord } from '@/lib/platform/types';

export function BusinessImpactCard() {
  const [outcomes, setOutcomes] = useState<OutcomeRecord[]>([]);
  const [summary, setSummary] = useState<ImpactSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [category, setCategory] = useState('diligence_reconciliation');
  const [metricBasis, setMetricBasis] = useState<MetricBasis>('measured');
  const [expectedOutcome, setExpectedOutcome] = useState('');
  const [actualOutcome, setActualOutcome] = useState('');
  const [baselineMinutes, setBaselineMinutes] = useState('');
  const [actualMinutes, setActualMinutes] = useState('');
  const [recommendationAccepted, setRecommendationAccepted] = useState(true);

  const loadOutcomes = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/outcomes', { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { outcomes?: OutcomeRecord[]; summary?: ImpactSummary };
      setOutcomes(Array.isArray(data.outcomes) ? data.outcomes : []);
      setSummary(data.summary ?? null);
    } catch {
      setErrorMsg('Results could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOutcomes();
  }, [loadOutcomes]);

  const handleLogOutcome = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!expectedOutcome.trim() || !actualOutcome.trim()) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/outcomes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          metricBasis,
          expectedOutcome: expectedOutcome.trim(),
          actualOutcome: actualOutcome.trim(),
          recommendationAccepted,
          baselineMinutes: baselineMinutes.trim() ? Number(baselineMinutes) : undefined,
          actualMinutes: actualMinutes.trim() ? Number(actualMinutes) : undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Sign in as an Analyst or Partner to record workspace outcomes.');
      } else {
        setExpectedOutcome('');
        setActualOutcome('');
        setBaselineMinutes('');
        setActualMinutes('');
        setShowForm(false);
        await loadOutcomes();
      }
    } catch {
      setErrorMsg('Network error submitting outcome.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E4DD] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#0B3B2E]/10 px-2.5 py-0.5 text-xs font-semibold text-[#0B3B2E]">
            <ClipboardCheck className="h-3 w-3 text-[#0B3B2E]" />
            Time saved, as reported by you
          </span>
          <h2 className="mt-2 font-serif text-2xl text-[#0B3B2E]">
            Verified Operating Impact &amp; Decision Calibration
          </h2>
          <p className="mt-1 text-xs text-[#4E5A54] max-w-3xl">
            Only results your team has recorded are shown here.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOutcomes()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white px-3 py-1.5 text-xs font-semibold text-[#111715]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3.5 py-1.5 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 text-[#D6C39A]" />
            Record Real Outcome
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleLogOutcome}
          className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[#5F6B65] mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 text-xs text-[#111715]"
              >
                <option value="diligence_reconciliation">Diligence Reconciliation</option>
                <option value="ic_memo_prep">IC Memo Preparation</option>
                <option value="portfolio_monitoring">Portfolio Drift Monitoring</option>
                <option value="lp_reporting">LP Quarterly Reporting</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#5F6B65] mb-1">Metric Basis</label>
              <select
                value={metricBasis}
                onChange={(e) => setMetricBasis(e.target.value as MetricBasis)}
                className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 text-xs text-[#111715]"
              >
                <option value="measured">Measured (Observed)</option>
                <option value="user_reported">User Reported</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#5F6B65] mb-1">Baseline Mins (Opt)</label>
              <input
                type="number"
                min={0}
                value={baselineMinutes}
                onChange={(e) => setBaselineMinutes(e.target.value)}
                placeholder="e.g. 180"
                className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 text-xs font-mono text-[#111715]"
              />
            </div>
            <div>
              <label className="block text-xs text-[#5F6B65] mb-1">Actual Mins (Opt)</label>
              <input
                type="number"
                min={0}
                value={actualMinutes}
                onChange={(e) => setActualMinutes(e.target.value)}
                placeholder="e.g. 45"
                className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 text-xs font-mono text-[#111715]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={expectedOutcome}
              onChange={(e) => setExpectedOutcome(e.target.value)}
              placeholder="Expected outcome (e.g., Reconcile FY25 deck revenue against audited XLSX P&L)"
              className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs text-[#111715]"
            />
            <input
              type="text"
              required
              value={actualOutcome}
              onChange={(e) => setActualOutcome(e.target.value)}
              placeholder="Actual verified outcome (e.g., Caught 18% revenue discrepancy before term sheet)"
              className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs text-[#111715]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs text-[#111715]">
              <input
                type="checkbox"
                checked={recommendationAccepted}
                onChange={(e) => setRecommendationAccepted(e.target.checked)}
                className="accent-[#0B3B2E]"
              />
              Analytical output accepted by investment team without major rework
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-1.5 text-xs font-semibold disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-[#D6C39A]" />}
              Save
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-6 text-center text-xs text-[#5F6B65] font-mono">
          Loading…
        </div>
      ) : !summary || summary.totalOutcomesLogged === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E2E4DD] bg-[#F7F7F3] p-6 text-center space-y-2">
          <BarChart3 className="w-6 h-6 text-[#0B3B2E] mx-auto" />
          <div className="font-serif text-base font-semibold text-[#111715]">
            No Outcomes Logged Yet (0 Measured Records)
          </div>
          <p className="text-xs text-[#4E5A54] max-w-xl mx-auto">
            Nothing recorded yet.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-4">
              <div className=" text-xs text-[#5F6B65]">Measured / User-Reported</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#0B3B2E] tabular-nums">
                {summary.measuredCount} / {summary.userReportedCount}
              </div>
              <p className="mt-0.5 text-xs text-[#4E5A54]">Total logged: {summary.totalOutcomesLogged}</p>
            </div>
            <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-4">
              <div className=" text-xs text-[#5F6B65]">Acceptance Rate</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#15803D] tabular-nums">
                {summary.acceptanceRatePct !== null ? `${summary.acceptanceRatePct}%` : '—'}
              </div>
              <p className="mt-0.5 text-xs text-[#4E5A54]">
                {summary.acceptedRecommendations} accepted / {summary.rejectedRecommendations} rejected
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-4">
              <div className=" text-xs text-[#5F6B65]">Measured Time Recovered</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#0B3B2E] tabular-nums">
                {summary.measuredMinutesRecovered} min
              </div>
              <p className="mt-0.5 text-xs text-[#4E5A54]">
                Capacity recovered (never equated to cash savings)
              </p>
            </div>
            <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-4">
              <div className=" text-xs text-[#5F6B65]">Rework Rate</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#0B3B2E] tabular-nums">
                {summary.reworkRatePct !== null ? `${summary.reworkRatePct}%` : '—'}
              </div>
              <p className="mt-0.5 text-xs text-[#4E5A54]">
                Corrections captured: {summary.correctionCount}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {outcomes.slice(0, 5).map((o) => (
              <div
                key={o.id}
                className="rounded-lg border border-[#E2E4DD] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="rounded bg-[#0B3B2E] text-[#D6C39A] px-1.5 py-0.5 text-xs mr-2">
                    {o.metricBasis}
                  </span>
                  <strong className="text-[#111715]">{o.category}</strong>
                  <span className="text-[#4E5A54]"> — {o.actualOutcome}</span>
                </div>
                <span className="font-mono text-xs text-[#5F6B65]">
                  {o.createdAt.slice(0, 10)} · {o.recordedBy}
                </span>
              </div>
            ))}
          </div>
          <p className="text-xs text-[#5F6B65] font-mono">{summary.policyDisclosure}</p>
        </div>
      )}
    </section>
  );
}
