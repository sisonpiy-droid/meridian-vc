'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Briefcase,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Command,
  Cpu,
  FileSearch,
  FlaskConical,
  FolderKanban,
  GitCompareArrows,
  Info,
  KeyRound,
  Layers,
  Menu,
  Network,
  Plug,
  Plus,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Users,
  Webhook,
  X,
} from 'lucide-react';
import {
  buildDefaultFundWorkspaces,
  DEFAULT_FIRM_IDENTITY,
  DEFAULT_TEAM_ROSTER,
  DEFAULT_WEBHOOK_CONFIG,
} from '@/lib/vc/presets';
import {
  loadActiveWorkspaceId,
  loadFirmIdentity,
  loadFundWorkspaces,
  loadHasWorked,
  loadOnboardingMeta,
  loadSessionLlmConfig,
  loadTeamRoster,
  loadWebhookConfig,
  loadWebhookLogs,
  normalizeDealVoteKey,
  resetAllWorkspaceData,
  saveActiveWorkspaceId,
  saveFirmIdentity,
  saveFundWorkspaces,
  saveHasWorked,
  saveOnboardingMeta,
  saveSessionLlmConfig,
  saveTeamRoster,
  saveWebhookConfig,
  saveWebhookLogs,
} from '@/lib/storage';
import type {
  DealInput,
  DiligenceResult,
  EvalReport,
  FirmIdentity,
  FundProfile,
  FundWorkspace,
  LlmConfig,
  OnboardingProgressMeta,
  PartnerIcVote,
  PortfolioAnalysisResult,
  PortfolioCompany,
  TeamMember,
  WebhookConfig,
  WebhookDeliveryLog,
} from '@/lib/vc/types';
import { ArchitectureView } from './ArchitectureView';
import { AscensionDiligenceStudio } from './AscensionDiligenceStudio';
import { AscensionV3Workspace } from './AscensionV3Workspace';
import { CommandPalette } from './CommandPalette';
import { CreateFundModal } from './CreateFundModal';
import { DecisionGraphV4View } from './DecisionGraphV4View';
import { FinancialForensicsV4View } from './FinancialForensicsV4View';
import { formatMoneyM } from './formatters';
import { FounderPortalManagerView } from './FounderPortalManagerView';
import { FundConstructionLabView } from './FundConstructionLabView';
import { HowToUseView } from './HowToUseView';
import { IcDiligenceView } from './IcDiligenceView';
import { InstitutionalMemoryV4View } from './InstitutionalMemoryV4View';
import { IntegrationsView } from './IntegrationsView';
import type { NavGroupId, WorkspaceView } from './navTypes';
import { AscensionPlatformDock, type PlatformTheme } from './platform/AscensionPlatformDock';
import { PortfolioInterventionsV4View } from './PortfolioInterventionsV4View';
import { PortfolioReserveView } from './PortfolioReserveView';
import { ProviderCenterV4View } from './ProviderCenterV4View';
import { ResearchEvalsView } from './ResearchEvalsView';
import { type SettingsSubTab, SettingsView } from './SettingsView';
import type { UxLayer } from '@/lib/platform/types';

const MERIDIAN_PLATFORM_THEME: PlatformTheme = {
  mode: 'light',
  accentBg: 'bg-[#0E1A36]',
  accentText: 'text-[#FBFBFC]',
  accentBorder: 'border-[#4A67E8]',
  panelBg: 'bg-[#FBFBFC]/95',
  cardBg: 'bg-[#FFFFFF]',
  borderColor: 'border-[#D9DCE5]',
  primaryText: 'text-[#121A2E]',
  mutedText: 'text-[#4D5670]',
};

interface MeridianAppProps {
  evalReport: EvalReport;
}

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'warn';
}

interface NavItemDef {
  id: WorkspaceView;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SECTION_29_GROUPS: Array<{
  id: NavGroupId;
  label: string;
  defaultView: WorkspaceView;
  items: NavItemDef[];
}> = [
  {
    id: 'deals',
    label: 'Deals',
    defaultView: 'deal-rooms',
    items: [
      { id: 'deal-rooms', label: 'Deal Rooms (10-Tab OS)', icon: FolderKanban },
      { id: 'ic', label: 'Quick IC Screen', icon: ShieldCheck },
      { id: 'founder-portal', label: 'Founder Portal', icon: KeyRound },
    ],
  },
  {
    id: 'research',
    label: 'Research & Decisions',
    defaultView: 'forensics',
    items: [
      { id: 'forensics', label: 'Financial Forensics', icon: FileSearch },
      { id: 'decision-graph', label: 'Decision Graph', icon: Network },
      { id: 'studio', label: 'Deep Lab & Handoff', icon: FlaskConical },
    ],
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    defaultView: 'portfolio',
    items: [
      { id: 'portfolio', label: 'Portfolio & Reserves', icon: Briefcase },
      { id: 'interventions', label: 'Interventions & Drift', icon: ClipboardCheck },
      { id: 'fund-lab', label: 'Fund Construction Lab', icon: Calculator },
    ],
  },
  {
    id: 'admin',
    label: 'Knowledge & Administration',
    defaultView: 'memory',
    items: [
      { id: 'memory', label: 'Institutional Memory', icon: BookMarked },
      { id: 'providers', label: 'Providers & Readiness', icon: Plug },
      { id: 'integrations', label: 'Webhooks', icon: Webhook },
      { id: 'evals', label: 'AI Trust & Evals', icon: BarChart3 },
      { id: 'architecture', label: 'Architecture', icon: Cpu },
      { id: 'settings', label: 'Settings & Team', icon: Settings },
    ],
  },
];

function resolveGroupForView(view: WorkspaceView): NavGroupId {
  for (const grp of SECTION_29_GROUPS) {
    if (grp.items.some((i) => i.id === view)) return grp.id;
  }
  return 'deals';
}

export function MeridianApp({ evalReport }: MeridianAppProps) {
  const initialDefaults = useMemo(() => buildDefaultFundWorkspaces(), []);

  const [hydrated, setHydrated] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>('guide');
  const [hasWorked, setHasWorked] = useState(false);
  const [onboardingMeta, setOnboardingMeta] = useState<OnboardingProgressMeta>({
    brandedFund: false,
    invitedTeamOrSlack: false,
  });

  // Multi-Fund SaaS State
  const [workspaces, setWorkspaces] = useState<FundWorkspace[]>(initialDefaults);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>(initialDefaults[0].id);
  const [firmIdentity, setFirmIdentity] = useState<FirmIdentity>(DEFAULT_FIRM_IDENTITY);
  const [teamRoster, setTeamRoster] = useState<TeamMember[]>(DEFAULT_TEAM_ROSTER);

  const [activeDiligence, setActiveDiligence] = useState<DiligenceResult | null>(null);
  const [pendingDealInput, setPendingDealInput] = useState<DealInput | null>(null);

  const [diligenceRunning, setDiligenceRunning] = useState(false);
  const [diligenceError, setDiligenceError] = useState<string | null>(null);

  const [portfolioAnalysis, setPortfolioAnalysis] = useState<PortfolioAnalysisResult | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [selectedPortfolioCompanyId, setSelectedPortfolioCompanyId] = useState<string | null>(null);
  const [openUpdateDrawerToken, setOpenUpdateDrawerToken] = useState(0);

  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig>(DEFAULT_WEBHOOK_CONFIG);
  const [webhookLogs, setWebhookLogs] = useState<WebhookDeliveryLog[]>([]);
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({ provider: 'local', apiKey: '', model: '' });

  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('fund');
  const [fundDropdownOpen, setFundDropdownOpen] = useState(false);
  const [createFundOpen, setCreateFundOpen] = useState(false);
  const [cmdKOpen, setCmdKOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [uxLayer, setUxLayer] = useState<UxLayer>('executive');
  const [studioFocus, setStudioFocus] = useState<{
    name: string;
    entityId?: string;
    summary: string;
  } | null>(null);

  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fundDropdownRef = useRef<HTMLDivElement>(null);

  const activeGroupId = useMemo(() => resolveGroupForView(activeView), [activeView]);
  const activeGroup = useMemo(
    () => SECTION_29_GROUPS.find((g) => g.id === activeGroupId) || SECTION_29_GROUPS[0],
    [activeGroupId]
  );

  // Derived active workspace slices
  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || workspaces[0],
    [workspaces, activeWorkspaceId]
  );

  const fundProfile = activeWorkspace.fundProfile;
  const portfolio = activeWorkspace.portfolio;
  const diligenceHistory = activeWorkspace.diligenceHistory;
  const icVotes = activeWorkspace.icVotes;
  const winnerWeightPct = activeWorkspace.winnerWeightPct;

  const notify = useCallback((message: string, tone: 'success' | 'info' | 'warn' = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 4600);
  }, []);

