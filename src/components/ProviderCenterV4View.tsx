'use client';

// MeridianVC — Project Ascension V4 (Section 32)
// Provider & Integration Configuration Center
// Client-safe (zero node:* imports). Wired to GET/POST /api/providers.
// NEVER presents an unconnected integration as connected; surfaces honest fallback modes
// and executes live connection probes via POST /api/providers.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Loader2,
  Plug,
  RefreshCw,
  ShieldCheck,
  WifiOff,
  Zap,
} from 'lucide-react';

interface ProviderRowView {
  key: string;
  name: string;
  category: 'ai_provider' | 'research_provider' | 'vc_integration' | 'database';
  essential: boolean;
  envVars: string[];
  requiredPermissions: string;
  authMethod: string;
  officialApiAvailable: boolean;
  fallbackMode: string;
  dependentFeatures: string[];
  rateLimitPolicy: {
    requestsPerMinute: number;
    maxRetries: number;
    backoffMs: number;
  };
  verificationEndpointDescription: string;
  status:
    | 'connected_verified'
    | 'configured_unverified'
    | 'unconnected'
    | 'public_no_key_required'
    | 'error';
  configuredEnvVars: string[];
  missingEnvVars: string[];
  honestNote: string;
}

interface ProviderTestResult {
  providerKey: string;
  ok: boolean;
  status: ProviderRowView['status'];
  latencyMs: number;
  message: string;
}

interface ProviderCenterPayload {
  orgId: string;
  authenticated: boolean;
  providers: ProviderRowView[];
  summary: {
    total: number;
    essentialConfigured: number;
    essentialTotal: number;
    publicReady: number;
    unconnected: number;
  };
  agentContracts?: Array<{
    id?: string;
    name?: string;
    role?: string;
    mission?: string;
    authority?: string;
  }>;
}

const STATUS_BADGE: Record<ProviderRowView['status'], { label: string; cls: string }> = {
  connected_verified: {
    label: 'Connected & Verified',
    cls: 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]',
  },
  public_no_key_required: {
    label: 'Public Ready (No Key)',
    cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  configured_unverified: {
    label: 'Env Present (Unverified)',
    cls: 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]',
  },
  unconnected: {
    label: 'Unconnected',
    cls: 'bg-[#FBFBFC] text-[#5E6680] border-[#D9DCE5]',
  },
  error: {
    label: 'Connection Error',
    cls: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
};

interface ProviderCenterV4ViewProps {
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

export function ProviderCenterV4View({ onNotify }: ProviderCenterV4ViewProps) {
  const [data, setData] = useState<ProviderCenterPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [testingKey, setTestingKey] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, ProviderTestResult>>({});

  const loadMatrix = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/providers', { cache: 'no-store' });
      const payload = (await res.json().catch(() => ({}))) as ProviderCenterPayload & {
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(payload.error || `Failed to load /api/providers (HTTP ${res.status}).`);
        return;
      }
      setData(payload);
    } catch {
      setErrorMsg('Network error loading /api/providers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMatrix();
  }, [loadMatrix]);

