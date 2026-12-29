'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Lock,
  Send,
  ShieldAlert,
  Trash2,
  Webhook,
  XCircle,
} from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';
import type {
  DiligenceResult,
  FundProfile,
  PortfolioAnalysisResult,
  WebhookConfig,
  WebhookDeliveryLog,
} from '@/lib/vc/types';

interface IntegrationsViewProps {
  fundProfile: FundProfile;
  webhookConfig: WebhookConfig;
  webhookLogs: WebhookDeliveryLog[];
  activeDiligence: DiligenceResult | null;
  portfolioAnalysis: PortfolioAnalysisResult | null;
  onUpdateWebhookConfig: (cfg: WebhookConfig) => void;
  onAppendWebhookLog: (log: WebhookDeliveryLog) => void;
  onClearWebhookLogs: () => void;
  onNotify: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

export function IntegrationsView({
  fundProfile,
  webhookConfig,
  webhookLogs,
  activeDiligence,
  portfolioAnalysis,
  onUpdateWebhookConfig,
  onAppendWebhookLog,
  onClearWebhookLogs,
  onNotify,
}: IntegrationsViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<WebhookConfig>(webhookConfig);
  const [payloadSource, setPayloadSource] = useState<'ic' | 'portfolio'>('ic');
  const [sending, setSending] = useState<'dry' | 'live' | null>(null);

  useEffect(() => {
    setDraft(webhookConfig);
  }, [webhookConfig]);

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 12,
      duration: 0.42,
      stagger: 0.05,
    });
  }, []);

  const previewPayload = useMemo(() => {
    if (payloadSource === 'ic' && activeDiligence) {
      if (draft.format === 'slack') {
        return {
          channel: draft.label,
          text: activeDiligence.slackBriefMarkdown,
          metadata: {
            fund: fundProfile.fundName,
            traceId: activeDiligence.traceId,
            decision: activeDiligence.icDecision,
            compositeScore: activeDiligence.scores.compositeScore,
          },
        };
      }
      if (draft.format === 'affinity') {
        return activeDiligence.affinityDealJson;
      }
      return {
        parent: { database: draft.label },
        properties: {
          Name: activeDiligence.deal.companyName,
          Decision: activeDiligence.icDecision,
          Score: activeDiligence.scores.compositeScore,
          Sector: activeDiligence.deal.sector,
          ProjectedMOIC: activeDiligence.fundReturner.projectedMoic,
          TraceId: activeDiligence.traceId,
        },
      };
    }

    if (portfolioAnalysis) {
      return {
        channel: draft.label,
        fund: fundProfile.fundName,
        optimizedTvpi: portfolioAnalysis.reservePlan.optimizedTvpi,
        activePortfolioLessons: portfolioAnalysis.activePortfolioLessons,
        text: portfolioAnalysis.partnerWatchlistSlack,
      };
    }

    return {
      channel: draft.label,
      fund: fundProfile.fundName,
      format: draft.format,
      text: `[${fundProfile.fundName}] MeridianVC partner sync ready. Run an IC deal or portfolio drift analysis to attach live memo payloads.`,
    };
  }, [payloadSource, activeDiligence, portfolioAnalysis, draft, fundProfile.fundName]);

  const dispatchWebhook = async (dryRun: boolean) => {
    onUpdateWebhookConfig(draft);
    setSending(dryRun ? 'dry' : 'live');
    try {
      const res = await fetch('/api/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: draft.url,
          format: draft.format,
          label: draft.label,
          dryRun,
          payload: previewPayload,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        httpStatus?: number;
        status?: number;
        message?: string;
        error?: string;
      };
      const ok = Boolean(data.ok ?? res.ok);
      const httpStatus = data.httpStatus ?? data.status ?? res.status;
      const message =
        data.message ||
        data.error ||
        (dryRun ? 'Test passed. Nothing was sent.' : ok ? 'Webhook delivered.' : 'Webhook rejected.');

      const log: WebhookDeliveryLog = {
        id: `wh-${Date.now()}`,
        timestamp: new Date().toISOString(),
        url: draft.url,
        format: draft.format,
        dryRun,
        ok,
        httpStatus,
        message,
      };
      onAppendWebhookLog(log);
      onNotify(message, ok ? 'success' : 'warn');
    } catch {
      const log: WebhookDeliveryLog = {
        id: `wh-${Date.now()}`,
        timestamp: new Date().toISOString(),
        url: draft.url,
        format: draft.format,
        dryRun,
        ok: false,
        httpStatus: 0,
        message: 'Could not send. Check your connection and try again.',
      };
      onAppendWebhookLog(log);
      onNotify(log.message, 'warn');
    } finally {
      setSending(null);
    }
  };

  return (
    <div ref={containerRef} className="space-y-6 pb-12">
      <div data-gsap-card="" className="flex flex-wrap items-end justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#ECF3F0] border border-[#B9CFC6] px-3 py-1 text-xs font-mono text-[#15803D]">
          <Lock className="w-3.5 h-3.5" />
          Public web addresses only
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Configuration Form */}
        <div data-gsap-card="" className="lg:col-span-6 dossier-sheet rounded-2xl p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[#F0F1EC] pb-3">
            <div className="w-8 h-8 rounded-lg bg-[#0B3B2E] text-[#D6C39A] flex items-center justify-center">
              <Webhook className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-serif text-lg font-semibold text-[#111715]">Endpoint Configuration</h2>
              <p className="text-xs text-[#5F6B65]">HTTPS public endpoints only · private/loopback IPs blocked</p>
            </div>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                Connector Format
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['slack', 'affinity', 'notion'] as const).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => setDraft({ ...draft, format: fmt })}
                    className={`rounded-lg border py-2 text-xs font-semibold capitalize transition-colors ${
                      draft.format === fmt
                        ? 'border-[#0B3B2E] bg-[#0B3B2E] text-[#F7F7F3]'
                        : 'border-[#E2E4DD] bg-[#F7F7F3] text-[#4E5A54] hover:bg-white'
                    }`}
                  >
                    {fmt === 'slack' ? 'Slack Channel' : fmt === 'affinity' ? 'Affinity CRM' : 'Notion DB'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                Destination Label
              </label>
              <input
                type="text"
                value={draft.label}
                onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                placeholder="Investment Committee (#ic-pipeline)"
                className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                Webhook URL
              </label>
              <input
                type="url"
                value={draft.url}
                onChange={(e) => setDraft({ ...draft, url: e.target.value })}
                placeholder="https://hooks.slack.com/services/..."
                className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-3.5 py-2 text-sm font-mono text-[#111715] focus:border-[#0B3B2E] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#4E5A54] mb-1.5">
                Payload Source
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPayloadSource('ic')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium text-left transition-colors ${
                    payloadSource === 'ic'
                      ? 'border-[#0B3B2E] bg-[#ECF3F0] text-[#111715]'
                      : 'border-[#E2E4DD] bg-white text-[#5F6B65]'
                  }`}
                >
                  <div className="font-semibold">Latest IC Diligence</div>
                  <div className="text-xs truncate">
                    {activeDiligence ? activeDiligence.deal.companyName : 'Sample IC Brief'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => setPayloadSource('portfolio')}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium text-left transition-colors ${
                    payloadSource === 'portfolio'
                      ? 'border-[#0B3B2E] bg-[#ECF3F0] text-[#111715]'
                      : 'border-[#E2E4DD] bg-white text-[#5F6B65]'
                  }`}
                >
                  <div className="font-semibold">Portfolio Watchlist</div>
                  <div className="text-xs truncate">
                    {portfolioAnalysis
                      ? `${portfolioAnalysis.assessments.length} companies · TVPI ${portfolioAnalysis.reservePlan.optimizedTvpi.toFixed(2)}x`
                      : 'Live Portfolio Brief'}
                  </div>
                </button>
              </div>
            </div>

            <div className="rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] p-3 flex items-start gap-2.5 text-xs text-[#4E5A54]">
              <ShieldAlert className="w-4 h-4 text-[#0B3B2E] shrink-0 mt-0.5" />
              <span>
                For safety, private addresses are blocked: <code className="font-mono">localhost</code>,{' '}
                <code className="font-mono">127.0.0.1</code>, <code className="font-mono">169.254.169.254</code>, and
                RFC-1918 LAN targets before any socket opens.
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                disabled={sending !== null}
                onClick={() => dispatchWebhook(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#0B3B2E] bg-white hover:bg-[#F7F7F3] text-[#0B3B2E] px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
              >
                <FlaskConical className="w-3.5 h-3.5 text-[#0B3B2E]" />
                {sending === 'dry' ? 'Validating…' : 'Dry-Run Validate'}
              </button>
              <button
                type="button"
                disabled={sending !== null}
                onClick={() => dispatchWebhook(false)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-2.5 text-xs font-semibold disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5 text-[#D6C39A]" />
                {sending === 'live' ? 'Dispatching…' : 'Live Dispatch'}
              </button>
            </div>
          </div>
        </div>

        {/* Right: Live Payload Preview (Intentional Dark Code Wrapper) */}
        <div data-gsap-card="" className="lg:col-span-6 dossier-sheet rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs text-[#5F6B65] font-semibold">
                Outbound Envelope
              </p>
              <h2 className="font-serif text-lg font-semibold text-[#111715]">Live Payload Preview</h2>
            </div>
            <span className="rounded bg-[#F7F7F3] border border-[#E2E4DD] px-2 py-0.5 text-xs text-[#4E5A54]">
              application/json · {draft.format}
            </span>
          </div>
          <pre className="flex-1 rounded-xl bg-[#0A0D16] border border-[#164E3E] text-[#E6E8EF] p-4 text-xs font-mono overflow-auto max-h-[380px] leading-relaxed">
            {JSON.stringify(previewPayload, null, 2)}
          </pre>
        </div>
      </div>

      {/* Delivery History Log */}
      <section data-gsap-card="" className="dossier-sheet rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs text-[#5F6B65] font-semibold">
              Audit Trail
            </p>
            <h2 className="font-serif text-xl font-semibold text-[#111715]">Webhook Delivery Log</h2>
          </div>
          {webhookLogs.length > 0 && (
            <button
              type="button"
              onClick={onClearWebhookLogs}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5F6B65] hover:text-[#B91C1C]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Clear Log
            </button>
          )}
        </div>

        <div className="overflow-x-auto border border-[#E2E4DD] rounded-xl">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F7F7F3] border-b border-[#E2E4DD] text-xs text-[#5F6B65]">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-3 py-3">Format</th>
                <th className="px-3 py-3">Mode</th>
                <th className="px-3 py-3">Endpoint</th>
                <th className="px-3 py-3">HTTP</th>
                <th className="px-3 py-3">Result</th>
                <th className="px-4 py-3">Message</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0F1EC]">
              {webhookLogs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#5F6B65]">
                    Nothing sent yet. Run a test first.
                  </td>
                </tr>
              ) : (
                webhookLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-[#F7F7F3]/60">
                    <td className="px-4 py-3 font-mono text-xs text-[#5F6B65] whitespace-nowrap">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="px-3 py-3 text-[#111715]">{log.format}</td>
                    <td className="px-3 py-3">
                      <span
                        className={`inline-flex rounded px-2 py-0.5 text-[10px] font-mono ${
                          log.dryRun
                            ? 'bg-[#ECF3F0] text-[#0B3B2E] border border-[#D6C39A]'
                            : 'bg-[#0B3B2E] text-[#F7F7F3]'
                        }`}
                      >
                        {log.dryRun ? 'DRY-RUN' : 'LIVE'}
                      </span>
                    </td>
                    <td className="px-3 py-3 font-mono text-xs text-[#4E5A54] max-w-[200px] truncate">
                      {log.url}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-[#111715]">{log.httpStatus || '—'}</td>
                    <td className="px-3 py-3">
                      {log.ok ? (
                        <span className="inline-flex items-center gap-1 text-[#15803D] font-mono font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> OK
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#B91C1C] font-mono font-semibold">
                          <XCircle className="w-3.5 h-3.5" /> BLOCKED
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#4E5A54]">{log.message}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
