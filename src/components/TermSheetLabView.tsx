'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Download,
  FolderOpen,
  Info,
  Plus,
  RefreshCw,
  Save,
  Scale,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import {
  defaultTermSheetUnitLabel,
  evaluateTermSheet,
  type AntiDilutionType,
  type LiquidationPreferenceType,
  type LiquidationSeniority,
  type OptionPoolTiming,
  type SafeOrNoteInput,
  type TermSheetCurrency,
  type TermSheetEvaluationResult,
  type TermSheetInputs,
  type TermSheetInstrumentType,
  type TermSheetJurisdiction,
} from '@/lib/vc/termSheetEngine';
import { openOrgAuthDrawer } from './platform/AscensionPlatformDock';

const GUEST_TERM_SHEETS_STORAGE_KEY = 'meridian_vc_guest_term_sheets_v1';

function loadGuestTermSheets(): SavedTermSheetScenario[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_TERM_SHEETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedTermSheetScenario[]) : [];
  } catch {
    return [];
  }
}

function saveGuestTermSheets(list: SavedTermSheetScenario[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_TERM_SHEETS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Non-blocking
  }
}

interface SavedTermSheetScenario {
  id: string;
  orgId: string;
  scenarioName: string;
  companyName: string;
  dealRoomId?: string | null;
  inputs: TermSheetInputs;
  result: TermSheetEvaluationResult;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface TermSheetLabViewProps {
  defaultCurrency?: TermSheetCurrency;
  onNotify: (message: string, tone?: 'success' | 'info' | 'warn') => void;
}

const CURRENCY_PREFIX: Record<TermSheetCurrency, string> = {
  USD: '$',
  INR: '₹',
  EUR: '€',
  GBP: '£',
};

function fmtVal(val: number, currency: TermSheetCurrency, unitLabel?: string, decimals = 2): string {
  const unit = unitLabel || defaultTermSheetUnitLabel(currency);
  const sym = CURRENCY_PREFIX[currency] ?? `${currency} `;
  if (!Number.isFinite(val)) return `${sym}0${unit === 'Cr' ? ' Cr' : unit}`;
  if (currency === 'INR') {
    if (Math.abs(val) >= 1000) {
      return `${sym}${val.toLocaleString('en-IN', { maximumFractionDigits: 1 })} ${unit}`;
    }
    return `${sym}${val.toFixed(decimals)} ${unit}`;
  }
  return `${sym}${val.toFixed(decimals)}${unit}`;
}

function fmtSharePrice(price: number, currency: TermSheetCurrency): string {
  const sym = CURRENCY_PREFIX[currency] ?? `${currency} `;
  if (!Number.isFinite(price)) return `${sym}0.00`;
  if (price >= 100) return `${sym}${price.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  return `${sym}${price.toFixed(4)}`;
}

function buildPreset(kind: 'delaware_seed' | 'india_ccps' | 'hostile_stress'): TermSheetInputs {
  if (kind === 'india_ccps') {
    return {
      scenarioName: 'Series A India CCPS + iSAFE',
      companyName: 'Kaveri Foods Pvt Ltd',
      jurisdiction: 'india_pvt_ltd',
      instrumentType: 'ccps',
      currency: 'INR',
      preMoneyValuation: 80,
      newMoneyInvestment: 20,
      leadVcCheck: 15,
      targetUnallocatedEsopPct: 10,
      optionPoolTiming: 'pre_money',
      safes: [
        {
          id: 'safe_india_1',
          label: 'Pre-Seed iSAFE',
          principal: 5,
          valuationCap: 50,
          discountPct: 20,
          postMoney: true,
        },
      ],
      liquidationPreference: '1x_non_participating',
      liquidationSeniority: 'pari_passu',
      antiDilution: 'broad_based_weighted_average',
      cumulativeDividendPct: 0,
      exitHorizonYears: 6,
      targetExitValuation: 600,
      downRoundScenario: {
        downRoundPreMoneyValuation: 50,
        newMoneyRaise: 20,
      },
    };
  }

  if (kind === 'hostile_stress') {
    return {
      scenarioName: 'Stress Test: 2x Senior + Full Ratchet',
      companyName: 'Off-Market Structure Audit',
      jurisdiction: 'delaware_c_corp',
      instrumentType: 'preferred_equity',
      currency: 'USD',
      preMoneyValuation: 16,
      newMoneyInvestment: 4,
      leadVcCheck: 4,
      targetUnallocatedEsopPct: 18,
      optionPoolTiming: 'pre_money',
      safes: [
        {
          id: 'safe_stress_1',
          label: 'Prior Seed SAFE',
          principal: 1.5,
          valuationCap: 12,
          discountPct: 20,
          postMoney: true,
        },
      ],
      liquidationPreference: '2x_senior_non_participating',
      liquidationSeniority: 'senior_stacked',
      antiDilution: 'full_ratchet',
      cumulativeDividendPct: 8,
      exitHorizonYears: 5,
      targetExitValuation: 60,
      downRoundScenario: {
        downRoundPreMoneyValuation: 10,
        newMoneyRaise: 5,
      },
      boardControlInvestorMajority: true,
    };
  }

  return {
    scenarioName: 'Delaware Series Seed + Post-Money SAFE',
    companyName: 'Helios Infra Inc.',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'preferred_equity',
    currency: 'USD',
    preMoneyValuation: 16,
    newMoneyInvestment: 4,
    leadVcCheck: 3,
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'pre_money',
    safes: [
      {
        id: 'safe_us_1',
        label: 'YC Post-Money SAFE',
        principal: 1.5,
        valuationCap: 10,
        discountPct: 20,
        postMoney: true,
      },
    ],
    liquidationPreference: '1x_non_participating',
    liquidationSeniority: 'pari_passu',
    antiDilution: 'broad_based_weighted_average',
    cumulativeDividendPct: 0,
    exitHorizonYears: 5,
    targetExitValuation: 120,
    downRoundScenario: {
      downRoundPreMoneyValuation: 10,
      newMoneyRaise: 5,
    },
  };
}

export function TermSheetLabView({ defaultCurrency = 'USD', onNotify }: TermSheetLabViewProps) {
  const [inputs, setInputs] = useState<TermSheetInputs>(() =>
    buildPreset(defaultCurrency === 'INR' ? 'india_ccps' : 'delaware_seed')
  );
  const [selectedCurveIdx, setSelectedCurveIdx] = useState<number>(4); // 5x default highlight
  const [savedScenarios, setSavedScenarios] = useState<SavedTermSheetScenario[]>([]);
  const [authState, setAuthState] = useState<{ authenticated: boolean; orgId: string }>({
    authenticated: false,
    orgId: '',
  });
  const [loadingScenarios, setLoadingScenarios] = useState(false);
  const [savingScenario, setSavingScenario] = useState(false);

  // Live 100% deterministic evaluation
  const result = useMemo(() => evaluateTermSheet(inputs), [inputs]);
  const currency = result.currency;
  const unit = result.unitLabel;

  const loadSavedScenarios = useCallback(async () => {
    setLoadingScenarios(true);
    try {
      const res = await fetch('/api/term-sheet');
      if (res.ok) {
        const data = (await res.json()) as {
          orgId: string;
          authenticated: boolean;
          scenarios: SavedTermSheetScenario[];
        };
        const isAuth = Boolean(data.authenticated);
        setAuthState({ authenticated: isAuth, orgId: data.orgId || '' });
        setSavedScenarios(isAuth ? data.scenarios || [] : loadGuestTermSheets());
      }
    } catch {
      // Non-blocking
    } finally {
      setLoadingScenarios(false);
    }
  }, []);

  useEffect(() => {
    void loadSavedScenarios();
    const onAuthChanged = () => {
      void loadSavedScenarios();
    };
    window.addEventListener('ascension:auth-changed', onAuthChanged);
    return () => window.removeEventListener('ascension:auth-changed', onAuthChanged);
  }, [loadSavedScenarios]);

  const updateField = <K extends keyof TermSheetInputs>(key: K, value: TermSheetInputs[K]) => {
    setInputs((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'newMoneyInvestment') {
        const num = Number(value) || 0;
        if ((next.leadVcCheck ?? num) > num) {
          next.leadVcCheck = num;
        }
      }
      return next;
    });
  };

  const handleJurisdictionChange = (nextJur: TermSheetJurisdiction) => {
    setInputs((prev) => ({
      ...prev,
      jurisdiction: nextJur,
      instrumentType: nextJur === 'india_pvt_ltd' ? 'ccps' : 'preferred_equity',
      currency: nextJur === 'india_pvt_ltd' ? 'INR' : prev.currency === 'INR' ? 'USD' : prev.currency,
    }));
  };

  const handleAddSafe = () => {
    const newSafe: SafeOrNoteInput = {
      id: `safe_${Date.now()}`,
      label: `Convertible Tranche ${(inputs.safes?.length ?? 0) + 1}`,
      principal: inputs.currency === 'INR' ? 3 : 1,
      valuationCap: Math.max(1, Math.round(inputs.preMoneyValuation * 0.7)),
      discountPct: 20,
      postMoney: true,
      interestRatePct: 0,
      accrualMonths: 0,
    };
    setInputs((prev) => ({
      ...prev,
      safes: [...(prev.safes ?? []), newSafe],
    }));
  };

  const handleUpdateSafe = (index: number, patch: Partial<SafeOrNoteInput>) => {
    setInputs((prev) => ({
      ...prev,
      safes: (prev.safes ?? []).map((s, idx) => (idx === index ? { ...s, ...patch } : s)),
    }));
  };

  const handleRemoveSafe = (index: number) => {
    setInputs((prev) => ({
      ...prev,
      safes: (prev.safes ?? []).filter((_, idx) => idx !== index),
    }));
  };

  const handleSaveScenario = async () => {
    setSavingScenario(true);
    try {
      if (!authState.authenticated) {
        const now = new Date().toISOString();
        const localScenario: SavedTermSheetScenario = {
          id: `ts_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          orgId: authState.orgId || 'org_guest_meridian-vc',
          scenarioName: inputs.scenarioName?.trim() || result.scenarioName,
          companyName: result.companyName,
          dealRoomId: null,
          inputs: structuredClone(inputs),
          result,
          createdBy: 'guest-sandbox',
          createdAt: now,
          updatedAt: now,
        };
        const next = [localScenario, ...savedScenarios];
        saveGuestTermSheets(next);
        setSavedScenarios(next);
        onNotify(
          `Saved "${localScenario.scenarioName}" to browser sandbox. Sign in to sync across your org in Neon.`,
          'success'
        );
        return;
      }

      const res = await fetch('/api/term-sheet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputs,
          scenarioName: inputs.scenarioName || result.scenarioName,
          save: true,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        scenario?: SavedTermSheetScenario;
      };
      if (!res.ok) {
        onNotify(data.error || `Failed to save scenario (HTTP ${res.status}).`, 'warn');
        return;
      }
      onNotify(`Saved term sheet scenario "${data.scenario?.scenarioName || result.scenarioName}".`, 'success');
      void loadSavedScenarios();
    } catch {
      onNotify('Network error while saving scenario.', 'warn');
    } finally {
      setSavingScenario(false);
    }
  };

  const handleDeleteScenario = async (id: string, name: string) => {
    if (!authState.authenticated) {
      const next = savedScenarios.filter((s) => s.id !== id);
      saveGuestTermSheets(next);
      setSavedScenarios(next);
      onNotify(`Deleted sandbox scenario "${name}".`, 'info');
      return;
    }

    try {
      const res = await fetch(`/api/term-sheet?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(data.error || 'Could not delete scenario.', 'warn');
        return;
      }
      setSavedScenarios((prev) => prev.filter((s) => s.id !== id));
      onNotify(`Deleted saved scenario "${name}".`, 'info');
    } catch {
      onNotify('Network error deleting scenario.', 'warn');
    }
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ inputs, result }, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(inputs.companyName || 'term-sheet').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-waterfall.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exported deterministic cap table & exit waterfall JSON.', 'success');
  };

  const leadVcRow = result.capTable.find((r) => r.bucket === 'lead_vc');
  const activeCurvePoint = result.exitCurve[selectedCurveIdx] ?? result.exitCurve[0];
  const maxExitCurveVal = Math.max(
    1,
    ...result.exitCurve.map((p) => p.exitValuation)
  );

  const verdictLabel: Record<TermSheetEvaluationResult['marketAudit']['overallVerdict'], { text: string; cls: string }> = {
    market_standard: {
      text: 'Market Standard',
      cls: 'bg-[#15803D]/10 text-[#15803D] border-[#15803D]/25',
    },
    negotiate_key_terms: {
      text: 'Negotiate Key Terms',
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30',
    },
    founder_hostile_non_standard: {
      text: 'Founder-Hostile / Off-Market',
      cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#B91C1C]/30',
    },
    investor_risk_gaps: {
      text: 'Investor Risk Gaps',
      cls: 'bg-[#FFFBEB] text-[#B45309] border-[#B45309]/30',
    },
  };

  const inputCls =
    'w-full rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111715] placeholder:text-[#7A857F] focus:border-[#0B3B2E] focus:outline-none tabular-nums';

  const labelCls = 'block font-mono text-[10px] uppercase tracking-[0.11em] text-[#4E5A54] mb-1';

  return (
    <div className="space-y-6">
      {/* Header & Quick Presets */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#9A7B3E]">
            Deterministic Structuring Engine · Hypothetical Scenario
          </span>
          <h1 className="font-serif text-3xl sm:text-[34px] font-normal text-[#111715] mt-0.5">
            Term Sheet &amp; Waterfall Lab
          </h1>
          <p className="text-sm text-[#4E5A54] mt-1 max-w-2xl">
            Model Delaware SAFEs and India CCPS conversions, quantify the pre-money option pool
            shuffle, inspect 8-point liquidation waterfalls, and stress-test down-round ratchets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setInputs(buildPreset('delaware_seed'))}
            className="rounded-lg border border-[#E2E4DD] bg-[#FFFFFF] hover:border-[#0B3B2E] px-3 py-1.5 text-xs font-medium text-[#111715] transition-colors"
          >
            Delaware Seed ($M)
          </button>
          <button
            type="button"
            onClick={() => setInputs(buildPreset('india_ccps'))}
            className="rounded-lg border border-[#E2E4DD] bg-[#FFFFFF] hover:border-[#0B3B2E] px-3 py-1.5 text-xs font-medium text-[#111715] transition-colors"
          >
            India CCPS (₹ Cr)
          </button>
          <button
            type="button"
            onClick={() => setInputs(buildPreset('hostile_stress'))}
            className="rounded-lg border border-[#B91C1C]/30 bg-[#FEF2F2]/70 hover:border-[#B91C1C] px-3 py-1.5 text-xs font-medium text-[#B91C1C] transition-colors"
          >
            Hostile Stress Test
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] hover:border-[#0B3B2E] px-3 py-1.5 text-xs font-medium text-[#111715] transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-[#0B3B2E]" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSaveScenario()}
            disabled={savingScenario || !result.validation.valid}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] disabled:opacity-50 text-[#F7F7F3] px-3.5 py-1.5 text-xs font-medium transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingScenario ? 'Saving...' : 'Save Scenario'}</span>
          </button>
        </div>
      </div>

      {/* Validation Errors / Warnings */}
      {(!result.validation.valid || result.validation.warnings.length > 0) && (
        <div className="space-y-2">
          {result.validation.errors.map((err, i) => (
            <div
              key={i}
              className="rounded-xl border border-[#B91C1C]/35 bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#B91C1C] flex items-center gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{err}</span>
            </div>
          ))}
          {result.validation.warnings.map((w, i) => (
            <div
              key={i}
              className="rounded-xl border border-[#B45309]/30 bg-[#FFFBEB] px-4 py-2.5 text-xs text-[#B45309] flex items-center gap-2"
            >
              <Info className="w-4 h-4 shrink-0" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Main 2-Column Institutional Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* =============================================================== */}
        {/* LEFT COLUMN (xl:5): DEAL TERMS, SAFES, SHUFFLE, PREFS, SAVED    */}
        {/* =============================================================== */}
        <div className="xl:col-span-5 space-y-5">
          {/* Card 1: Company, Jurisdiction & Currency */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#F0F1EC] pb-3">
              <h2 className="text-sm font-semibold text-[#111715]">1. Deal Identity &amp; Jurisdiction</h2>
              <span className="font-mono text-[10px] uppercase text-[#7A857F]">Zero silent FX</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Company Name</label>
                <input
                  type="text"
                  value={inputs.companyName}
                  onChange={(e) => updateField('companyName', e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Scenario Label</label>
                <input
                  type="text"
                  value={inputs.scenarioName ?? ''}
                  onChange={(e) => updateField('scenarioName', e.target.value)}
                  placeholder="e.g. Series A Clean Term Sheet"
                  className={inputCls}
                />
              </div>
            </div>

            <div>
              <label className={labelCls}>Jurisdiction</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleJurisdictionChange('delaware_c_corp')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    inputs.jurisdiction === 'delaware_c_corp'
                      ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                      : 'bg-[#FFFFFF] border-[#D7DBD2] text-[#111715] hover:border-[#0B3B2E]'
                  }`}
                >
                  Delaware C-Corp
                </button>
                <button
                  type="button"
                  onClick={() => handleJurisdictionChange('india_pvt_ltd')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                    inputs.jurisdiction === 'india_pvt_ltd'
                      ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                      : 'bg-[#FFFFFF] border-[#D7DBD2] text-[#111715] hover:border-[#0B3B2E]'
                  }`}
                >
                  India Pvt Ltd (CCPS)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Instrument</label>
                <select
                  value={inputs.instrumentType}
                  onChange={(e) => updateField('instrumentType', e.target.value as TermSheetInstrumentType)}
                  className={inputCls}
                >
                  <option value="preferred_equity">Preferred Equity</option>
                  <option value="ccps">India CCPS</option>
                  <option value="post_money_safe">Post-Money SAFE</option>
                  <option value="pre_money_safe">Pre-Money SAFE</option>
                  <option value="convertible_note">Convertible Note</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Native Currency</label>
                <select
                  value={inputs.currency}
                  onChange={(e) => updateField('currency', e.target.value as TermSheetCurrency)}
                  className={inputCls}
                >
                  <option value="USD">USD ($M)</option>
                  <option value="INR">INR (₹ Cr)</option>
                  <option value="EUR">EUR (€M)</option>
                  <option value="GBP">GBP (£M)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Card 2: Round Sizing & Option Pool Shuffle */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#F0F1EC] pb-3">
              <h2 className="text-sm font-semibold text-[#111715]">2. Round Sizing &amp; Option Pool Shuffle</h2>
              <span className="font-mono text-[11px] text-[#0B3B2E] font-medium">
                Units: {CURRENCY_PREFIX[currency]}{unit}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Pre-Money ({unit})</label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={inputs.preMoneyValuation}
                  onChange={(e) => updateField('preMoneyValuation', Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Total Round ({unit})</label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={inputs.newMoneyInvestment}
                  onChange={(e) => updateField('newMoneyInvestment', Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Lead VC Check ({unit})</label>
                <input
                  type="number"
                  min="0"
                  max={inputs.newMoneyInvestment}
                  step="any"
                  value={inputs.leadVcCheck ?? inputs.newMoneyInvestment}
                  onChange={(e) => updateField('leadVcCheck', Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Target Exit Valuation ({unit})</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={inputs.targetExitValuation}
                  onChange={(e) => updateField('targetExitValuation', Number(e.target.value))}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Exit Horizon (Years)</label>
                <input
                  type="number"
                  min="1"
                  max="15"
                  step="0.5"
                  value={inputs.exitHorizonYears ?? 5}
                  onChange={(e) => updateField('exitHorizonYears', Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>

            {/* ESOP Slider + Pre vs Post Shuffle Toggle */}
            <div className="rounded-xl bg-[#F7F7F3] border border-[#E2E4DD] p-3.5 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#111715]">Target Unallocated ESOP Pool</span>
                <span className="font-mono font-semibold text-[#9A7B3E] tabular-nums">
                  {inputs.targetUnallocatedEsopPct}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={30}
                step={0.5}
                value={inputs.targetUnallocatedEsopPct}
                onChange={(e) => updateField('targetUnallocatedEsopPct', Number(e.target.value))}
                className="emerald-slider"
                style={
                  {
                    '--slider-pct': `${(inputs.targetUnallocatedEsopPct / 30) * 100}%`,
                  } as React.CSSProperties
                }
              />

              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {(
                  [
                    { id: 'pre_money', label: 'Pre-Money Pool Shuffle' },
                    { id: 'post_money', label: 'Post-Money Pool (Shared)' },
                  ] as Array<{ id: OptionPoolTiming; label: string }>
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateField('optionPoolTiming', opt.id)}
                    className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                      inputs.optionPoolTiming === opt.id
                        ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                        : 'bg-[#FFFFFF] border-[#D7DBD2] text-[#4E5A54] hover:text-[#111715]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Card 3: Dynamic SAFE & Convertible Note Stack */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-3.5">
            <div className="flex items-center justify-between border-b border-[#F0F1EC] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#111715]">
                  3. Prior SAFEs, iSAFEs &amp; Convertible Notes
                </h2>
                <p className="text-[11px] text-[#7A857F]">
                  {inputs.safes?.length ?? 0} instrument(s) converting in this priced round
                </p>
              </div>
              <button
                type="button"
                onClick={handleAddSafe}
                className="inline-flex items-center gap-1 rounded-lg border border-[#0B3B2E]/30 bg-[#ECF3F0] hover:bg-[#0B3B2E] hover:text-[#F7F7F3] text-[#0B3B2E] px-2.5 py-1.5 text-xs font-medium transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add SAFE / Note</span>
              </button>
            </div>

            {(!inputs.safes || inputs.safes.length === 0) ? (
              <div className="rounded-lg border border-dashed border-[#CFD3C8] bg-[#F7F7F3]/70 p-4 text-center text-xs text-[#7A857F]">
                No converting SAFEs or notes modeled. Click &ldquo;Add SAFE / Note&rdquo; to model
                post-money or pre-money cap dilution.
              </div>
            ) : (
              <div className="space-y-3">
                {inputs.safes.map((safe, idx) => (
                  <div
                    key={safe.id || idx}
                    className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3]/80 p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={safe.label}
                        onChange={(e) => handleUpdateSafe(idx, { label: e.target.value })}
                        className="flex-1 rounded-md border border-[#D7DBD2] bg-[#FFFFFF] px-2.5 py-1 text-xs font-medium text-[#111715]"
                      />
                      <button
                        type="button"
                        onClick={() => handleUpdateSafe(idx, { postMoney: !safe.postMoney })}
                        className={`rounded-md border px-2 py-1 font-mono text-[10px] font-medium ${
                          safe.postMoney
                            ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                            : 'bg-[#FFFFFF] border-[#D7DBD2] text-[#4E5A54]'
                        }`}
                      >
                        {safe.postMoney ? 'Post-Money' : 'Pre-Money'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSafe(idx)}
                        className="p-1 rounded-md text-[#7A857F] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                        aria-label="Remove SAFE"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className={labelCls}>Principal ({unit})</label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={safe.principal}
                          onChange={(e) => handleUpdateSafe(idx, { principal: Number(e.target.value) })}
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Val. Cap ({unit})</label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="Uncapped"
                          value={safe.valuationCap ?? ''}
                          onChange={(e) =>
                            handleUpdateSafe(idx, {
                              valuationCap: e.target.value === '' ? null : Number(e.target.value),
                            })
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Discount (%)</label>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          step="1"
                          value={safe.discountPct}
                          onChange={(e) => handleUpdateSafe(idx, { discountPct: Number(e.target.value) })}
                          className={inputCls}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className={labelCls}>Interest Rate % (Notes)</label>
                        <input
                          type="number"
                          min="0"
                          max="25"
                          step="0.5"
                          value={safe.interestRatePct ?? 0}
                          onChange={(e) =>
                            handleUpdateSafe(idx, { interestRatePct: Number(e.target.value) })
                          }
                          className={inputCls}
                        />
                      </div>
                      <div>
                        <label className={labelCls}>Accrual Months</label>
                        <input
                          type="number"
                          min="0"
                          max="60"
                          step="1"
                          value={safe.accrualMonths ?? 0}
                          onChange={(e) =>
                            handleUpdateSafe(idx, { accrualMonths: Number(e.target.value) })
                          }
                          className={inputCls}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card 4: Liquidation Preference, Anti-Dilution & Down-Round Inputs */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-4">
            <div className="border-b border-[#F0F1EC] pb-3">
              <h2 className="text-sm font-semibold text-[#111715]">
                4. Preference Stack, Anti-Dilution &amp; Down-Round Stress
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Liquidation Preference</label>
                <select
                  value={inputs.liquidationPreference}
                  onChange={(e) =>
                    updateField('liquidationPreference', e.target.value as LiquidationPreferenceType)
                  }
                  className={inputCls}
                >
                  <option value="1x_non_participating">1x Non-Participating (Standard)</option>
                  <option value="1x_participating">1x Participating (Uncapped)</option>
                  <option value="1x_participating_capped">1x Participating (Capped)</option>
                  <option value="2x_senior_non_participating">2x Senior Non-Participating</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Liquidation Seniority</label>
                <select
                  value={inputs.liquidationSeniority ?? 'pari_passu'}
                  onChange={(e) =>
                    updateField('liquidationSeniority', e.target.value as LiquidationSeniority)
                  }
                  disabled={inputs.liquidationPreference === '2x_senior_non_participating'}
                  className={inputCls}
                >
                  <option value="pari_passu">Pari Passu</option>
                  <option value="senior_stacked">Senior Stacked</option>
                </select>
              </div>
            </div>

            {inputs.liquidationPreference === '1x_participating_capped' && (
              <div>
                <label className={labelCls}>Participation Cap Multiple (x)</label>
                <input
                  type="number"
                  min="1"
                  max="10"
                  step="0.5"
                  value={inputs.participationCapMultiple ?? 3}
                  onChange={(e) => updateField('participationCapMultiple', Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelCls}>Anti-Dilution Protection</label>
                <select
                  value={inputs.antiDilution}
                  onChange={(e) => updateField('antiDilution', e.target.value as AntiDilutionType)}
                  className={inputCls}
                >
                  <option value="broad_based_weighted_average">Broad-Based Weighted Avg</option>
                  <option value="narrow_based_weighted_average">Narrow-Based Weighted Avg</option>
                  <option value="full_ratchet">Full Ratchet</option>
                  <option value="none">None</option>
                </select>
              </div>
              <div>
                <label className={labelCls}>Cumulative Dividend (% / yr)</label>
                <input
                  type="number"
                  min="0"
                  max="20"
                  step="1"
                  value={inputs.cumulativeDividendPct ?? 0}
                  onChange={(e) => updateField('cumulativeDividendPct', Number(e.target.value))}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#F0F1EC]">
              <div>
                <label className={labelCls}>Down-Round Pre-Money ({unit})</label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={
                    inputs.downRoundScenario?.downRoundPreMoneyValuation ??
                    Number((result.roundSummary.postMoneyValuation * 0.5).toFixed(2))
                  }
                  onChange={(e) =>
                    setInputs((prev) => ({
                      ...prev,
                      downRoundScenario: {
                        downRoundPreMoneyValuation: Number(e.target.value),
                        newMoneyRaise:
                          prev.downRoundScenario?.newMoneyRaise ?? prev.newMoneyInvestment,
                      },
                    }))
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Down-Round Raise ({unit})</label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={inputs.downRoundScenario?.newMoneyRaise ?? inputs.newMoneyInvestment}
                  onChange={(e) =>
                    setInputs((prev) => ({
                      ...prev,
                      downRoundScenario: {
                        downRoundPreMoneyValuation:
                          prev.downRoundScenario?.downRoundPreMoneyValuation ??
                          Number((result.roundSummary.postMoneyValuation * 0.5).toFixed(2)),
                        newMoneyRaise: Number(e.target.value),
                      },
                    }))
                  }
                  className={inputCls}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#4E5A54] pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(inputs.boardControlInvestorMajority)}
                onChange={(e) => updateField('boardControlInvestorMajority', e.target.checked)}
                className="rounded border-[#CFD3C8] accent-[#0B3B2E]"
              />
              <span>Flag investor-majority board control in governance audit</span>
            </label>
          </div>

          {/* Card 5: Persisted Scenarios (/api/term-sheet) */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-[#F0F1EC] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#111715]">
                  Saved Scenarios ({savedScenarios.length})
                </h2>
                <p className="text-[11px] text-[#7A857F]">
                  {authState.authenticated ? (
                    'Synced with your isolated org in Neon PostgreSQL'
                  ) : (
                    <>
                      Browser sandbox active ·{' '}
                      <button
                        type="button"
                        onClick={() => openOrgAuthDrawer('register')}
                        className="underline text-[#0B3B2E] hover:text-[#082B21] font-medium"
                      >
                        Sign in to sync to Neon
                      </button>
                    </>
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadSavedScenarios()}
                className="p-1.5 rounded-lg border border-[#E2E4DD] text-[#4E5A54] hover:text-[#111715]"
                aria-label="Refresh saved scenarios"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingScenarios ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {savedScenarios.length === 0 ? (
              <div className="rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] p-3.5 text-xs text-[#7A857F]">
                No saved scenarios in this workspace yet. Adjust terms above and click{' '}
                <strong className="text-[#111715]">Save Scenario</strong> to store a versioned
                snapshot.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {savedScenarios.map((sc) => (
                  <div
                    key={sc.id}
                    className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3]/70 px-3 py-2.5 flex items-center justify-between gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setInputs(sc.inputs);
                        onNotify(`Loaded scenario "${sc.scenarioName}".`, 'info');
                      }}
                      className="text-left min-w-0 flex-1 group"
                    >
                      <div className="text-xs font-semibold text-[#111715] group-hover:text-[#0B3B2E] truncate flex items-center gap-1.5">
                        <FolderOpen className="w-3.5 h-3.5 text-[#0B3B2E] shrink-0" />
                        <span className="truncate">{sc.scenarioName}</span>
                      </div>
                      <div className="font-mono text-[10px] text-[#7A857F] mt-0.5">
                        {sc.companyName} · {sc.inputs.currency} · Post{' '}
                        {fmtVal(sc.result.roundSummary.postMoneyValuation, sc.result.currency, sc.result.unitLabel, 1)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteScenario(sc.id, sc.scenarioName)}
                      className="p-1.5 rounded-md text-[#7A857F] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                      aria-label={`Delete ${sc.scenarioName}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* =============================================================== */}
        {/* RIGHT COLUMN (xl:7): CAP TABLE, WATERFALL, ANTI-DILUTION, AUDIT */}
        {/* =============================================================== */}
        <div className="xl:col-span-7 space-y-5">
          {/* Top 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                Post-Money
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#111715] tabular-nums">
                {fmtVal(result.roundSummary.postMoneyValuation, currency, unit, 1)}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#4E5A54] tabular-nums">
                {fmtSharePrice(result.roundSummary.pricedRoundSharePrice, currency)} / sh
              </div>
            </div>

            <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                Lead VC Ownership
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#0B3B2E] tabular-nums">
                {(leadVcRow?.postMoneyOwnershipPct ?? 0).toFixed(2)}%
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#4E5A54] tabular-nums">
                Check {fmtVal(result.roundSummary.leadVcCheck, currency, unit, 1)}
              </div>
            </div>

            <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                Target Exit MOIC
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#111715] tabular-nums">
                {result.targetExitWaterfall.leadVc.moic !== null
                  ? `${result.targetExitWaterfall.leadVc.moic.toFixed(2)}x`
                  : '—'}
              </div>
              <div className="mt-1 font-mono text-[11px] text-[#15803D] tabular-nums">
                IRR{' '}
                {result.targetExitWaterfall.leadVc.annualizedIrrPct !== null
                  ? `${result.targetExitWaterfall.leadVc.annualizedIrrPct.toFixed(1)}%`
                  : '—'}
              </div>
            </div>

            <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                Market Audit
              </div>
              <div className="mt-1 font-mono text-xl font-semibold text-[#111715] tabular-nums">
                {result.marketAudit.marketStandardnessScore}
                <span className="text-xs font-normal text-[#7A857F]">/100</span>
              </div>
              <span
                className={`mt-1 inline-block rounded-full border px-2 py-0.5 font-mono text-[9px] font-medium ${
                  verdictLabel[result.marketAudit.overallVerdict].cls
                }`}
              >
                {verdictLabel[result.marketAudit.overallVerdict].text}
              </span>
            </div>
          </div>

          {/* Cap Table & Option Pool Shuffle Panel */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111715]">
                Post-Round Ownership &amp; Dilution Cap Table
              </h2>
              <span className="font-mono text-[11px] text-[#4E5A54] tabular-nums">
                Total Shares: {result.roundSummary.totalPostMoneyShares.toLocaleString('en-US')} ·
                Sum {result.roundSummary.ownershipSumPct.toFixed(2)}%
              </span>
            </div>

            {/* 4-segment proportional bar */}
            <div className="h-5 w-full rounded-md overflow-hidden flex bg-[#E2E4DD]">
              {result.capTable.map((row) => {
                const bg =
                  row.bucket === 'lead_vc'
                    ? 'bg-[#0B3B2E]'
                    : row.bucket === 'converted_safes_and_co_investors'
                      ? 'bg-[#2C6453]'
                      : row.bucket === 'founders'
                        ? 'bg-[#3E4C46]'
                        : 'bg-[#9A7B3E]';
                return (
                  <div
                    key={row.bucket}
                    className={`${bg} h-full transition-[width] duration-300`}
                    style={{ width: `${row.postMoneyOwnershipPct}%` }}
                    title={`${row.label}: ${row.postMoneyOwnershipPct.toFixed(2)}%`}
                  />
                );
              })}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F0F1EC] text-[#4E5A54] font-mono text-[10px] uppercase tracking-wider">
                    <th className="text-left py-2 px-3 rounded-l-md">Stakeholder</th>
                    <th className="text-right py-2 px-3">Shares</th>
                    <th className="text-right py-2 px-3">Capital ({currency})</th>
                    <th className="text-right py-2 px-3 rounded-r-md">Post-Money %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F1EC] font-mono tabular-nums">
                  {result.capTable.map((row) => (
                    <tr key={row.bucket} className="hover:bg-[#F7F7F3]/60">
                      <td className="py-2.5 px-3 font-sans font-medium text-[#111715] flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-[2px] shrink-0 ${
                            row.bucket === 'lead_vc'
                              ? 'bg-[#0B3B2E]'
                              : row.bucket === 'converted_safes_and_co_investors'
                                ? 'bg-[#2C6453]'
                                : row.bucket === 'founders'
                                  ? 'bg-[#3E4C46]'
                                  : 'bg-[#9A7B3E]'
                          }`}
                        />
                        {row.label}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#4E5A54]">
                        {row.shares.toLocaleString('en-US')}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#4E5A54]">
                        {row.investedCapital > 0 ? fmtVal(row.investedCapital, currency, unit, 2) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-[#111715]">
                        {row.postMoneyOwnershipPct.toFixed(2)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Option Pool Shuffle Breakdown */}
            <div className="rounded-xl bg-[#F8F4EA]/60 border border-[#9A7B3E]/25 p-3.5 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] font-semibold text-[#9A7B3E]">
                  Option Pool Shuffle Effect ({result.optionPoolShuffle.selectedTiming.replace('_', ' ')})
                </span>
                <span className="font-mono text-xs font-semibold text-[#111715] tabular-nums">
                  Founders: {result.optionPoolShuffle.preMoneyPoolFounderOwnershipPct.toFixed(2)}% (pre) vs{' '}
                  {result.optionPoolShuffle.postMoneyPoolFounderOwnershipPct.toFixed(2)}% (post)
                </span>
              </div>
              <p className="text-xs text-[#4E5A54] leading-relaxed">
                {result.optionPoolShuffle.explanation}
              </p>
            </div>

            {/* SAFE Conversion Breakdown */}
            {result.safeConversions.length > 0 && (
              <div className="space-y-2 pt-2 border-t border-[#F0F1EC]">
                <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#4E5A54]">
                  SAFE / Note Conversion Math
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-[#F0F1EC] text-[#4E5A54] font-mono text-[10px] uppercase">
                        <th className="text-left py-2 px-2.5">Instrument</th>
                        <th className="text-right py-2 px-2.5">Accrued</th>
                        <th className="text-center py-2 px-2.5">Driver</th>
                        <th className="text-right py-2 px-2.5">Eff. Price</th>
                        <th className="text-right py-2 px-2.5">Eff. Disc.</th>
                        <th className="text-right py-2 px-2.5">Post %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0F1EC] font-mono tabular-nums">
                      {result.safeConversions.map((sc) => (
                        <tr key={sc.id}>
                          <td className="py-2 px-2.5 font-sans text-[#111715]">
                            {sc.label}{' '}
                            <span className="font-mono text-[10px] text-[#7A857F]">
                              ({sc.postMoney ? 'Post' : 'Pre'})
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {fmtVal(sc.accruedPrincipal, currency, unit, 2)}
                          </td>
                          <td className="py-2 px-2.5 text-center">
                            <span className="rounded bg-[#ECF3F0] px-1.5 py-0.5 text-[10px] text-[#0B3B2E]">
                              {sc.conversionDriver.replace('_', ' ')}
                            </span>
                          </td>
                          <td className="py-2 px-2.5 text-right">
                            {fmtSharePrice(sc.effectiveConversionPrice, currency)}
                          </td>
                          <td className="py-2 px-2.5 text-right text-[#0B3B2E]">
                            {sc.effectiveDiscountToRoundPct.toFixed(1)}%
                          </td>
                          <td className="py-2 px-2.5 text-right font-semibold text-[#111715]">
                            {sc.postMoneyOwnershipPct.toFixed(2)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Interactive 8-Breakpoint Exit Waterfall Chart + Full Table */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111715]">
                  8-Point Liquidation Preference Exit Waterfall (0.5x – 25x Post-Money)
                </h2>
                <p className="text-[11px] text-[#7A857F]">
                  Click any multiple bar to inspect optimal preferred-vs-common conversion proceeds.
                </p>
              </div>
              <span className="font-mono text-[11px] text-[#0B3B2E] font-medium">
                {activeCurvePoint.label}: {fmtVal(activeCurvePoint.exitValuation, currency, unit, 1)}
              </span>
            </div>

            {/* Interactive SVG Stacked Bar Chart */}
            <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3]/75 p-4 space-y-3">
              <div className="grid grid-cols-8 gap-2 items-end h-44 pt-4">
                {result.exitCurve.map((pt, idx) => {
                  const isSel = idx === selectedCurveIdx;
                  // Log-scaled visual bar height so 0.5x and 25x are both readable & clickable
                  const visualPct = Math.max(
                    18,
                    (Math.log10(1 + pt.exitValuation) / Math.log10(1 + maxExitCurveVal)) * 100
                  );
                  return (
                    <button
                      key={pt.label}
                      type="button"
                      onClick={() => setSelectedCurveIdx(idx)}
                      className="flex flex-col items-center justify-end h-full group focus:outline-none"
                    >
                      <div
                        className={`w-full max-w-[44px] rounded-t-md overflow-hidden flex flex-col-reverse transition-all ${
                          isSel
                            ? 'ring-2 ring-[#0B3B2E] ring-offset-2 ring-offset-[#F7F7F3]'
                            : 'opacity-85 group-hover:opacity-100'
                        }`}
                        style={{ height: `${visualPct}%` }}
                      >
                        <div
                          className="w-full bg-[#0B3B2E]"
                          style={{ height: `${pt.leadVc.shareOfExitPct}%` }}
                        />
                        <div
                          className="w-full bg-[#2C6453]"
                          style={{ height: `${pt.convertedSafesAndCoInvestors.shareOfExitPct}%` }}
                        />
                        <div
                          className="w-full bg-[#3E4C46]"
                          style={{ height: `${pt.founders.shareOfExitPct}%` }}
                        />
                        <div
                          className="w-full bg-[#9A7B3E]"
                          style={{ height: `${pt.esopPool.shareOfExitPct}%` }}
                        />
                      </div>
                      <span
                        className={`mt-2 font-mono text-[10px] ${
                          isSel ? 'font-semibold text-[#0B3B2E]' : 'text-[#7A857F]'
                        }`}
                      >
                        {pt.exitMultipleOfPostMoney}x
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Inspected Breakpoint Detail Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-[#E2E4DD] font-mono text-xs tabular-nums">
                <div>
                  <span className="text-[10px] text-[#7A857F] block">Lead VC</span>
                  <span className="font-semibold text-[#0B3B2E]">
                    {fmtVal(activeCurvePoint.leadVc.proceeds, currency, unit, 1)}
                  </span>{' '}
                  <span className="text-[10px] text-[#4E5A54]">
                    ({activeCurvePoint.leadVc.moic?.toFixed(2)}x)
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#7A857F] block">SAFEs / Co-Inv.</span>
                  <span className="font-semibold text-[#2C6453]">
                    {fmtVal(activeCurvePoint.convertedSafesAndCoInvestors.proceeds, currency, unit, 1)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#7A857F] block">Founders</span>
                  <span className="font-semibold text-[#111715]">
                    {fmtVal(activeCurvePoint.founders.proceeds, currency, unit, 1)}
                  </span>{' '}
                  <span className="text-[10px] text-[#4E5A54]">
                    ({activeCurvePoint.founders.shareOfExitPct.toFixed(1)}%)
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#7A857F] block">ESOP Pool</span>
                  <span className="font-semibold text-[#9A7B3E]">
                    {fmtVal(activeCurvePoint.esopPool.proceeds, currency, unit, 1)}
                  </span>
                </div>
              </div>
            </div>

            {/* Full 8-Point Waterfall Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F0F1EC] text-[#4E5A54] font-mono text-[10px] uppercase">
                    <th className="text-left py-2 px-2.5">Exit</th>
                    <th className="text-right py-2 px-2.5">Val ({unit})</th>
                    <th className="text-right py-2 px-2.5">Lead VC</th>
                    <th className="text-right py-2 px-2.5">MOIC / IRR</th>
                    <th className="text-right py-2 px-2.5">Founders</th>
                    <th className="text-right py-2 px-2.5">ESOP</th>
                    <th className="text-center py-2 px-2.5">Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F1EC] font-mono tabular-nums">
                  {result.exitCurve.map((pt, idx) => (
                    <tr
                      key={pt.label}
                      onClick={() => setSelectedCurveIdx(idx)}
                      className={`cursor-pointer transition-colors ${
                        idx === selectedCurveIdx ? 'bg-[#ECF3F0]/75' : 'hover:bg-[#F7F7F3]'
                      }`}
                    >
                      <td className="py-2 px-2.5 font-semibold text-[#111715]">
                        {pt.exitMultipleOfPostMoney}x
                      </td>
                      <td className="py-2 px-2.5 text-right text-[#4E5A54]">
                        {fmtVal(pt.exitValuation, currency, unit, 1)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-semibold text-[#0B3B2E]">
                        {fmtVal(pt.leadVc.proceeds, currency, unit, 1)}
                      </td>
                      <td className="py-2 px-2.5 text-right text-[#111715]">
                        {pt.leadVc.moic !== null ? `${pt.leadVc.moic.toFixed(2)}x` : '—'} ·{' '}
                        <span className="text-[#4E5A54]">
                          {pt.leadVc.annualizedIrrPct !== null
                            ? `${pt.leadVc.annualizedIrrPct.toFixed(0)}%`
                            : '—'}
                        </span>
                      </td>
                      <td className="py-2 px-2.5 text-right text-[#111715]">
                        {fmtVal(pt.founders.proceeds, currency, unit, 1)}
                      </td>
                      <td className="py-2 px-2.5 text-right text-[#9A7B3E]">
                        {fmtVal(pt.esopPool.proceeds, currency, unit, 1)}
                      </td>
                      <td className="py-2 px-2.5 text-center">
                        <span
                          className={`rounded px-1.5 py-0.5 text-[10px] ${
                            pt.leadVc.convertedToCommon
                              ? 'bg-[#ECF3F0] text-[#0B3B2E]'
                              : 'bg-[#FFFBEB] text-[#B45309]'
                          }`}
                        >
                          {pt.leadVc.convertedToCommon ? 'Common' : 'Pref'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Down-Round Anti-Dilution Comparison Matrix */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#111715]">
                  Down-Round Anti-Dilution Comparison Matrix
                </h2>
                <p className="text-[11px] text-[#7A857F]">
                  Hypothetical follow-on at{' '}
                  {fmtVal(result.antiDilutionSimulation.downRoundPreMoneyValuation, currency, unit, 1)}{' '}
                  pre-money ({result.antiDilutionSimulation.downRoundPriceDropPct.toFixed(1)}% price
                  drop) raising{' '}
                  {fmtVal(result.antiDilutionSimulation.downRoundNewMoneyRaise, currency, unit, 1)}.
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-medium ${
                  result.antiDilutionSimulation.downRoundTriggered
                    ? 'border-[#B45309]/30 bg-[#FFFBEB] text-[#B45309]'
                    : 'border-[#15803D]/25 bg-[#15803D]/10 text-[#15803D]'
                }`}
              >
                {result.antiDilutionSimulation.downRoundTriggered
                  ? 'Anti-Dilution Triggered'
                  : 'Up / Flat Round (Inactive)'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-[#F0F1EC] text-[#4E5A54] font-mono text-[10px] uppercase">
                    <th className="text-left py-2 px-2.5">Mechanism</th>
                    <th className="text-right py-2 px-2.5">Adj. Price</th>
                    <th className="text-right py-2 px-2.5">Conv. Ratio</th>
                    <th className="text-right py-2 px-2.5">Lead VC %</th>
                    <th className="text-right py-2 px-2.5">Protection</th>
                    <th className="text-right py-2 px-2.5">Extra Founder Dil.</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F1EC] font-mono tabular-nums">
                  {result.antiDilutionSimulation.comparison.map((row) => {
                    const isSelected = row.mechanism === result.antiDilutionSimulation.selectedMechanism;
                    return (
                      <tr
                        key={row.mechanism}
                        className={isSelected ? 'bg-[#ECF3F0]/80 font-semibold' : ''}
                      >
                        <td className="py-2.5 px-2.5 font-sans text-[#111715]">
                          {row.label}
                          {isSelected && (
                            <span className="ml-1.5 rounded bg-[#0B3B2E] px-1.5 py-0.5 font-mono text-[9px] text-[#F7F7F3]">
                              ACTIVE
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-[#4E5A54]">
                          {fmtSharePrice(row.adjustedConversionPrice, currency)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-[#111715]">
                          {row.conversionRatio.toFixed(2)}x
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-[#0B3B2E]">
                          {row.leadVcOwnershipWithProtectionPct.toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-[#15803D]">
                          +{row.dilutionProtectionDeltaPct.toFixed(2)} pp
                        </td>
                        <td className="py-2.5 px-2.5 text-right text-[#B91C1C]">
                          -{row.extraFounderDilutionPct.toFixed(2)} pp
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Market-Standardness & Red-Flag Audit Cards */}
          <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#111715] flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#0B3B2E]" />
                <span>Market-Standardness &amp; Clause Audit</span>
              </h2>
              <span className="font-mono text-xs text-[#4E5A54]">
                {result.marketAudit.redFlagCount} red flag(s) · Score{' '}
                {result.marketAudit.marketStandardnessScore}/100
              </span>
            </div>

            {result.marketAudit.flags.length === 0 ? (
              <div className="rounded-xl border border-[#15803D]/25 bg-[#15803D]/8 p-4 flex items-center gap-3 text-xs text-[#15803D]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  Clean institutional structure — 1x non-participating preference, broad-based
                  weighted average anti-dilution, and balanced pool sizing.
                </span>
              </div>
            ) : (
              <div className="space-y-3">
                {result.marketAudit.flags.map((flag) => {
                  const toneCls =
                    flag.severity === 'critical'
                      ? 'border-[#B91C1C]/30 bg-[#FEF2F2]/75'
                      : flag.severity === 'high'
                        ? 'border-[#B45309]/30 bg-[#FFFBEB]/80'
                        : flag.severity === 'medium'
                          ? 'border-[#9A7B3E]/30 bg-[#F8F4EA]/70'
                          : 'border-[#E2E4DD] bg-[#F7F7F3]';
                  const badgeCls =
                    flag.severity === 'critical'
                      ? 'bg-[#B91C1C] text-white'
                      : flag.severity === 'high'
                        ? 'bg-[#B45309] text-white'
                        : flag.severity === 'medium'
                          ? 'bg-[#9A7B3E] text-white'
                          : 'bg-[#4E5A54] text-white';

                  return (
                    <div key={flag.id} className={`rounded-xl border p-4 space-y-2 ${toneCls}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold uppercase ${badgeCls}`}
                          >
                            {flag.severity}
                          </span>
                          <span className="text-xs font-semibold text-[#111715]">{flag.title}</span>
                        </div>
                        <span className="font-mono text-[10px] uppercase text-[#4E5A54]">
                          Affects: {flag.affectedParty}
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-[#4E5A54]">{flag.gpFounderTradeOff}</p>
                      <div className="text-[11px] text-[#0B3B2E] font-medium">
                        Standard alternative: {flag.marketStandardAlternative}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Jurisdiction Notes */}
            <div className="rounded-xl bg-[#F7F7F3] border border-[#E2E4DD] p-4 space-y-2">
              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#4E5A54] flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[#0B3B2E]" />
                <span>Jurisdiction Structuring Notes</span>
              </div>
              <ul className="space-y-1.5 text-xs text-[#4E5A54] leading-relaxed list-disc pl-4">
                {result.marketAudit.jurisdictionNotes.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Non-Legal-Advice Disclaimer */}
          <div className="rounded-xl bg-[#F0F1EC] border border-[#E2E4DD] p-4 text-[11px] leading-relaxed text-[#4E5A54] flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#9A7B3E] shrink-0 mt-0.5" />
            <span>{result.legalDisclaimer}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
