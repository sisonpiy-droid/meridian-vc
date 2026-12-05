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
  Cpu,
  FileSearch,
  FlaskConical,
  FolderKanban,
  Home,
  Info,
  Kanban,
  KeyRound,
  Menu,
  Network,
  Plug,
  Plus,
  Scale,
  Settings,
  ShieldAlert,
  ShieldCheck,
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
import { DealPipelineView } from './DealPipelineView';
import { DecisionGraphV4View } from './DecisionGraphV4View';
import { FinancialForensicsV4View } from './FinancialForensicsV4View';
import { formatMoneyM } from './formatters';
import { FounderPortalManagerView } from './FounderPortalManagerView';
import { FundConstructionLabView } from './FundConstructionLabView';
import { HomeShowcaseView } from './HomeShowcaseView';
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
import { TermSheetLabView } from './TermSheetLabView';
import type { UxLayer } from '@/lib/platform/types';

const MERIDIAN_PLATFORM_THEME: PlatformTheme = {
  mode: 'light',
  accentBg: 'bg-[#0B3B2E]',
  accentText: 'text-[#F7F7F3]',
  accentBorder: 'border-[#0B3B2E]/25',
  panelBg: 'bg-[#F7F7F3]/95',
  cardBg: 'bg-[#FFFFFF]',
  borderColor: 'border-[#E2E4DD]',
  primaryText: 'text-[#111715]',
  mutedText: 'text-[#4E5A54]',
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

const PRIMARY_WORKBENCH_GROUPS: Array<{
  id: 'deals' | 'models' | 'portfolio';
  label: string;
  defaultView: WorkspaceView;
  items: NavItemDef[];
}> = [
  {
    id: 'deals',
    label: 'Deals',
    defaultView: 'pipeline',
    items: [
      { id: 'pipeline', label: 'Partner Pipeline', icon: Kanban },
      { id: 'deal-rooms', label: 'Deal Rooms (10-Tab)', icon: FolderKanban },
      { id: 'ic', label: 'Quick IC Screen', icon: ShieldCheck },
      { id: 'founder-portal', label: 'Founder Portal', icon: KeyRound },
    ],
  },
  {
    id: 'models',
    label: 'Models',
    defaultView: 'term-sheet',
    items: [
      { id: 'term-sheet', label: 'Term Sheet & Waterfall', icon: Scale },
      { id: 'fund-lab', label: 'Fund Construction Lab', icon: Calculator },
      { id: 'forensics', label: 'Financial Forensics', icon: FileSearch },
    ],
  },
  {
    id: 'portfolio',
    label: 'Portfolio',
    defaultView: 'portfolio',
    items: [
      { id: 'portfolio', label: 'Portfolio & Reserves', icon: Briefcase },
      { id: 'interventions', label: 'Interventions & Drift', icon: ClipboardCheck },
    ],
  },
];

const MORE_DROPDOWN_SECTIONS: Array<{
  title: string;
  items: NavItemDef[];
}> = [
  {
    title: 'Graph & Institutional Memory',
    items: [
      { id: 'decision-graph', label: 'Decision Graph', icon: Network },
      { id: 'studio', label: 'Deep Lab & Handoff', icon: FlaskConical },
      { id: 'memory', label: 'Institutional Memory', icon: BookMarked },
    ],
  },
  {
    title: 'Operations & Trust',
    items: [
      { id: 'providers', label: 'Providers & Readiness', icon: Plug },
      { id: 'integrations', label: 'Webhooks', icon: Webhook },
      { id: 'evals', label: 'AI Trust & Evals', icon: BarChart3 },
      { id: 'architecture', label: 'Architecture', icon: Cpu },
    ],
  },
  {
    title: 'Firm & Onboarding',
    items: [
      { id: 'settings', label: 'Settings & Team', icon: Settings },
      { id: 'guide', label: 'How to Use', icon: BookOpen },
    ],
  },
];

function resolveGroupForView(view: WorkspaceView): NavGroupId {
  if (view === 'home') return 'home';
  for (const grp of PRIMARY_WORKBENCH_GROUPS) {
    if (grp.items.some((i) => i.id === view)) return grp.id;
  }
  return 'more';
}

export function MeridianApp({ evalReport }: MeridianAppProps) {
  const initialDefaults = useMemo(() => buildDefaultFundWorkspaces(), []);

  const [hydrated, setHydrated] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>('home');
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
  const [openAddDealToken, setOpenAddDealToken] = useState(0);

  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig>(DEFAULT_WEBHOOK_CONFIG);
  const [webhookLogs, setWebhookLogs] = useState<WebhookDeliveryLog[]>([]);
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({ provider: 'local', apiKey: '', model: '' });

  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>('fund');
  const [fundDropdownOpen, setFundDropdownOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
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
  const moreMenuRef = useRef<HTMLDivElement>(null);

  const activeGroupId = useMemo(() => resolveGroupForView(activeView), [activeView]);
  const activeSecondaryGroup = useMemo(
    () => PRIMARY_WORKBENCH_GROUPS.find((g) => g.id === activeGroupId) || null,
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
  // Always lands calmly on 'home' rather than dumping into a crowded workbench.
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

  // Close fund dropdown / More menu on click outside / Escape
  useEffect(() => {
    if (!fundDropdownOpen && !moreMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (fundDropdownRef.current && !fundDropdownRef.current.contains(e.target as Node)) {
        setFundDropdownOpen(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFundDropdownOpen(false);
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [fundDropdownOpen, moreMenuOpen]);

  // Reset scroll position to top cleanly on tab/view change
  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [activeView]);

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
    setActiveView('home');
    notify('Onboarding reset — returned to MeridianVC Home.', 'info');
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
    setActiveView('home');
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
    setMoreMenuOpen(false);
    setMobileDrawerOpen(false);
  }, []);

  const openSettingsTab = useCallback((tab: SettingsSubTab) => {
    setSettingsSubTab(tab);
    setActiveView('settings');
    setMoreMenuOpen(false);
    setMobileDrawerOpen(false);
  }, []);

  const handleNewDealCta = useCallback(() => {
    setActiveView('pipeline');
    setMoreMenuOpen(false);
    setMobileDrawerOpen(false);
    setOpenAddDealToken((n) => n + 1);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F7F3] text-[#111715] overflow-x-clip">
      {/* =================================================================== */}
      {/* AIRY 56px STICKY SOVEREIGN IVORY TOP BAR                            */}
      {/* =================================================================== */}
      <header className="sticky top-0 z-40 h-14 bg-[#F7F7F3]/92 backdrop-blur-md border-b border-[#E2E4DD]">
        <div className="max-w-[1380px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Sovereign Emerald Monogram + MeridianVC Wordmark + Compact Fund Switcher */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-1.5 -ml-1 rounded-lg text-[#4E5A54] hover:bg-[#E2E4DD]/60 hover:text-[#111715]"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center gap-2.5 text-left group shrink-0"
              aria-label="MeridianVC Home"
            >
              <span className="h-8 w-8 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] flex items-center justify-center font-serif text-xs font-semibold tracking-wider shadow-sm group-hover:bg-[#082B21] transition-colors">
                {firmIdentity.monogram || 'MV'}
              </span>
              <span className="font-serif text-[18px] font-medium tracking-[-0.015em] text-[#111715] group-hover:text-[#0B3B2E] transition-colors">
                MeridianVC
              </span>
            </button>

            <span className="hidden sm:inline-block h-4 w-px bg-[#D7DBD2]" />

            {/* Compact Active Fund Switcher Pill */}
            <div ref={fundDropdownRef} className="relative min-w-0">
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setFundDropdownOpen((v) => !v);
                }}
                aria-expanded={fundDropdownOpen}
                aria-haspopup="listbox"
                className="inline-flex items-center gap-2 rounded-full border border-[#E2E4DD] bg-[#FFFFFF] hover:border-[#0B3B2E]/50 px-3 py-1 text-left transition-colors max-w-[190px] sm:max-w-[240px]"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#0B3B2E] shrink-0" />
                <span className="text-xs font-medium text-[#111715] truncate">
                  {fundProfile.fundName}
                </span>
                <span className="hidden md:inline font-mono text-[10px] text-[#7A857F] shrink-0">
                  {formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 text-[#7A857F] shrink-0 transition-transform ${
                    fundDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {fundDropdownOpen && (
                <div className="absolute left-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] sovereign-sheet-shadow overflow-hidden z-50">
                  <div className="px-3.5 py-2.5 border-b border-[#F0F1EC] bg-[#F7F7F3] flex items-center justify-between">
                    <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#0B3B2E] font-semibold">
                      Fund Workspaces ({workspaces.length})
                    </span>
                    <span className="text-[10px] font-mono text-[#7A857F]">Isolated Ledgers</span>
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
                              ? 'bg-[#ECF3F0] border border-[#0B3B2E]/20 text-[#111715]'
                              : 'hover:bg-[#F7F7F3] text-[#111715]'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold truncate">{ws.fundProfile.fundName}</div>
                            <div className="text-[10px] font-mono text-[#4E5A54] mt-0.5">
                              {formatMoneyM(ws.fundProfile.fundSizeM, ws.fundProfile.currency, 0)} ·{' '}
                              {ws.fundProfile.stageFocus} · {ws.portfolio.length} cos
                            </div>
                          </div>
                          {isActive && <Check className="w-4 h-4 text-[#0B3B2E] shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  <div className="p-2 border-t border-[#F0F1EC] bg-[#F7F7F3]">
                    <button
                      type="button"
                      onClick={() => {
                        setFundDropdownOpen(false);
                        setCreateFundOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3 py-2 text-xs font-medium transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Create New Fund</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Center: ONLY 5 Calm Top-Level Navigation Items */}
          <nav
            aria-label="Primary navigation"
            className="hidden lg:flex items-center gap-1"
          >
            <button
              type="button"
              onClick={() => navigate('home')}
              aria-current={activeView === 'home' ? 'page' : undefined}
              className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                activeView === 'home'
                  ? 'bg-[#ECF3F0] text-[#0B3B2E]'
                  : 'text-[#4E5A54] hover:text-[#111715] hover:bg-[#F0F1EC]'
              }`}
            >
              Home
            </button>

            {PRIMARY_WORKBENCH_GROUPS.map((grp) => {
              const isGroupOn = activeGroupId === grp.id;
              return (
                <button
                  key={grp.id}
                  type="button"
                  onClick={() => navigate(grp.defaultView)}
                  aria-current={isGroupOn ? 'page' : undefined}
                  className={`rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                    isGroupOn
                      ? 'bg-[#ECF3F0] text-[#0B3B2E]'
                      : 'text-[#4E5A54] hover:text-[#111715] hover:bg-[#F0F1EC]'
                  }`}
                >
                  {grp.label}
                </button>
              );
            })}

            {/* Structured More ▾ Dropdown */}
            <div ref={moreMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setFundDropdownOpen(false);
                  setMoreMenuOpen((v) => !v);
                }}
                aria-expanded={moreMenuOpen}
                aria-haspopup="menu"
                className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors ${
                  activeGroupId === 'more' || moreMenuOpen
                    ? 'bg-[#ECF3F0] text-[#0B3B2E]'
                    : 'text-[#4E5A54] hover:text-[#111715] hover:bg-[#F0F1EC]'
                }`}
              >
                <span>More</span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${moreMenuOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {moreMenuOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] sovereign-sheet-shadow p-2 space-y-2.5 z-50">
                  {MORE_DROPDOWN_SECTIONS.map((sec) => (
                    <div key={sec.title} className="space-y-0.5">
                      <div className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#7A857F]">
                        {sec.title}
                      </div>
                      {sec.items.map((item) => {
                        const Icon = item.icon;
                        const isOn = activeView === item.id;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => navigate(item.id)}
                            className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                              isOn
                                ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                                : 'text-[#111715] hover:bg-[#F7F7F3]'
                            }`}
                          >
                            <Icon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isOn ? 'text-[#D6C39A]' : 'text-[#4E5A54]'
                              }`}
                            />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </nav>

          {/* Right: Tactile ⌘K Pill + Sovereign Emerald + New Deal */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCmdKOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-[#FFFFFF] hover:border-[#0B3B2E]/50 px-2.5 py-1.5 text-xs text-[#4E5A54] hover:text-[#111715] transition-colors"
              title="Open Command Palette (Cmd+K)"
            >
              <span className="hidden sm:inline text-[11px]">Search</span>
              <kbd className="kbd-cap">⌘K</kbd>
            </button>

            <button
              type="button"
              onClick={handleNewDealCta}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3 py-1.5 text-xs font-medium transition-colors shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Deal</span>
            </button>
          </div>
        </div>
      </header>

      {/* =================================================================== */}
      {/* SLIM SECONDARY HAIRLINE PILL STRIP (Deals / Models / Portfolio)     */}
      {/* =================================================================== */}
      {activeSecondaryGroup && (
        <div className="bg-[#FFFFFF]/80 border-b border-[#E2E4DD]">
          <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 overflow-x-auto">
            <div className="flex items-center gap-1.5 shrink-0">
              {activeSecondaryGroup.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-current={isActive ? 'page' : undefined}
                    onClick={() => navigate(item.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                        : 'text-[#4E5A54] hover:text-[#111715] hover:bg-[#F0F1EC]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 ${isActive ? 'text-[#D6C39A]' : 'text-[#7A857F]'}`}
                    />
                    <span>{item.label}</span>
                    {item.id === 'portfolio' && (
                      <span
                        className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] ${
                          isActive
                            ? 'bg-white/15 text-[#F7F7F3]'
                            : 'bg-[#F0F1EC] text-[#4E5A54]'
                        }`}
                      >
                        {portfolio.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="hidden md:flex items-center gap-2 font-mono text-[11px] text-[#7A857F] shrink-0">
              <span className="h-1.5 w-1.5 rounded-full bg-[#15803D]" />
              <span>
                {llmConfig.provider === 'local'
                  ? 'Deterministic Engine'
                  : `BYOK · ${llmConfig.provider.toUpperCase()}`}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* SOVEREIGN IVORY MOBILE SLIDE-OVER DRAWER                            */}
      {/* =================================================================== */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#111715]/40 backdrop-blur-[2px]"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-[#F7F7F3] text-[#111715] p-5 flex flex-col justify-between shadow-2xl border-r border-[#E2E4DD]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between border-b border-[#E2E4DD] pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="h-8 w-8 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] flex items-center justify-center font-serif text-xs font-semibold">
                    {firmIdentity.monogram || 'MV'}
                  </span>
                  <div>
                    <div className="font-serif text-lg font-medium text-[#111715]">MeridianVC</div>
                    <div className="text-[11px] font-mono text-[#4E5A54]">{firmIdentity.firmName}</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-[#4E5A54] hover:bg-[#E2E4DD]/60 hover:text-[#111715]"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Mobile Fund Switcher */}
              <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-3 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-mono uppercase text-[#7A857F]">
                  <span>Active Fund ({workspaces.length})</span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileDrawerOpen(false);
                      setCreateFundOpen(true);
                    }}
                    className="text-[#0B3B2E] font-semibold"
                  >
                    + New Fund
                  </button>
                </div>
                <select
                  value={activeWorkspaceId}
                  onChange={(e) => handleSwitchWorkspace(e.target.value)}
                  className="w-full rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] px-2.5 py-2 text-xs font-medium text-[#111715]"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.fundProfile.fundName} (
                      {formatMoneyM(ws.fundProfile.fundSizeM, ws.fundProfile.currency, 0)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => navigate('home')}
                  className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                    activeView === 'home'
                      ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                      : 'text-[#111715] hover:bg-[#E2E4DD]/50'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>Home</span>
                </button>

                {PRIMARY_WORKBENCH_GROUPS.map((grp) => (
                  <div key={grp.id} className="space-y-1 pt-2">
                    <div className="px-2 font-mono text-[10px] uppercase tracking-wider text-[#7A857F]">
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
                          className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                              : 'text-[#111715] hover:bg-[#E2E4DD]/50'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}

                {MORE_DROPDOWN_SECTIONS.map((sec) => (
                  <div key={sec.title} className="space-y-1 pt-2">
                    <div className="px-2 font-mono text-[10px] uppercase tracking-wider text-[#7A857F]">
                      {sec.title}
                    </div>
                    {sec.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeView === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigate(item.id)}
                          className={`w-full flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                              : 'text-[#111715] hover:bg-[#E2E4DD]/50'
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

            <div className="pt-4 border-t border-[#E2E4DD] text-[11px] font-mono text-[#7A857F]">
              Press ⌘K anytime for Command Palette
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MAIN INSTITUTIONAL WORKSPACE CANVAS                                 */}
      {/* =================================================================== */}
      <main className="flex-1 min-w-0 max-w-[1380px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 pb-24">
        <div key={activeView} className="view-enter">
          {activeView === 'home' && (
            <HomeShowcaseView
              firmIdentity={firmIdentity}
              fundProfile={fundProfile}
              workspacesCount={workspaces.length}
              teamCount={teamRoster.length}
              portfolioCount={portfolio.length}
              diligenceCount={diligenceHistory.length}
              remainingReserveM={remainingReserveM}
              onNavigate={navigate}
              onOpenCreateFund={() => setCreateFundOpen(true)}
              onOpenSettingsTab={openSettingsTab}
              onOpenCmdK={() => setCmdKOpen(true)}
            />
          )}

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
          {activeView === 'pipeline' && (
            <DealPipelineView
              activeFundName={fundProfile.fundName}
              activeCurrency={fundProfile.currency}
              teamRoster={teamRoster}
              openAddDealToken={openAddDealToken}
              onScreenInQuickIc={handleQuickLaunchCustomDeal}
              onOpenDealRooms={() => navigate('deal-rooms')}
              onNotify={notify}
            />
          )}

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

          {/* Group 2: Models & Forensics */}
          {activeView === 'term-sheet' && (
            <TermSheetLabView
              defaultCurrency={fundProfile.currency}
              onNotify={notify}
            />
          )}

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

          {activeView === 'forensics' && (
            <FinancialForensicsV4View
              defaultCurrency={fundProfile.currency}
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

          {/* Group 4: More */}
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
        </div>
      </main>

      {/* Sovereign Ivory Editorial Footer */}
      <footer className="border-t border-[#E2E4DD] bg-[#F7F7F3] mt-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#7A857F] font-mono">
          <span>
            {firmIdentity.firmName} · MeridianVC · {workspaces.length} Fund Workspace(s)
          </span>
          <span>
            Active Fund: <strong className="text-[#111715]">{fundProfile.fundName}</strong> (
            {fundProfile.currency}) · {teamRoster.length} IC Members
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

      {/* Autonomous Platform Dock (Collapsed by Default to Quiet Sovereign Ivory Pill) */}
      <AscensionPlatformDock
        appName="MeridianVC"
        theme={MERIDIAN_PLATFORM_THEME}
        defaultCollapsed={true}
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
          className={`fixed bottom-16 right-5 z-50 max-w-md rounded-xl border px-4 py-3 shadow-xl flex items-start gap-2.5 text-xs ${
            toast.tone === 'success'
              ? 'bg-[#0B3B2E] border-[#164E3E] text-[#F7F7F3]'
              : toast.tone === 'warn'
                ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                : 'bg-[#FFFFFF] border-[#E2E4DD] text-[#111715]'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#D6C39A] shrink-0 mt-0.5" />
          ) : toast.tone === 'warn' ? (
            <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#0B3B2E] shrink-0 mt-0.5" />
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
