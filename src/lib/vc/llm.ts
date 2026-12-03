import {
  VERIFIED_GEMINI_DIRECT_MODELS,
  callGeminiDirect,
  getGeminiDirectApiKeys,
  isGeminiDirectConfigured,
} from '@/lib/platform/geminiDirect';
import {
  VERIFIED_GOOGLE_MODELS,
  callGoogleViaOpenRouter,
  getOpenRouterApiKey,
  normalizeGoogleModelId,
} from '@/lib/platform/openrouter';
import type { LlmConfig, LlmProvider } from './types';

export const DEFAULT_LLM_MODELS: Record<LlmProvider, string> = {
  local: 'meridian-local-quant-v1',
  gemini: VERIFIED_GOOGLE_MODELS.default,
  openai: VERIFIED_GOOGLE_MODELS.default,
  anthropic: VERIFIED_GOOGLE_MODELS.default,
};

export interface ResolvedLlmConfig {
  provider: LlmProvider;
  model: string;
  apiKey: string;
  isLive: boolean;
}

export interface LlmCompletionResult {
  ok: boolean;
  text?: string;
  mode: 'live-llm' | 'local-quant-engine';
  providerUsed: string;
  latencyMs: number;
  note?: string;
}

export interface ModelConnectivityResult {
  ok: boolean;
  provider: LlmProvider;
  model: string;
  mode: 'live-llm' | 'local-quant-engine';
  latencyMs: number;
  message: string;
}

function readEnvKey(provider: LlmProvider): string {
  if (provider === 'local') return '';
  return getGeminiDirectApiKeys()[0] || getOpenRouterApiKey();
}

export function resolveEffectiveLlmConfig(config?: LlmConfig): ResolvedLlmConfig {
  const requested: LlmProvider =
    config?.provider ?? (isGeminiDirectConfigured() || getOpenRouterApiKey() ? 'gemini' : 'local');
  if (requested === 'local') {
    return {
      provider: 'local',
      model: DEFAULT_LLM_MODELS.local,
      apiKey: '',
      isLive: false,
    };
  }

  // Policy: Only Google models via OpenRouter are permitted
  if (requested === 'openai' || requested === 'anthropic') {
    return {
      provider: requested,
      model: config?.model?.trim() || DEFAULT_LLM_MODELS[requested],
      apiKey: '',
      isLive: false,
    };
  }

  let model: string = VERIFIED_GOOGLE_MODELS.default;
  try {
    model = normalizeGoogleModelId(config?.model, 'default');
  } catch {
    model = config?.model?.trim() || VERIFIED_GOOGLE_MODELS.default;
  }
  const apiKey = config?.apiKey?.trim() || readEnvKey(requested);
  return {
    provider: 'gemini',
    model,
    apiKey,
    isLive: apiKey.length > 0,
  };
}

function mapProviderHttpError(provider: LlmProvider, status: number): string {
  const label = provider.toUpperCase();
  if (status === 401 || status === 403) {
    return `${label} authentication failed (HTTP ${status}). Verify your API key or switch to Local Quant Engine.`;
  }
  if (status === 404) {
    return `${label} model endpoint not found (HTTP 404). Check the configured model identifier.`;
  }
  if (status === 429) {
    return `${label} rate limit or quota exceeded (HTTP 429). Retry shortly or use Local Quant Engine.`;
  }
  if (status >= 500) {
    return `${label} upstream service error (HTTP ${status}). Automatically falling back to Local Quant Engine.`;
  }
  return `${label} request failed with HTTP ${status}.`;
}

