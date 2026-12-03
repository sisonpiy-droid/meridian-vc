'use client';

// MeridianVC — Project Ascension V4
// Interactive Deterministic Fund Return & Portfolio Construction Lab
// Client-safe (zero node:* imports). Strictly labels every output `hypothetical_scenario`
// and NEVER presents deterministic scenario simulations as forecasts or guarantees.

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  Info,
  Loader2,
  Plus,
  Server,
  Trash2,
} from 'lucide-react';
import type { SupportedCurrency } from '@/lib/vc/currencyPolicy';
import {
  runFundConstructionLab,
  type ChequeDistributionTier,
  type ExitOutcomeScenarioBucket,
  type FundConstructionInputs,
  type FundConstructionResult,
} from '@/lib/vc/fundConstructionLab';
import { downloadTextFile } from './formatters';

interface FundConstructionLabViewProps {
  defaultFundName?: string;
  defaultCurrency?: SupportedCurrency;
  defaultFundSize?: number;
  defaultReserveRatioPct?: number;
  defaultEntryOwnershipPct?: number;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

const CURRENCIES: SupportedCurrency[] = ['INR', 'USD', 'EUR', 'GBP', 'SGD', 'AED'];

const DEFAULT_EXIT_SCENARIOS: ExitOutcomeScenarioBucket[] = [
  { label: 'Write-Off / Zero Return', probabilityPct: 50, grossMultipleOnInvested: 0, exitYear: 4, receivesFollowOn: false },
  { label: 'Capital Return (1x)', probabilityPct: 25, grossMultipleOnInvested: 1, exitYear: 6, receivesFollowOn: false },
  { label: 'Solid Exit (3x)', probabilityPct: 15, grossMultipleOnInvested: 3, exitYear: 7, receivesFollowOn: true },
  { label: 'Breakout Winner (10x)', probabilityPct: 7, grossMultipleOnInvested: 10, exitYear: 8, receivesFollowOn: true },
  { label: 'Fund-Returner Outlier (25x)', probabilityPct: 3, grossMultipleOnInvested: 25, exitYear: 9, receivesFollowOn: true },
];

export function FundConstructionLabView({
  defaultFundName = 'Primary Institutional Fund',
  defaultCurrency = 'INR',
  defaultFundSize = 300,
  defaultReserveRatioPct = 40,
  defaultEntryOwnershipPct = 12,
  onNotify,
}: FundConstructionLabViewProps) {
  const [fundName, setFundName] = useState(defaultFundName);
  const [currency, setCurrency] = useState<SupportedCurrency>(defaultCurrency);
  const [fundSize, setFundSize] = useState(defaultFundSize);
  const [numberOfDeals, setNumberOfDeals] = useState(20);
  const [horizonYears, setHorizonYears] = useState(9);
  const [managementFeePct, setManagementFeePct] = useState(2.0);
  const [feeStepDownYear, setFeeStepDownYear] = useState(5);
  const [stepDownFeePct, setStepDownFeePct] = useState(1.5);
  const [carryPct, setCarryPct] = useState(20);
  const [hurdleRatePct, setHurdleRatePct] = useState(8);
  const [reserveRatioPct, setReserveRatioPct] = useState(defaultReserveRatioPct);
  const [targetOwnershipPct, setTargetOwnershipPct] = useState(defaultEntryOwnershipPct);
  const [expectedDilutionPct, setExpectedDilutionPct] = useState(45);
  const [proRataDefense, setProRataDefense] = useState(0.45);
  const [benchmarkIrrPct, setBenchmarkIrrPct] = useState(12);

  const [exitScenarios, setExitScenarios] =
    useState<ExitOutcomeScenarioBucket[]>(DEFAULT_EXIT_SCENARIOS);
  const [chequeTiers, setChequeTiers] = useState<ChequeDistributionTier[]>([]);
  const [serverVerifying, setServerVerifying] = useState(false);
  const [serverVerifiedAt, setServerVerifiedAt] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const unitLabel = currency === 'INR' ? 'Cr' : 'M';
  const curSymbol =
    currency === 'INR'
      ? '₹'
      : currency === 'USD'
        ? '$'
        : currency === 'EUR'
          ? '€'
          : currency === 'GBP'
            ? '£'
            : `${currency} `;

  const fmtAmt = (val: number) => `${curSymbol}${val.toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unitLabel}`;

  const inputs: FundConstructionInputs = useMemo(
    () => ({
      fundName: fundName.trim() || 'Fund Scenario',
      currency,
      unitLabel,
      fundSize,
      numberOfDeals,
      investmentHorizonYears: horizonYears,
      managementFeeAnnualPct: managementFeePct,
      feeStepDownAfterYear: feeStepDownYear,
      stepDownFeePct,
      carryPct,
      hurdleRatePct,
      followOnReserveRatioPct: reserveRatioPct,
      targetEntryOwnershipPct: targetOwnershipPct,
      expectedDilutionPct,
      proRataDilutionDefenseFactor: proRataDefense,
      chequeDistribution: chequeTiers.length > 0 ? chequeTiers : undefined,
      exitScenarios,
      benchmarkOpportunityCostIrrPct: benchmarkIrrPct,
    }),
    [
      fundName,
      currency,
      unitLabel,
      fundSize,
      numberOfDeals,
      horizonYears,
      managementFeePct,
      feeStepDownYear,
      stepDownFeePct,
      carryPct,
      hurdleRatePct,
      reserveRatioPct,
      targetOwnershipPct,
      expectedDilutionPct,
      proRataDefense,
      chequeTiers,
      exitScenarios,
      benchmarkIrrPct,
    ]
  );

  const result: FundConstructionResult = useMemo(() => runFundConstructionLab(inputs), [inputs]);

  const handleVerifyServerApi = async () => {
    setServerVerifying(true);
    setServerError(null);
    try {
      const res = await fetch('/api/fund-construction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inputs),
      });
      const data = (await res.json().catch(() => ({}))) as {
        result?: FundConstructionResult;
        error?: string;
      };
      if (!res.ok || !data.result) {
        setServerError(data.error || `Server validation failed (HTTP ${res.status}).`);
        return;
      }
      setServerVerifiedAt(new Date().toISOString());
      onNotify?.(
        `Verified deterministically on /api/fund-construction (Base Net TVPI ${data.result.baseScenarioMetrics.netTvpi.toFixed(2)}x · Hypothetical Scenario).`,
        'success'
      );
    } catch {
      setServerError('Network error contacting /api/fund-construction.');
    } finally {
      setServerVerifying(false);
    }
  };

