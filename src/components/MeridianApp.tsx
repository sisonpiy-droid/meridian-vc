'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Command,
  Cpu,
  GitCompareArrows,
  Info,
  Menu,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Webhook,
  X,
} from 'lucide-react';
import {
  DEFAULT_FUND_PROFILE,
  DEFAULT_WEBHOOK_CONFIG,
  SEEDED_PORTFOLIO,
} from '@/lib/vc/presets';
import {
  loadDiligenceHistory,
  loadFundProfile,
  loadHasWorked,
  loadPortfolio,
  loadSessionLlmConfig,
  loadWebhookConfig,
  loadWebhookLogs,
  resetAllWorkspaceData,
  saveDiligenceHistory,
  saveFundProfile,
  saveHasWorked,
  savePortfolio,
  saveSessionLlmConfig,
  saveWebhookConfig,
  saveWebhookLogs,
} from '@/lib/storage';
import type {
  DealInput,
  DiligenceResult,
  EvalReport,
  FundProfile,
  LlmConfig,
  PortfolioAnalysisResult,
  PortfolioCompany,
  WebhookConfig,
  WebhookDeliveryLog,
} from '@/lib/vc/types';
import { ArchitectureView } from './ArchitectureView';
import { CommandPalette } from './CommandPalette';
import { formatMoneyM } from './formatters';
import { HowToUseView } from './HowToUseView';
import { IcDiligenceView } from './IcDiligenceView';
import { IntegrationsView } from './IntegrationsView';
import type { WorkspaceView } from './navTypes';
import { PortfolioReserveView } from './PortfolioReserveView';
import { ResearchEvalsView } from './ResearchEvalsView';
import { SettingsView } from './SettingsView';

interface MeridianAppProps {
  evalReport: EvalReport;
}

interface ToastState {
  id: number;
  message: string;
  tone: 'success' | 'info' | 'warn';
}