  const markActivated = useCallback(() => {
    setHasWorked(true);
    saveHasWorked(true);
  }, []);

  const markOnboardingFlag = useCallback((patch: Partial<OnboardingProgressMeta>) => {
    setOnboardingMeta((prev) => {
      const next = { ...prev, ...patch };
      saveOnboardingMeta(next);
      return next;
    });
  }, []);

  const updateActiveWorkspace = useCallback(
    (updater: (ws: FundWorkspace) => FundWorkspace) => {
      setWorkspaces((prev) => {
        const next = prev.map((ws) => (ws.id === activeWorkspaceId ? updater(ws) : ws));
        saveFundWorkspaces(next);
        return next;
      });
    },
    [activeWorkspaceId]
  );

  // Hydrate persisted multi-fund workspace from localStorage / sessionStorage
  useEffect(() => {
    const worked = loadHasWorked();
    const loadedWorkspaces = loadFundWorkspaces();
    const loadedActiveId = loadActiveWorkspaceId(loadedWorkspaces);
    const loadedFirm = loadFirmIdentity();
    const loadedTeam = loadTeamRoster();
    const loadedMeta = loadOnboardingMeta();
    const whCfg = loadWebhookConfig();
    const whLogs = loadWebhookLogs();
    const llm = loadSessionLlmConfig();

    const activeWs = loadedWorkspaces.find((w) => w.id === loadedActiveId) || loadedWorkspaces[0];

    setHasWorked(worked);
    setActiveView(worked ? 'deal-rooms' : 'guide');
    setWorkspaces(loadedWorkspaces);
    setActiveWorkspaceId(activeWs.id);
    setFirmIdentity(loadedFirm);
    setTeamRoster(loadedTeam);
    setOnboardingMeta(loadedMeta);
    setActiveDiligence(activeWs.diligenceHistory[0] || null);
    setSelectedPortfolioCompanyId(activeWs.portfolio[0]?.id || null);
    setWebhookConfig(whCfg);
    setWebhookLogs(whLogs);
    setLlmConfig(llm);
    setHydrated(true);
  }, []);