  const handleTestProvider = async (providerKey: string) => {
    setTestingKey(providerKey);
    try {
      const res = await fetch('/api/providers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerKey }),
      });
      const result = (await res.json().catch(() => ({}))) as Partial<ProviderTestResult> & {
        error?: string;
      };
      if (!res.ok) {
        const msg =
          result.error ||
          'Sign in as Analyst/Partner via the Platform Auth dock to execute live provider tests.';
        setTestResults((prev) => ({
          ...prev,
          [providerKey]: {
            providerKey,
            ok: false,
            status: 'error',
            latencyMs: 0,
            message: msg,
          },
        }));
        onNotify?.(msg, 'warn');
        return;
      }
      const typed = result as ProviderTestResult;
      setTestResults((prev) => ({ ...prev, [providerKey]: typed }));
      onNotify?.(
        `${providerKey}: ${typed.message} (${typed.latencyMs}ms)`,
        typed.ok ? 'success' : 'warn'
      );
    } finally {
      setTestingKey(null);
    }
  };

  const filteredProviders = useMemo(() => {
    const list = data?.providers ?? [];
    if (categoryFilter === 'all') return list;
    return list.filter((p) => p.category === categoryFilter);
  }, [data, categoryFilter]);

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <section className="rounded-2xl bg-[#0E1A36] border border-[#1C233D] p-6 text-[#FBFBFC] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2A3A66] border border-[#4A67E8]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B8C4F5]">
                Ascension V4 · Section 32 Readiness Center
              </span>
              <span className="rounded-full bg-[#13192B] border border-[#273257] px-2.5 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                Honest Unconnected States · Zero Hardcoded Secrets
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
              Provider &amp; Integration Configuration Center
            </h2>
            <p className="text-xs text-[#C2C6D3] max-w-3xl">
              Inspect live readiness across Neon PostgreSQL, Google-pinned OpenRouter &amp; optional
              LLM adapters, lawful research registries, and VC workflow connectors (Affinity, Attio,
              Carta, Google Drive, Box, DocSend). Unconnected services are labeled honestly with
              their deterministic fallbacks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadMatrix()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C2A52] hover:bg-[#1E2642] border border-[#273257] px-3 py-2 text-xs font-mono text-[#B8C4F5]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
        </div>

        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#1C233D] font-mono text-xs">
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Total Catalog</span>
              <span className="text-lg font-bold text-[#FBFBFC] tabular-nums">
                {data.summary.total}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Essential Configured</span>
              <span className="text-lg font-bold text-[#8EA2F7] tabular-nums">
                {data.summary.essentialConfigured} / {data.summary.essentialTotal}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Public No-Key Ready</span>
              <span className="text-lg font-bold text-[#5EEAD4] tabular-nums">
                {data.summary.publicReady}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Unconnected</span>
              <span className="text-lg font-bold text-[#C2C6D3] tabular-nums">
                {data.summary.unconnected}
              </span>
            </div>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* Category Filter */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: 'All Providers', icon: Plug },
          { id: 'database', label: 'Database', icon: Database },
          { id: 'ai_provider', label: 'AI Providers', icon: Cpu },
          { id: 'research_provider', label: 'Research Registries', icon: Globe },
          { id: 'vc_integration', label: 'VC Stack Connectors', icon: ShieldCheck },
        ].map((cat) => {
          const Icon = cat.icon;
          const active = categoryFilter === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCategoryFilter(cat.id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors ${
                active
                  ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#0E1A36]'
                  : 'bg-[#FBFBFC] text-[#4D5670] border-[#D9DCE5] hover:text-[#0E1A36]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {cat.label}
            </button>
          );
        })}
      </div>

      {/* Provider Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filteredProviders.map((prov) => {
          const latestTest = testResults[prov.key];
          const displayStatus = latestTest?.status ?? prov.status;
          const badge = STATUS_BADGE[displayStatus] ?? STATUS_BADGE.unconnected;
          const isTesting = testingKey === prov.key;

          return (
            <article key={prov.key} className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EEF0F5] pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-base font-semibold text-[#0E1A36]">
                      {prov.name}
                    </h3>
                    {prov.essential && (
                      <span className="rounded bg-[#0E1A36] text-[#B8C4F5] px-1.5 py-0.5 font-mono text-[9px] uppercase">
                        Essential
                      </span>
                    )}
                    {!prov.officialApiAvailable && (
                      <span className="rounded bg-[#EEF1FD] border border-[#FDE68A] text-[#92400E] px-1.5 py-0.5 font-mono text-[9px] uppercase">
                        Manual Upload Only
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-[10px] text-[#5E6680]">
                    {prov.category.replace(/_/g, ' ')} · Auth: {prov.authMethod}
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold shrink-0 ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </div>

              <p className="text-xs text-[#343A4E] leading-relaxed">{prov.honestNote}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                <div className="rounded-lg border border-[#EEF0F5] bg-[#FBFBFC] p-2.5">
                  <div className="font-mono text-[9px] uppercase text-[#5E6680] font-semibold">
                    Environment Variables
                  </div>
                  {prov.envVars.length === 0 ? (
                    <div className="font-mono text-[10px] text-[#0E7A55] mt-0.5">
                      None required
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {prov.envVars.map((v) => {
                        const isSet = prov.configuredEnvVars.includes(v);
                        return (
                          <span
                            key={v}
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] border ${
                              isSet
                                ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                                : 'bg-white text-[#991B1B] border-[#FECACA]'
                            }`}
                          >
                            {v} {isSet ? '✓' : 'missing'}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-[#EEF0F5] bg-[#FBFBFC] p-2.5">
                  <div className="font-mono text-[9px] uppercase text-[#5E6680] font-semibold">
                    Deterministic Fallback
                  </div>
                  <div className="text-[#343A4E] mt-0.5">{prov.fallbackMode}</div>
                </div>
              </div>

              <div className="text-[11px] text-[#4D5670]">
                <strong className="font-mono text-[10px] uppercase text-[#1E3FBF] mr-1">
                  Features:
                </strong>
                {prov.dependentFeatures.join(' · ')}
              </div>

              {latestTest && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                    latestTest.ok
                      ? 'border-[#9CA8D2] bg-[#EBF7F5] text-[#0E7A55]'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                  }`}
                >
                  {latestTest.ok ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : latestTest.status === 'unconnected' ? (
                    <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1">
                    <div>{latestTest.message}</div>
                    <div className="font-mono text-[10px] opacity-80 mt-0.5">
                      Probe latency: {latestTest.latencyMs}ms · Status: {latestTest.status}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="font-mono text-[10px] text-[#7C808B]">
                  Limit: {prov.rateLimitPolicy.requestsPerMinute} rpm · retries:{' '}
                  {prov.rateLimitPolicy.maxRetries}
                </span>
                <button
                  type="button"
                  disabled={isTesting}
                  onClick={() => void handleTestProvider(prov.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {isTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8EA2F7]" />
                  ) : (
                    <Zap className="w-3.5 h-3.5 text-[#8EA2F7]" />
                  )}
                  Test Connection
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
