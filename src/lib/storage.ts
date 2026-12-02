import {
  buildDefaultFundWorkspaces,
  DEFAULT_FIRM_IDENTITY,
  DEFAULT_FUND_PROFILE,
  DEFAULT_TEAM_ROSTER,
  DEFAULT_WEBHOOK_CONFIG,
  SEEDED_PORTFOLIO,
} from './vc/presets';
import type {
  DiligenceResult,
  FirmIdentity,
  FundProfile,
  FundWorkspace,
  LlmConfig,
  OnboardingProgressMeta,
  PortfolioCompany,
  TeamMember,
  WebhookConfig,
  WebhookDeliveryLog,
} from './vc/types';

const KEYS = {
  hasWorked: 'meridian_vc_v1_has_worked',
  fundProfile: 'meridian_vc_v1_fund_profile',
  portfolio: 'meridian_vc_v1_portfolio',
  diligenceHistory: 'meridian_vc_v1_diligence_history',
  webhookConfig: 'meridian_vc_v1_webhook_config',
  webhookLogs: 'meridian_vc_v1_webhook_logs',
  llmSession: 'meridian_vc_v1_llm_session',
  // Multi-Fund SaaS v2 keys
  workspaces: 'meridian_vc_v2_workspaces',
  activeWorkspaceId: 'meridian_vc_v2_active_workspace_id',
  firmIdentity: 'meridian_vc_v2_firm_identity',
  teamRoster: 'meridian_vc_v2_team_roster',
  onboardingMeta: 'meridian_vc_v2_onboarding_meta',
};

function readJson<T>(storage: Storage | undefined, key: string, fallback: T): T {
  if (!storage) return fallback;
  try {
    const raw = storage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(storage: Storage | undefined, key: string, value: unknown): void {
  if (!storage) return;
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadHasWorked(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(KEYS.hasWorked) === 'true';
}

export function saveHasWorked(val: boolean): void {
  if (typeof window === 'undefined') return;
  if (val) {
    window.localStorage.setItem(KEYS.hasWorked, 'true');
  } else {
    window.localStorage.removeItem(KEYS.hasWorked);
  }
}

export function loadFundProfile(): FundProfile {
  if (typeof window === 'undefined') return DEFAULT_FUND_PROFILE;
  const saved = readJson<Partial<FundProfile>>(window.localStorage, KEYS.fundProfile, {});
  return {
    ...DEFAULT_FUND_PROFILE,
    ...saved,
    targetSectors: Array.isArray(saved.targetSectors)
      ? saved.targetSectors
      : DEFAULT_FUND_PROFILE.targetSectors,
    negativeThesis: Array.isArray(saved.negativeThesis)
      ? saved.negativeThesis
      : DEFAULT_FUND_PROFILE.negativeThesis,
  };
}

export function saveFundProfile(profile: FundProfile): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.fundProfile, profile);
}

export function loadPortfolio(): PortfolioCompany[] {
  if (typeof window === 'undefined') return SEEDED_PORTFOLIO;
  const saved = readJson<PortfolioCompany[] | null>(window.localStorage, KEYS.portfolio, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : SEEDED_PORTFOLIO;
}

export function savePortfolio(companies: PortfolioCompany[]): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.portfolio, companies);
}

export function loadDiligenceHistory(): DiligenceResult[] {
  if (typeof window === 'undefined') return [];
  const saved = readJson<DiligenceResult[]>(window.localStorage, KEYS.diligenceHistory, []);
  return Array.isArray(saved) ? saved : [];
}

export function saveDiligenceHistory(runs: DiligenceResult[]): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.diligenceHistory, runs.slice(0, 20));
}

export function loadWebhookConfig(): WebhookConfig {
  if (typeof window === 'undefined') return DEFAULT_WEBHOOK_CONFIG;
  const saved = readJson<Partial<WebhookConfig>>(window.localStorage, KEYS.webhookConfig, {});
  return { ...DEFAULT_WEBHOOK_CONFIG, ...saved };
}

export function saveWebhookConfig(cfg: WebhookConfig): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.webhookConfig, cfg);
}

export function loadWebhookLogs(): WebhookDeliveryLog[] {
  if (typeof window === 'undefined') return [];
  const saved = readJson<WebhookDeliveryLog[]>(window.localStorage, KEYS.webhookLogs, []);
  return Array.isArray(saved) ? saved : [];
}

export function saveWebhookLogs(logs: WebhookDeliveryLog[]): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.webhookLogs, logs.slice(0, 30));
}