const NAV_ITEMS: Array<{
  id: WorkspaceView;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'guide', label: 'Home', shortLabel: 'Home', icon: BookOpen },
  { id: 'ic', label: 'IC Diligence', shortLabel: 'IC Diligence', icon: ShieldCheck },
  { id: 'portfolio', label: 'Portfolio & Reserves', shortLabel: 'Portfolio', icon: Briefcase },
  { id: 'integrations', label: 'Integrations', shortLabel: 'Integrations', icon: Webhook },
  { id: 'evals', label: 'Research & Evals', shortLabel: 'Evals', icon: BarChart3 },
  { id: 'architecture', label: 'Architecture', shortLabel: 'Arch', icon: Cpu },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export function MeridianApp({ evalReport }: MeridianAppProps) {
  const [hydrated, setHydrated] = useState(false);
  const [activeView, setActiveView] = useState<WorkspaceView>('guide');
  const [hasWorked, setHasWorked] = useState(false);

  const [fundProfile, setFundProfile] = useState<FundProfile>(DEFAULT_FUND_PROFILE);
  const [portfolio, setPortfolio] = useState<PortfolioCompany[]>(SEEDED_PORTFOLIO);
  const [diligenceHistory, setDiligenceHistory] = useState<DiligenceResult[]>([]);
  const [activeDiligence, setActiveDiligence] = useState<DiligenceResult | null>(null);
  const [pendingDealInput, setPendingDealInput] = useState<DealInput | null>(null);

  const [diligenceRunning, setDiligenceRunning] = useState(false);
  const [diligenceError, setDiligenceError] = useState<string | null>(null);

  const [portfolioAnalysis, setPortfolioAnalysis] = useState<PortfolioAnalysisResult | null>(null);
  const [portfolioLoading, setPortfolioLoading] = useState(false);
  const [portfolioError, setPortfolioError] = useState<string | null>(null);
  const [winnerWeightPct, setWinnerWeightPct] = useState(75);
  const [selectedPortfolioCompanyId, setSelectedPortfolioCompanyId] = useState<string | null>(null);
  const [openUpdateDrawerToken, setOpenUpdateDrawerToken] = useState(0);

  const [webhookConfig, setWebhookConfig] = useState<WebhookConfig>(DEFAULT_WEBHOOK_CONFIG);
  const [webhookLogs, setWebhookLogs] = useState<WebhookDeliveryLog[]>([]);
  const [llmConfig, setLlmConfig] = useState<LlmConfig>({ provider: 'local', apiKey: '', model: '' });

  const [cmdKOpen, setCmdKOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const notify = useCallback((message: string, tone: 'success' | 'info' | 'warn' = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => setToast(null), 4600);
  }, []);

  const markActivated = useCallback(() => {
    setHasWorked(true);
    saveHasWorked(true);
  }, []);

  // Hydrate persisted workspace from localStorage / sessionStorage
  useEffect(() => {
    const worked = loadHasWorked();
    const fp = loadFundProfile();
    const port = loadPortfolio();
    const hist = loadDiligenceHistory();
    const whCfg = loadWebhookConfig();
    const whLogs = loadWebhookLogs();
    const llm = loadSessionLlmConfig();

    setHasWorked(worked);
    // Strict Default Home Page logic: stay on 'guide' until user actually works on something;
    // returning activated users open directly to 'ic'.
    setActiveView(worked ? 'ic' : 'guide');
    setFundProfile(fp);
    setPortfolio(port);
    setDiligenceHistory(hist);
    setActiveDiligence(hist[0] || null);
    setWebhookConfig(whCfg);
    setWebhookLogs(whLogs);
    setLlmConfig(llm);
    setHydrated(true);
  }, []);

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

  // Debounced auto-refresh of portfolio analysis whenever fund, portfolio, or winner slider changes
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
  }, [hydrated, fundProfile, portfolio, winnerWeightPct, llmConfig, fetchPortfolioAnalysis]);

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
        setDiligenceHistory((prev) => {
          const next = [result, ...prev.filter((r) => r.runId !== result.runId)].slice(0, 20);
          saveDiligenceHistory(next);
          return next;
        });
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
    [fundProfile, activePortfolioLessons, llmConfig, markActivated, notify]
  );

  // Killer Closed-Loop CTA: Commit Check & Onboard to Portfolio
  const handleCommitToPortfolio = useCallback(
    (result: DiligenceResult) => {
      markActivated();
      const base = result.proposedBaseline;
      const deal = result.deal;
      const newId = `port-ic-${Date.now()}`;
      const mrrK = Math.max(10, Math.round((deal.arrM * 1000) / 12));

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
        nrrPct: deal.retentionModel === 'saas-recurring' ? 122 : deal.retentionModel === 'consumable-repeat' ? 112 : 102,
        headcount: Math.max(8, Math.round(deal.monthlyBurnK / 8)),
        latestUpdateText: `IC Committed (${new Date().toISOString().slice(0, 10)}): Check ${formatMoneyM(
          base.checkSizeM,
          fundProfile.currency,
          1
        )} at ${formatMoneyM(deal.preMoneyValuationM, fundProfile.currency, 1)} pre-money (${base.entryOwnershipPct.toFixed(
          1
        )}% ownership). Baseline locked: GM ${base.targetGrossMarginPct}%, Net CM ${
          base.targetNetContributionPct
        }%, Burn Multiple <= ${base.targetBurnMultiple}x.`,
        lastUpdatedAt: new Date().toISOString(),
        source: 'ic-committed',
        underwriting: base,
      };

      const nextPortfolio = [onboarded, ...portfolio];
      const nextFund: FundProfile = {
        ...fundProfile,
        deployedCapitalM: Number((fundProfile.deployedCapitalM + base.checkSizeM).toFixed(2)),
      };

      setPortfolio(nextPortfolio);
      savePortfolio(nextPortfolio);
      setFundProfile(nextFund);
      saveFundProfile(nextFund);
      setSelectedPortfolioCompanyId(newId);
      setActiveView('portfolio');

      notify(
        `Committed ${formatMoneyM(base.checkSizeM, fundProfile.currency, 1)} to ${deal.companyName} — UnderwritingBaseline locked & onboarded to Portfolio!`,
        'success'
      );
    },
    [portfolio, fundProfile, markActivated, notify]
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
        const nextPortfolio = portfolio.map((c) => (c.id === updated.id ? updated : c));
        setPortfolio(nextPortfolio);
        savePortfolio(nextPortfolio);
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
    [fetchPortfolioAnalysis, fundProfile, portfolio, winnerWeightPct, llmConfig, markActivated, notify]
  );

  // Home Quick-Launch handlers (always mark activated immediately!)
  const handleQuickLaunchCustomDeal = useCallback(
    (name: string, url: string, sector: string) => {
      markActivated();
      const customDeal: DealInput = {
        id: `deal-custom-${Date.now()}`,
        companyName: name,
        companyUrl: url,
        sector: sector || fundProfile.targetSectors[0] || 'Vertical AI SaaS',
        stage: fundProfile.stageFocus,
        geography: fundProfile.currency === 'INR' ? 'India & Global' : 'US & Global',
        askAmountM: fundProfile.targetCheckM,
        preMoneyValuationM: Number(((fundProfile.targetCheckM / Math.max(0.05, fundProfile.targetOwnershipPct / 100)) - fundProfile.targetCheckM).toFixed(1)),
        arrM: 1.35,
        grossMarginPct: 79,
        netContributionMarginPct: 64,
        cacUsd: 7800,
        ltvUsd: 52000,
        monthlyBurnK: 115,
        cashOnHandM: 2.1,
        claimedTamB: 9.5,
        targetBuyersCount: 24000,
        acvUsd: 38000,
        retentionModel: 'saas-recurring',
        claimedMoat: 'Workflow system-of-record with proprietary data graph and deep enterprise integrations.',
        pitchSummary: `${name} (${url}) live prospect submitted via MeridianVC Home quick-launcher.`,
      };
      setPendingDealInput(customDeal);
      setActiveView('ic');
      void handleRunDiligence(customDeal);
    },
    [fundProfile, markActivated, handleRunDiligence]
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
  const handleUpdateFundProfile = useCallback((next: FundProfile) => {
    setFundProfile(next);
    saveFundProfile(next);
  }, []);

  const handleUpdateLlmConfig = useCallback((next: LlmConfig) => {
    setLlmConfig(next);
    saveSessionLlmConfig(next);
  }, []);

  const handleImportPortfolioCompanies = useCallback(
    (imported: PortfolioCompany[]) => {
      markActivated();
      const next = [...imported, ...portfolio];
      setPortfolio(next);
      savePortfolio(next);
      if (imported[0]) setSelectedPortfolioCompanyId(imported[0].id);
    },
    [portfolio, markActivated]
  );

  const handleRemoveCompany = useCallback(
    (companyId: string) => {
      const next = portfolio.filter((c) => c.id !== companyId);
      if (next.length === 0) return;
      setPortfolio(next);
      savePortfolio(next);
      if (selectedPortfolioCompanyId === companyId) {
        setSelectedPortfolioCompanyId(next[0].id);
      }
      notify('Removed company from portfolio ledger.', 'info');
    },
    [portfolio, selectedPortfolioCompanyId, notify]
  );

  const handleImportWorkspace = useCallback(
    (data: {
      fundProfile?: FundProfile;
      portfolio?: PortfolioCompany[];
      webhookConfig?: WebhookConfig;
    }) => {
      if (data.fundProfile) {
        setFundProfile(data.fundProfile);
        saveFundProfile(data.fundProfile);
      }
      if (data.portfolio && data.portfolio.length > 0) {
        setPortfolio(data.portfolio);
        savePortfolio(data.portfolio);
      }
      if (data.webhookConfig) {
        setWebhookConfig(data.webhookConfig);
        saveWebhookConfig(data.webhookConfig);
      }
    },
    []
  );

  const handleResetOnboarding = useCallback(() => {
    setHasWorked(false);
    saveHasWorked(false);
    setActiveView('guide');
    notify('Onboarding reset — Home guide is now your default landing page.', 'info');
  }, [notify]);

  const handleResetDefaults = useCallback(() => {
    resetAllWorkspaceData();
    setHasWorked(false);
    setFundProfile(DEFAULT_FUND_PROFILE);
    setPortfolio(SEEDED_PORTFOLIO);
    setDiligenceHistory([]);
    setActiveDiligence(null);
    setWebhookConfig(DEFAULT_WEBHOOK_CONFIG);
    setWebhookLogs([]);
    setLlmConfig({ provider: 'local', apiKey: '', model: '' });
    setWinnerWeightPct(75);
    setActiveView('guide');
    notify('Workspace reset to default Meridian Capital Fund II profile.', 'info');
  }, [notify]);

  const handleUpdateWebhookConfig = useCallback((cfg: WebhookConfig) => {
    setWebhookConfig(cfg);
    saveWebhookConfig(cfg);
  }, []);

  const handleAppendWebhookLog = useCallback((log: WebhookDeliveryLog) => {
    setWebhookLogs((prev) => {
      const next = [log, ...prev].slice(0, 30);
      saveWebhookLogs(next);
      return next;
    });
  }, []);

  const handleClearWebhookLogs = useCallback(() => {
    setWebhookLogs([]);
    saveWebhookLogs([]);
  }, []);

  const navigate = useCallback((view: WorkspaceView) => {
    setActiveView(view);
    setMobileDrawerOpen(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F2EB] text-[#10211B]">
      {/* =================================================================== */}
      {/* DEEP FOREST INSTITUTIONAL MASTHEAD (NO LEFT SIDEBAR!)               */}
      {/* =================================================================== */}
      <header className="bg-[#0B251F] text-[#FAF8F3] border-b border-[#194036]">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Left: Institutional Brand Emblem & Customized Fund Name */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-lg text-[#D3DED9] hover:bg-[#13382F] hover:text-white"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => navigate(hasWorked ? 'ic' : 'guide')}
              className="flex items-center gap-3 text-left group min-w-0"
            >
              {/* Brass Compass Meridian SVG Crest */}
              <div className="w-9 h-9 rounded-lg bg-[#13382F] border border-[#B68D40]/50 flex items-center justify-center shrink-0 shadow-inner">
                <svg viewBox="0 0 28 28" className="w-5 h-5" aria-hidden="true">
                  <circle cx="14" cy="14" r="11" fill="none" stroke="#D4AF37" strokeWidth="1.4" />
                  <polygon points="14,4 16.5,14 14,24 11.5,14" fill="#D4AF37" />
                  <line x1="5" y1="14" x2="23" y2="14" stroke="#5EEAD4" strokeWidth="1.1" strokeOpacity="0.8" />
                </svg>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-serif text-lg font-bold tracking-tight text-[#FAF8F3]">
                    MeridianVC
                  </span>
                  <span className="hidden sm:inline-block h-3.5 w-px bg-[#265649]" />
                  <span className="hidden sm:inline-block text-xs font-medium text-[#E5D2A3] truncate max-w-[200px]">
                    {fundProfile.fundName}
                  </span>
                </div>
                <div className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8EA69E] hidden sm:block">
                  Swiss Private-Bank Venture Operating System
                </div>
              </div>
            </button>
          </div>

          {/* Center Institutional Fund Ledger Strip (Desktop) */}
          <div className="hidden xl:flex items-center gap-4 text-xs font-mono tabular-nums">
            <div className="flex items-center gap-2 rounded-lg bg-[#081D18] border border-[#194036] px-3 py-1.5">
              <span className="text-[#8EA69E] text-[10px] uppercase">Fund</span>
              <span className="font-semibold text-[#FAF8F3]">
                {formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)}
              </span>
              <span className="text-[#265649]">|</span>
              <span className="text-[#D4AF37]">{fundProfile.stageFocus}</span>
              <span className="text-[#265649]">|</span>
              <span className="text-[#8EA69E] text-[10px] uppercase">Reserves</span>
              <span className="font-semibold text-[#5EEAD4]">
                {formatMoneyM(remainingReserveM, fundProfile.currency, 1)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate('portfolio')}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#13382F] hover:bg-[#1B4A3E] border border-[#B68D40]/45 px-3 py-1.5 text-[11px] text-[#E5D2A3] transition-colors"
              title="Active portfolio drift lessons fed into IC screening"
            >
              <GitCompareArrows className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>{activePortfolioLessons.length} Live Portfolio Lessons</span>
            </button>
          </div>

          {/* Right Controls: Customize Fund + Cmd+K */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#B68D40]/60 bg-[#13382F] hover:bg-[#1A483D] text-[#E5D2A3] px-3 py-1.5 text-xs font-semibold transition-colors"
            >
              <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span className="hidden sm:inline">Customize Fund</span>
            </button>

            <button
              type="button"
              onClick={() => setCmdKOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#245144] bg-[#081D18] hover:border-[#B68D40] text-[#D3DED9] hover:text-white px-2.5 py-1.5 text-xs font-mono transition-colors"
              title="Open Command Palette (Cmd+K)"
            >
              <Command className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>K</span>
            </button>
          </div>
        </div>
      </header>

      {/* =================================================================== */}
      {/* HORIZONTAL CREAM-PARCHMENT LEDGER NAVIGATION RIBBON                 */}
      {/* =================================================================== */}
      <nav
        aria-label="Primary workspace navigation"
        className="sticky top-0 z-30 bg-[#FAF8F3]/95 backdrop-blur border-b border-[#DFD9CC]"
      >
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative shrink-0 inline-flex items-center gap-2 px-3.5 py-3 text-xs font-semibold transition-colors border-b-2 ${
                    isActive
                      ? 'border-[#B68D40] text-[#0B251F] bg-white/60'
                      : 'border-transparent text-[#52655E] hover:text-[#0B251F] hover:bg-[#EFECE3]/60'
                  }`}
                >
                  <Icon className={`w-3.5 h-3.5 ${isActive ? 'text-[#B68D40]' : 'text-[#7C8B85]'}`} />
                  <span>{item.label}</span>
                  {item.id === 'portfolio' && (
                    <span className="rounded-full bg-[#EFECE3] border border-[#DFD9CC] px-1.5 py-0.2 text-[10px] font-mono text-[#475852]">
                      {portfolio.length}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden md:flex items-center gap-2.5 text-[11px] font-mono text-[#6B7A74] shrink-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-[#DFD9CC] px-2.5 py-0.5 text-[#10211B]">
              <span
                className={`w-2 h-2 rounded-full ${
                  llmConfig.provider === 'local' ? 'bg-[#0F766E]' : 'bg-[#B68D40]'
                }`}
              />
              {llmConfig.provider === 'local'
                ? 'Local Quant Engine'
                : `BYOK · ${llmConfig.provider.toUpperCase()}`}
            </span>
          </div>
        </div>
      </nav>

      {/* =================================================================== */}
      {/* SMOOTH MOBILE SLIDE-OVER DRAWER                                     */}
      {/* =================================================================== */}
      {mobileDrawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-[#0B251F]/60 backdrop-blur-[2px]"
          onClick={() => setMobileDrawerOpen(false)}
        >
          <div
            className="w-80 max-w-[85vw] h-full bg-[#0B251F] text-[#FAF8F3] p-5 flex flex-col justify-between shadow-2xl border-r border-[#1C453A]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-[#194036] pb-4">
                <div>
                  <div className="font-serif text-xl font-bold text-[#FAF8F3]">MeridianVC</div>
                  <div className="text-xs text-[#E5D2A3]">{fundProfile.fundName}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-1.5 rounded-lg text-[#9BB0A8] hover:bg-[#13382F] hover:text-white"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="rounded-xl bg-[#071B16] border border-[#1A4237] p-3.5 grid grid-cols-2 gap-2 text-xs font-mono">
                <div>
                  <span className="text-[10px] text-[#8EA69E] block uppercase">Fund Size</span>
                  <span className="font-semibold text-[#FAF8F3]">
                    {formatMoneyM(fundProfile.fundSizeM, fundProfile.currency, 0)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#8EA69E] block uppercase">Reserves</span>
                  <span className="font-semibold text-[#5EEAD4]">
                    {formatMoneyM(remainingReserveM, fundProfile.currency, 1)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-[#8EA69E] block uppercase">Stage</span>
                  <span className="text-[#D4AF37]">{fundProfile.stageFocus}</span>
                </div>
                <div>
                  <span className="text-[10px] text-[#8EA69E] block uppercase">Live Lessons</span>
                  <span className="text-[#E5D2A3]">{activePortfolioLessons.length} active</span>
                </div>
              </div>

              <div className="space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(item.id)}
                      className={`w-full flex items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        active
                          ? 'bg-[#B68D40] text-[#0B251F] font-semibold'
                          : 'text-[#D3DED9] hover:bg-[#13382F] hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="pt-4 border-t border-[#194036] text-[11px] font-mono text-[#8EA69E]">
              Press ⌘K anytime for Command Palette
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MAIN INSTITUTIONAL WORKSPACE CANVAS                                 */}
      {/* =================================================================== */}
      <main className="flex-1 max-w-[1380px] w-full mx-auto px-4 sm:px-6 pt-6 sm:pt-8">
        {activeView === 'guide' && (
          <HowToUseView
            fundProfile={fundProfile}
            llmConfig={llmConfig}
            hasWorked={hasWorked}
            portfolioCount={portfolio.length}
            activeLessonsCount={activePortfolioLessons.length}
            onNavigate={navigate}
            onQuickLaunchCustomDeal={handleQuickLaunchCustomDeal}
            onQuickLaunchStarterDeal={handleQuickLaunchStarterDeal}
            onQuickLaunchFounderUpdate={handleQuickLaunchFounderUpdate}
            onOpenCmdK={() => setCmdKOpen(true)}
          />
        )}

        {activeView === 'ic' && (
          <IcDiligenceView
            fundProfile={fundProfile}
            portfolio={portfolio}
            activePortfolioLessons={activePortfolioLessons}
            diligenceHistory={diligenceHistory}
            activeResult={activeDiligence}
            pendingDealInput={pendingDealInput}
            running={diligenceRunning}
            errorMsg={diligenceError}
            onClearPendingDeal={() => setPendingDealInput(null)}
            onRunDiligence={handleRunDiligence}
            onSelectResult={(res) => setActiveDiligence(res)}
            onCommitToPortfolio={handleCommitToPortfolio}
            onOpenIntegrations={() => navigate('integrations')}
            onNotify={notify}
          />
        )}

        {activeView === 'portfolio' && (
          <PortfolioReserveView
            fundProfile={fundProfile}
            portfolio={portfolio}
            analysis={portfolioAnalysis}
            loading={portfolioLoading}
            errorMsg={portfolioError}
            winnerWeightPct={winnerWeightPct}
            selectedCompanyId={selectedPortfolioCompanyId}
            openUpdateDrawerToken={openUpdateDrawerToken}
            onChangeWinnerWeight={setWinnerWeightPct}
            onSelectCompany={setSelectedPortfolioCompanyId}
            onIngestFounderUpdate={handleIngestFounderUpdate}
            onImportPortfolioCompanies={handleImportPortfolioCompanies}
            onRemoveCompany={handleRemoveCompany}
            onNavigateToIc={() => navigate('ic')}
            onNotify={notify}
          />
        )}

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
            fundProfile={fundProfile}
            portfolio={portfolio}
            webhookConfig={webhookConfig}
            llmConfig={llmConfig}
            onUpdateFundProfile={handleUpdateFundProfile}
            onUpdateLlmConfig={handleUpdateLlmConfig}
            onImportWorkspace={handleImportWorkspace}
            onResetDefaults={handleResetDefaults}
            onResetOnboarding={handleResetOnboarding}
            onNotify={notify}
          />
        )}
      </main>

      {/* Institutional Editorial Footer */}
      <footer className="border-t border-[#DFD9CC] bg-[#FAF8F3] mt-auto">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B7A74] font-mono">
          <span>MeridianVC · Closed-Loop Institutional Venture OS · Local-First Ledger</span>
          <span>
            Active Fund: <strong className="text-[#10211B]">{fundProfile.fundName}</strong> ({fundProfile.currency})
          </span>
        </div>
      </footer>

      {/* Command Palette */}
      <CommandPalette
        open={cmdKOpen}
        onClose={() => setCmdKOpen(false)}
        portfolio={portfolio}
        onNavigate={navigate}
        onRunStarterDeal={handleQuickLaunchStarterDeal}
        onOpenFounderUpdate={handleQuickLaunchFounderUpdate}
        onInspectCompany={(companyId) => {
          setSelectedPortfolioCompanyId(companyId);
          navigate('portfolio');
        }}
      />

      {/* Toast Notification Banner */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-md rounded-xl border px-4 py-3 shadow-xl flex items-start gap-2.5 text-xs ${
            toast.tone === 'success'
              ? 'bg-[#0B251F] border-[#B68D40] text-[#FAF8F3]'
              : toast.tone === 'warn'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
              : 'bg-white border-[#DFD9CC] text-[#10211B]'
          }`}
        >
          {toast.tone === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#D4AF37] shrink-0 mt-0.5" />
          ) : toast.tone === 'warn' ? (
            <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0 mt-0.5" />
          ) : (
            <Info className="w-4 h-4 text-[#0F766E] shrink-0 mt-0.5" />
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
