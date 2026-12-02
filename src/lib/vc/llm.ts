import type { LlmConfig, LlmProvider } from './types';

export const DEFAULT_LLM_MODELS: Record<LlmProvider, string> = {
  local: 'meridian-local-quant-v1',
  gemini: 'gemini-2.5-flash',
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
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
  if (provider === 'gemini') return process.env.GEMINI_API_KEY?.trim() || '';
  if (provider === 'openai') return process.env.OPENAI_API_KEY?.trim() || '';
  if (provider === 'anthropic') return process.env.ANTHROPIC_API_KEY?.trim() || '';
  return '';
}

export function resolveEffectiveLlmConfig(config?: LlmConfig): ResolvedLlmConfig {
  const provider: LlmProvider = config?.provider ?? 'local';
  const model = (config?.model?.trim() || DEFAULT_LLM_MODELS[provider]) ?? DEFAULT_LLM_MODELS.local;

  if (provider === 'local') {
    return {
      provider: 'local',
      model: DEFAULT_LLM_MODELS.local,
      apiKey: '',
      isLive: false,
    };
  }

  // Resolution order: per-request BYOK key -> server env var -> deterministic local fallback
  const apiKey = config?.apiKey?.trim() || readEnvKey(provider);
  return {
    provider,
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

  if (!resolved.isLive) {
    return {
      ok: false,
      mode: 'local-quant-engine',
      providerUsed: DEFAULT_LLM_MODELS.local,
      latencyMs: Math.max(1, Date.now() - started),
      note:
        resolved.provider === 'local'
          ? 'Using deterministic local institutional quant engine.'
          : `No API key provided for ${resolved.provider}; auto-fallback to local quant engine.`,
    };
  }

  const maxTokens = params.maxTokens ?? 900;
  const timeoutMs = params.timeoutMs ?? 12_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    if (resolved.provider === 'gemini') {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        resolved.model
      )}:generateContent?key=${encodeURIComponent(resolved.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: params.systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: params.userPrompt }] }],
          generationConfig: {
            maxOutputTokens: maxTokens,
            temperature: 0.25,
          },
        }),
      });

      if (!res.ok) {
        return {
          ok: false,
          mode: 'local-quant-engine',
          providerUsed: DEFAULT_LLM_MODELS.local,
          latencyMs: Math.max(1, Date.now() - started),
          note: mapProviderHttpError('gemini', res.status),
        };
      }

      const data = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim();

      if (!text) {
        return {
          ok: false,
          mode: 'local-quant-engine',
          providerUsed: DEFAULT_LLM_MODELS.local,
          latencyMs: Math.max(1, Date.now() - started),
          note: 'Gemini returned an empty response; fell back to local quant engine.',
        };
      }

      return {
        ok: true,
        text,
        mode: 'live-llm',
        providerUsed: `gemini:${resolved.model}`,
        latencyMs: Math.max(1, Date.now() - started),
      };
    }

    if (resolved.provider === 'openai') {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${resolved.apiKey}`,
        },
        body: JSON.stringify({
          model: resolved.model,
          max_tokens: maxTokens,
          temperature: 0.25,
          messages: [
            { role: 'system', content: params.systemPrompt },
            { role: 'user', content: params.userPrompt },
          ],
        }),
      });

      if (!res.ok) {
        return {
          ok: false,
          mode: 'local-quant-engine',
          providerUsed: DEFAULT_LLM_MODELS.local,
          latencyMs: Math.max(1, Date.now() - started),
          note: mapProviderHttpError('openai', res.status),
        };
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content?.trim();

      if (!text) {
        return {
          ok: false,
          mode: 'local-quant-engine',
          providerUsed: DEFAULT_LLM_MODELS.local,
          latencyMs: Math.max(1, Date.now() - started),
          note: 'OpenAI returned an empty completion; fell back to local quant engine.',
        };
      }

      return {
        ok: true,
        text,
        mode: 'live-llm',
        providerUsed: `openai:${resolved.model}`,
        latencyMs: Math.max(1, Date.now() - started),
      };
    }

    if (resolved.provider === 'anthropic') {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': resolved.apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: resolved.model,
          max_tokens: maxTokens,
          temperature: 0.25,
          system: params.systemPrompt,
          messages: [{ role: 'user', content: params.userPrompt }],
        }),
      });

      if (!res.ok) {
        return {
          ok: false,
          mode: 'local-quant-engine',
          providerUsed: DEFAULT_LLM_MODELS.local,
          latencyMs: Math.max(1, Date.now() - started),
          note: mapProviderHttpError('anthropic', res.status),
        };
      }

      const data = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = data.content
        ?.filter((c) => c.type === 'text')
        .map((c) => c.text ?? '')
        .join('')
        .trim();

      if (!text) {
        return {
          ok: false,
          mode: 'local-quant-engine',
          providerUsed: DEFAULT_LLM_MODELS.local,
          latencyMs: Math.max(1, Date.now() - started),
          note: 'Anthropic returned an empty message; fell back to local quant engine.',
        };
      }

      return {
        ok: true,
        text,
        mode: 'live-llm',
        providerUsed: `anthropic:${resolved.model}`,
        latencyMs: Math.max(1, Date.now() - started),
      };
    }

    return {
      ok: false,
      mode: 'local-quant-engine',
      providerUsed: DEFAULT_LLM_MODELS.local,
      latencyMs: Math.max(1, Date.now() - started),
      note: 'Unsupported provider specified; fell back to local quant engine.',
    };
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    return {
      ok: false,
      mode: 'local-quant-engine',
      providerUsed: DEFAULT_LLM_MODELS.local,
      latencyMs: Math.max(1, Date.now() - started),
      note: isAbort
        ? `${resolved.provider.toUpperCase()} request timed out; fell back to local quant engine.`
        : `${resolved.provider.toUpperCase()} network call failed; fell back to local quant engine.`,
    };
  } finally {
    clearTimeout(timer);
  }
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