  // Close fund dropdown on click outside / Escape
  useEffect(() => {
    if (!fundDropdownOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (fundDropdownRef.current && !fundDropdownRef.current.contains(e.target as Node)) {
        setFundDropdownOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFundDropdownOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [fundDropdownOpen]);

  // Global Cmd+K / Ctrl+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdKOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Fetch Portfolio Analysis (live calculation via POST /api/portfolio)
  const fetchPortfolioAnalysis = useCallback(
    async (params: {
      fund: FundProfile;
      companies: PortfolioCompany[];
      weight: number;
      llm: LlmConfig;
      rawUpdateEmail?: string;
      targetCompanyId?: string;
    }) => {
      setPortfolioLoading(true);
      setPortfolioError(null);
      try {
        const res = await fetch('/api/portfolio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fundProfile: params.fund,
            companies: params.companies,
            winnerWeightPct: params.weight,
            rawUpdateEmail: params.rawUpdateEmail,
            targetCompanyId: params.targetCompanyId,
            llmConfig: params.llm,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || `Portfolio API error (HTTP ${res.status})`);
        }
        const data = (await res.json()) as PortfolioAnalysisResult & {
          updatedCompany?: PortfolioCompany;
        };
        setPortfolioAnalysis(data);
        return data;
      } catch (err) {
        setPortfolioError(err instanceof Error ? err.message : 'Failed to analyze portfolio.');
        return null;
      } finally {
        setPortfolioLoading(false);
      }
    },
    []
  );

  // Debounced auto-refresh of portfolio analysis whenever active fund, portfolio, or winner slider changes
  useEffect(() => {
    if (!hydrated) return;
    const t = setTimeout(() => {
      void fetchPortfolioAnalysis({
        fund: fundProfile,
        companies: portfolio,
        weight: winnerWeightPct,
        llm: llmConfig,
      });
    }, 120);
    return () => clearTimeout(t);
  }, [hydrated, activeWorkspaceId, fundProfile, portfolio, winnerWeightPct, llmConfig, fetchPortfolioAnalysis]);

  const activePortfolioLessons = useMemo(
    () => portfolioAnalysis?.activePortfolioLessons || [],
    [portfolioAnalysis]
  );

  const remainingReserveM = useMemo(() => {
    if (portfolioAnalysis?.reservePlan) {
      return portfolioAnalysis.reservePlan.totalReservePoolM;
    }
    return Number(((fundProfile.fundSizeM * fundProfile.reserveRatioPct) / 100).toFixed(1));
  }, [portfolioAnalysis, fundProfile.fundSizeM, fundProfile.reserveRatioPct]);

  const checklistStatus = useMemo(
    () => ({
      brandedFund:
        onboardingMeta.brandedFund ||
        workspaces.length > 2 ||
        firmIdentity.firmName !== DEFAULT_FIRM_IDENTITY.firmName ||
        firmIdentity.monogram !== DEFAULT_FIRM_IDENTITY.monogram,
      ranFirstWork: hasWorked || workspaces.some((w) => w.diligenceHistory.length > 0),
      teamOrSlackReady:
        onboardingMeta.invitedTeamOrSlack ||
        teamRoster.length !== DEFAULT_TEAM_ROSTER.length ||
        webhookLogs.length > 0 ||
        webhookConfig.url !== DEFAULT_WEBHOOK_CONFIG.url,
    }),
    [
      onboardingMeta,
      workspaces,
      firmIdentity,
      hasWorked,
      teamRoster.length,
      webhookLogs.length,
      webhookConfig.url,
    ]
  );

  // Switch Fund Workspace cleanly
  const handleSwitchWorkspace = useCallback(
    (workspaceId: string) => {
      const target = workspaces.find((w) => w.id === workspaceId);
      if (!target) return;
      setActiveWorkspaceId(target.id);
      saveActiveWorkspaceId(target.id);
      setActiveDiligence(target.diligenceHistory[0] || null);
      setSelectedPortfolioCompanyId(target.portfolio[0]?.id || null);
      setFundDropdownOpen(false);
      notify(
        `Switched active fund to ${target.fundProfile.fundName} (${formatMoneyM(
          target.fundProfile.fundSizeM,
          target.fundProfile.currency,
          0
        )} · ${target.portfolio.length} holdings).`,
        'info'
      );
    },
    [workspaces, notify]
  );

  const handleCreateFund = useCallback(
    (newWorkspace: FundWorkspace) => {
      markOnboardingFlag({ brandedFund: true });
      setWorkspaces((prev) => {
        const next = [newWorkspace, ...prev];
        saveFundWorkspaces(next);
        return next;
      });
      setActiveWorkspaceId(newWorkspace.id);
      saveActiveWorkspaceId(newWorkspace.id);
      setActiveDiligence(null);
      setSelectedPortfolioCompanyId(newWorkspace.portfolio[0]?.id || null);
      notify(
        `Created isolated workspace "${newWorkspace.fundProfile.fundName}" (${formatMoneyM(
          newWorkspace.fundProfile.fundSizeM,
          newWorkspace.fundProfile.currency,
          0
        )}).`,
        'success'
      );
    },
    [markOnboardingFlag, notify]
  );

  const handleDeleteWorkspace = useCallback(
    (workspaceId: string) => {
      if (workspaces.length <= 1) {
        notify('At least one active fund workspace is required.', 'warn');
        return;
      }
      const target = workspaces.find((w) => w.id === workspaceId);
      const remaining = workspaces.filter((w) => w.id !== workspaceId);
      setWorkspaces(remaining);
      saveFundWorkspaces(remaining);

      if (activeWorkspaceId === workspaceId && remaining[0]) {
        setActiveWorkspaceId(remaining[0].id);
        saveActiveWorkspaceId(remaining[0].id);
        setActiveDiligence(remaining[0].diligenceHistory[0] || null);
        setSelectedPortfolioCompanyId(remaining[0].portfolio[0]?.id || null);
      }
      notify(`Removed fund workspace "${target?.fundProfile.fundName || 'Fund'}".`, 'info');
    },
    [workspaces, activeWorkspaceId, notify]
  );

  // Run single IC Diligence via POST /api/diligence
  const handleRunDiligence = useCallback(
    async (deal: DealInput): Promise<DiligenceResult | null> => {
      markActivated();
      setDiligenceRunning(true);
      setDiligenceError(null);
      try {
        const res = await fetch('/api/diligence', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            deal,
            fundProfile,
            activePortfolioLessons,
            llmConfig,
          }),
        });
        if (!res.ok) {
          const errData = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errData.error || `Diligence API error (HTTP ${res.status})`);
        }
        const result = (await res.json()) as DiligenceResult;
        setActiveDiligence(result);
        updateActiveWorkspace((ws) => ({
          ...ws,
          diligenceHistory: [
            result,
            ...ws.diligenceHistory.filter((r) => r.runId !== result.runId),
          ].slice(0, 20),
        }));
        notify(
          `IC Dossier ready: ${result.deal.companyName} (${result.scores.compositeScore}/100 · ${result.icDecision.replace(/_/g, ' ')})`,
          'success'
        );
        return result;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'IC Diligence pipeline failed.';
        setDiligenceError(msg);
        notify(msg, 'warn');
        return null;
      } finally {
        setDiligenceRunning(false);
      }
    },
    [fundProfile, activePortfolioLessons, llmConfig, markActivated, updateActiveWorkspace, notify]
  );

  // Partner IC Voting handlers (persisted per deal per fund workspace)
  const handleCastIcVote = useCallback(
    (dealKey: string, vote: PartnerIcVote) => {
      markActivated();
      updateActiveWorkspace((ws) => {
        const existing = ws.icVotes[dealKey] || [];
        const updated = [
          ...existing.filter((v) => v.partnerId !== vote.partnerId),
          vote,
        ];
        return {
          ...ws,
          icVotes: {
            ...ws.icVotes,
            [dealKey]: updated,
          },
        };
      });
      notify(
        `${vote.partnerName} voted ${vote.vote.replace(/_/g, ' ')} on IC Ledger.`,
        vote.vote === 'STRONG_YES' ? 'success' : vote.vote === 'PASS' ? 'warn' : 'info'
      );
    },
    [markActivated, updateActiveWorkspace, notify]
  );

  const handleClearIcVote = useCallback(
    (dealKey: string, partnerId: string) => {
      updateActiveWorkspace((ws) => {
        const existing = ws.icVotes[dealKey] || [];
        return {
          ...ws,
          icVotes: {
            ...ws.icVotes,
            [dealKey]: existing.filter((v) => v.partnerId !== partnerId),
          },
        };
      });
    },
    [updateActiveWorkspace]
  );

  // Killer Closed-Loop CTA: Commit Check & Onboard to Portfolio
  const handleCommitToPortfolio = useCallback(
    (result: DiligenceResult) => {
      markActivated();
      const base = result.proposedBaseline;
      const deal = result.deal;
      const newId = `port-ic-${Date.now()}`;
      const mrrK = Math.max(10, Math.round((deal.arrM * 1000) / 12));

      // Auto-assign Partner Lead from first Strong Yes voter or Managing Partner
      const dealKey = normalizeDealVoteKey(deal.companyName);
      const votes = icVotes[dealKey] || [];
      const championVote = votes.find((v) => v.vote === 'STRONG_YES');
      const assignedLead =
        teamRoster.find((m) => m.id === championVote?.partnerId) || teamRoster[0];

      const onboarded: PortfolioCompany = {
        id: newId,
        companyName: deal.companyName,
        sector: deal.sector,
        stage: deal.stage,
        websiteUrl: deal.companyUrl,
        investedM: base.checkSizeM,
        currentValuationM: Number((deal.preMoneyValuationM + base.checkSizeM).toFixed(2)),
        ownershipPct: base.entryOwnershipPct,
        mrrK,
        momGrowthPct: base.targetArrGrowthMoMPct,
        grossMarginPct: deal.grossMarginPct,
        netContributionMarginPct: deal.netContributionMarginPct,
        monthlyBurnK: deal.monthlyBurnK,
        cashOnHandM: Number((deal.cashOnHandM + base.checkSizeM).toFixed(2)),
        nrrPct:
          deal.retentionModel === 'saas-recurring'
            ? 122
            : deal.retentionModel === 'consumable-repeat'
            ? 112
            : 102,
        headcount: Math.max(8, Math.round(deal.monthlyBurnK / 8)),
        partnerLeadId: assignedLead?.id,
        partnerLeadName: assignedLead?.name,
        latestUpdateText: `IC Committed (${new Date().toISOString().slice(0, 10)}): Check ${formatMoneyM(
          base.checkSizeM,
          fundProfile.currency,
          1
        )} at ${formatMoneyM(deal.preMoneyValuationM, fundProfile.currency, 1)} pre-money (${base.entryOwnershipPct.toFixed(
          1
        )}% ownership). Lead: ${assignedLead?.name || 'IC'}. Baseline locked: GM ${
          base.targetGrossMarginPct
        }%, Net CM ${base.targetNetContributionPct}%, Burn Multiple <= ${base.targetBurnMultiple}x.`,
        lastUpdatedAt: new Date().toISOString(),
        source: 'ic-committed',
        underwriting: base,
      };

      updateActiveWorkspace((ws) => ({
        ...ws,
        portfolio: [onboarded, ...ws.portfolio],
        fundProfile: {
          ...ws.fundProfile,
          deployedCapitalM: Number((ws.fundProfile.deployedCapitalM + base.checkSizeM).toFixed(2)),
        },
      }));

      setSelectedPortfolioCompanyId(newId);
      setActiveView('portfolio');

      notify(
        `Committed ${formatMoneyM(base.checkSizeM, fundProfile.currency, 1)} to ${deal.companyName} (Lead: ${
          assignedLead?.name || 'Partner'
        }) — UnderwritingBaseline locked!`,
        'success'
      );
    },
    [icVotes, teamRoster, fundProfile.currency, markActivated, updateActiveWorkspace, notify]
  );

  // Ingest Messy Founder Update Email
  const handleIngestFounderUpdate = useCallback(
    async (companyId: string, rawEmailText: string) => {
      markActivated();
      const res = await fetchPortfolioAnalysis({
        fund: fundProfile,
        companies: portfolio,
        weight: winnerWeightPct,
        llm: llmConfig,
        rawUpdateEmail: rawEmailText,
        targetCompanyId: companyId,
      });

      if (res?.updatedCompany) {
        const updated = res.updatedCompany;
        updateActiveWorkspace((ws) => ({
          ...ws,
          portfolio: ws.portfolio.map((c) => (c.id === updated.id ? updated : c)),
        }));
        setSelectedPortfolioCompanyId(updated.id);

        const missingCount = res.extractedUpdate?.missingDisclosures.length ?? 0;
        notify(
          missingCount > 0
            ? `Parsed ${updated.companyName} update — flagged ${missingCount} missing financial disclosure(s)!`
            : `Updated ${updated.companyName} from founder email & refreshed underwriting drift.`,
          missingCount > 0 ? 'warn' : 'success'
        );
      }
    },
    [fetchPortfolioAnalysis, fundProfile, portfolio, winnerWeightPct, llmConfig, markActivated, updateActiveWorkspace, notify]
  );

  // Manual 1-Click Add Portfolio Company
  const handleAddPortfolioCompany = useCallback(
    (company: PortfolioCompany) => {
      markActivated();
      updateActiveWorkspace((ws) => ({
        ...ws,
        portfolio: [company, ...ws.portfolio],
        fundProfile: {
          ...ws.fundProfile,
          deployedCapitalM: Number((ws.fundProfile.deployedCapitalM + company.investedM).toFixed(2)),
        },
      }));
      setSelectedPortfolioCompanyId(company.id);
      notify(
        `Added ${company.companyName} to ${fundProfile.fundName} (Lead: ${company.partnerLeadName || 'Assigned'}).`,
        'success'
      );
    },
    [markActivated, updateActiveWorkspace, fundProfile.fundName, notify]
  );

  // Reassign Partner Lead on any portfolio company
  const handleAssignPartnerLead = useCallback(
    (companyId: string, partnerId: string) => {
      const member = teamRoster.find((m) => m.id === partnerId);
      updateActiveWorkspace((ws) => ({
        ...ws,
        portfolio: ws.portfolio.map((c) =>
          c.id === companyId
            ? {
                ...c,
                partnerLeadId: member?.id,
                partnerLeadName: member?.name,
              }
            : c
        ),
      }));
      notify(
        member ? `Assigned ${member.name} as Partner Lead.` : 'Cleared Partner Lead assignment.',
        'info'
      );
    },
    [teamRoster, updateActiveWorkspace, notify]
  );

  // Home Quick-Launch handlers (always mark activated immediately!)
  const handleQuickLaunchCustomDeal = useCallback(
    (deal: DealInput) => {
      markActivated();
      setPendingDealInput({ ...deal });
      setActiveView('ic');
      void handleRunDiligence({ ...deal });
    },
    [markActivated, handleRunDiligence]
  );

  const handleQuickLaunchStarterDeal = useCallback(
    (deal: DealInput) => {
      markActivated();
      setPendingDealInput({ ...deal });
      setActiveView('ic');
      void handleRunDiligence({ ...deal });
    },
    [markActivated, handleRunDiligence]
  );

  const handleQuickLaunchFounderUpdate = useCallback(() => {
    markActivated();
    setActiveView('portfolio');
    setOpenUpdateDrawerToken((n) => n + 1);
  }, [markActivated]);

  // Settings & Workspace Mutations
  const handleUpdateFundProfile = useCallback(
    (next: FundProfile) => {
      markOnboardingFlag({ brandedFund: true });
      updateActiveWorkspace((ws) => ({ ...ws, fundProfile: next }));
    },
    [markOnboardingFlag, updateActiveWorkspace]
  );

  const handleUpdateFirmIdentity = useCallback(
    (next: FirmIdentity) => {
      markOnboardingFlag({ brandedFund: true });
      setFirmIdentity(next);
      saveFirmIdentity(next);
    },
    [markOnboardingFlag]
  );

  const handleUpdateTeamRoster = useCallback(
    (next: TeamMember[]) => {
      markOnboardingFlag({ invitedTeamOrSlack: true });
      setTeamRoster(next);
      saveTeamRoster(next);
    },
    [markOnboardingFlag]
  );

  const handleChangeWinnerWeight = useCallback(
    (weight: number) => {
      updateActiveWorkspace((ws) => ({ ...ws, winnerWeightPct: weight }));
    },
    [updateActiveWorkspace]
  );

  const handleUpdateLlmConfig = useCallback((next: LlmConfig) => {
    setLlmConfig(next);
    saveSessionLlmConfig(next);
  }, []);

  const handleImportPortfolioCompanies = useCallback(
    (imported: PortfolioCompany[]) => {
      markActivated();
      const lead = teamRoster[0];
      const enriched = imported.map((c) => ({
        ...c,
        partnerLeadId: c.partnerLeadId || lead?.id,
        partnerLeadName: c.partnerLeadName || lead?.name,
      }));
      updateActiveWorkspace((ws) => ({
        ...ws,
        portfolio: [...enriched, ...ws.portfolio],
      }));
      if (enriched[0]) setSelectedPortfolioCompanyId(enriched[0].id);
    },
    [teamRoster, markActivated, updateActiveWorkspace]
  );

  const handleRemoveCompany = useCallback(
    (companyId: string) => {
      updateActiveWorkspace((ws) => {
        const next = ws.portfolio.filter((c) => c.id !== companyId);
        if (selectedPortfolioCompanyId === companyId) {
          setSelectedPortfolioCompanyId(next[0]?.id || null);
        }
        return { ...ws, portfolio: next };
      });
      notify('Removed company from portfolio ledger.', 'info');
    },
    [selectedPortfolioCompanyId, updateActiveWorkspace, notify]
  );

  const handleImportWorkspace = useCallback(
    (data: {
      fundProfile?: FundProfile;
      portfolio?: PortfolioCompany[];
      webhookConfig?: WebhookConfig;
      firmIdentity?: FirmIdentity;
      teamRoster?: TeamMember[];
      workspaces?: FundWorkspace[];
    }) => {
      if (data.firmIdentity) {
        setFirmIdentity(data.firmIdentity);
        saveFirmIdentity(data.firmIdentity);
      }
      if (data.teamRoster && data.teamRoster.length > 0) {
        setTeamRoster(data.teamRoster);
        saveTeamRoster(data.teamRoster);
      }
      if (data.workspaces && data.workspaces.length > 0) {
        setWorkspaces(data.workspaces);
        saveFundWorkspaces(data.workspaces);
        setActiveWorkspaceId(data.workspaces[0].id);
        saveActiveWorkspaceId(data.workspaces[0].id);
        setActiveDiligence(data.workspaces[0].diligenceHistory[0] || null);
        setSelectedPortfolioCompanyId(data.workspaces[0].portfolio[0]?.id || null);
      } else if (data.fundProfile || data.portfolio) {
        updateActiveWorkspace((ws) => ({
          ...ws,
          fundProfile: data.fundProfile || ws.fundProfile,
          portfolio: data.portfolio && data.portfolio.length > 0 ? data.portfolio : ws.portfolio,
        }));
      }
      if (data.webhookConfig) {
        setWebhookConfig(data.webhookConfig);
        saveWebhookConfig(data.webhookConfig);
      }
    },
    [updateActiveWorkspace]
  );

  const handleResetOnboarding = useCallback(() => {
    setHasWorked(false);
    saveHasWorked(false);
    setOnboardingMeta({ brandedFund: false, invitedTeamOrSlack: false });
    saveOnboardingMeta({ brandedFund: false, invitedTeamOrSlack: false });
    setActiveView('guide');
    notify('Onboarding reset — How to Use is now your default landing page.', 'info');
  }, [notify]);

  const handleResetDefaults = useCallback(() => {
    resetAllWorkspaceData();
    const freshWorkspaces = buildDefaultFundWorkspaces();
    setHasWorked(false);
    setOnboardingMeta({ brandedFund: false, invitedTeamOrSlack: false });
    setWorkspaces(freshWorkspaces);
    setActiveWorkspaceId(freshWorkspaces[0].id);
    setFirmIdentity(DEFAULT_FIRM_IDENTITY);
    setTeamRoster(DEFAULT_TEAM_ROSTER);
    setActiveDiligence(null);
    setSelectedPortfolioCompanyId(freshWorkspaces[0].portfolio[0]?.id || null);
    setWebhookConfig(DEFAULT_WEBHOOK_CONFIG);
    setWebhookLogs([]);
    setLlmConfig({ provider: 'local', apiKey: '', model: '' });
    setActiveView('guide');
    notify('Workspace reset to default Multi-Fund MeridianVC setup.', 'info');
  }, [notify]);

  const handleUpdateWebhookConfig = useCallback(
    (cfg: WebhookConfig) => {
      markOnboardingFlag({ invitedTeamOrSlack: true });
      setWebhookConfig(cfg);
      saveWebhookConfig(cfg);
    },
    [markOnboardingFlag]
  );

  const handleAppendWebhookLog = useCallback(
    (log: WebhookDeliveryLog) => {
      markOnboardingFlag({ invitedTeamOrSlack: true });
      setWebhookLogs((prev) => {
        const next = [log, ...prev].slice(0, 30);
        saveWebhookLogs(next);
        return next;
      });
    },
    [markOnboardingFlag]
  );

  const handleClearWebhookLogs = useCallback(() => {
    setWebhookLogs([]);
    saveWebhookLogs([]);
  }, []);

  const navigate = useCallback((view: WorkspaceView) => {
    setActiveView(view);
    setMobileDrawerOpen(false);
  }, []);

  const openSettingsTab = useCallback((tab: SettingsSubTab) => {
    setSettingsSubTab(tab);
    setActiveView('settings');
    setMobileDrawerOpen(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F2F4F8] text-[#121A2E] overflow-x-clip">
      {/* =================================================================== */}
      {/* DEEP FOREST INSTITUTIONAL MASTHEAD + MULTI-FUND SWITCHER            */}
      {/* =================================================================== */}
      <header className="bg-[#0E1A36] text-[#FBFBFC] border-b border-[#1C233D] relative z-40">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Left: White-Label Firm Crest + Multi-Fund Workspace Switcher */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#D3D6DE] hover:bg-[#1C2A52] hover:text-white"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigate('guide')}
              className="flex items-center gap-2.5 text-left group shrink-0 lg:hidden"
            >
              {/* White-Label Brass Monogram Crest */}
              <div className="w-9 h-9 rounded-lg bg-[#1C2A52] border border-[#4A67E8]/60 flex items-center justify-center shrink-0 shadow-inner">
                <span className="font-serif text-sm font-bold tracking-wider text-[#8EA2F7]">
                  {firmIdentity.monogram}
                </span>
              </div>
              <div className="hidden sm:block">
                <div className="flex items-center gap-2">
                  <span className="font-serif text-base font-bold tracking-tight text-[#FBFBFC]">
                    {firmIdentity.firmName}
                  </span>
                  <span className="hidden md:inline-flex rounded-full bg-[#1C2A52] border border-[#4A67E8]/45 px-2 py-0.5 text-[9px] font-mono font-semibold text-[#B8C4F5]">
                    Ascension V4
                  </span>
                </div>
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8E94A6]">
                  MeridianVC · Institutional Venture OS
                </div>
              </div>
            </button>

            <span className="hidden sm:inline-block h-6 w-px bg-[#222B4B] mx-1" />

            {/* Crisp Multi-Fund Switcher Dropdown */}
            <div ref={fundDropdownRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => setFundDropdownOpen((v) => !v)}
                aria-expanded={fundDropdownOpen}
                aria-haspopup="listbox"
                className="inline-flex items-center gap-2 rounded-lg border border-[#263154] bg-[#0B0F1A] hover:border-[#4A67E8] px-3 py-1.5 text-left transition-colors max-w-[230px] sm:max-w-[270px]"
              >
                <Layers className="w-3.5 h-3.5 text-[#8EA2F7] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#FBFBFC] truncate leading-tight">
                    {fundProfile.fundName}
                  </div>
                  <div className="text-[10px] font-mono text-[#A6ABBC] leading-tight">
                    {formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)} · {fundProfile.stageFocus} ·{' '}
                    {portfolio.length} cos
                  </div>
                </div>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#8EA2F7] shrink-0 transition-transform ${
                    fundDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {fundDropdownOpen && (
                <div className="absolute left-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-[#0A0D17] border border-[#263154] shadow-2xl overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-[#1B223B] flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#B8C4F5] font-semibold">
                      Switch Fund Workspace ({workspaces.length})
                    </span>
                    <span className="text-[10px] font-mono text-[#8E94A6]">Isolated Ledgers</span>
                  </div>
                  <div className="max-h-64 overflow-y-auto p-1.5 space-y-1">
                    {workspaces.map((ws) => {
                      const isActive = ws.id === activeWorkspaceId;
                      return (
                        <button
                          key={ws.id}
                          type="button"
                          onClick={() => handleSwitchWorkspace(ws.id)}
                          className={`w-full text-left rounded-lg px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                            isActive
                              ? 'bg-[#1C2A52] border border-[#4A67E8]/50 text-[#FBFBFC]'
                              : 'hover:bg-[#121728] text-[#D3D6DE]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{ws.fundProfile.fundName}</div>
                            <div className="text-[10px] font-mono text-[#9BA0B0] mt-0.5">
                              {formatMoneyM(ws.fundProfile.fundSizeM, ws.fundProfile.currency, 0)} ·{' '}
                              {ws.fundProfile.stageFocus} · {ws.portfolio.length} cos · {ws.diligenceHistory.length} IC
                            </div>
                          </div>
                          {isActive && <Check className="w-4 h-4 text-[#5EEAD4] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="p-2 border-t border-[#1B223B] bg-[#080B13]">
                    <button
                      type="button"
                      onClick={() => {
                        setFundDropdownOpen(false);
                        setCreateFundOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4A67E8] hover:bg-[#1A38C0] text-white px-3 py-2 text-xs font-bold transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Create New Fund
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center Institutional Fund Ledger Strip (Desktop) */}
          <div className="hidden xl:flex items-center gap-3 text-xs font-mono tabular-nums">
            <div className="flex items-center gap-2 rounded-lg bg-[#0B0F1A] border border-[#1C233D] px-3 py-1.5">
              <span className="text-[#8E94A6] text-[10px] uppercase">Reserves</span>
              <span className="font-semibold text-[#5EEAD4]">
                {formatMoneyM(remainingReserveM, fundProfile.currency, 1)}
              </span>
              <span className="text-[#263156]">|</span>
              <span className="text-[#8E94A6] text-[10px] uppercase">IC Roster</span>
              <span className="font-semibold text-[#FBFBFC]">{teamRoster.length}</span>
            </div>

            <button
              type="button"
              onClick={() => navigate('portfolio')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#1C2A52] hover:bg-[#1F2846] border border-[#4A67E8]/45 px-3 py-1.5 text-[11px] text-[#B8C4F5] transition-colors"
              title="Active portfolio drift lessons fed into IC screening"
            >
              <GitCompareArrows className="w-3.5 h-3.5 text-[#8EA2F7]" />
              <span>{activePortfolioLessons.length} Live Lessons</span>
            </button>
          </div>

          {/* Right Controls: Team/Settings + Cmd+K */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openSettingsTab('team')}
              className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-[#242F51] bg-[#0B0F1A] hover:border-[#4A67E8] text-[#D3D6DE] hover:text-white px-2.5 py-1.5 text-xs font-semibold transition-colors"
              title="Manage Firm Branding & IC Partner Roster"
            >
              <Users className="w-3.5 h-3.5 text-[#8EA2F7]" />
              <span>Team ({teamRoster.length})</span>
            </button>

            <button
              type="button"
              onClick={() => openSettingsTab('fund')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#4A67E8]/60 bg-[#1C2A52] hover:bg-[#1E2744] text-[#B8C4F5] px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              <Sliders className="w-3.5 h-3.5 text-[#8EA2F7]" />
              <span className="hidden sm:inline">Fund Rules</span>
            </button>

            <button
              type="button"
              onClick={() => setCmdKOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242F51] bg-[#0B0F1A] hover:border-[#4A67E8] text-[#D3D6DE] hover:text-white px-2.5 py-1.5 text-xs font-mono transition-colors"
              title="Open Command Palette (Cmd+K)"
            >
              <Command className="w-3.5 h-3.5 text-[#8EA2F7]" />
              <span>K</span>
            </button>
          </div>
        </div>
      </header>

      {/* =================================================================== */}
      {/* SECTION 29 — 4-GROUP INSTITUTIONAL NAVIGATION RIBBON                */}
      {/* =================================================================== */}
      <nav
        aria-label="Primary workspace navigation"
        className="md:sticky md:top-0 lg:hidden z-30 bg-[#FBFBFC]/95 backdrop-blur border-b border-[#D9DCE5]"
      >
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6">
          <div className="flex items-center justify-between gap-3 border-b border-[#EEF0F5] py-2 overflow-x-auto">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => navigate('guide')}
                aria-current={activeView === 'guide' ? 'page' : undefined}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeView === 'guide'
                    ? 'bg-[#0E1A36] text-[#FBFBFC]'
                    : 'text-[#4D5670] hover:bg-[#EEF0F5] hover:text-[#0E1A36]'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5 text-[#4A67E8]" />
                <span>Home</span>
              </button>

              <span className="h-4 w-px bg-[#D9DCE5] mx-1" />

              {SECTION_29_GROUPS.map((grp) => {
                const isGroupActive = activeView !== 'guide' && activeGroupId === grp.id;
                return (
                  <button
                    key={grp.id}
                    type="button"
                    aria-current={isGroupActive ? 'page' : undefined}
                    onClick={() => navigate(grp.defaultView)}
                    className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                      isGroupActive
                        ? 'bg-[#0E1A36] text-[#FBFBFC] shadow-sm'
                        : 'text-[#4D5670] hover:bg-[#EEF0F5] hover:text-[#0E1A36]'
                    }`}
                  >
                    {grp.label}
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-2.5 text-[11px] font-mono text-[#5E6680] shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#D9DCE5] px-2.5 py-0.5 text-[#121A2E]">
                <span
                  className={`w-2 h-2 rounded-full ${
                    llmConfig.provider === 'local' ? 'bg-[#0E7A55]' : 'bg-[#4A67E8]'
                  }`}
                />
                {llmConfig.provider === 'local'
                  ? 'Local Deterministic Engine'
                  : `BYOK · ${llmConfig.provider.toUpperCase()}`}
              </span>
            </div>
          </div>

          {activeView !== 'guide' && (
            <div className="flex items-center gap-1 overflow-x-auto py-0.5">
              {activeGroup.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                    className={`relative shrink-0 inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold transition-colors border-b-2 ${
                      isActive
                        ? 'border-[#4A67E8] text-[#0E1A36] bg-white/70'
                        : 'border-transparent text-[#4D5670] hover:text-[#0E1A36] hover:bg-[#EEF0F5]/60'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#4A67E8]' : 'text-[#7C808B]'}`} />
                    <span>{item.label}</span>
                    {item.id === 'portfolio' && (
                      <span className="rounded-full bg-[#EEF0F5] border border-[#D9DCE5] px-1.5 text-[10px] font-mono text-[#3F4863]">
                        {portfolio.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </nav>

      {/* =================================================================== */}
      {/* SMOOTH MOBILE SLIDE-OVER DRAWER                                     */}
      {/* =================================================================== */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#0E1A36]/60 backdrop-blur-[2px]"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-[#0E1A36] text-[#FBFBFC] p-5 flex flex-col justify-between shadow-2xl border-r border-[#1E2743]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#1C233D] pb-4">
                <div>
                  <div className="font-serif text-xl font-bold text-[#FBFBFC]">{firmIdentity.firmName}</div>
                  <div className="text-[11px] font-mono text-[#B8C4F5]">{firmIdentity.planBadge}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-[#9BA0B0] hover:bg-[#1C2A52] hover:text-white"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mobile Fund Switcher */}
              <div className="rounded-xl bg-[#0B0E17] border border-[#1D253F] p-3 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#8E94A6]">
                  <span>Active Fund ({workspaces.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      setCreateFundOpen(true);
                    }}
                    className="text-[#8EA2F7] font-semibold"
                  >
                    + New Fund
                  </button>
                </div>
                <select
                  value={activeWorkspaceId}
                  onChange={(e) => handleSwitchWorkspace(e.target.value)}
                  className="w-full rounded-lg bg-[#111626] border border-[#263154] px-2.5 py-2 text-xs font-semibold text-[#FBFBFC]"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.fundProfile.fundName} ({formatMoneyM(ws.fundProfile.fundSizeM, ws.fundProfile.currency, 0)})
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1">
                  <div>
                    <span className="text-[10px] text-[#8E94A6] block uppercase">Reserves</span>
                    <span className="font-semibold text-[#5EEAD4]">
                      {formatMoneyM(remainingReserveM, fundProfile.currency, 1)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-[#8E94A6] block uppercase">IC Team</span>
                    <span className="text-[#B8C4F5]">{teamRoster.length} partners</span>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => navigate('guide')}
                  className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                    activeView === 'guide'
                      ? 'bg-[#4A67E8] text-white font-semibold'
                      : 'text-[#D3D6DE] hover:bg-[#1C2A52] hover:text-white'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>Workspace Home</span>
                </button>

                {SECTION_29_GROUPS.map((grp) => (
                  <div key={grp.id} className="space-y-1 pt-2">
                    <div className="px-2 font-mono text-[10px] uppercase tracking-wider text-[#B8C4F5]">
                      {grp.label}
                    </div>
                    {grp.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.id)}
                          className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#4A67E8] text-white font-semibold'
                              : 'text-[#D3D6DE] hover:bg-[#1C2A52] hover:text-white'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-[#1C233D] text-[11px] font-mono text-[#8E94A6]">
              Press ⌘K anytime for Command Palette
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MAIN INSTITUTIONAL WORKSPACE CANVAS                                 */}
      {/* =================================================================== */}
      <div className="flex-1 w-full lg:flex lg:items-start">
        <aside
          aria-label="Workspace navigation"
          className="hidden lg:flex flex-col sticky top-0 self-start h-screen w-[244px] shrink-0 overflow-y-auto bg-[#0E1A36] text-[#E6E9F2]"
        >
          <button
            type="button"
            onClick={() => navigate('guide')}
            className="flex items-center gap-3 px-5 py-5 text-left"
          >
            <span className="h-7 w-7 bg-[#F2F4F8] flex items-center justify-center"><span className="block h-2.5 w-2.5 bg-[#8EA2F7]" /></span>
            <span className="min-w-0">
              <span className="block text-[15px] font-semibold tracking-tight text-white">MeridianVC</span>
              <span className="block truncate text-[12px] text-[#8E9BC4]">{firmIdentity.firmName}</span>
            </span>
          </button>
          <nav className="flex-1 px-3 pb-4">
            {SECTION_29_GROUPS.map((grp) => {
              const groupOn = activeView !== 'guide' && activeGroupId === grp.id;
              return (
                <div key={grp.id} className="mt-5 first:mt-1">
                  <p className={`px-2 pb-1.5 text-[13px] font-semibold ${groupOn ? 'text-white' : 'text-[#8E9BC4]'}`}>{grp.label}</p>
                  <ul>
                    {grp.items.map((item) => {
                      const on = activeView === item.id && activeView !== 'guide';
                      const Icon = item.icon;
                      return (
                        <li key={item.id}>
                          <button
                            type="button"
                            aria-current={on ? 'page' : undefined}
                            onClick={() => navigate(item.id)}
                            className={`group flex w-full items-center gap-2.5 px-2 py-1.5 text-left text-[13px] transition-colors ${on ? 'bg-white/12 text-white' : 'text-[#C3CAE0] hover:bg-white/6 hover:text-white'}`}
                          >
                            <Icon className={`h-4 w-4 shrink-0 ${on ? 'text-white' : 'text-[#8E9BC4]'}`} />
                            <span className="truncate">{item.label}</span>
                            {item.id === 'portfolio' && (<span className="ml-auto font-mono text-[12px] text-[#8E9BC4] tabular-nums">{portfolio.length}</span>)}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </nav>
          <div className="px-3 pb-5">
            <button
              type="button"
              aria-current={activeView === 'guide' ? 'page' : undefined}
              onClick={() => navigate('guide')}
              className={`w-full px-2 py-2 text-left text-[13px] border-t border-white/15 transition-colors ${activeView === 'guide' ? 'text-white' : 'text-[#C3CAE0] hover:text-white'}`}
            >
              How to use
            </button>
          </div>
        </aside>
      <main className="flex-1 min-w-0 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-10 pt-6 sm:pt-8 pb-24">
        {activeView === 'guide' && (
          <HowToUseView
            firmIdentity={firmIdentity}
            fundProfile={fundProfile}
            workspacesCount={workspaces.length}
            teamCount={teamRoster.length}
            llmConfig={llmConfig}
            hasWorked={hasWorked}
            portfolioCount={portfolio.length}
            activeLessonsCount={activePortfolioLessons.length}
            diligenceCount={diligenceHistory.length}
            checklistStatus={checklistStatus}
            onNavigate={navigate}
            onOpenSettingsTab={openSettingsTab}
            onOpenCreateFund={() => setCreateFundOpen(true)}
            onQuickLaunchCustomDeal={handleQuickLaunchCustomDeal}
            onQuickLaunchStarterDeal={handleQuickLaunchStarterDeal}
            onQuickLaunchFounderUpdate={handleQuickLaunchFounderUpdate}
            onOpenCmdK={() => setCmdKOpen(true)}
          />
        )}

        {/* Group 1: Deals */}
        {activeView === 'deal-rooms' && (
          <AscensionV3Workspace
            onNotify={notify}
            onOpenFounderPortal={() => navigate('founder-portal')}
          />
        )}

        {activeView === 'ic' && (
          <IcDiligenceView
            firmIdentity={firmIdentity}
            teamRoster={teamRoster}
            fundProfile={fundProfile}
            portfolio={portfolio}
            activePortfolioLessons={activePortfolioLessons}
            diligenceHistory={diligenceHistory}
            icVotesByDeal={icVotes}
            activeResult={activeDiligence}
            pendingDealInput={pendingDealInput}
            running={diligenceRunning}
            errorMsg={diligenceError}
            onClearPendingDeal={() => setPendingDealInput(null)}
            onRunDiligence={handleRunDiligence}
            onSelectResult={(res) => setActiveDiligence(res)}
            onCommitToPortfolio={handleCommitToPortfolio}
            onCastIcVote={handleCastIcVote}
            onClearIcVote={handleClearIcVote}
            onOpenIntegrations={() => navigate('providers')}
            onNotify={notify}
          />
        )}

        {activeView === 'founder-portal' && <FounderPortalManagerView onNotify={notify} />}

        {/* Group 2: Research & Decisions */}
        {activeView === 'forensics' && (
          <FinancialForensicsV4View
            defaultCurrency={fundProfile.currency}
            onNotify={notify}
          />
        )}

        {activeView === 'decision-graph' && <DecisionGraphV4View onNotify={notify} />}

        {activeView === 'studio' && (
          <AscensionDiligenceStudio
            fundProfile={fundProfile}
            uxLayer={uxLayer}
            defaultCompanyName={activeDiligence?.deal.companyName || ''}
            defaultSector={activeDiligence?.deal.sector || 'Consumer / D2C'}
            onActiveCompanyChange={setStudioFocus}
            onNotify={notify}
          />
        )}

        {/* Group 3: Portfolio */}
        {activeView === 'portfolio' && (
          <PortfolioReserveView
            fundProfile={fundProfile}
            teamRoster={teamRoster}
            portfolio={portfolio}
            analysis={portfolioAnalysis}
            loading={portfolioLoading}
            errorMsg={portfolioError}
            winnerWeightPct={winnerWeightPct}
            selectedCompanyId={selectedPortfolioCompanyId}
            openUpdateDrawerToken={openUpdateDrawerToken}
            onChangeWinnerWeight={handleChangeWinnerWeight}
            onSelectCompany={setSelectedPortfolioCompanyId}
            onAddPortfolioCompany={handleAddPortfolioCompany}
            onAssignPartnerLead={handleAssignPartnerLead}
            onIngestFounderUpdate={handleIngestFounderUpdate}
            onImportPortfolioCompanies={handleImportPortfolioCompanies}
            onRemoveCompany={handleRemoveCompany}
            onNavigateToIc={() => navigate('deal-rooms')}
            onNotify={notify}
          />
        )}

        {activeView === 'interventions' && <PortfolioInterventionsV4View onNotify={notify} />}

        {activeView === 'fund-lab' && (
          <FundConstructionLabView
            defaultFundName={fundProfile.fundName}
            defaultCurrency={fundProfile.currency}
            defaultFundSize={fundProfile.fundSizeM}
            defaultReserveRatioPct={fundProfile.reserveRatioPct}
            defaultEntryOwnershipPct={fundProfile.targetOwnershipPct}
            onNotify={notify}
          />
        )}

        {/* Group 4: Knowledge & Administration */}
        {activeView === 'memory' && <InstitutionalMemoryV4View onNotify={notify} />}

        {activeView === 'providers' && <ProviderCenterV4View onNotify={notify} />}

        {activeView === 'integrations' && (
          <IntegrationsView
            fundProfile={fundProfile}
            webhookConfig={webhookConfig}
            webhookLogs={webhookLogs}
            activeDiligence={activeDiligence}
            portfolioAnalysis={portfolioAnalysis}
            onUpdateWebhookConfig={handleUpdateWebhookConfig}
            onAppendWebhookLog={handleAppendWebhookLog}
            onClearWebhookLogs={handleClearWebhookLogs}
            onNotify={notify}
          />
        )}

        {activeView === 'evals' && <ResearchEvalsView evalReport={evalReport} />}

        {activeView === 'architecture' && <ArchitectureView />}

        {activeView === 'settings' && (
          <SettingsView
            initialSubTab={settingsSubTab}
            firmIdentity={firmIdentity}
            teamRoster={teamRoster}
            workspaces={workspaces}
            activeWorkspaceId={activeWorkspaceId}
            fundProfile={fundProfile}
            portfolio={portfolio}
            webhookConfig={webhookConfig}
            llmConfig={llmConfig}
            onUpdateFirmIdentity={handleUpdateFirmIdentity}
            onUpdateTeamRoster={handleUpdateTeamRoster}
            onSwitchWorkspace={handleSwitchWorkspace}
            onOpenCreateFund={() => setCreateFundOpen(true)}
            onDeleteWorkspace={handleDeleteWorkspace}
            onUpdateFundProfile={handleUpdateFundProfile}
            onUpdateLlmConfig={handleUpdateLlmConfig}
            onImportWorkspace={handleImportWorkspace}
            onResetDefaults={handleResetDefaults}
            onResetOnboarding={handleResetOnboarding}
            onNotify={notify}
          />
        )}
      </main>
      </div>

      {/* Institutional Editorial Footer */}
      <footer className="border-t border-[#D9DCE5] bg-[#FBFBFC] mt-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E6680] font-mono">
          <span>
            {firmIdentity.firmName} · Powered by MeridianVC ({firmIdentity.planBadge}) · {workspaces.length} Fund
            Workspaces
          </span>
          <span>
            Active Fund: <strong className="text-[#121A2E]">{fundProfile.fundName}</strong> ({fundProfile.currency}) ·{' '}
            {teamRoster.length} IC Members
          </span>
        </div>
      </footer>

      {/* Multi-Fund Provisioning Modal */}
      <CreateFundModal
        open={createFundOpen}
        teamRoster={teamRoster}
        onClose={() => setCreateFundOpen(false)}
        onCreateFund={handleCreateFund}
      />

      {/* Command Palette */}
      <CommandPalette
        open={cmdKOpen}
        onClose={() => setCmdKOpen(false)}
        workspaces={workspaces}
        activeWorkspaceId={activeWorkspaceId}
        portfolio={portfolio}
        onNavigate={navigate}
        onSwitchWorkspace={handleSwitchWorkspace}
        onOpenCreateFund={() => setCreateFundOpen(true)}
        onRunStarterDeal={handleQuickLaunchStarterDeal}
        onOpenFounderUpdate={handleQuickLaunchFounderUpdate}
        onInspectCompany={(companyId) => {
          setSelectedPortfolioCompanyId(companyId);
          navigate('portfolio');
        }}
      />

      {/* Project Ascension — Autonomous Platform Dock (AI Workspace, Evidence, Control Plane, Org/RBAC) */}
      <AscensionPlatformDock
        appName="MeridianVC"
        theme={MERIDIAN_PLATFORM_THEME}
        activeEntityId={
          activeView === 'studio'
            ? studioFocus?.entityId
            : activeView === 'portfolio'
              ? selectedPortfolioCompanyId || undefined
              : undefined
        }
        activeEntityName={
          activeView === 'studio'
            ? studioFocus?.name
            : activeView === 'portfolio'
              ? portfolio.find((c) => c.id === selectedPortfolioCompanyId)?.companyName
              : activeDiligence?.deal.companyName
        }
        activeView={activeView}
        contextSummary={
          activeView === 'studio' && studioFocus
            ? studioFocus.summary
            : `Fund: ${fundProfile.fundName} (${fundProfile.currency} ${fundProfile.fundSizeM}M · ${portfolio.length} portfolio holdings)`
        }
        uxLayer={uxLayer}
        onUxLayerChange={setUxLayer}
      />

      {/* Toast Notification Banner */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`fixed bottom-20 right-5 z-50 max-w-md rounded-xl border px-4 py-3 shadow-xl flex items-start gap-2.5 text-xs ${
            toast.tone === 'success'
              ? 'bg-[#0E1A36] border-[#4A67E8] text-[#FBFBFC]'
              : toast.tone === 'warn'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : 'bg-white border-[#D9DCE5] text-[#121A2E]'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#8EA2F7] shrink-0 mt-0.5" />
          ) : toast.tone === 'warn' ? (
            <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#0E7A55] shrink-0 mt-0.5" />
          )}
          <span className="leading-snug flex-1">{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 shrink-0"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
