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
  { id: 'cap_table', label: 'Share ownership table' },
  { id: 'contradiction_explanation', label: 'Explain a mismatch' },
  { id: 'customer_references', label: 'Customer references and repeat rates' },
  { id: 'legal_regulatory', label: 'Legal & Regulatory Compliance' },
  { id: 'product_technical', label: 'Product & Technical Architecture' },
  { id: 'commercial_gtm', label: 'Commercial & GTM Economics' },
  { id: 'governance', label: 'Board papers' },
  { id: 'general', label: 'Something else' },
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
      setErrorMsg('Could not load. Check your connection and try again.');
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
        setErrorMsg(data.error || 'The request could not be saved.');
        return;
      }
      setReqTitle('');
      setReqDescription('');
      setReqDueDate('');
      setReqContradictionId('');
      await loadPortalAdmin();
      onNotify?.('Request added.', 'success');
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
        setErrorMsg(data.error || 'The link could not be created. Please try again.');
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
      <section>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {!fixedDealRoomId && (
              <select
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="rounded-lg border border-[#CFD3C8] bg-white px-3 py-2 text-xs text-[#111715]"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:border-[#0B3B2E] border border-[#CFD3C8] px-3 py-2 text-xs text-[#111715]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#B91C1C]">
          {errorMsg}
        </div>
      )}

      {/* One-Time Newly Issued Link Banner */}
      {issuedLink && (
        <section className="rounded-2xl border-2 border-[#0B3B2E] bg-[#F7F7F3] p-5 space-y-3 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-[#0B3B2E] font-bold">
              <KeyRound className="w-4 h-4" />
              Link for the founder. Copy it now, it is shown only once
            </div>
            <button
              type="button"
              onClick={() => setIssuedLink(null)}
              className="font-mono text-xs underline text-[#5F6B65]"
            >
              Dismiss
            </button>
          </div>
          <div className="rounded-xl border border-[#E2E4DD] bg-white p-3 font-mono text-xs text-[#0B3B2E] break-all">
            {issuedLink.url}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#4E5A54]">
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
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3 py-1.5 text-xs font-semibold"
              >
                <Copy className="w-3.5 h-3.5 text-[#D6C39A]" />
                Copy Link
              </button>
              <a
                href={`/founder-portal/${encodeURIComponent(issuedLink.token)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B3B2E] bg-white text-[#0B3B2E] hover:bg-[#F7F7F3] px-3 py-1.5 text-xs font-semibold"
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
          <div className="flex items-center gap-2 text-xs text-[#0B3B2E] font-semibold">
            <Plus className="w-3.5 h-3.5" /> What do you need?
          </div>
          {!selectedRoomId && (
            <p className="text-xs text-[#92400E]">
              Choose a deal above first.
            </p>
          )}
          <input
            type="text"
            required
            value={reqTitle}
            onChange={(e) => setReqTitle(e.target.value)}
            placeholder="e.g. Audited accounts for FY26"
            className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <select
              value={reqCategory}
              onChange={(e) => setReqCategory(e.target.value)}
              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 text-xs"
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
              className="rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-2 font-mono text-xs"
            />
          </div>
          {activeRoom && activeRoom.contradictions.length > 0 && (
            <select
              value={reqContradictionId}
              onChange={(e) => setReqContradictionId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 text-xs"
            >
              <option value="">Link a mismatch (optional)</option>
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
            placeholder="Any details for the founder"
            className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={creatingReq || !selectedRoomId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {creatingReq ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Plus className="w-3.5 h-3.5 text-[#D6C39A]" />
              )}
              Create Request
            </button>
          </div>
        </form>

        <form onSubmit={handleIssueInvite} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs text-[#0B3B2E] font-semibold">
            <Send className="w-3.5 h-3.5" /> Send the founder a link
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="email"
              required
              value={founderEmail}
              onChange={(e) => setFounderEmail(e.target.value)}
              placeholder="founder@company.com"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs"
            />
            <select
              value={expiresHours}
              onChange={(e) => setExpiresHours(Number(e.target.value))}
              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 font-mono text-xs"
            >
              <option value={24}>Expires in 24 hours</option>
              <option value={72}>Expires in 72 hours (3 days)</option>
              <option value={168}>Expires in 168 hours (7 days)</option>
              <option value={336}>Expires in 336 hours (14 days)</option>
            </select>
          </div>

          {requests.length > 0 && (
            <div className="space-y-1.5">
              <div className=" text-xs text-[#5F6B65]">
                Scope Specific Requests (Leave Unchecked for All Room Requests)
              </div>
              <div className="max-h-24 overflow-y-auto rounded-lg border border-[#F0F1EC] bg-[#F7F7F3] p-2 space-y-1">
                {requests.map((r) => (
                  <label key={r.id} className="flex items-center gap-2 text-xs text-[#111715]">
                    <input
                      type="checkbox"
                      checked={selectedRequestIds.includes(r.id)}
                      onChange={(e) =>
                        setSelectedRequestIds((prev) =>
                          e.target.checked ? [...prev, r.id] : prev.filter((x) => x !== r.id)
                        )
                      }
                      className="accent-[#0B3B2E]"
                    />
                    <span className="truncate">{r.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1 text-xs text-[#15803D]">
              <ShieldCheck className="w-3.5 h-3.5" /> The founder sees only your requests, never your notes or votes
            </span>
            <button
              type="submit"
              disabled={issuingInvite || !selectedRoomId}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              {issuingInvite ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <KeyRound className="w-3.5 h-3.5" />
              )}
              Create link
            </button>
          </div>
        </form>
      </div>

      {/* Diligence Requests Table */}
      <section className="dossier-sheet rounded-2xl p-5 space-y-3">
        <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
          Requests ({requests.length})
        </h3>
        {requests.length === 0 ? (
          <p className="text-xs text-[#4E5A54] py-4 text-center">
            Nothing requested yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#F0F1EC] text-xs text-[#5F6B65]">
                  <th className="py-2 pr-3">Request</th>
                  <th className="py-2 pr-3">Category / Due</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Founder Output &amp; Triggered Workflows</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1EC]">
                {requests.map((r) => (
                  <tr key={r.id} className="align-top">
                    <td className="py-2.5 pr-3">
                      <div className="font-semibold text-[#111715]">{r.title}</div>
                      {r.description && (
                        <div className="text-[#4E5A54] mt-0.5 line-clamp-2">{r.description}</div>
                      )}
                      {r.linkedContradictionId && (
                        <div className="font-mono text-xs text-[#B91C1C] mt-0.5">
                          Mismatch: {r.linkedContradictionId}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-xs text-[#4E5A54]">
                      <div>{r.category.replace(/_/g, ' ')}</div>
                      {r.dueDate && (
                        <div className="inline-flex items-center gap-1 text-[#0B3B2E]">
                          <CalendarClock className="w-3 h-3" /> {r.dueDate}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span
                        className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                          r.status === 'submitted' || r.status === 'accepted'
                            ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
                            : 'bg-[#ECF3F0] text-[#92400E] border-[#FDE68A]'
                        }`}
                      >
                        {r.status.replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-2.5 text-xs space-y-1">
                      {r.founderResponse && (
                        <div className="text-[#111715]">{r.founderResponse}</div>
                      )}
                      {r.submittedDocumentIds.length > 0 && (
                        <div className="font-mono text-xs text-[#15803D]">
                          Files: {r.submittedDocumentIds.join(', ')}
                        </div>
                      )}
                      {r.triggeredWorkflowIds.length > 0 && (
                        <div className="font-mono text-xs text-[#0B3B2E]">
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
          <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
            Links sent ({invites.length})
          </h3>
          {invites.length === 0 ? (
            <p className="text-xs text-[#4E5A54]">No links sent yet.</p>
          ) : (
            <div className="space-y-2.5">
              {invites.map((inv) => {
                const expired = new Date(inv.expiresAt).getTime() <= Date.now();
                return (
                  <div
                    key={inv.id}
                    className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-[#111715]">
                        {inv.companyName} · {inv.founderEmail}
                      </div>
                      <div className="font-mono text-xs text-[#4E5A54] mt-0.5">
                        ID: {inv.id} · Expires: {inv.expiresAt.slice(0, 16).replace('T', ' ')} UTC
                      </div>
                    </div>
                    {inv.revokedAt ? (
                      <span className="rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-0.5 font-mono text-xs text-[#B91C1C]">
                        Revoked
                      </span>
                    ) : expired ? (
                      <span className="rounded-full bg-[#F7F7F3] border border-[#E2E4DD] px-2.5 py-0.5 font-mono text-xs text-[#5F6B65]">
                        Expired
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void handleRevokeInvite(inv.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-2.5 py-1 text-xs font-semibold text-[#B91C1C]"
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
          <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
            Received from founders ({submissions.length})
          </h3>
          {submissions.length === 0 ? (
            <p className="text-xs text-[#4E5A54]">No founder uploads or responses received yet.</p>
          ) : (
            <div className="space-y-2.5">
              {submissions.map((sub) => (
                <div
                  key={sub.id}
                  className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-[#0B3B2E]">
                      {sub.filename ? (
                        <>
                          <FileText className="w-3.5 h-3.5 text-[#0B3B2E]" /> {sub.filename}
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" /> Written Response
                        </>
                      )}
                    </span>
                    <span className="font-mono text-xs text-[#5F6B65]">
                      {sub.submittedAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </div>
                  {sub.answerText && <p className="text-[#4E5A54]">{sub.answerText}</p>}
                  <div className="font-mono text-xs text-[#5F6B65]">
                    By {sub.submittedByEmail} · File check: {sub.payloadHash.slice(0, 16)}…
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
