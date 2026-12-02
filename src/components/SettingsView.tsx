'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Cpu,
  Download,
  KeyRound,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { FUND_TEMPLATES } from '@/lib/vc/presets';
import type {
  CurrencyCode,
  FundProfile,
  FundStage,
  LlmConfig,
  LlmProvider,
  PortfolioCompany,
  WebhookConfig,
} from '@/lib/vc/types';
import { exportWorkspaceBundle, importWorkspaceBundle } from '@/lib/storage';
import { downloadTextFile, formatMoneyM } from './formatters';

interface SettingsViewProps {
  fundProfile: FundProfile;
  portfolio: PortfolioCompany[];
  webhookConfig: WebhookConfig;
  llmConfig: LlmConfig;
  onUpdateFundProfile: (profile: FundProfile) => void;
  onUpdateLlmConfig: (cfg: LlmConfig) => void;
  onImportWorkspace: (data: {
    fundProfile?: FundProfile;
    portfolio?: PortfolioCompany[];
    webhookConfig?: WebhookConfig;
  }) => void;
  onResetDefaults: () => void;
  onResetOnboarding: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

const PROVIDER_META: Array<{
  id: LlmProvider;
  name: string;
  defaultModel: string;
  badge: string;
  desc: string;
}> = [
  {
    id: 'local',
    name: 'Local Quant Engine',
    defaultModel: 'meridian-local-quant-v1',
    badge: 'Default · $0 Offline-Safe',
    desc: 'Deterministic bottom-up TAM math, GMV aggregator trap rules, adversarial partner templates, and founder update NLP.',
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    badge: 'BYOK · Fast',
    desc: 'Enhances partner debate synthesis and executive IC narrative using your session-only Gemini API key.',
  },
  {
    id: 'openai',
    name: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    badge: 'BYOK · Enterprise',
    desc: 'Augments red-team critic passes and LP memo drafting with OpenAI chat completions.',
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    defaultModel: 'claude-3-5-haiku-latest',
    badge: 'BYOK · Editorial',
    desc: 'Produces crisp Swiss institutional prose and adversarial bear-case counter-arguments.',
  },
];

export function SettingsView({
  fundProfile,
  portfolio,
  webhookConfig,
  llmConfig,
  onUpdateFundProfile,
  onUpdateLlmConfig,
  onImportWorkspace,
  onResetDefaults,
  onResetOnboarding,
  onNotify,
}: SettingsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [subTab, setSubTab] = useState<'fund' | 'models'>('fund');
  const [draft, setDraft] = useState<FundProfile>(fundProfile);
  const [newSector, setNewSector] = useState('');
  const [newNegRule, setNewNegRule] = useState('');
  const [importText, setImportText] = useState('');
  const [showImportPaste, setShowImportPaste] = useState(false);

  const [llmDraft, setLlmDraft] = useState<LlmConfig>(llmConfig);
  const [testingModel, setTestingModel] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
    model?: string;
    mode?: string;
  } | null>(null);

  useEffect(() => {
    setDraft(fundProfile);
  }, [fundProfile]);

