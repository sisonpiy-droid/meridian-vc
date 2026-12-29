'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Building2,
  CheckCircle2,
  Cpu,
  Download,
  KeyRound,
  Layers,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import { FUND_TEMPLATES } from '@/lib/vc/presets';
import type {
  CurrencyCode,
  FirmIdentity,
  FundProfile,
  FundStage,
  FundWorkspace,
  LlmConfig,
  LlmProvider,
  PortfolioCompany,
  TeamMember,
  TeamMemberRole,
  WebhookConfig,
} from '@/lib/vc/types';
import { exportWorkspaceBundle, importWorkspaceBundle } from '@/lib/storage';
import { downloadTextFile, formatMoneyM } from './formatters';

export type SettingsSubTab = 'fund' | 'team' | 'models';

interface SettingsViewProps {
  initialSubTab?: SettingsSubTab;
  firmIdentity: FirmIdentity;
  teamRoster: TeamMember[];
  workspaces: FundWorkspace[];
  activeWorkspaceId: string;
  fundProfile: FundProfile;
  portfolio: PortfolioCompany[];
  webhookConfig: WebhookConfig;
  llmConfig: LlmConfig;
  onUpdateFirmIdentity: (identity: FirmIdentity) => void;
  onUpdateTeamRoster: (roster: TeamMember[]) => void;
  onSwitchWorkspace: (workspaceId: string) => void;
  onOpenCreateFund: () => void;
  onDeleteWorkspace: (workspaceId: string) => void;
  onUpdateFundProfile: (profile: FundProfile) => void;
  onUpdateLlmConfig: (cfg: LlmConfig) => void;
  onImportWorkspace: (data: {
    fundProfile?: FundProfile;
    portfolio?: PortfolioCompany[];
    webhookConfig?: WebhookConfig;
    firmIdentity?: FirmIdentity;
    teamRoster?: TeamMember[];
    workspaces?: FundWorkspace[];
  }) => void;
  onResetDefaults: () => void;
  onResetOnboarding: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

const TEAM_ROLES: TeamMemberRole[] = [
  'Managing Partner',
  'General Partner',
  'Principal',
  'Associate',
  'VP Finance / CFO',
];

const PLAN_BADGES = [
  'Venture fund',
  'Investment Committee Workspace',
  'Fund Operating System',
];

const PROVIDER_META: Array<{
  id: LlmProvider;
  name: string;
  defaultModel: string;
  badge: string;
  desc: string;
}> = [
  {
    id: 'local',
    name: 'No AI model (default)',
    defaultModel: 'meridian-local-quant-v3',
    badge: 'Default',
    desc: 'Everything works without an AI model. All sums are ordinary arithmetic.',
  },
  {
    id: 'gemini',
    name: 'Google Gemini via OpenRouter',
    defaultModel: 'google/gemini-3.7-flash',
    badge: 'Optional',
    desc: 'Writes up the results in fuller sentences. Needs an OpenRouter key.',
  },
];

export function SettingsView({
  initialSubTab = 'fund',
  firmIdentity,
  teamRoster,
  workspaces,
  activeWorkspaceId,
  fundProfile,
  portfolio,
  webhookConfig,
  llmConfig,
  onUpdateFirmIdentity,
  onUpdateTeamRoster,
  onSwitchWorkspace,
  onOpenCreateFund,
  onDeleteWorkspace,
  onUpdateFundProfile,
  onUpdateLlmConfig,
  onImportWorkspace,
  onResetDefaults,
  onResetOnboarding,
  onNotify,
}: SettingsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [subTab, setSubTab] = useState<SettingsSubTab>(initialSubTab);
  const [draft, setDraft] = useState<FundProfile>(fundProfile);
  const [firmDraft, setFirmDraft] = useState<FirmIdentity>(firmIdentity);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<TeamMemberRole>('General Partner');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberInitials, setNewMemberInitials] = useState('');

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
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    setDraft(fundProfile);
  }, [fundProfile]);

  useEffect(() => {
    setFirmDraft(firmIdentity);
  }, [firmIdentity]);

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

  const deriveInitials = (name: string) => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return name.trim().slice(0, 2).toUpperCase() || 'GP';
  };

  const handleSaveFirmIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned: FirmIdentity = {
      firmName: firmDraft.firmName.trim() || 'Meridian Ventures',
      monogram: (firmDraft.monogram.trim() || deriveInitials(firmDraft.firmName)).slice(0, 3).toUpperCase(),
      planBadge: firmDraft.planBadge.trim() || 'Venture fund',
      icQuorumRequired: Math.max(1, Math.min(Math.max(1, teamRoster.length), Number(firmDraft.icQuorumRequired) || 2)),
    };
    setFirmDraft(cleaned);
    onUpdateFirmIdentity(cleaned);
    onNotify(`Saved white-label firm profile for ${cleaned.firmName}.`, 'success');
  };

  const handleAddTeamMember = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newMemberName.trim();
    if (!name) return;
    const initials = (newMemberInitials.trim() || deriveInitials(name)).slice(0, 3).toUpperCase();
    const emailSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '.');
    const domain = firmDraft.firmName.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'meridianvc';
    const member: TeamMember = {
      id: `tm-${Date.now()}`,
      name,
      role: newMemberRole,
      initials,
      email: newMemberEmail.trim() || `${emailSlug}@${domain}.com`,
    };
    onUpdateTeamRoster([...teamRoster, member]);
    setNewMemberName('');
    setNewMemberEmail('');
    setNewMemberInitials('');
    onNotify(`Added ${member.name} (${member.role}) to IC Team Roster.`, 'success');
  };

  const handleRemoveTeamMember = (memberId: string) => {
    if (teamRoster.length <= 1) {
      onNotify('Keep at least one partner who can vote.', 'warn');
      return;
    }
    const target = teamRoster.find((m) => m.id === memberId);
    onUpdateTeamRoster(teamRoster.filter((m) => m.id !== memberId));
    onNotify(`Removed ${target?.name || 'member'} from Firm Team Roster.`, 'info');
  };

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
    onNotify('Saved.', 'success');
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
      firmIdentity: firmDraft,
      teamRoster,
      workspaces,
    });
    const slug = firmDraft.firmName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    downloadTextFile(`meridian-vc-firm-${slug || 'workspace'}.json`, json, 'application/json');
    onNotify('Workspace downloaded.', 'success');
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
      firmIdentity: res.firmIdentity,
      teamRoster: res.teamRoster,
      workspaces: res.workspaces,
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
        message: 'The test could not run. Please try again.',
      });
    } finally {
      setTestingModel(false);
    }
  };

  return (
    <div ref={containerRef} className="space-y-6 pb-12">
      {/* Header + 3 Sub-tabs */}
      <div data-gsap-card="" className="flex flex-wrap items-end justify-between gap-4">
        <div className="inline-flex flex-wrap rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-1 gap-0.5">
          <button
            type="button"
            onClick={() => setSubTab('fund')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'fund' ? 'bg-[#0B3B2E] text-[#F7F7F3]' : 'text-[#4E5A54] hover:text-[#111715]'
            }`}
          >
            <Building2 className="w-3.5 h-3.5" />
            Funds ({workspaces.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('team')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'team' ? 'bg-[#0B3B2E] text-[#F7F7F3]' : 'text-[#4E5A54] hover:text-[#111715]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Team ({teamRoster.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('models')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              subTab === 'models' ? 'bg-[#0B3B2E] text-[#F7F7F3]' : 'text-[#4E5A54] hover:text-[#111715]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            AI model
          </button>
        </div>
      </div>

      {subTab === 'fund' ? (
        <div className="space-y-6">
          {/* Multi-Fund Workspaces Directory */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-[#0B3B2E] font-semibold">
                  Your funds · {firmIdentity.firmName}
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#111715]">
                  Active Funds Managed Under {firmIdentity.firmName} ({workspaces.length})
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenCreateFund}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3.5 py-2 text-xs font-semibold shadow-sm"
              >
                <Plus className="w-3.5 h-3.5 text-[#D6C39A]" />
                Add a fund
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {workspaces.map((ws) => {
                const isActive = ws.id === activeWorkspaceId;
                return (
                  <div
                    key={ws.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                      isActive
                        ? 'border-[#0B3B2E] bg-[#0B3B2E] text-[#F7F7F3] shadow-sm'
                        : 'border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white hover:border-[#0B3B2E] text-[#111715]'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-mono font-semibold ${
                            isActive
                              ? 'bg-[#164E3E] text-[#D6C39A]'
                              : 'bg-white border border-[#E2E4DD] text-[#0B3B2E]'
                          }`}
                        >
                          <Layers className="w-2.5 h-2.5" />
                          {ws.fundProfile.stageFocus} · {ws.fundProfile.currency}
                        </span>
                        {isActive && (
                          <span className="text-xs text-[#D6C39A] font-semibold">
                            Active Fund
                          </span>
                        )}
                      </div>
                      <div className="font-serif text-base font-semibold">{ws.fundProfile.fundName}</div>
                      <div
                        className={`text-xs font-mono tabular-nums flex flex-wrap gap-2 ${
                          isActive ? 'text-[#DDE3DC]' : 'text-[#4E5A54]'
                        }`}
                      >
                        <span>{formatMoneyM(ws.fundProfile.fundSizeM, ws.fundProfile.currency, 0)}</span>
                        <span>·</span>
                        <span>{ws.portfolio.length} cos</span>
                        <span>·</span>
                        <span>{ws.diligenceHistory.length} screens</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-current/10">
                      {isActive ? (
                        <span className="text-xs font-mono text-[#D6C39A]">Editing below ↓</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSwitchWorkspace(ws.id)}
                          className="rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3 py-1.5 text-xs font-semibold"
                        >
                          Switch to Fund
                        </button>
                      )}
                      {workspaces.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onDeleteWorkspace(ws.id)}
                          className={`inline-flex items-center gap-1 text-xs font-medium ${
                            isActive ? 'text-[#FCA5A5] hover:text-white' : 'text-[#5F6B65] hover:text-[#B91C1C]'
                          }`}
                          title="Delete fund workspace"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Remove
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 3 One-Click Starter Fund Templates */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-[#5F6B65] font-semibold">
                  
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#111715]">
                  Start from an example fund
                </h2>
              </div>
              <span className="text-xs text-[#5F6B65]">Fills in the currency, focus and exclusions for you</span>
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
                        ? 'border-[#0B3B2E] bg-[#0B3B2E] text-[#F7F7F3] shadow-sm'
                        : 'border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white hover:border-[#0B3B2E] text-[#111715]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-mono font-semibold ${
                          isSelected
                            ? 'bg-[#164E3E] text-[#D6C39A]'
                            : 'bg-white border border-[#E2E4DD] text-[#0B3B2E]'
                        }`}
                      >
                        {tpl.badge}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-[#D6C39A]" />}
                    </div>
                    <div className="font-serif text-base font-semibold">{tpl.label}</div>
                    <p className={`text-xs line-clamp-2 ${isSelected ? 'text-[#DDE3DC]' : 'text-[#4E5A54]'}`}>
                      {tpl.profile.investmentThesis}
                    </p>
                    <div
                      className={`pt-2 border-t text-xs font-mono flex items-center justify-between ${
                        isSelected ? 'border-[#164E3E] text-[#D6C39A]' : 'border-[#E2E4DD] text-[#5F6B65]'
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
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F1EC] pb-4">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#111715]">Fund details</h2>
                <p className="text-xs text-[#5F6B65]">
                  Used in the quick screen, the fund planner and the portfolio page.
                </p>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-2 text-xs font-semibold transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#D6C39A]" />
                Save fund
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Fund Name
                </label>
                <input
                  type="text"
                  value={draft.fundName}
                  onChange={(e) => setDraft({ ...draft, fundName: e.target.value })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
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
                          ? 'border-[#0B3B2E] bg-[#0B3B2E] text-[#F7F7F3]'
                          : 'border-[#E2E4DD] bg-[#F7F7F3] text-[#4E5A54] hover:bg-white'
                      }`}
                    >
                      {cur === 'USD' ? '$ USD ($M)' : '₹ INR (Cr)'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Fund Size ($M Equiv · {formatMoneyM(draft.fundSizeM, draft.currency, 0)})
                </label>
                <input
                  type="number"
                  step="1"
                  min="1"
                  value={draft.fundSizeM}
                  onChange={(e) => setDraft({ ...draft, fundSizeM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Deployed Capital ($M Equiv · {formatMoneyM(draft.deployedCapitalM, draft.currency, 1)})
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={draft.deployedCapitalM}
                  onChange={(e) => setDraft({ ...draft, deployedCapitalM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Stage Focus
                </label>
                <select
                  value={draft.stageFocus}
                  onChange={(e) => setDraft({ ...draft, stageFocus: e.target.value as FundStage })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                >
                  {(['Pre-Seed', 'Seed', 'Series A', 'Growth'] as FundStage[]).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Follow-On Reserve Ratio (%)
                </label>
                <input
                  type="number"
                  step="1"
                  min="10"
                  max="85"
                  value={draft.reserveRatioPct}
                  onChange={(e) => setDraft({ ...draft, reserveRatioPct: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Target Check Size ($M Equiv)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  value={draft.targetCheckM}
                  onChange={(e) => setDraft({ ...draft, targetCheckM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Target Ownership (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="40"
                  value={draft.targetOwnershipPct}
                  onChange={(e) => setDraft({ ...draft, targetOwnershipPct: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Target return (times money paid in)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="1.5"
                  max="12"
                  value={draft.targetTvpi}
                  onChange={(e) => setDraft({ ...draft, targetTvpi: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Max Pricing Wall Ratio (WTP Guardrail)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="0.5"
                  value={draft.maxPricingWallRatio}
                  onChange={(e) => setDraft({ ...draft, maxPricingWallRatio: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* Investment Thesis */}
            <div>
              <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                What you invest in
              </label>
              <textarea
                rows={3}
                value={draft.investmentThesis}
                onChange={(e) => setDraft({ ...draft, investmentThesis: e.target.value })}
                className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2.5 text-sm text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Target Sectors Tag Editor */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold text-[#4E5A54]">
                Sectors
              </label>
              <div className="flex flex-wrap gap-2">
                {draft.targetSectors.map((sec) => (
                  <span
                    key={sec}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#ECF3F0] border border-[#B9CFC6] px-3 py-1 text-xs font-medium text-[#15803D]"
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
                  className="flex-1 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3 py-1.5 text-xs text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addSector}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4DD] bg-white hover:border-[#0B3B2E] px-3 py-1.5 text-xs font-semibold text-[#111715]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {/* Negative Thesis Anti-Portfolio Exclusions */}
            <div className="space-y-2.5 pt-2 border-t border-[#F0F1EC]">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
                <label className="text-xs font-semibold text-[#B91C1C]">
                  What this fund never invests in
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
                      aria-label="Remove this rule"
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
                  className="flex-1 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3 py-2 text-xs text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addNegRule}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#B91C1C] hover:bg-[#B91C1C] text-white px-3.5 py-2 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Exclusion
                </button>
              </div>
            </div>
          </form>

          {/* Workspace Portability & Reset Controls */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
            <div>
              <p className="text-xs text-[#5F6B65] font-semibold">
                Portability &amp; Session Controls
              </p>
              <h2 className="font-serif text-xl font-semibold text-[#111715]">
                Export, Import &amp; Reset Workspace
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleExportWorkspace}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-2 text-xs font-semibold"
              >
                <Download className="w-3.5 h-3.5 text-[#D6C39A]" />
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
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white hover:border-[#0B3B2E] text-[#111715] px-4 py-2 text-xs font-semibold"
              >
                <Upload className="w-3.5 h-3.5" />
                Import JSON File
              </button>

              <button
                type="button"
                onClick={() => setShowImportPaste((v) => !v)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#E2E4DD] bg-white hover:border-[#0B3B2E] text-[#4E5A54] px-3.5 py-2 text-xs font-semibold"
              >
                Paste JSON
              </button>

              <div className="flex-1" />

              <button
                type="button"
                onClick={onResetOnboarding}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6C39A] bg-[#ECF3F0] hover:bg-[#DCE3FB] text-[#0B3B2E] px-3.5 py-2 text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Start again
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
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] p-3 font-mono text-xs text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleImportJsonString(importText)}
                  className="rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-1.5 text-xs font-semibold"
                >
                  Apply Pasted JSON
                </button>
              </div>
            )}
          </section>
        </div>
      ) : subTab === 'team' ? (
        /* FIRM BRANDING & EDITABLE IC PARTNER ROSTER TAB */
        <div className="space-y-6">
          {/* White-Label Firm Branding + Commercial Plan Badge */}
          <form onSubmit={handleSaveFirmIdentity} data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F1EC] pb-4">
              <div>
                <p className="text-xs text-[#0B3B2E] font-semibold">
                  
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#111715]">
                  Your firm
                </h2>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-2 text-xs font-semibold"
              >
                <ShieldCheck className="w-4 h-4 text-[#D6C39A]" />
                Save Firm Branding
              </button>
            </div>

            {/* Live Masthead Crest Preview */}
            <div className="rounded-xl bg-[#0B3B2E] border border-[#164E3E] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-[#082B21] border border-[#0B3B2E]/60 flex items-center justify-center shadow-inner">
                  <span className="font-serif text-lg font-bold tracking-wider text-[#D6C39A]">
                    {(firmDraft.monogram || 'MV').slice(0, 3).toUpperCase()}
                  </span>
                </div>
                <div>
                  <div className="flex items-center gap-2.5">
                    <span className="font-serif text-lg font-bold text-[#F7F7F3]">
                      {firmDraft.firmName || 'Meridian Ventures'}
                    </span>
                    <span className="rounded-full bg-[#164E3E] border border-[#0B3B2E]/50 px-2.5 py-0.5 text-xs font-mono font-semibold text-[#D6C39A]">
                      {firmDraft.planBadge}
                    </span>
                  </div>
                  <div className="text-xs font-mono text-[#5F6B65]">
                    Live Masthead Preview · {workspaces.length} funds · votes needed: {firmDraft.icQuorumRequired}{' '}
                    Strong Yes Votes
                  </div>
                </div>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#082B21] border border-[#164E3E] px-3 py-1 text-xs font-mono text-[#D6C39A]">
                <Award className="w-3.5 h-3.5 text-[#D6C39A]" />
                White-Label Active
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
              <div className="md:col-span-5">
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Venture Firm Name
                </label>
                <input
                  type="text"
                  value={firmDraft.firmName}
                  onChange={(e) => setFirmDraft({ ...firmDraft, firmName: e.target.value })}
                  placeholder="e.g., Sequoia Heritage or Meridian Ventures"
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Monogram (2–3)
                </label>
                <input
                  type="text"
                  maxLength={3}
                  value={firmDraft.monogram}
                  onChange={(e) => setFirmDraft({ ...firmDraft, monogram: e.target.value.toUpperCase() })}
                  placeholder="MV"
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-bold text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Workspace Classification Label
                </label>
                <select
                  value={firmDraft.planBadge}
                  onChange={(e) => setFirmDraft({ ...firmDraft, planBadge: e.target.value })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3 py-2 text-xs font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                >
                  {PLAN_BADGES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                  Yes votes needed
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, teamRoster.length)}
                  value={firmDraft.icQuorumRequired}
                  onChange={(e) => setFirmDraft({ ...firmDraft, icQuorumRequired: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3 py-2 text-sm font-mono text-[#111715]"
                />
              </div>
            </div>
          </form>

          {/* Editable Firm Team & IC Partner Roster */}
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1EC] pb-4">
              <div>
                <p className="text-xs text-[#5F6B65] font-semibold">
                  Investment Committee &amp; Portfolio Ownership
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#111715]">
                  Your team ({teamRoster.length} Members)
                </h2>
                <p className="text-xs text-[#4E5A54]">
                  People here can vote on deals and look after companies.
                </p>
              </div>
            </div>

            {/* Existing Team Table */}
            <div className="overflow-x-auto border border-[#E2E4DD] rounded-xl">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F7F7F3] border-b border-[#E2E4DD] text-xs text-[#5F6B65]">
                  <tr>
                    <th className="px-4 py-3">Partner / Team Member</th>
                    <th className="px-3 py-3">Role</th>
                    <th className="px-3 py-3">Email</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0F1EC]">
                  {teamRoster.map((member) => (
                    <tr key={member.id} className="bg-white hover:bg-[#F7F7F3]/70">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-[#0B3B2E] text-[#D6C39A] font-mono text-xs font-bold flex items-center justify-center border border-[#0B3B2E]/40 shrink-0">
                            {member.initials}
                          </div>
                          <span className="font-semibold text-[#111715]">{member.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span className="inline-flex rounded-full bg-[#ECF3F0] border border-[#D6C39A] px-2.5 py-0.5 text-xs font-mono font-semibold text-[#0B3B2E]">
                          {member.role}
                        </span>
                      </td>
                      <td className="px-3 py-3 font-mono text-xs text-[#4E5A54]">{member.email}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleRemoveTeamMember(member.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-2.5 py-1 text-xs font-semibold text-[#B91C1C]"
                        >
                          <Trash2 className="w-3 h-3" /> Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Add New Team Member Form */}
            <form
              onSubmit={handleAddTeamMember}
              className="rounded-xl bg-[#F7F7F3] border border-[#E2E4DD] p-4 space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0B3B2E]">
                <UserPlus className="w-4 h-4 text-[#0B3B2E]" />
                Invite / Add Partner or Team Member
              </div>
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-3">
                  <label className="block text-xs text-[#5F6B65] mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={newMemberName}
                    onChange={(e) => {
                      setNewMemberName(e.target.value);
                      if (!newMemberInitials) {
                        // visual placeholder auto-derives on submit
                      }
                    }}
                    placeholder="e.g., Rohan Kapoor"
                    className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs text-[#111715] focus:border-[#0B3B2E] focus:outline-none"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs text-[#5F6B65] mb-1">Role</label>
                  <select
                    value={newMemberRole}
                    onChange={(e) => setNewMemberRole(e.target.value as TeamMemberRole)}
                    className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-2 text-xs text-[#111715]"
                  >
                    {TEAM_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3">
                  <label className="block text-xs text-[#5F6B65] mb-1">Work Email</label>
                  <input
                    type="email"
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    placeholder="rohan@fund.com"
                    className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs font-mono text-[#111715]"
                  />
                </div>

                <div className="md:col-span-1">
                  <label className="block text-xs text-[#5F6B65] mb-1">Initials</label>
                  <input
                    type="text"
                    maxLength={3}
                    value={newMemberInitials}
                    onChange={(e) => setNewMemberInitials(e.target.value.toUpperCase())}
                    placeholder={newMemberName ? deriveInitials(newMemberName) : 'RK'}
                    className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-2 text-xs font-bold text-[#111715]"
                  />
                </div>

                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3 py-2 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#D6C39A]" />
                    Add Member
                  </button>
                </div>
              </div>
            </form>
          </section>
        </div>
      ) : (
        /* AI MODELS (BYOK) TAB */
        <div className="space-y-6">
          <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-xs text-[#5F6B65] font-semibold">
                  Dual-Mode Execution Engine
                </p>
                <h2 className="font-serif text-xl font-semibold text-[#111715]">
                  Choose an AI model (optional)
                </h2>
                <p className="text-xs text-[#4E5A54] mt-1">
                  The sums never use AI. A model only helps with the wording, and your key is forgotten when you close this tab.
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
                        ? 'border-[#0B3B2E] bg-[#0B3B2E] text-[#F7F7F3]'
                        : 'border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white hover:border-[#0B3B2E] text-[#111715]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-mono ${
                          active ? 'bg-[#164E3E] text-[#D6C39A]' : 'bg-white border border-[#E2E4DD] text-[#5F6B65]'
                        }`}
                      >
                        {p.badge}
                      </span>
                      {active && <CheckCircle2 className="w-4 h-4 text-[#D6C39A]" />}
                    </div>
                    <div className="font-serif text-base font-semibold">{p.name}</div>
                    <p className={`text-xs leading-relaxed ${active ? 'text-[#DDE3DC]' : 'text-[#4E5A54]'}`}>
                      {p.desc}
                    </p>
                    <div className={`text-xs font-mono pt-1 ${active ? 'text-[#D6C39A]' : 'text-[#5F6B65]'}`}>
                      Model: {p.defaultModel}
                    </div>
                  </button>
                );
              })}
            </div>

            {llmDraft.provider !== 'local' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[#F0F1EC]">
                <div>
                  <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                    {llmDraft.provider.toUpperCase()} API Key (Session-Only · Never Logged)
                  </label>
                  <div className="relative">
                    <KeyRound className="w-4 h-4 text-[#5F6B65] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      value={llmDraft.apiKey || ''}
                      onChange={(e) => handleSaveLlm({ ...llmDraft, apiKey: e.target.value })}
                      placeholder={`Paste ${llmDraft.provider.toUpperCase()} key...`}
                      className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] pl-9 pr-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                    Model Identifier Override
                  </label>
                  <input
                    type="text"
                    value={llmDraft.model || ''}
                    onChange={(e) => handleSaveLlm({ ...llmDraft, model: e.target.value })}
                    placeholder={PROVIDER_META.find((m) => m.id === llmDraft.provider)?.defaultModel}
                    className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F0F1EC]">
              <button
                type="button"
                disabled={testingModel}
                onClick={handleTestConnectivity}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] disabled:opacity-60 text-[#F7F7F3] px-4 py-2.5 text-xs font-semibold transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#D6C39A]" />
                {testingModel ? 'Testing…' : 'Test Model Connectivity'}
              </button>

              {testResult && (
                <div
                  className={`flex-1 min-w-[260px] rounded-lg border px-3.5 py-2 text-xs flex items-center justify-between gap-2 ${
                    testResult.ok
                      ? 'bg-[#ECF3F0] border-[#B9CFC6] text-[#15803D]'
                      : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                  }`}
                >
                  <span className="font-medium">{testResult.message}</span>
                  {testResult.latencyMs !== undefined && (
                    <span className="font-mono text-xs shrink-0">{testResult.latencyMs}ms</span>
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
