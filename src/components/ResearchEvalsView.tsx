'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Filter, Search, ShieldAlert, XCircle } from 'lucide-react';
import { animateStaggerEntrance, gsap, prefersReducedMotion } from '@/lib/gsap';
import type { EvalCaseOutcome, EvalReport } from '@/lib/vc/types';

interface ResearchEvalsViewProps {
  evalReport: EvalReport;
}

const DOMAIN_LABELS: Record<EvalCaseOutcome['domain'], { label: string; cls: string }> = {
  'ic-diligence': { label: 'IC Diligence', cls: 'bg-[#EBF7F5] text-[#0F766E] border-[#99D5CE]' },
  'portfolio-drift': { label: 'Portfolio Drift', cls: 'bg-[#FBF6EA] text-[#8E6923] border-[#E5D2A3]' },
  'guardrail-security': { label: 'Guardrail / SSRF', cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]' },
};

export function ResearchEvalsView({ evalReport }: ResearchEvalsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const [domainFilter, setDomainFilter] = useState<'all' | EvalCaseOutcome['domain']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pass' | 'fail'>('all');
  const [search, setSearch] = useState('');

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 14,
      duration: 0.45,
      stagger: 0.05,
    });
  }, []);

  useEffect(() => {
    const el = chartRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-eval-bar]',
        { scaleY: 0, opacity: 0.25, transformOrigin: 'bottom center' },
        {
          scaleY: 1,
          opacity: 1,
          duration: 0.65,
          stagger: 0.04,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [evalReport]);

  const arms = evalReport.ablationStudy || [];
  const cases = evalReport.cases || [];

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (domainFilter !== 'all' && c.domain !== domainFilter) return false;
      if (statusFilter === 'pass' && !c.passed) return false;
      if (statusFilter === 'fail' && c.passed) return false;
      if (
        q &&
        !c.id.toLowerCase().includes(q) &&
        !c.name.toLowerCase().includes(q) &&
        !c.expectedSignal.toLowerCase().includes(q) &&
        !c.observedSignal.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [cases, domainFilter, statusFilter, search]);

  const metrics: Array<{
    key: keyof Omit<EvalReport['ablationStudy'][number], 'id' | 'label' | 'subtitle' | 'casesEvaluated' | 'avgLatencyMs'>;
    label: string;
  }> = [
    { key: 'overallPassRatePct', label: 'Overall Pass' },
    { key: 'tamInflationCatchPct', label: 'TAM Inflation' },
    { key: 'aggregatorTrapCatchPct', label: 'Aggregator Trap' },
    { key: 'weakMoatRejectionPct', label: 'Weak Moat' },
    { key: 'thesisDriftCatchPct', label: 'Thesis Drift' },
    { key: 'missingDisclosureCatchPct', label: 'Missing Discl.' },
  ];

  const armColors = ['#9CA7A2', '#B68D40', '#0B251F'];

  const fullArm = arms[arms.length - 1];
  const naiveArm = arms[0];
  const liftOverNaive =
    fullArm && naiveArm ? (fullArm.overallPassRatePct - naiveArm.overallPassRatePct).toFixed(1) : null;

  return (
    <div ref={containerRef} className="space-y-6 pb-12">
      {/* Header */}
      <div data-gsap-card="" className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
            Reproducible Benchmark · src/data/eval-results.json
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#10211B] mt-0.5">
            Research Rigor &amp; 3-Arm Ablation Evaluation
          </h1>
          <p className="text-sm text-[#475852] mt-1 max-w-3xl">
            Empirical comparison across adversarial VC failure modes: inflated top-down TAMs, subsidized GMV
            aggregator traps, weak UI moats, silent margin compression, omitted burn/cash disclosures, and SSRF attacks.
          </p>
        </div>
        <div className="text-right font-mono text-xs text-[#6B7A74]">
          <div>Engine v{evalReport.engineVersion}</div>
          <div>Generated {evalReport.generatedAt?.slice(0, 10) || '—'}</div>
        </div>
      </div>

      {/* Top KPI Strip */}
      <div data-gsap-card="" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="dossier-sheet rounded-xl p-4">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74]">
            Benchmark Pass Rate
          </span>
          <div className="font-mono text-3xl font-bold text-[#0F766E] mt-1 tabular-nums">
            {evalReport.passRatePct.toFixed(1)}%
          </div>
          <p className="text-xs text-[#475852] mt-1">
            {evalReport.passedCases} / {evalReport.totalCases} test cases passing
          </p>
        </div>

        <div className="dossier-sheet rounded-xl p-4">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74]">
            Ablation Lift vs. Baseline
          </span>
          <div className="font-mono text-3xl font-bold text-[#0B251F] mt-1 tabular-nums">
            {liftOverNaive !== null ? `+${liftOverNaive}pp` : '—'}
          </div>
          <p className="text-xs text-[#475852] mt-1">Full Closed-Loop DAG vs. Single-Shot</p>
        </div>

        <div className="dossier-sheet rounded-xl p-4">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74]">
            Evaluation Domains
          </span>
          <div className="font-mono text-3xl font-bold text-[#10211B] mt-1 tabular-nums">
            3
          </div>
          <p className="text-xs text-[#475852] mt-1">IC Diligence · Portfolio Drift · Guardrails</p>
        </div>

        <div className="dossier-sheet rounded-xl p-4">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[#6B7A74]">
            Full DAG Avg Latency
          </span>
          <div className="font-mono text-3xl font-bold text-[#8E6923] mt-1 tabular-nums">
            {fullArm ? `${fullArm.avgLatencyMs.toFixed(1)}ms` : '—'}
          </div>
          <p className="text-xs text-[#475852] mt-1">Deterministic local quant benchmark</p>
        </div>
      </div>

      {/* 3-Arm Ablation Comparison SVG Chart */}
      <div data-gsap-card="" ref={chartRef} className="dossier-sheet rounded-2xl p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B7A74] font-semibold">
              Ablation Study · Metric Catch Rate (%)
            </p>
            <h2 className="font-serif text-xl font-semibold text-[#10211B]">
              3-Arm Architecture Comparison Across Adversarial Failure Modes
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {arms.map((arm, idx) => (
              <div key={arm.id} className="inline-flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-sm shrink-0"
                  style={{ backgroundColor: armColors[idx % armColors.length] }}
                />
                <span className="font-medium text-[#10211B]">{arm.label}</span>
              </div>
            ))}
          </div>
        </div>

        {arms.length === 0 ? (
          <div className="rounded-xl bg-[#FAF8F3] border border-dashed border-[#DFD9CC] p-8 text-center text-sm text-[#6B7A74]">
            Run <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-[#DFD9CC]">npm run eval</code> to populate the 3-Arm Ablation dataset in{' '}
            <code className="font-mono">src/data/eval-results.json</code>.
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 820 280" className="w-full h-auto min-w-[600px]" role="img" aria-label="3-arm ablation bar chart">
              {/* Grid lines */}
              {[0, 25, 50, 75, 100].map((pct) => {
                const y = 230 - (pct / 100) * 195;
                return (
                  <g key={pct}>
                    <line x1={48} x2={800} y1={y} y2={y} stroke="#EAE4D7" strokeWidth={1} />
                    <text x={40} y={y + 3.5} textAnchor="end" className="fill-[#6B7A74] text-[10px] font-mono tabular-nums">
                      {pct}%
                    </text>
                  </g>
                );
              })}

              {/* Grouped bars */}
              {metrics.map((m, mIdx) => {
                const groupW = 740 / metrics.length;
                const groupX = 56 + mIdx * groupW;
                const barW = Math.min(28, (groupW - 24) / Math.max(arms.length, 1));
                const totalBarsW = barW * arms.length + (arms.length - 1) * 4;
                const startX = groupX + (groupW - totalBarsW) / 2;

                return (
                  <g key={m.key}>
                    {arms.map((arm, aIdx) => {
                      const val = Number(arm[m.key] ?? 0);
                      const h = Math.max(2, (val / 100) * 195);
                      const x = startX + aIdx * (barW + 4);
                      const y = 230 - h;
                      const fill = armColors[aIdx % armColors.length];
                      return (
                        <g key={`${m.key}-${arm.id}`}>
                          <rect
                            data-eval-bar=""
                            x={x}
                            y={y}
                            width={barW}
                            height={h}
                            rx={3}
                            fill={fill}
                          />
                          <text
                            x={x + barW / 2}
                            y={Math.max(18, y - 5)}
                            textAnchor="middle"
                            className="fill-[#10211B] text-[9px] font-mono font-semibold tabular-nums"
                          >
                            {Math.round(val)}%
                          </text>
                        </g>
                      );
                    })}
                    <text
                      x={groupX + groupW / 2}
                      y={252}
                      textAnchor="middle"
                      className="fill-[#2C3E37] text-[10.5px] font-sans font-medium"
                    >
                      {m.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}

        {/* Ablation Table */}
        {arms.length > 0 && (
          <div className="mt-6 overflow-x-auto border border-[#EAE4D7] rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FAF8F3] border-b border-[#EAE4D7] text-[10px] font-mono uppercase tracking-wider text-[#6B7A74]">
                <tr>
                  <th className="px-4 py-3">Architecture Arm</th>
                  <th className="px-3 py-3 text-right">Overall</th>
                  <th className="px-3 py-3 text-right">TAM Infl.</th>
                  <th className="px-3 py-3 text-right">Agg. Trap</th>
                  <th className="px-3 py-3 text-right">Weak Moat</th>
                  <th className="px-3 py-3 text-right">Thesis Drift</th>
                  <th className="px-3 py-3 text-right">Miss. Discl.</th>
                  <th className="px-4 py-3 text-right">Avg Latency</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFECE3]">
                {arms.map((arm, idx) => {
                  const isBest = idx === arms.length - 1;
                  return (
                    <tr key={arm.id} className={isBest ? 'bg-[#EBF7F5]/50 font-semibold' : 'bg-white'}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-sm shrink-0"
                            style={{ backgroundColor: armColors[idx % armColors.length] }}
                          />
                          <div>
                            <div className="text-[#10211B] font-semibold">{arm.label}</div>
                            <div className="text-[11px] font-normal text-[#6B7A74]">{arm.subtitle}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#0B251F]">
                        {arm.overallPassRatePct.toFixed(1)}%
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{arm.tamInflationCatchPct.toFixed(0)}%</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{arm.aggregatorTrapCatchPct.toFixed(0)}%</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{arm.weakMoatRejectionPct.toFixed(0)}%</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{arm.thesisDriftCatchPct.toFixed(0)}%</td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums">{arm.missingDisclosureCatchPct.toFixed(0)}%</td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#6B7A74]">
                        {arm.avgLatencyMs.toFixed(1)}ms
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 28-Case Filterable Audit Table */}
      <div data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B7A74] font-semibold">
              Case-Level Audit Trail
            </p>
            <h2 className="font-serif text-xl font-semibold text-[#10211B]">
              {evalReport.totalCases}-Case Verification Ledger
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#8A9891] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search cases..."
                className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] pl-8 pr-3 py-1.5 text-xs text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="inline-flex items-center rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] p-0.5 text-xs">
              {(['all', 'ic-diligence', 'portfolio-drift', 'guardrail-security'] as const).map((dom) => (
                <button
                  key={dom}
                  type="button"
                  onClick={() => setDomainFilter(dom)}
                  className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                    domainFilter === dom ? 'bg-[#0B251F] text-[#FAF8F3]' : 'text-[#475852] hover:text-[#10211B]'
                  }`}
                >
                  {dom === 'all' ? 'All' : DOMAIN_LABELS[dom].label}
                </button>
              ))}
            </div>

            <div className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2 py-1 text-xs text-[#475852]">
              <Filter className="w-3 h-3" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'pass' | 'fail')}
                className="bg-transparent text-xs font-medium text-[#10211B] focus:outline-none"
              >
                <option value="all">All Status</option>
                <option value="pass">Passed</option>
                <option value="fail">Failed</option>
              </select>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto border border-[#EAE4D7] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#FAF8F3] border-b border-[#EAE4D7] text-[10px] font-mono uppercase tracking-wider text-[#6B7A74]">
              <tr>
                <th className="px-4 py-3">Case ID</th>
                <th className="px-3 py-3">Scenario</th>
                <th className="px-3 py-3">Domain</th>
                <th className="px-3 py-3">Expected Signal</th>
                <th className="px-3 py-3">Observed Signal</th>
                <th className="px-3 py-3 text-right">Latency</th>
                <th className="px-4 py-3 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFECE3]">
              {filteredCases.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#6B7A74]">
                    {cases.length === 0 ? (
                      <span className="inline-flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-[#B68D40]" />
                        Eval cases will appear here once <code className="font-mono">npm run eval</code> writes results.
                      </span>
                    ) : (
                      'No eval cases match your active filter.'
                    )}
                  </td>
                </tr>
              ) : (
                filteredCases.map((c) => {
                  const dom = DOMAIN_LABELS[c.domain] || {
                    label: c.domain,
                    cls: 'bg-[#FAF8F3] text-[#475852] border-[#DFD9CC]',
                  };
                  return (
                    <tr key={c.id} className="hover:bg-[#FAF8F3]/70">
                      <td className="px-4 py-3 font-mono font-semibold text-[#0B251F] whitespace-nowrap">
                        {c.id}
                      </td>
                      <td className="px-3 py-3 font-medium text-[#10211B]">{c.name}</td>
                      <td className="px-3 py-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-mono ${dom.cls}`}>
                          {dom.label}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-[#475852] max-w-[220px]">{c.expectedSignal}</td>
                      <td className="px-3 py-3 font-mono text-[11px] text-[#10211B] max-w-[240px]">
                        {c.observedSignal}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[#6B7A74] whitespace-nowrap">
                        {c.latencyMs.toFixed(1)}ms
                      </td>
                      <td className="px-4 py-3 text-center">
                        {c.passed ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF7F5] border border-[#99D5CE] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#0F766E]">
                            <CheckCircle2 className="w-3 h-3" /> PASS
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 text-[10px] font-mono font-semibold text-[#B91C1C]">
                            <XCircle className="w-3 h-3" /> FAIL
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