export function loadSessionLlmConfig(): LlmConfig {
  if (typeof window === 'undefined') return { provider: 'local', apiKey: '', model: '' };
  return readJson<LlmConfig>(window.sessionStorage, KEYS.llmSession, {
    provider: 'local',
    apiKey: '',
    model: '',
  });
}

export function saveSessionLlmConfig(cfg: LlmConfig): void {
  if (typeof window === 'undefined') return;
  if (cfg.provider === 'local') {
    window.sessionStorage.removeItem(KEYS.llmSession);
  } else {
    writeJson(window.sessionStorage, KEYS.llmSession, cfg);
  }
}

export function normalizeDealVoteKey(companyName: string): string {
  return (companyName || 'deal').trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
}

export function loadOnboardingMeta(): OnboardingProgressMeta {
  if (typeof window === 'undefined') {
    return { brandedFund: false, invitedTeamOrSlack: false };
  }
  const saved = readJson<Partial<OnboardingProgressMeta>>(window.localStorage, KEYS.onboardingMeta, {});
  return {
    brandedFund: Boolean(saved.brandedFund),
    invitedTeamOrSlack: Boolean(saved.invitedTeamOrSlack),
  };
}

export function saveOnboardingMeta(meta: OnboardingProgressMeta): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.onboardingMeta, meta);
}

function sanitizeWorkspace(ws: Partial<FundWorkspace>, fallback: FundWorkspace): FundWorkspace {
  const fp = ws.fundProfile ? { ...fallback.fundProfile, ...ws.fundProfile } : fallback.fundProfile;
  return {
    id: typeof ws.id === 'string' && ws.id.trim() ? ws.id : fallback.id,
    createdAt: typeof ws.createdAt === 'string' ? ws.createdAt : fallback.createdAt,
    fundProfile: {
      ...fp,
      targetSectors: Array.isArray(fp.targetSectors) ? fp.targetSectors : fallback.fundProfile.targetSectors,
      negativeThesis: Array.isArray(fp.negativeThesis) ? fp.negativeThesis : fallback.fundProfile.negativeThesis,
    },
    portfolio: Array.isArray(ws.portfolio) ? ws.portfolio : fallback.portfolio,
    diligenceHistory: Array.isArray(ws.diligenceHistory) ? ws.diligenceHistory.slice(0, 20) : [],
    icVotes: ws.icVotes && typeof ws.icVotes === 'object' ? ws.icVotes : {},
    winnerWeightPct: typeof ws.winnerWeightPct === 'number' ? ws.winnerWeightPct : 75,
  };
}

export function loadFundWorkspaces(): FundWorkspace[] {
  const defaults = buildDefaultFundWorkspaces();
  if (typeof window === 'undefined') return defaults;

  const saved = readJson<FundWorkspace[] | null>(window.localStorage, KEYS.workspaces, null);
  if (Array.isArray(saved) && saved.length > 0) {
    return saved.map((ws, idx) => sanitizeWorkspace(ws, defaults[idx] || defaults[0]));
  }

  // Seamless migration from v1 single-fund storage if present
  const hasV1Fund = Boolean(window.localStorage.getItem(KEYS.fundProfile));
  const hasV1Port = Boolean(window.localStorage.getItem(KEYS.portfolio));
  const hasV1Hist = Boolean(window.localStorage.getItem(KEYS.diligenceHistory));
  if (hasV1Fund || hasV1Port || hasV1Hist) {
    const migratedFirst: FundWorkspace = {
      ...defaults[0],
      fundProfile: hasV1Fund ? loadFundProfile() : defaults[0].fundProfile,
      portfolio: hasV1Port ? loadPortfolio() : defaults[0].portfolio,
      diligenceHistory: hasV1Hist ? loadDiligenceHistory() : [],
    };
    const next = [migratedFirst, ...defaults.slice(1)];
    writeJson(window.localStorage, KEYS.workspaces, next);
    return next;
  }

  return defaults;
}

export function saveFundWorkspaces(workspaces: FundWorkspace[]): void {
  if (typeof window === 'undefined') return;
  const trimmed = workspaces.map((ws) => ({
    ...ws,
    diligenceHistory: ws.diligenceHistory.slice(0, 20),
  }));
  writeJson(window.localStorage, KEYS.workspaces, trimmed);
}

export function loadActiveWorkspaceId(workspaces: FundWorkspace[]): string {
  const fallback = workspaces[0]?.id || 'ws-meridian-seed-ii';
  if (typeof window === 'undefined') return fallback;
  const saved = window.localStorage.getItem(KEYS.activeWorkspaceId);
  if (saved && workspaces.some((w) => w.id === saved)) return saved;
  return fallback;
}