  const probSum = exitScenarios.reduce((acc, s) => acc + s.probabilityPct, 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl bg-[#0B251F] border border-[#194036] p-6 text-[#FAF8F3] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#173F35] border border-[#B68D40]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#E5D2A3]">
                Ascension V4 · Deterministic Fund Construction Lab
              </span>
              <span className="rounded-full bg-[#FEF2F2]/15 border border-[#FCA5A5]/60 px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase text-[#FCA5A5]">
                Hypothetical Scenario · Not a Forecast
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
              Fund Return &amp; Portfolio Construction Simulator
            </h2>
            <p className="text-xs text-[#C2D3CD] max-w-3xl">
              Deterministic institutional math for fee drag, cheque distribution, dilution defense,
              fund-returner exit thresholds, 4 power-law scenarios, reserve-ratio simulations, and
              LP public-market opportunity cost (PME).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={serverVerifying || !result.validation.valid}
              onClick={() => void handleVerifyServerApi()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#DFBC49] text-[#0B251F] px-3.5 py-2 text-xs font-bold disabled:opacity-50"
            >
              {serverVerifying ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Server className="w-3.5 h-3.5" />
              )}
              Verify on /api/fund-construction
            </button>
            <button
              type="button"
              onClick={() =>
                downloadTextFile(
                  `${fundName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-scenario.json`,
                  JSON.stringify({ inputs, result }, null, 2),
                  'application/json'
                )
              }
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#13382F] hover:bg-[#19473B] border border-[#25594B] px-3 py-2 text-xs font-mono text-[#E5D2A3]"
            >
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </button>
          </div>
        </div>
      </section>

      {/* Strict Scenario vs Forecast Epistemic Banner */}
      <div className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 flex items-start gap-2.5 text-xs text-[#92400E]">
        <Info className="w-4 h-4 shrink-0 mt-0.5" />
        <div>
          <strong className="font-mono uppercase text-[10px] tracking-wider mr-2">
            [{result.epistemicClass}] {result.scenarioLabel}
          </strong>
          <span>{result.disclaimer}</span>
          {serverVerifiedAt && (
            <span className="ml-2 font-mono text-[10px] text-[#0F766E]">
              · Server-verified {serverVerifiedAt.slice(11, 19)} UTC
            </span>
          )}
        </div>
      </div>

      {serverError && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
          {serverError}
        </div>
      )}

      {(!result.validation.valid || result.validation.warnings.length > 0) && (
        <div className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-4 py-3 text-xs space-y-1">
          {result.validation.errors.map((e, i) => (
            <div key={i} className="flex items-center gap-1.5 text-[#991B1B] font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {e}
            </div>
          ))}
          {result.validation.warnings.map((w, i) => (
            <div key={i} className="flex items-center gap-1.5 text-[#92400E]">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Warning: {w}
            </div>
          ))}
        </div>
      )}

      {/* Parameters Grid */}
      <section className="dossier-sheet rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#8E6923] font-semibold border-b border-[#EFECE3] pb-2.5">
          <Calculator className="w-3.5 h-3.5" />
          Fund Economics &amp; Portfolio Construction Assumptions
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="lg:col-span-2">
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Fund Name
            </label>
            <input
              type="text"
              value={fundName}
              onChange={(e) => setFundName(e.target.value)}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-3 py-1.5"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Native Currency
            </label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as SupportedCurrency)}
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  {c} ({c === 'INR' ? '₹ Cr' : 'M'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Fund Size ({unitLabel})
            </label>
            <input
              type="number"
              min={1}
              step="any"
              value={fundSize}
              onChange={(e) => setFundSize(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Initial Deals Count
            </label>
            <input
              type="number"
              min={1}
              max={200}
              value={numberOfDeals}
              onChange={(e) => setNumberOfDeals(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Follow-On Reserve %
            </label>
            <input
              type="number"
              min={0}
              max={80}
              value={reserveRatioPct}
              onChange={(e) => setReserveRatioPct(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Target Entry Ownership %
            </label>
            <input
              type="number"
              min={0.5}
              max={60}
              step="0.5"
              value={targetOwnershipPct}
              onChange={(e) => setTargetOwnershipPct(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Expected Dilution %
            </label>
            <input
              type="number"
              min={0}
              max={85}
              value={expectedDilutionPct}
              onChange={(e) => setExpectedDilutionPct(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Pro-Rata Defense (0–1)
            </label>
            <input
              type="number"
              min={0}
              max={1}
              step="0.05"
              value={proRataDefense}
              onChange={(e) => setProRataDefense(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Fund Horizon (Yrs)
            </label>
            <input
              type="number"
              min={3}
              max={15}
              value={horizonYears}
              onChange={(e) => setHorizonYears(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>

          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Mgmt Fee % / Yr
            </label>
            <input
              type="number"
              min={0}
              max={5}
              step="0.25"
              value={managementFeePct}
              onChange={(e) => setManagementFeePct(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Step-Down Yr / %
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={1}
                max={12}
                value={feeStepDownYear}
                onChange={(e) => setFeeStepDownYear(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2 py-1.5 font-mono"
              />
              <input
                type="number"
                min={0}
                max={5}
                step="0.25"
                value={stepDownFeePct}
                onChange={(e) => setStepDownFeePct(Number(e.target.value))}
                className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2 py-1.5 font-mono"
              />
            </div>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              GP Carry %
            </label>
            <input
              type="number"
              min={0}
              max={35}
              value={carryPct}
              onChange={(e) => setCarryPct(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              LP Hurdle IRR %
            </label>
            <input
              type="number"
              min={0}
              max={20}
              value={hurdleRatePct}
              onChange={(e) => setHurdleRatePct(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              LP Benchmark PME %
            </label>
            <input
              type="number"
              min={0}
              max={30}
              value={benchmarkIrrPct}
              onChange={(e) => setBenchmarkIrrPct(Number(e.target.value))}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono"
            />
          </div>
        </div>

        {/* Optional Custom Cheque Distribution Tiers */}
        <div className="pt-3 border-t border-[#EFECE3] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
              Cheque Distribution Tiers ({chequeTiers.length === 0 ? 'Evenly Distributed' : `${chequeTiers.length} Custom Tiers`})
            </span>
            <button
              type="button"
              onClick={() =>
                setChequeTiers((prev) => [
                  ...prev,
                  {
                    tierName: prev.length === 0 ? 'Lead Checks' : `Tier ${prev.length + 1}`,
                    dealCount: Math.max(1, Math.round(numberOfDeals / 2)),
                    initialCheckSize: result.capitalDeployment.averageInitialCheck,
                    targetOwnershipPct,
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold text-[#0B251F] hover:bg-white"
            >
              <Plus className="w-3 h-3" /> Add Cheque Tier
            </button>
          </div>
          {chequeTiers.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {chequeTiers.map((tier, idx) => (
                <div
                  key={idx}
                  className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] p-2.5 flex flex-wrap items-center gap-2 text-xs"
                >
                  <input
                    type="text"
                    value={tier.tierName}
                    onChange={(e) =>
                      setChequeTiers((prev) =>
                        prev.map((t, i) => (i === idx ? { ...t, tierName: e.target.value } : t))
                      )
                    }
                    className="flex-1 min-w-[110px] rounded border border-[#DFD9CC] bg-white px-2 py-1"
                  />
                  <input
                    type="number"
                    min={1}
                    value={tier.dealCount}
                    onChange={(e) =>
                      setChequeTiers((prev) =>
                        prev.map((t, i) =>
                          i === idx ? { ...t, dealCount: Number(e.target.value) } : t
                        )
                      )
                    }
                    title="Deals"
                    className="w-16 rounded border border-[#DFD9CC] bg-white px-2 py-1 font-mono"
                  />
                  <input
                    type="number"
                    step="any"
                    value={tier.initialCheckSize}
                    onChange={(e) =>
                      setChequeTiers((prev) =>
                        prev.map((t, i) =>
                          i === idx ? { ...t, initialCheckSize: Number(e.target.value) } : t
                        )
                      )
                    }
                    title={`Initial check (${unitLabel})`}
                    className="w-20 rounded border border-[#DFD9CC] bg-white px-2 py-1 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setChequeTiers((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[#991B1B]"
                    aria-label="Remove tier"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Capital Deployment & Fund-Returner Math */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 dossier-sheet rounded-2xl p-5 space-y-4">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8E6923] font-semibold">
            Capital Deployment &amp; Fee Drag
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
            <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
              <div className="text-[10px] uppercase text-[#6B7A74]">Investable Cap</div>
              <div className="text-lg font-bold text-[#0B251F] tabular-nums mt-0.5">
                {fmtAmt(result.capitalDeployment.investableCapital)}
              </div>
              <div className="text-[10px] text-[#92400E]">
                Fee drag: {result.capitalDeployment.feeDragPctOfCommitted}%
              </div>
            </div>
            <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
              <div className="text-[10px] uppercase text-[#6B7A74]">Initial Pool</div>
              <div className="text-lg font-bold text-[#0B251F] tabular-nums mt-0.5">
                {fmtAmt(result.capitalDeployment.initialDeploymentPool)}
              </div>
              <div className="text-[10px] text-[#52655E]">
                Avg check: {fmtAmt(result.capitalDeployment.averageInitialCheck)}
              </div>
            </div>
            <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
              <div className="text-[10px] uppercase text-[#6B7A74]">Reserve Pool</div>
              <div className="text-lg font-bold text-[#0F766E] tabular-nums mt-0.5">
                {fmtAmt(result.capitalDeployment.followOnReservePool)}
              </div>
              <div className="text-[10px] text-[#52655E]">
                {result.capitalDeployment.effectiveReserveRatioOfCommittedPct}% of committed
              </div>
            </div>
            <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
              <div className="text-[10px] uppercase text-[#6B7A74]">Implied Entry Post</div>
              <div className="text-lg font-bold text-[#10211B] tabular-nums mt-0.5">
                {fmtAmt(result.capitalDeployment.impliedAverageEntryPostMoney)}
              </div>
              <div className="text-[10px] text-[#52655E]">At {targetOwnershipPct}% entry</div>
            </div>
          </div>

          <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-4 space-y-2 text-xs">
            <div className="font-mono text-[10px] uppercase text-[#8E6923] font-semibold">
              LP Opportunity Cost / Public Market Equivalent (PME @ {benchmarkIrrPct}% IRR)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
              <div>
                <span className="text-[10px] text-[#6B7A74] block">Fund Net to LP</span>
                <strong className="text-[#0B251F]">
                  {fmtAmt(result.opportunityCostAnalysis.fundNetProceedsToLp)}
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-[#6B7A74] block">PME Benchmark</span>
                <strong className="text-[#10211B]">
                  {fmtAmt(result.opportunityCostAnalysis.publicMarketEquivalentValue)} (
                  {result.opportunityCostAnalysis.publicMarketEquivalentMultiple}x)
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-[#6B7A74] block">Excess Alpha IRR</span>
                <strong
                  className={
                    result.opportunityCostAnalysis.beatsBenchmark
                      ? 'text-[#0F766E]'
                      : 'text-[#991B1B]'
                  }
                >
                  {result.opportunityCostAnalysis.excessAlphaIrrPct > 0 ? '+' : ''}
                  {result.opportunityCostAnalysis.excessAlphaIrrPct}%
                </strong>
              </div>
              <div>
                <span className="text-[10px] text-[#6B7A74] block">Status</span>
                <strong
                  className={
                    result.opportunityCostAnalysis.beatsBenchmark
                      ? 'text-[#0F766E]'
                      : 'text-[#991B1B]'
                  }
                >
                  {result.opportunityCostAnalysis.beatsBenchmark ? 'Beats PME' : 'Trails PME'}
                </strong>
              </div>
            </div>
            <p className="text-[11px] text-[#52655E]">{result.opportunityCostAnalysis.note}</p>
          </div>
        </section>

        <section className="lg:col-span-5 dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#8E6923] font-semibold">
            Fund-Returner Ownership &amp; Exit Valuation Math
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between border-b border-[#EFECE3] pb-2">
              <span className="text-[#52655E]">Target Entry Ownership</span>
              <span className="font-mono font-bold text-[#0B251F]">
                {result.fundReturnerRequirements.targetEntryOwnershipPct}%
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[#EFECE3] pb-2">
              <span className="text-[#52655E]">Diluted Exit Ownership (No Follow-On)</span>
              <span className="font-mono font-bold text-[#92400E]">
                {result.fundReturnerRequirements.dilutedExitOwnershipNoFollowOnPct}%
              </span>
            </div>
            <div className="flex items-center justify-between border-b border-[#EFECE3] pb-2">
              <span className="text-[#52655E]">Diluted Exit Ownership (With Pro-Rata)</span>
              <span className="font-mono font-bold text-[#0F766E]">
                {result.fundReturnerRequirements.dilutedExitOwnershipWithProRataPct}%
              </span>
            </div>
            <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3 space-y-1.5 font-mono">
              <div className="flex justify-between">
                <span className="text-[#6B7A74]">1× Fund Exit (No Follow-On)</span>
                <strong className="text-[#10211B]">
                  {fmtAmt(result.fundReturnerRequirements.requiredExitValFor1xFundNoFollowOn)}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7A74]">1× Fund Exit (With Pro-Rata)</span>
                <strong className="text-[#0F766E]">
                  {fmtAmt(result.fundReturnerRequirements.requiredExitValFor1xFundWithProRata)}
                </strong>
              </div>
              <div className="flex justify-between pt-1 border-t border-[#EFECE3]">
                <span className="text-[#8E6923]">3× Fund Exit (With Pro-Rata)</span>
                <strong className="text-[#0B251F]">
                  {fmtAmt(result.fundReturnerRequirements.requiredExitValFor3xFundWithProRata)}
                </strong>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 4 Power-Law Scenarios */}
      <section className="dossier-sheet rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE3] pb-3">
          <div>
            <h3 className="font-serif text-xl font-semibold text-[#0B251F]">
              4 Power-Law Return Scenarios (Hypothetical Scenarios)
            </h3>
            <p className="text-xs text-[#52655E]">
              Stress-tests fund returns across zero-outlier downside, probability-weighted base,
              single fund-returner, and dual fund-returner distributions.
            </p>
          </div>
          <span className="rounded-full bg-[#FAF8F3] border border-[#DFD9CC] px-2.5 py-0.5 font-mono text-[10px] text-[#8E6923] uppercase">
            European Whole-Fund Waterfall ({carryPct}% Carry / {hurdleRatePct}% Hurdle)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[#EFECE3] text-[10px] uppercase text-[#6B7A74]">
                <th className="py-2 pr-3 font-sans">Scenario</th>
                <th className="py-2 pr-3 text-right">Gross Proceeds</th>
                <th className="py-2 pr-3 text-right">Gross TVPI</th>
                <th className="py-2 pr-3 text-right">GP Carry</th>
                <th className="py-2 pr-3 text-right">Net to LP</th>
                <th className="py-2 pr-3 text-right">Net TVPI</th>
                <th className="py-2 pr-3 text-right">Net IRR</th>
                <th className="py-2 text-right">Top-2 Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1EDE4]">
              {result.powerLawScenarios.map((sc) => (
                <tr key={sc.scenarioId}>
                  <td className="py-2.5 pr-3 font-sans">
                    <div className="font-semibold text-[#0B251F]">{sc.label}</div>
                    <div className="text-[11px] text-[#52655E]">{sc.description}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-right">{fmtAmt(sc.grossProceeds)}</td>
                  <td className="py-2.5 pr-3 text-right">{sc.grossTvpi.toFixed(2)}x</td>
                  <td className="py-2.5 pr-3 text-right text-[#8E6923]">{fmtAmt(sc.carryAmount)}</td>
                  <td className="py-2.5 pr-3 text-right font-semibold">{fmtAmt(sc.netProceedsToLp)}</td>
                  <td
                    className={`py-2.5 pr-3 text-right font-bold ${
                      sc.netTvpi >= 2.5
                        ? 'text-[#0F766E]'
                        : sc.netTvpi >= 1
                          ? 'text-[#0B251F]'
                          : 'text-[#991B1B]'
                    }`}
                  >
                    {sc.netTvpi.toFixed(2)}x
                  </td>
                  <td className="py-2.5 pr-3 text-right">{sc.netIrrPct.toFixed(1)}%</td>
                  <td className="py-2.5 text-right">{sc.top2WinnersShareOfProceedsPct.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Reserve Simulations + Editable Exit Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="dossier-sheet rounded-2xl p-5 space-y-3">
          <h3 className="font-serif text-lg font-semibold text-[#0B251F]">
            Follow-On Reserve Ratio Simulations
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[#EFECE3] text-[10px] uppercase text-[#6B7A74]">
                  <th className="py-2 pr-2 font-sans">Strategy</th>
                  <th className="py-2 pr-2 text-right">Exit Own%</th>
                  <th className="py-2 pr-2 text-right">Net TVPI</th>
                  <th className="py-2 pr-2 text-right">Net IRR</th>
                  <th className="py-2 text-right">vs 0% Res</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1EDE4]">
                {result.reserveSimulations.map((rs) => (
                  <tr key={rs.strategyLabel}>
                    <td className="py-2 pr-2 font-sans font-medium text-[#10211B]">
                      {rs.strategyLabel}
                    </td>
                    <td className="py-2 pr-2 text-right">{rs.effectiveExitOwnershipPct}%</td>
                    <td className="py-2 pr-2 text-right font-bold text-[#0B251F]">
                      {rs.netTvpi.toFixed(2)}x
                    </td>
                    <td className="py-2 pr-2 text-right">{rs.netIrrPct.toFixed(1)}%</td>
                    <td
                      className={`py-2 text-right font-semibold ${
                        rs.tvpiLiftVsZeroReserve >= 0 ? 'text-[#0F766E]' : 'text-[#991B1B]'
                      }`}
                    >
                      {rs.tvpiLiftVsZeroReserve >= 0 ? '+' : ''}
                      {rs.tvpiLiftVsZeroReserve.toFixed(2)}x
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-serif text-lg font-semibold text-[#0B251F]">
              Editable Exit Outcome Distribution
            </h3>
            <span
              className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-bold border ${
                Math.abs(probSum - 100) <= 0.1
                  ? 'bg-[#EBF7F5] text-[#0F766E] border-[#99D5CE]'
                  : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
              }`}
            >
              Sum: {probSum.toFixed(1)}% {Math.abs(probSum - 100) <= 0.1 ? '✓' : '(Must equal 100%)'}
            </span>
          </div>
          <div className="space-y-2">
            {exitScenarios.map((b, idx) => (
              <div
                key={idx}
                className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] p-2.5 grid grid-cols-12 gap-2 items-center text-xs"
              >
                <input
                  type="text"
                  value={b.label}
                  onChange={(e) =>
                    setExitScenarios((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, label: e.target.value } : x))
                    )
                  }
                  className="col-span-5 rounded border border-[#DFD9CC] bg-white px-2 py-1"
                />
                <input
                  type="number"
                  step="any"
                  value={b.probabilityPct}
                  onChange={(e) =>
                    setExitScenarios((prev) =>
                      prev.map((x, i) =>
                        i === idx ? { ...x, probabilityPct: Number(e.target.value) } : x
                      )
                    )
                  }
                  title="Probability %"
                  className="col-span-2 rounded border border-[#DFD9CC] bg-white px-2 py-1 font-mono"
                />
                <input
                  type="number"
                  step="any"
                  value={b.grossMultipleOnInvested}
                  onChange={(e) =>
                    setExitScenarios((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? { ...x, grossMultipleOnInvested: Number(e.target.value) }
                          : x
                      )
                    )
                  }
                  title="Gross Multiple (x)"
                  className="col-span-2 rounded border border-[#DFD9CC] bg-white px-2 py-1 font-mono"
                />
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={b.exitYear}
                  onChange={(e) =>
                    setExitScenarios((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, exitYear: Number(e.target.value) } : x))
                    )
                  }
                  title="Exit Year"
                  className="col-span-2 rounded border border-[#DFD9CC] bg-white px-2 py-1 font-mono"
                />
                <button
                  type="button"
                  onClick={() =>
                    setExitScenarios((prev) =>
                      prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev
                    )
                  }
                  className="col-span-1 text-[#991B1B] flex justify-center"
                  aria-label="Remove exit bucket"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() =>
                setExitScenarios((prev) => [
                  ...prev,
                  {
                    label: 'Custom Bucket',
                    probabilityPct: 0,
                    grossMultipleOnInvested: 5,
                    exitYear: 7,
                    receivesFollowOn: true,
                  },
                ])
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0B251F]"
            >
              <Plus className="w-3 h-3" /> Add Bucket
            </button>
            <span className="inline-flex items-center gap-1 font-mono text-[10px] text-[#0F766E]">
              <CheckCircle2 className="w-3.5 h-3.5" /> Base Net TVPI: {result.baseScenarioMetrics.netTvpi.toFixed(2)}x
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