  useEffect(() => {
    setLlmDraft(llmConfig);
  }, [llmConfig]);

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 12,
      duration: 0.42,
      stagger: 0.05,
    });
  }, [subTab]);

  const applyTemplate = (templateId: string) => {
    const tpl = FUND_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const cloned: FundProfile = {
      ...tpl.profile,
      targetSectors: [...tpl.profile.targetSectors],
      negativeThesis: [...tpl.profile.negativeThesis],
    };
    setDraft(cloned);
    onUpdateFundProfile(cloned);
    onNotify(`Loaded fund template: ${tpl.label}`, 'success');
  };

  const handleSaveFund = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateFundProfile({
      ...draft,
      fundSizeM: Math.max(1, Number(draft.fundSizeM) || 50),
      deployedCapitalM: Math.max(0, Number(draft.deployedCapitalM) || 0),
      reserveRatioPct: Math.min(85, Math.max(10, Number(draft.reserveRatioPct) || 45)),
      targetCheckM: Math.max(0.05, Number(draft.targetCheckM) || 1.5),
      targetOwnershipPct: Math.min(45, Math.max(1, Number(draft.targetOwnershipPct) || 12)),
      targetTvpi: Math.max(1.2, Number(draft.targetTvpi) || 3.5),
      maxPricingWallRatio: Math.min(0.5, Math.max(0.01, Number(draft.maxPricingWallRatio) || 0.08)),
    });
    onNotify('Fund profile saved — all IC scoring & reserve math updated.', 'success');
  };

  const addSector = () => {
    const val = newSector.trim();
    if (!val || draft.targetSectors.includes(val)) return;
    const next = { ...draft, targetSectors: [...draft.targetSectors, val] };
    setDraft(next);
    onUpdateFundProfile(next);
    setNewSector('');
  };

  const removeSector = (sector: string) => {
    const next = { ...draft, targetSectors: draft.targetSectors.filter((s) => s !== sector) };
    setDraft(next);
    onUpdateFundProfile(next);
  };

  const addNegRule = () => {
    const val = newNegRule.trim();
    if (!val || draft.negativeThesis.includes(val)) return;
    const next = { ...draft, negativeThesis: [...draft.negativeThesis, val] };
    setDraft(next);
    onUpdateFundProfile(next);
    setNewNegRule('');
  };

  const removeNegRule = (rule: string) => {
    const next = { ...draft, negativeThesis: draft.negativeThesis.filter((r) => r !== rule) };
    setDraft(next);
    onUpdateFundProfile(next);
  };

  const handleExportWorkspace = () => {
    const json = exportWorkspaceBundle({
      fundProfile: draft,
      portfolio,
      webhookConfig,
    });
    const slug = draft.fundName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    downloadTextFile(`meridian-vc-workspace-${slug || 'fund'}.json`, json, 'application/json');
    onNotify('Exported full MeridianVC workspace JSON.', 'success');
  };

  const handleImportJsonString = (raw: string) => {
    const res = importWorkspaceBundle(raw);
    if (!res.ok) {
      onNotify(res.message, 'warn');
      return;
    }
    onImportWorkspace({
      fundProfile: res.fundProfile,
      portfolio: res.portfolio,
      webhookConfig: res.webhookConfig,
    });
    setImportText('');
    setShowImportPaste(false);
    onNotify(res.message, 'success');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleImportJsonString(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveLlm = (next: LlmConfig) => {
    setLlmDraft(next);
    onUpdateLlmConfig(next);
    setTestResult(null);
  };

  const handleTestConnectivity = async () => {
    setTestingModel(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/test-model', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          llmConfig: llmDraft,
          provider: llmDraft.provider,
          apiKey: llmDraft.apiKey,
          model: llmDraft.model,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        message?: string;
        error?: string;
        latencyMs?: number;
        model?: string;
        mode?: string;
      };
      setTestResult({
        ok: Boolean(data.ok),
        message: data.message || data.error || (res.ok ? 'Connection verified.' : `HTTP ${res.status}`),
        latencyMs: data.latencyMs,
        model: data.model,
        mode: data.mode,
      });
      onUpdateLlmConfig(llmDraft);
    } catch {
      setTestResult({
        ok: false,
        message: 'Network error calling /api/test-model. Verify server availability.',
      });
    } finally {
      setTestingModel(false);
    }
  };

  return (
    <div ref={containerRef} className="space-y-6 pb-12">
      {/* Header + Sub-tabs */}
      <div data-gsap-card="" className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
            Self-Serve Fund Governance &amp; Engine Controls
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#10211B] mt-0.5">
            Workspace &amp; Fund Settings
          </h1>
          <p className="text-sm text-[#475852] mt-1">
            Configure your own venture fund mandate, currency, anti-portfolio exclusions, and optional BYOK LLM
            provider. All settings persist locally with zero external database required.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-1">
          <button
            type="button"
            onClick={() => setSubTab('fund')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === 'fund' ? 'bg-[#0B251F] text-[#FAF8F3]' : 'text-[#475852] hover:text-[#10211B]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Your Fund Profile
          </button>
          <button
            type="button"
            onClick={() => setSubTab('models')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === 'models' ? 'bg-[#0B251F] text-[#FAF8F3]' : 'text-[#475852] hover:text-[#10211B]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            AI Models (BYOK)
          </button>
        </div>
      </div>

      {subTab === 'fund' ? (
        <div className="space-y-6">
          {/* 3 One-Click Starter Fund Templates */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B7A74] font-semibold">
                  One-Click Starter Mandates
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                  Load an Institutional Fund Template
                </h2>
              </div>
              <span className="text-xs text-[#6B7A74]">Instantly switches currency, thesis &amp; exclusions</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {FUND_TEMPLATES.map((tpl) => {
                const isSelected = draft.fundName === tpl.profile.fundName && draft.currency === tpl.profile.currency;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => applyTemplate(tpl.id)}
                    className={`text-left rounded-xl border p-4 transition-all space-y-2 ${
                      isSelected
                        ? 'border-[#0B251F] bg-[#0B251F] text-[#FAF8F3] shadow-sm'
                        : 'border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#B68D40] text-[#10211B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] font-mono font-semibold ${
                          isSelected
                            ? 'bg-[#173F35] text-[#D4AF37]'
                            : 'bg-white border border-[#DFD9CC] text-[#8E6923]'
                        }`}
                      >
                        {tpl.badge}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />}
                    </div>
                    <div className="font-serif text-base font-semibold">{tpl.label}</div>
                    <p className={`text-xs line-clamp-2 ${isSelected ? 'text-[#C2D3CD]' : 'text-[#475852]'}`}>
                      {tpl.profile.investmentThesis}
                    </p>
                    <div
                      className={`pt-2 border-t text-[11px] font-mono flex items-center justify-between ${
                        isSelected ? 'border-[#1B4237] text-[#E5D2A3]' : 'border-[#EAE4D7] text-[#6B7A74]'
                      }`}
                    >
                      <span>Check {formatMoneyM(tpl.profile.targetCheckM, tpl.profile.currency, 1)}</span>
                      <span>Reserve {tpl.profile.reserveRatioPct}%</span>
                      <span>Own {tpl.profile.targetOwnershipPct}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Editable Fund Form */}
          <form onSubmit={handleSaveFund} data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE3] pb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#10211B]">Fund Economics &amp; Mandate Rules</h2>
                <p className="text-xs text-[#6B7A74]">
                  Directly drives IC fund-returner math, negative thesis blocking, and follow-on reserve allocation.
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-4 py-2 text-xs font-semibold transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                Save Fund Mandate
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Fund Name
                </label>
                <input
                  type="text"
                  value={draft.fundName}
                  onChange={(e) => setDraft({ ...draft, fundName: e.target.value })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Display Currency
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['USD', 'INR'] as CurrencyCode[]).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => setDraft({ ...draft, currency: cur })}
                      className={`rounded-lg border py-2 text-xs font-mono font-semibold transition-colors ${
                        draft.currency === cur
                          ? 'border-[#0B251F] bg-[#0B251F] text-[#FAF8F3]'
                          : 'border-[#DFD9CC] bg-[#FAF8F3] text-[#475852] hover:bg-white'
                      }`}
                    >
                      {cur === 'USD' ? '$ USD ($M)' : '₹ INR (Cr)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Fund Size ($M Equiv · {formatMoneyM(draft.fundSizeM, draft.currency, 0)})
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={draft.fundSizeM}
                  onChange={(e) => setDraft({ ...draft, fundSizeM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Deployed Capital ($M Equiv · {formatMoneyM(draft.deployedCapitalM, draft.currency, 1)})
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={draft.deployedCapitalM}
                  onChange={(e) => setDraft({ ...draft, deployedCapitalM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Stage Focus
                </label>
                <select
                  value={draft.stageFocus}
                  onChange={(e) => setDraft({ ...draft, stageFocus: e.target.value as FundStage })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                >
                  {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as FundStage[]).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Follow-On Reserve Ratio (%)
                </label>
                <input
                  type="number"
                  step="1"
                  min="10"
                  max="85"
                  value={draft.reserveRatioPct}
                  onChange={(e) => setDraft({ ...draft, reserveRatioPct: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Target Check Size ($M Equiv)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={draft.targetCheckM}
                  onChange={(e) => setDraft({ ...draft, targetCheckM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Target Ownership (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="40"
                  value={draft.targetOwnershipPct}
                  onChange={(e) => setDraft({ ...draft, targetOwnershipPct: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Target Fund TVPI (x)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1.5"
                  max="12"
                  value={draft.targetTvpi}
                  onChange={(e) => setDraft({ ...draft, targetTvpi: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                  Max Pricing Wall Ratio (WTP Guardrail)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="0.5"
                  value={draft.maxPricingWallRatio}
                  onChange={(e) => setDraft({ ...draft, maxPricingWallRatio: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Investment Thesis */}
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                Core Investment Thesis
              </label>
              <textarea
                rows={3}
                value={draft.investmentThesis}
                onChange={(e) => setDraft({ ...draft, investmentThesis: e.target.value })}
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2.5 text-sm text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Target Sectors Tag Editor */}
            <div className="space-y-2.5">
              <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852]">
                Target Mandate Sectors
              </label>
              <div className="flex flex-wrap gap-2">
                {draft.targetSectors.map((sec) => (
                  <span
                    key={sec}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#EBF7F5] border border-[#99D5CE] px-3 py-1 text-xs font-medium text-[#0F766E]"
                  >
                    {sec}
                    <button
                      type="button"
                      onClick={() => removeSector(sec)}
                      className="hover:text-[#B91C1C]"
                      aria-label={`Remove ${sec}`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="flex gap-2 max-w-md">
                <input
                  type="text"
                  value={newSector}
                  onChange={(e) => setNewSector(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSector();
                    }
                  }}
                  placeholder="Add sector (e.g., Industrial Robotics)"
                  className="flex-1 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 text-xs text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addSector}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-white hover:border-[#0B251F] px-3 py-1.5 text-xs font-semibold text-[#10211B]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {/* Negative Thesis Anti-Portfolio Exclusions */}
            <div className="space-y-2.5 pt-2 border-t border-[#EFECE3]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
                <label className="text-[11px] font-semibold uppercase tracking-wider text-[#B91C1C]">
                  Negative Thesis — Hard Anti-Portfolio Exclusions (Enforced During IC Screening)
                </label>
              </div>
              <div className="space-y-2">
                {draft.negativeThesis.map((rule) => (
                  <div
                    key={rule}
                    className="flex items-center justify-between gap-3 rounded-lg bg-[#FEF2F2]/70 border border-[#FECACA] px-3.5 py-2 text-xs text-[#7F1D1D]"
                  >
                    <span>{rule}</span>
                    <button
                      type="button"
                      onClick={() => removeNegRule(rule)}
                      className="text-[#B91C1C] hover:text-[#7F1D1D] shrink-0"
                      aria-label="Delete negative thesis rule"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newNegRule}
                  onChange={(e) => setNewNegRule(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addNegRule();
                    }
                  }}
                  placeholder="Add hard exclusion rule (e.g., Unprofitable quick-commerce aggregators)"
                  className="flex-1 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-xs text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addNegRule}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white px-3.5 py-2 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Exclusion
                </button>
              </div>
            </div>
          </form>

          {/* Workspace Portability & Reset Controls */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
            <div>
              <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B7A74] font-semibold">
                Portability &amp; Session Controls
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                Export, Import &amp; Reset Workspace
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportWorkspace}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-4 py-2 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                Export Workspace JSON
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#0B251F] text-[#10211B] px-4 py-2 text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON File
              </button>

              <button
                type="button"
                onClick={() => setShowImportPaste((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DFD9CC] bg-white hover:border-[#0B251F] text-[#475852] px-3.5 py-2 text-xs font-semibold"
              >
                Paste JSON
              </button>

              <div className="flex-1" />

              <button
                type="button"
                onClick={onResetOnboarding}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5D2A3] bg-[#FBF6EA] hover:bg-[#F5E9CE] text-[#8E6923] px-3.5 py-2 text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Reset Onboarding
              </button>

              <button
                type="button"
                onClick={onResetDefaults}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] px-3.5 py-2 text-xs font-semibold"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Defaults
              </button>
            </div>

            {showImportPaste && (
              <div className="pt-3 space-y-2">
                <textarea
                  rows={4}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder='Paste exported {"schema":"meridian-vc-workspace-v1", ...} JSON here'
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] p-3 font-mono text-xs text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleImportJsonString(importText)}
                  className="rounded-lg bg-[#0B251F] text-[#FAF8F3] px-4 py-1.5 text-xs font-semibold"
                >
                  Apply Pasted JSON
                </button>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* AI MODELS (BYOK) TAB */
        <div className="space-y-6">
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#6B7A74] font-semibold">
                  Dual-Mode Execution Engine
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                  Choose Reasoning Engine (Local Quant vs. BYOK LLM)
                </h2>
                <p className="text-xs text-[#475852] mt-1">
                  All quantitative math (Bottom-Up TAM, Unit Economics Bridge, Fund-Returner MOIC, Reserve TVPI) always
                  runs deterministically. Optional BYOK keys enrich partner debate prose and are stored exclusively in{' '}
                  <code className="font-mono">sessionStorage</code>.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {PROVIDER_META.map((p) => {
                const active = llmDraft.provider === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() =>
                      handleSaveLlm({
                        provider: p.id,
                        apiKey: p.id === 'local' ? '' : llmDraft.apiKey || '',
                        model: p.defaultModel,
                      })
                    }
                    className={`text-left rounded-xl border p-4 transition-all space-y-2 ${
                      active
                        ? 'border-[#0B251F] bg-[#0B251F] text-[#FAF8F3]'
                        : 'border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white hover:border-[#B68D40] text-[#10211B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-mono ${
                          active ? 'bg-[#173F35] text-[#D4AF37]' : 'bg-white border border-[#DFD9CC] text-[#6B7A74]'
                        }`}
                      >
                        {p.badge}
                      </span>
                      {active && <CheckCircle2 className="w-4 h-4 text-[#5EEAD4]" />}
                    </div>
                    <div className="font-serif text-base font-semibold">{p.name}</div>
                    <p className={`text-xs leading-relaxed ${active ? 'text-[#C2D3CD]' : 'text-[#475852]'}`}>
                      {p.desc}
                    </p>
                    <div className={`text-[10px] font-mono pt-1 ${active ? 'text-[#E5D2A3]' : 'text-[#6B7A74]'}`}>
                      Model: {p.defaultModel}
                    </div>
                  </button>
                );
              })}
            </div>

            {llmDraft.provider !== 'local' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#EFECE3]">
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                    {llmDraft.provider.toUpperCase()} API Key (Session-Only · Never Logged)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#8A9891] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={llmDraft.apiKey || ''}
                      onChange={(e) => handleSaveLlm({ ...llmDraft, apiKey: e.target.value })}
                      placeholder={`Paste ${llmDraft.provider.toUpperCase()} key...`}
                      className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] pl-9 pr-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#475852] mb-1.5">
                    Model Identifier Override
                  </label>
                  <input
                    type="text"
                    value={llmDraft.model || ''}
                    onChange={(e) => handleSaveLlm({ ...llmDraft, model: e.target.value })}
                    placeholder={PROVIDER_META.find((m) => m.id === llmDraft.provider)?.defaultModel}
                    className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3.5 py-2 text-sm font-mono text-[#10211B] focus:border-[#0B251F] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EFECE3]">
              <button
                type="button"
                disabled={testingModel}
                onClick={handleTestConnectivity}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B251F] hover:bg-[#13382F] disabled:opacity-60 text-[#FAF8F3] px-4 py-2.5 text-xs font-semibold transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                {testingModel ? 'Testing /api/test-model…' : 'Test Model Connectivity'}
              </button>

              {testResult && (
                <div
                  className={`flex-1 min-w-[260px] rounded-lg border px-3.5 py-2 text-xs flex items-center justify-between gap-2 ${
                    testResult.ok
                      ? 'bg-[#EBF7F5] border-[#99D5CE] text-[#0F766E]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  }`}
                >
                  <span className="font-medium">{testResult.message}</span>
                  {testResult.latencyMs !== undefined && (
                    <span className="font-mono text-[11px] shrink-0">{testResult.latencyMs}ms</span>
                  )}
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
