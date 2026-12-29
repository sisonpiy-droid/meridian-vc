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
    cls: 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]',
  },
  public_no_key_required: {
    label: 'Public Ready (No Key)',
    cls: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  configured_unverified: {
    label: 'Env Present (Unverified)',
    cls: 'bg-[#ECF3F0] text-[#92400E] border-[#FDE68A]',
  },
  unconnected: {
    label: 'Unconnected',
    cls: 'bg-[#F7F7F3] text-[#5F6B65] border-[#E2E4DD]',
  },
  error: {
    label: 'Connection Error',
    cls: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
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
      setErrorMsg('Could not load. Check your connection and try again.');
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
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <button
            type="button"
            onClick={() => void loadMatrix()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:border-[#0B3B2E] border border-[#CFD3C8] px-3 py-2 text-xs text-[#111715]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh Status
          </button>
        </div>

        {data && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E2E4DD] font-mono text-xs">
            <div className="rounded-lg bg-white border border-[#E2E4DD] px-3 py-2">
              <span className="text-xs text-[#5F6B65] block">Total Catalog</span>
              <span className="text-lg font-bold text-[#111715] tabular-nums">
                {data.summary.total}
              </span>
            </div>
            <div className="rounded-lg bg-white border border-[#E2E4DD] px-3 py-2">
              <span className="text-xs text-[#5F6B65] block">Essential Configured</span>
              <span className="text-lg font-bold text-[#0B3B2E] tabular-nums">
                {data.summary.essentialConfigured} / {data.summary.essentialTotal}
              </span>
            </div>
            <div className="rounded-lg bg-white border border-[#E2E4DD] px-3 py-2">
              <span className="text-xs text-[#5F6B65] block">Public No-Key Ready</span>
              <span className="text-lg font-bold text-[#0B3B2E] tabular-nums">
                {data.summary.publicReady}
              </span>
            </div>
            <div className="rounded-lg bg-white border border-[#E2E4DD] px-3 py-2">
              <span className="text-xs text-[#5F6B65] block">Unconnected</span>
              <span className="text-lg font-bold text-[#4E5A54] tabular-nums">
                {data.summary.unconnected}
              </span>
            </div>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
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
                  ? 'bg-[#0B3B2E] text-[#F7F7F3] border-[#0B3B2E]'
                  : 'bg-[#F7F7F3] text-[#4E5A54] border-[#E2E4DD] hover:text-[#0B3B2E]'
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
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#F0F1EC] pb-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-base font-semibold text-[#0B3B2E]">
                      {prov.name}
                    </h3>
                    {prov.essential && (
                      <span className="rounded bg-[#0B3B2E] text-[#D6C39A] px-1.5 py-0.5 text-xs ">
                        Essential
                      </span>
                    )}
                    {!prov.officialApiAvailable && (
                      <span className="rounded bg-[#ECF3F0] border border-[#FDE68A] text-[#92400E] px-1.5 py-0.5 text-xs ">
                        Manual Upload Only
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-xs text-[#5F6B65]">
                    {prov.category.replace(/_/g, ' ')} · Auth: {prov.authMethod}
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold shrink-0 ${badge.cls}`}
                >
                  {badge.label}
                </span>
              </div>

              <p className="text-xs text-[#4E5A54] leading-relaxed">{prov.honestNote}</p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg border border-[#F0F1EC] bg-[#F7F7F3] p-2.5">
                  <div className=" text-xs text-[#5F6B65] font-semibold">
                    Environment Variables
                  </div>
                  {prov.envVars.length === 0 ? (
                    <div className="font-mono text-xs text-[#15803D] mt-0.5">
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
                                ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
                                : 'bg-white text-[#B91C1C] border-[#FECACA]'
                            }`}
                          >
                            {v} {isSet ? '✓' : 'missing'}
                          </span>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="rounded-lg border border-[#F0F1EC] bg-[#F7F7F3] p-2.5">
                  <div className=" text-xs text-[#5F6B65] font-semibold">
                    Without it
                  </div>
                  <div className="text-[#4E5A54] mt-0.5">{prov.fallbackMode}</div>
                </div>
              </div>

              <div className="text-xs text-[#4E5A54]">
                <strong className=" text-xs text-[#0B3B2E] mr-1">
                  Features:
                </strong>
                {prov.dependentFeatures.join(' · ')}
              </div>

              {latestTest && (
                <div
                  className={`rounded-lg border px-3 py-2 text-xs flex items-start gap-2 ${
                    latestTest.ok
                      ? 'border-[#B9CFC6] bg-[#ECF3F0] text-[#15803D]'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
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
                    <div className="font-mono text-xs opacity-80 mt-0.5">
                      Probe latency: {latestTest.latencyMs}ms · Status: {latestTest.status}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="font-mono text-xs text-[#7C808B]">
                  Limit: {prov.rateLimitPolicy.requestsPerMinute} rpm · retries:{' '}
                  {prov.rateLimitPolicy.maxRetries}
                </span>
                <button
                  type="button"
                  disabled={isTesting}
                  onClick={() => void handleTestProvider(prov.key)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {isTesting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D6C39A]" />
                  ) : (
                    <Zap className="w-3.5 h-3.5 text-[#D6C39A]" />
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
