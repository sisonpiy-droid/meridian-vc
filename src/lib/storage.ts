import {
  DEFAULT_FUND_PROFILE,
  DEFAULT_WEBHOOK_CONFIG,
  SEEDED_PORTFOLIO,
} from './vc/presets';
import type {
  DiligenceResult,
  FundProfile,
  LlmConfig,
  PortfolioCompany,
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

export function exportWorkspaceBundle(params: {
  fundProfile: FundProfile;
  portfolio: PortfolioCompany[];
  webhookConfig: WebhookConfig;
}): string {
  return JSON.stringify(
    {
      schema: 'meridian-vc-workspace-v1',
      exportedAt: new Date().toISOString(),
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
    if (!fundProfile && !portfolio && !webhookConfig) {
      return { ok: false, message: 'No recognizable MeridianVC workspace fields found.' };
    }
    return {
      ok: true,
      message: 'Imported MeridianVC fund profile and portfolio workspace.',
      fundProfile,
      portfolio,
      webhookConfig,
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