export async function generateLlmCompletion(params: {
  config?: LlmConfig;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  timeoutMs?: number;
}): Promise<LlmCompletionResult> {
  const started = Date.now();
  const resolved = resolveEffectiveLlmConfig(params.config);

  if (resolved.provider === 'openai' || resolved.provider === 'anthropic') {
    return {
      ok: false,
      mode: 'local-quant-engine',
      providerUsed: DEFAULT_LLM_MODELS.local,
      latencyMs: Math.max(1, Date.now() - started),
      note: 'POLICY_BLOCKED: Only Google models ("google/...") via OpenRouter are permitted.',
    };
  }

  if (!resolved.isLive) {
    return {
      ok: false,
      mode: 'local-quant-engine',
      providerUsed: DEFAULT_LLM_MODELS.local,
      latencyMs: Math.max(1, Date.now() - started),
      note:
        resolved.provider === 'local'
          ? 'Using deterministic local institutional quant engine.'
          : 'OPENROUTER_API_KEY not configured; auto-fallback to local quant engine.',
    };
  }

  const useDirectGemini =
    isGeminiDirectConfigured() ||
    resolved.apiKey.startsWith('AIza') ||
    resolved.apiKey.startsWith('AQ.');

  if (useDirectGemini) {
    const direct = await callGeminiDirect({
      apiKey: resolved.apiKey.startsWith('sk-or-') ? undefined : resolved.apiKey,
      model: VERIFIED_GEMINI_DIRECT_MODELS.default,
      systemPrompt: params.systemPrompt,
      userPrompt: params.userPrompt,
      maxTokens: params.maxTokens ?? 900,
      timeoutMs: params.timeoutMs ?? 15_000,
    });
    if (direct.ok && direct.text) {
      return {
        ok: true,
        text: direct.text,
        mode: 'live-llm',
        providerUsed: `gemini-direct:${direct.modelUsed}`,
        latencyMs: direct.latencyMs,
      };
    }
    if (!getOpenRouterApiKey()) {
      return {
        ok: false,
        mode: 'local-quant-engine',
        providerUsed: DEFAULT_LLM_MODELS.local,
        latencyMs: direct.latencyMs,
        note: direct.error || mapProviderHttpError('gemini', direct.httpStatus ?? 503),
      };
    }
  }

  const res = await callGoogleViaOpenRouter({
    apiKey: resolved.apiKey,
    model: resolved.model,
    systemPrompt: params.systemPrompt,
    userPrompt: params.userPrompt,
    maxTokens: params.maxTokens ?? 900,
    timeoutMs: params.timeoutMs ?? 12_000,
  });

  if (!res.ok || !res.text) {
    return {
      ok: false,
      mode: 'local-quant-engine',
      providerUsed: DEFAULT_LLM_MODELS.local,
      latencyMs: res.latencyMs,
      note: res.error || mapProviderHttpError('gemini', res.httpStatus ?? 503),
    };
  }

  return {
    ok: true,
    text: res.text,
    mode: 'live-llm',
    providerUsed: `openrouter:${res.modelUsed}`,
    latencyMs: res.latencyMs,
  };
}

export async function testModelConnectivity(config?: LlmConfig): Promise<ModelConnectivityResult> {
  const started = Date.now();
  const resolved = resolveEffectiveLlmConfig(config);

  if (resolved.provider === 'local') {
    return {
      ok: true,
      provider: 'local',
      model: DEFAULT_LLM_MODELS.local,
      mode: 'local-quant-engine',
      latencyMs: Math.max(1, Date.now() - started),
      message: 'Local Quantitative Institutional Engine online (zero-key deterministic mode).',
    };
  }

  if (!resolved.apiKey) {
    return {
      ok: false,
      provider: resolved.provider,
      model: resolved.model,
      mode: 'local-quant-engine',
      latencyMs: Math.max(1, Date.now() - started),
      message: `API key required for ${resolved.provider.toUpperCase()}. Paste a BYOK key or use Local Quant Engine.`,
    };
  }

  const probe = await generateLlmCompletion({
    config: { provider: resolved.provider, apiKey: resolved.apiKey, model: resolved.model },
    systemPrompt: 'Respond with exactly OK.',
    userPrompt: 'Connectivity ping.',
    maxTokens: 16,
    timeoutMs: 8000,
  });

  if (probe.ok) {
    return {
      ok: true,
      provider: resolved.provider,
      model: resolved.model,
      mode: 'live-llm',
      latencyMs: probe.latencyMs,
      message: `Connected to ${resolved.provider.toUpperCase()} (${resolved.model}) in ${probe.latencyMs}ms.`,
    };
  }

  return {
    ok: false,
    provider: resolved.provider,
    model: resolved.model,
    mode: 'local-quant-engine',
    latencyMs: probe.latencyMs,
    message: probe.note || `Failed to reach ${resolved.provider.toUpperCase()}.`,
  };
}
