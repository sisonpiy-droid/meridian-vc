'use client';

// MeridianVC — Project Ascension V4 (Section 23)
// Investor-Side Founder Data Requests & Expiring HMAC Portal Administration View
// Client-safe (zero node:* imports). Wired to GET/POST /api/founder-portal.

import React, { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { copyToClipboard } from './formatters';

interface DealRoomSummary {
  id: string;
  companyName: string;
  sector: string;
  contradictions: Array<{ id: string; metricLabel: string; resolution?: { status: string } }>;
}

interface DiligenceRequestView {
  id: string;
  dealRoomId: string;
  title: string;
  category: string;
  description: string;
  linkedContradictionId?: string;
  dueDate?: string;
  status: 'requested' | 'submitted' | 'in_review' | 'accepted' | 'clarification_needed';
  founderResponse?: string;
  submittedDocumentIds: string[];
  triggeredWorkflowIds: string[];
  createdBy: string;
  createdAt: string;
}

interface FounderInviteView {
  id: string;
  dealRoomId: string;
  companyName: string;
  founderEmail: string;
  allowedRequestIds: string[];
  expiresAt: string;
  revokedAt?: string;
  createdBy: string;
  createdAt: string;
}

interface FounderSubmissionView {
  id: string;
  inviteId: string;
  dealRoomId: string;
  requestId?: string;
  submissionType: string;
  filename?: string;
  answerText?: string;
  payloadHash: string;
  submittedByEmail: string;
  submittedAt: string;
}

const REQUEST_CATEGORIES = [
  { id: 'financial_statements', label: 'Financial Statements & P&L' },
  { id: 'cap_table', label: 'Cap Table & SAFE Schedule' },
  { id: 'contradiction_explanation', label: 'Contradiction Reconciliation' },
  { id: 'customer_references', label: 'Customer References & Cohorts' },
  { id: 'legal_regulatory', label: 'Legal & Regulatory Compliance' },
  { id: 'product_technical', label: 'Product & Technical Architecture' },
  { id: 'commercial_gtm', label: 'Commercial & GTM Economics' },
  { id: 'governance', label: 'Board & Governance' },
  { id: 'general', label: 'General Diligence' },
] as const;

interface FounderPortalManagerViewProps {
  dealRoomId?: string;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

export function FounderPortalManagerView({
  dealRoomId: fixedDealRoomId,
  onNotify,
}: FounderPortalManagerViewProps) {
  const [rooms, setRooms] = useState<DealRoomSummary[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState(fixedDealRoomId || '');
  const [requests, setRequests] = useState<DiligenceRequestView[]>([]);
  const [invites, setInvites] = useState<FounderInviteView[]>([]);
  const [submissions, setSubmissions] = useState<FounderSubmissionView[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create Request form
  const [reqTitle, setReqTitle] = useState('');
  const [reqCategory, setReqCategory] = useState<string>('financial_statements');
  const [reqDescription, setReqDescription] = useState('');
  const [reqDueDate, setReqDueDate] = useState('');
  const [reqContradictionId, setReqContradictionId] = useState('');
  const [creatingReq, setCreatingReq] = useState(false);

  // Issue Invite form
  const [founderEmail, setFounderEmail] = useState('');
  const [expiresHours, setExpiresHours] = useState(168);
  const [selectedRequestIds, setSelectedRequestIds] = useState<string[]>([]);
  const [issuingInvite, setIssuingInvite] = useState(false);
  const [issuedLink, setIssuedLink] = useState<{
    url: string;
    token: string;
    companyName: string;
    founderEmail: string;
    expiresAt: string;
  } | null>(null);

  const loadRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/deals/rooms', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: DealRoomSummary[] };
      const list = data.rooms || [];
      setRooms(list);
      if (!fixedDealRoomId && list.length > 0 && !selectedRoomId) {
        setSelectedRoomId(list[0].id);
      }
    } catch {
      // ignore
    }
  }, [fixedDealRoomId, selectedRoomId]);

  const loadPortalAdmin = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = selectedRoomId ? `?dealRoomId=${encodeURIComponent(selectedRoomId)}` : '';
      const res = await fetch(`/api/founder-portal${qs}`, { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        requests?: DiligenceRequestView[];
        invites?: FounderInviteView[];
        submissions?: FounderSubmissionView[];
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(
          data.error ||
            'Sign in as an Analyst or Partner via the Platform Auth bar to administer Founder Portal requests.'
        );
        return;
      }
      setRequests(data.requests || []);
      setInvites(data.invites || []);
      setSubmissions(data.submissions || []);
    } catch {
      setErrorMsg('Network error loading /api/founder-portal.');
    } finally {
      setLoading(false);
    }
  }, [selectedRoomId]);

  useEffect(() => {
    void loadRooms();
    const onAuthChanged = () => {
      void loadRooms();
      void loadPortalAdmin();
    };
    window.addEventListener('ascension:auth-changed', onAuthChanged);
    return () => window.removeEventListener('ascension:auth-changed', onAuthChanged);
  }, [loadRooms, loadPortalAdmin]);

  useEffect(() => {
    void loadPortalAdmin();
  }, [loadPortalAdmin]);

  const activeRoom = rooms.find((r) => r.id === selectedRoomId);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !reqTitle.trim()) return;
    setCreatingReq(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/founder-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_request',
          dealRoomId: selectedRoomId,
          title: reqTitle.trim(),
          category: reqCategory,
          description: reqDescription.trim(),
          dueDate: reqDueDate || undefined,
          linkedContradictionId: reqContradictionId || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to create diligence request.');
        return;
      }
      setReqTitle('');
      setReqDescription('');
      setReqDueDate('');
      setReqContradictionId('');
      await loadPortalAdmin();
      onNotify?.('Created scoped diligence request.', 'success');
    } finally {
      setCreatingReq(false);
    }
  };

  const handleIssueInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !founderEmail.trim()) return;
    setIssuingInvite(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/founder-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'issue_invite',
          dealRoomId: selectedRoomId,
          companyName: activeRoom?.companyName || 'Portfolio Prospect',
          founderEmail: founderEmail.trim(),
          expiresInHours: Number(expiresHours) || 168,
          allowedRequestIds: selectedRequestIds.length > 0 ? selectedRequestIds : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        signedToken?: string;
        invite?: FounderInviteView;
        error?: string;
      };
      if (!res.ok || !data.signedToken || !data.invite) {
        setErrorMsg(data.error || 'Failed to issue expiring HMAC founder invite.');
        return;
      }
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const url = `${origin}/founder-portal/${data.signedToken}`;
      setIssuedLink({
        url,
        token: data.signedToken,
        companyName: data.invite.companyName,
        founderEmail: data.invite.founderEmail,
        expiresAt: data.invite.expiresAt,
      });
      setFounderEmail('');
      setSelectedRequestIds([]);
      await loadPortalAdmin();
      onNotify?.(`Issued expiring HMAC portal link for ${data.invite.founderEmail}.`, 'success');
    } finally {
      setIssuingInvite(false);
    }
  };

  const handleRevokeInvite = async (inviteId: string) => {
    const res = await fetch('/api/founder-portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'revoke_invite', inviteId }),
    });
    if (res.ok) {
      await loadPortalAdmin();
      onNotify?.(`Revoked founder portal invite ${inviteId}.`, 'info');
    } else {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(d.error || 'Failed to revoke invite.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <section className="rounded-2xl bg-[#0E1A36] border border-[#1C233D] p-6 text-[#FBFBFC] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2A3A66] border border-[#4A67E8]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B8C4F5]">
                Ascension V4 · Section 23 Founder Data Portal
              </span>
              <span className="rounded-full bg-[#13192B] border border-[#273257] px-2.5 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                HMAC Expiring Links · Zero Internal IC Exposure · Targeted Reruns
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
              Founder Data Requests &amp; External Portal Manager
            </h2>
            <p className="text-xs text-[#C2C6D3] max-w-3xl">
              Create structured diligence requests linked to open contradictions, issue expiring
              HMAC-signed <code>/founder-portal/[token]</code> links (only SHA-256 hash stored in
              SQL), and inspect uploads plus triggered incremental diligence workflows.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!fixedDealRoomId && (
              <select
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="rounded-lg border border-[#263154] bg-[#0B0F1A] px-3 py-2 text-xs text-[#FBFBFC]"
              >
                <option value="">All Deal Rooms</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.companyName}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void loadPortalAdmin()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C2A52] hover:bg-[#1E2642] border border-[#273257] px-3 py-2 text-xs font-mono text-[#B8C4F5]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Sync Portal
            </button>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* One-Time Newly Issued Link Banner */}
      {issuedLink && (
        <section className="rounded-2xl border-2 border-[#4A67E8] bg-[#FBFBFC] p-5 space-y-3 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#1E3FBF] font-bold">
              <KeyRound className="w-4 h-4" />
              One-Time Expiring HMAC Founder Portal URL (Only SHA-256 Hash Stored in DB)
            </div>
            <button
              type="button"
              onClick={() => setIssuedLink(null)}
              className="font-mono text-[10px] underline text-[#5E6680]"
            >
              Dismiss
            </button>
          </div>
          <div className="rounded-xl border border-[#D9DCE5] bg-white p-3 font-mono text-xs text-[#0E1A36] break-all">
            {issuedLink.url}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#4D5670]">
              Recipient: <strong>{issuedLink.founderEmail}</strong> · Company:{' '}
              <strong>{issuedLink.companyName}</strong> · Expires:{' '}
              <span className="font-mono">{issuedLink.expiresAt.slice(0, 19).replace('T', ' ')} UTC</span>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyToClipboard(issuedLink.url);
                  onNotify?.(
                    ok ? 'Copied expiring Founder Portal link to clipboard.' : 'Clipboard blocked.',
                    ok ? 'success' : 'warn'
                  );
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3 py-1.5 text-xs font-semibold"
              >
                <Copy className="w-3.5 h-3.5 text-[#8EA2F7]" />
                Copy Link
              </button>
              <a
                href={`/founder-portal/${encodeURIComponent(issuedLink.token)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0E1A36] bg-white text-[#0E1A36] hover:bg-[#FBFBFC] px-3 py-1.5 text-xs font-semibold"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                Open External Portal
              </a>
            </div>
          </div>
        </section>
      )}

      {/* Create Request & Issue Invite Forms */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <form onSubmit={handleCreateRequest} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
            <Plus className="w-3.5 h-3.5" /> Create Founder Diligence Request
          </div>
          {!selectedRoomId && (
            <p className="text-xs text-[#92400E]">
              Select a Deal Room above before creating a request.
            </p>
          )}
          <input
            type="text"
            required
            value={reqTitle}
            onChange={(e) => setReqTitle(e.target.value)}
            placeholder="Request Title (e.g., Audited FY26 P&L & Cash Flow Workbook)"
            className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={reqCategory}
              onChange={(e) => setReqCategory(e.target.value)}
              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 text-xs"
            >
              {REQUEST_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={reqDueDate}
              onChange={(e) => setReqDueDate(e.target.value)}
              className="rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-2 font-mono text-xs"
            />
          </div>
          {activeRoom && activeRoom.contradictions.length > 0 && (
            <select
              value={reqContradictionId}
              onChange={(e) => setReqContradictionId(e.target.value)}
              className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 text-xs"
            >
              <option value="">Link Open Contradiction (Optional)…</option>
              {activeRoom.contradictions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.metricLabel} ({c.id})
                </option>
              ))}
            </select>
          )}
          <textarea
            rows={2}
            value={reqDescription}
            onChange={(e) => setReqDescription(e.target.value)}
            placeholder="Specific questions, required schedules, or reconciliation period…"
            className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingReq || !selectedRoomId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {creatingReq ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[#8EA2F7]" />
              )}
              Create Request
            </button>
          </div>
        </form>

        <form onSubmit={handleIssueInvite} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
            <Send className="w-3.5 h-3.5" /> Issue Expiring HMAC Founder Portal Invite
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="email"
              required
              value={founderEmail}
              onChange={(e) => setFounderEmail(e.target.value)}
              placeholder="founder@company.com"
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
            />
            <select
              value={expiresHours}
              onChange={(e) => setExpiresHours(Number(e.target.value))}
              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 font-mono text-xs"
            >
              <option value={24}>Expires in 24 hours</option>
              <option value={72}>Expires in 72 hours (3 days)</option>
              <option value={168}>Expires in 168 hours (7 days)</option>
              <option value={336}>Expires in 336 hours (14 days)</option>
            </select>
          </div>

          {requests.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase text-[#5E6680]">
                Scope Specific Requests (Leave Unchecked for All Room Requests)
              </div>
              <div className="max-h-24 overflow-y-auto rounded-lg border border-[#EEF0F5] bg-[#FBFBFC] p-2 space-y-1">
                {requests.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-xs text-[#121A2E]">
                    <input
                      type="checkbox"
                      checked={selectedRequestIds.includes(r.id)}
                      onChange={(e) =>
                        setSelectedRequestIds((prev) =>
                          e.target.checked ? [...prev, r.id] : prev.filter((x) => x !== r.id)
                        )
                      }
                      className="accent-[#0E1A36]"
                    />
                    <span className="truncate">{r.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-[11px] text-[#0E7A55]">
              <ShieldCheck className="w-3.5 h-3.5" /> Internal IC data strictly isolated
            </span>
            <button
              type="submit"
              disabled={issuingInvite || !selectedRoomId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2447E0] hover:bg-[#8EA2F7] text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              {issuingInvite ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              Generate Expiring Link
            </button>
          </div>
        </form>
      </div>

      {/* Diligence Requests Table */}
      <section className="dossier-sheet rounded-2xl p-5 space-y-3">
        <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
          Scoped Diligence Requests ({requests.length})
        </h3>
        {requests.length === 0 ? (
          <p className="text-xs text-[#4D5670] py-4 text-center">
            No diligence requests created yet. Create a request above or dispatch one directly from
            a 20-Check Financial Forensics finding.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#EEF0F5] font-mono text-[10px] uppercase text-[#5E6680]">
                  <th className="py-2 pr-3">Request</th>
                  <th className="py-2 pr-3">Category / Due</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Founder Output &amp; Triggered Workflows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F5]">
                {requests.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#121A2E]">{r.title}</div>
                      {r.description && (
                        <div className="text-[#4D5670] mt-0.5 line-clamp-2">{r.description}</div>
                      )}
                      {r.linkedContradictionId && (
                        <div className="font-mono text-[10px] text-[#991B1B] mt-0.5">
                          Linked Contradiction: {r.linkedContradictionId}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-[#4D5670]">
                      <div>{r.category.replace(/_/g, ' ')}</div>
                      {r.dueDate && (
                        <div className="inline-flex items-center gap-1 text-[#1E3FBF]">
                          <CalendarClock className="w-3 h-3" /> {r.dueDate}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          r.status === 'submitted' || r.status === 'accepted'
                            ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                            : 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]'
                        }`}
                      >
                        {r.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 text-[11px] space-y-1">
                      {r.founderResponse && (
                        <div className="text-[#121A2E]">{r.founderResponse}</div>
                      )}
                      {r.submittedDocumentIds.length > 0 && (
                        <div className="font-mono text-[10px] text-[#0E7A55]">
                          Docs ingested: {r.submittedDocumentIds.join(', ')}
                        </div>
                      )}
                      {r.triggeredWorkflowIds.length > 0 && (
                        <div className="font-mono text-[10px] text-[#1E3FBF]">
                          Incremental workflows triggered: {r.triggeredWorkflowIds.join(', ')}
                        </div>
                      )}
                      {!r.founderResponse && r.submittedDocumentIds.length === 0 && (
                        <span className="text-[#7C808B]">Pending founder response</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Invites & Submissions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="dossier-sheet rounded-2xl p-5 space-y-3">
          <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
            Active &amp; Historical Invites ({invites.length})
          </h3>
          {invites.length === 0 ? (
            <p className="text-xs text-[#4D5670]">No founder portal invites issued yet.</p>
          ) : (
            <div className="space-y-2.5">
              {invites.map((inv) => {
                const expired = new Date(inv.expiresAt).getTime() <= Date.now();
                return (
                  <div
                    key={inv.id}
                    className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#121A2E]">
                        {inv.companyName} · {inv.founderEmail}
                      </div>
                      <div className="font-mono text-[10px] text-[#4D5670] mt-0.5">
                        ID: {inv.id} · Expires: {inv.expiresAt.slice(0, 16).replace('T', ' ')} UTC
                      </div>
                    </div>
                    {inv.revokedAt ? (
                      <span className="rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 font-mono text-[10px] text-[#991B1B]">
                        Revoked
                      </span>
                    ) : expired ? (
                      <span className="rounded-full bg-[#FBFBFC] border border-[#D9DCE5] px-2.5 py-0.5 font-mono text-[10px] text-[#5E6680]">
                        Expired
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRevokeInvite(inv.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-2.5 py-1 text-[11px] font-semibold text-[#991B1B]"
                      >
                        <Ban className="w-3 h-3" /> Revoke
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="dossier-sheet rounded-2xl p-5 space-y-3">
          <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
            Incoming Founder Submissions ({submissions.length})
          </h3>
          {submissions.length === 0 ? (
            <p className="text-xs text-[#4D5670]">No founder uploads or responses received yet.</p>
          ) : (
            <div className="space-y-2.5">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0E1A36]">
                      {sub.filename ? (
                        <>
                          <FileText className="w-3.5 h-3.5 text-[#1E3FBF]" /> {sub.filename}
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#0E7A55]" /> Written Response
                        </>
                      )}
                    </span>
                    <span className="font-mono text-[10px] text-[#5E6680]">
                      {sub.submittedAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  {sub.answerText && <p className="text-[#343A4E]">{sub.answerText}</p>}
                  <div className="font-mono text-[10px] text-[#5E6680]">
                    By {sub.submittedByEmail} · SHA-256: {sub.payloadHash.slice(0, 16)}…
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