export function saveActiveWorkspaceId(id: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(KEYS.activeWorkspaceId, id);
}

export function loadFirmIdentity(): FirmIdentity {
  if (typeof window === 'undefined') return DEFAULT_FIRM_IDENTITY;
  const saved = readJson<Partial<FirmIdentity>>(window.localStorage, KEYS.firmIdentity, {});
  return {
    firmName: saved.firmName?.trim() || DEFAULT_FIRM_IDENTITY.firmName,
    monogram: (saved.monogram?.trim() || DEFAULT_FIRM_IDENTITY.monogram).slice(0, 3).toUpperCase(),
    planBadge: saved.planBadge?.trim() || DEFAULT_FIRM_IDENTITY.planBadge,
    icQuorumRequired:
      typeof saved.icQuorumRequired === 'number' && saved.icQuorumRequired >= 1
        ? Math.min(10, Math.round(saved.icQuorumRequired))
        : DEFAULT_FIRM_IDENTITY.icQuorumRequired,
  };
}

export function saveFirmIdentity(identity: FirmIdentity): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.firmIdentity, identity);
}

export function loadTeamRoster(): TeamMember[] {
  if (typeof window === 'undefined') return DEFAULT_TEAM_ROSTER;
  const saved = readJson<TeamMember[] | null>(window.localStorage, KEYS.teamRoster, null);
  return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_TEAM_ROSTER;
}

export function saveTeamRoster(roster: TeamMember[]): void {
  if (typeof window === 'undefined') return;
  writeJson(window.localStorage, KEYS.teamRoster, roster);
}

export function exportWorkspaceBundle(params: {
  fundProfile: FundProfile;
  portfolio: PortfolioCompany[];
  webhookConfig: WebhookConfig;
  firmIdentity?: FirmIdentity;
  teamRoster?: TeamMember[];
  workspaces?: FundWorkspace[];
}): string {
  return JSON.stringify(
    {
      schema: 'meridian-vc-workspace-v2',
      exportedAt: new Date().toISOString(),
      firmIdentity: params.firmIdentity,
      teamRoster: params.teamRoster,
      workspaces: params.workspaces,
      fundProfile: params.fundProfile,
      portfolio: params.portfolio,
      webhookConfig: params.webhookConfig,
    },
    null,
    2
  );
}

export function importWorkspaceBundle(rawJson: string): {
  ok: boolean;
  message: string;
  fundProfile?: FundProfile;
  portfolio?: PortfolioCompany[];
  webhookConfig?: WebhookConfig;
  firmIdentity?: FirmIdentity;
  teamRoster?: TeamMember[];
  workspaces?: FundWorkspace[];
} {
  try {
    const parsed = JSON.parse(rawJson);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, message: 'Invalid JSON configuration file.' };
    }
    const fundProfile = parsed.fundProfile
      ? { ...DEFAULT_FUND_PROFILE, ...parsed.fundProfile }
      : undefined;
    const portfolio = Array.isArray(parsed.portfolio) ? parsed.portfolio : undefined;
    const webhookConfig = parsed.webhookConfig
      ? { ...DEFAULT_WEBHOOK_CONFIG, ...parsed.webhookConfig }
      : undefined;
    const firmIdentity = parsed.firmIdentity
      ? { ...DEFAULT_FIRM_IDENTITY, ...parsed.firmIdentity }
      : undefined;
    const teamRoster = Array.isArray(parsed.teamRoster) ? (parsed.teamRoster as TeamMember[]) : undefined;
    const workspaces = Array.isArray(parsed.workspaces) ? (parsed.workspaces as FundWorkspace[]) : undefined;

    if (!fundProfile && !portfolio && !webhookConfig && !firmIdentity && !teamRoster && !workspaces) {
      return { ok: false, message: 'No recognizable MeridianVC workspace fields found.' };
    }
    return {
      ok: true,
      message: workspaces
        ? `Imported MeridianVC Multi-Fund workspace (${workspaces.length} fund(s)).`
        : 'Imported MeridianVC fund profile and portfolio workspace.',
      fundProfile,
      portfolio,
      webhookConfig,
      firmIdentity,
      teamRoster,
      workspaces,
    };
  } catch {
    return { ok: false, message: 'Failed to parse workspace JSON.' };
  }
}

export function resetAllWorkspaceData(): void {
  if (typeof window === 'undefined') return;
  Object.values(KEYS).forEach((k) => window.localStorage.removeItem(k));
  window.sessionStorage.removeItem(KEYS.llmSession);
}
