'use client';

// MeridianVC — Project Ascension V4 (Section 23)
// Standalone External Founder-Facing Diligence Portal
//
// STRICT VISIBILITY ISOLATION INVARIANT:
//   - Communicates EXCLUSIVELY with GET/POST /api/founder-portal/[token]
//   - NEVER fetches, references, or renders internal IC memos, partner votes,
//     internal scores, internal hypotheses, or other companies/organisations.

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileCheck2,
  FileText,
  Info,
  Loader2,
  Lock,
  Send,
  ShieldCheck,
  Upload,
} from 'lucide-react';

interface FounderPortalRequestItem {
  id: string;
  title: string;
  category: string;
  description: string;
  dueDate?: string;
  status: 'requested' | 'submitted' | 'in_review' | 'accepted' | 'clarification_needed';
  founderResponse?: string;
  submittedDocumentIds: string[];
}

interface FounderPortalSubmissionItem {
  id: string;
  requestId?: string;
  submissionType: 'document_upload' | 'questionnaire_answer' | 'contradiction_explanation';
  filename?: string;
  answerText?: string;
  submittedAt: string;
}

interface FounderPortalViewPayload {
  portalScope: 'founder_external_isolated';
  inviteId: string;
  dealRoomId: string;
  companyName: string;
  founderEmail: string;
  expiresAt: string;
  requests: FounderPortalRequestItem[];
  submissions: FounderPortalSubmissionItem[];
  visibilityIsolation: {
    internalIcMemosExposed: false;
    internalIcVotesExposed: false;
    internalScoresExposed: false;
    internalHypothesesExposed: false;
    internalPartnerNotesExposed: false;
  };
}

interface SubmissionReceipt {
  requestId: string;
  submissionId: string;
  filename?: string;
  ingestedDocumentId?: string;
  extractedFactsCount?: number;
  submittedAt: string;
}

const ALLOWED_EXTENSIONS_LABEL = '.pdf, .xlsx, .xls, .pptx, .docx, .csv, .txt (max 25 MB)';

const CATEGORY_LABELS: Record<string, string> = {
  financial_statements: 'Financial Statements',
  cap_table: 'Cap Table & Ownership',
  contradiction_explanation: 'Metric Reconciliation',
  customer_references: 'Customer References',
  legal_regulatory: 'Legal & Regulatory',
  product_technical: 'Product & Technical',
  commercial_gtm: 'Commercial & GTM',
  governance: 'Governance',
  general: 'General Diligence',
};

const STATUS_BADGES: Record<
  FounderPortalRequestItem['status'],
  { label: string; className: string }
> = {
  requested: {
    label: 'Awaiting Response',
    className: 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]',
  },
  submitted: {
    label: 'Submitted',
    className: 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]',
  },
  in_review: {
    label: 'In Review',
    className: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  accepted: {
    label: 'Accepted',
    className: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
  clarification_needed: {
    label: 'Clarification Needed',
    className: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
};

export function FounderPortalPublicView({ token }: { token: string }) {
  const [portal, setPortal] = useState<FounderPortalViewPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<{ code?: string; message: string } | null>(null);

  const [answersByRequest, setAnswersByRequest] = useState<Record<string, string>>({});
  const [filesByRequest, setFilesByRequest] = useState<Record<string, File | null>>({});
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [submitErrorByRequest, setSubmitErrorByRequest] = useState<Record<string, string>>({});
  const [receiptsByRequest, setReceiptsByRequest] = useState<Record<string, SubmissionReceipt>>({});

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setErrorState(null);
    try {
      const res = await fetch(`/api/founder-portal/${encodeURIComponent(token)}`, {
        cache: 'no-store',
      });
      const data = (await res.json().catch(() => ({}))) as Partial<FounderPortalViewPayload> & {
        error?: string;
        code?: string;
      };
      if (!res.ok) {
        setPortal(null);
        setErrorState({
          code: data.code || (res.status === 401 ? 'PORTAL_TOKEN_EXPIRED' : 'PORTAL_TOKEN_INVALID'),
          message:
            data.error ||
            (res.status === 401
              ? 'This secure founder portal link has expired. Please request a fresh invite from your investment contact.'
              : 'This founder portal link is invalid or has been revoked.'),
        });
        return;
      }
      setPortal(data as FounderPortalViewPayload);
    } catch {
      setErrorState({
        code: 'NETWORK_ERROR',
        message: 'Unable to connect to the secure founder portal endpoint. Please retry.',
      });
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  const handleSubmit = async (reqItem: FounderPortalRequestItem) => {
    const file = filesByRequest[reqItem.id] ?? null;
    const answerText = (answersByRequest[reqItem.id] ?? '').trim();

    if (!file && !answerText) {
      setSubmitErrorByRequest((prev) => ({
        ...prev,
        [reqItem.id]: 'Please attach a document or enter a written response before submitting.',
      }));
      return;
    }

    setSubmittingId(reqItem.id);
    setSubmitErrorByRequest((prev) => {
      const next = { ...prev };
      delete next[reqItem.id];
      return next;
    });

    try {
      const submissionType: FounderPortalSubmissionItem['submissionType'] = file
        ? 'document_upload'
        : reqItem.category === 'contradiction_explanation'
          ? 'contradiction_explanation'
          : 'questionnaire_answer';

      let res: Response;
      if (file) {
        const form = new FormData();
        form.append('requestId', reqItem.id);
        form.append('submissionType', submissionType);
        if (answerText) form.append('answerText', answerText);
        form.append('file', file);
        res = await fetch(`/api/founder-portal/${encodeURIComponent(token)}`, {
          method: 'POST',
          body: form,
        });
      } else {
        res = await fetch(`/api/founder-portal/${encodeURIComponent(token)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requestId: reqItem.id,
            submissionType,
            answerText,
          }),
        });
      }

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        submission?: { id: string; filename?: string; submittedAt: string };
        ingestedDocumentId?: string;
        extractedFactsCount?: number;
      };

      if (!res.ok) {
        setSubmitErrorByRequest((prev) => ({
          ...prev,
          [reqItem.id]: data.error || `Submission failed (HTTP ${res.status}).`,
        }));
        return;
      }

      setReceiptsByRequest((prev) => ({
        ...prev,
        [reqItem.id]: {
          requestId: reqItem.id,
          submissionId: data.submission?.id || 'recorded',
          filename: data.submission?.filename,
          ingestedDocumentId: data.ingestedDocumentId,
          extractedFactsCount: data.extractedFactsCount,
          submittedAt: data.submission?.submittedAt || new Date().toISOString(),
        },
      }));
      setFilesByRequest((prev) => ({ ...prev, [reqItem.id]: null }));
      setAnswersByRequest((prev) => ({ ...prev, [reqItem.id]: '' }));
      await loadPortal();
    } catch {
      setSubmitErrorByRequest((prev) => ({
        ...prev,
        [reqItem.id]: 'Network error submitting response. Please try again.',
      }));
    } finally {
      setSubmittingId(null);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F2F4F8] flex items-center justify-center p-6">
        <div className="dossier-sheet rounded-2xl p-8 max-w-md w-full text-center space-y-3">
          <Loader2 className="w-7 h-7 text-[#0E1A36] animate-spin mx-auto" />
          <div className="font-serif text-lg font-semibold text-[#121A2E]">
            Verifying Expiring Founder Portal Token
          </div>
          <p className="text-xs text-[#4D5670]">
            Validating HMAC signature and scoped diligence requests…
          </p>
        </div>
      </div>
    );
  }

  if (errorState || !portal) {
    const isExpired = errorState?.code === 'PORTAL_TOKEN_EXPIRED';
    return (
      <div className="min-h-screen bg-[#F2F4F8] flex items-center justify-center p-6">
        <div className="dossier-sheet rounded-2xl p-8 max-w-lg w-full space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#FEF2F2] border border-[#FECACA] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-[#991B1B]" />
            </div>
            <div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#991B1B] font-semibold">
                {errorState?.code || 'ACCESS_DENIED'}
              </div>
              <h1 className="font-serif text-xl font-semibold text-[#121A2E]">
                {isExpired ? 'Founder Portal Link Expired' : 'Invalid or Revoked Portal Link'}
              </h1>
            </div>
          </div>
          <p className="text-sm text-[#4F5361] leading-relaxed">{errorState?.message}</p>
          <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3.5 text-xs text-[#4D5670] space-y-1">
            <div className="font-semibold text-[#121A2E]">Security Notice</div>
            <p>
              MeridianVC Founder Portal links are HMAC-signed, time-limited, and revocable. Please
              contact your investment team to issue a fresh link if additional diligence items need
              to be uploaded.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const submittedCount = portal.requests.filter(
    (r) => r.status === 'submitted' || r.status === 'in_review' || r.status === 'accepted'
  ).length;
  const pendingCount = portal.requests.length - submittedCount;
  const expiresDate = new Date(portal.expiresAt);
  const requestTitleById = new Map(portal.requests.map((r) => [r.id, r.title]));

  return (
    <div className="min-h-screen bg-[#F2F4F8] text-[#121A2E] flex flex-col">
      {/* Standalone Isolated Header — Zero Investor Navigation */}
      <header className="bg-[#0E1A36] text-[#FBFBFC] border-b border-[#1C233D]">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#1C2A52] border border-[#4A67E8]/60 flex items-center justify-center shrink-0">
              <Lock className="w-4 h-4 text-[#8EA2F7]" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-serif text-lg font-bold tracking-tight">
                  {portal.companyName}
                </span>
                <span className="rounded-full bg-[#1C2A52] border border-[#4A67E8]/50 px-2.5 py-0.5 text-[10px] font-mono uppercase tracking-wider text-[#B8C4F5]">
                  External Founder Portal
                </span>
              </div>
              <div className="text-xs font-mono text-[#9BA0B0] mt-0.5">
                Invited Recipient: {portal.founderEmail}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0F1A] border border-[#202948] px-3.5 py-2 text-xs font-mono">
            <div className="flex items-center gap-1.5 text-[#B8C4F5]">
              <Clock className="w-3.5 h-3.5 text-[#8EA2F7]" />
              <span>Link Expires</span>
            </div>
            <div className="text-[#FBFBFC] mt-0.5 tabular-nums">
              {Number.isNaN(expiresDate.getTime())
                ? portal.expiresAt
                : expiresDate.toLocaleString()}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Strict Confidentiality & Visibility Isolation Notice */}
        <section className="rounded-2xl border border-[#9CA8D2] bg-[#EBF7F5] p-4 sm:p-5 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-[#0E7A55] shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-[#121A2E]">
            <div className="font-semibold text-[#0E1A36] flex flex-wrap items-center gap-2">
              <span>Confidentiality &amp; Strict Scope Isolation Notice</span>
              <span className="rounded bg-white border border-[#9CA8D2] px-1.5 py-0.5 font-mono text-[10px] text-[#0E7A55]">
                SCOPE: FOUNDER_EXTERNAL_ISOLATED
              </span>
            </div>
            <p className="text-[#343A4E] leading-relaxed">
              This secure workspace displays <strong>only</strong> the specific diligence document
              requests, questionnaires, deadlines, and submission history shared with{' '}
              <strong>{portal.companyName}</strong>. All uploaded documents are stored in an
              isolated tenant data room with SHA-256 content integrity hashing and are treated as
              confidential company-provided disclosures. Internal investor notes, committee
              deliberations, and other workspace data are completely inaccessible from this portal.
            </p>
          </div>
        </section>

        {/* Progress KPI Strip */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="dossier-sheet rounded-xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#5E6680]">
              Total Requests
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#0E1A36] tabular-nums">
              {portal.requests.length}
            </div>
          </div>
          <div className="dossier-sheet rounded-xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#5E6680]">
              Awaiting Action
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#92400E] tabular-nums">
              {pendingCount}
            </div>
          </div>
          <div className="dossier-sheet rounded-xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#5E6680]">
              Submitted / Accepted
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#0E7A55] tabular-nums">
              {submittedCount}
            </div>
          </div>
          <div className="dossier-sheet rounded-xl p-4">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#5E6680]">
              Submission Receipts
            </div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#121A2E] tabular-nums">
              {portal.submissions.length}
            </div>
          </div>
        </section>

        {/* Requested Documents & Questionnaires */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#0E1A36]">
                Requested Documents &amp; Diligence Questionnaire
              </h2>
              <p className="text-xs text-[#4D5670]">
                Upload requested schedules ({ALLOWED_EXTENSIONS_LABEL}) and/or provide written
                explanations directly against each request.
              </p>
            </div>
          </div>

          {portal.requests.length === 0 ? (
            <div className="dossier-sheet rounded-2xl p-8 text-center space-y-2">
              <Info className="w-6 h-6 text-[#1E3FBF] mx-auto" />
              <div className="font-serif text-base font-semibold text-[#121A2E]">
                No Open Diligence Requests Assigned Yet
              </div>
              <p className="text-xs text-[#4D5670] max-w-md mx-auto">
                Your investment contact has issued this portal invite, and no scoped items are
                currently open. Check back or refresh once items are assigned.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {portal.requests.map((reqItem) => {
                const statusMeta = STATUS_BADGES[reqItem.status] ?? STATUS_BADGES.requested;
                const selectedFile = filesByRequest[reqItem.id] ?? null;
                const answerDraft = answersByRequest[reqItem.id] ?? '';
                const isSubmitting = submittingId === reqItem.id;
                const errMsg = submitErrorByRequest[reqItem.id];
                const receipt = receiptsByRequest[reqItem.id];

                return (
                  <article
                    key={reqItem.id}
                    className="dossier-sheet rounded-2xl p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF0F5] pb-3.5">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-[#FBFBFC] border border-[#D9DCE5] px-2 py-0.5 font-mono text-[10px] uppercase text-[#4D5670]">
                            {CATEGORY_LABELS[reqItem.category] || reqItem.category}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                          {reqItem.dueDate && (
                            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#1E3FBF]">
                              <CalendarClock className="w-3.5 h-3.5" />
                              Due {reqItem.dueDate}
                            </span>
                          )}
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                          {reqItem.title}
                        </h3>
                        {reqItem.description && (
                          <p className="text-xs text-[#4F5361] leading-relaxed">
                            {reqItem.description}
                          </p>
                        )}
                      </div>
                      <span className="font-mono text-[10px] text-[#7C808B] shrink-0">
                        ID: {reqItem.id}
                      </span>
                    </div>

                    {reqItem.founderResponse && (
                      <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 text-xs space-y-1">
                        <div className="font-mono text-[10px] uppercase text-[#5E6680] font-semibold">
                          Latest Recorded Founder Note
                        </div>
                        <p className="text-[#121A2E] whitespace-pre-wrap">
                          {reqItem.founderResponse}
                        </p>
                        {reqItem.submittedDocumentIds.length > 0 && (
                          <div className="font-mono text-[10px] text-[#0E7A55] pt-1">
                            {reqItem.submittedDocumentIds.length} document(s) attached
                          </div>
                        )}
                      </div>
                    )}

                    {/* Upload + Answer Controls */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label
                          htmlFor={`file-${reqItem.id}`}
                          className="block font-mono text-[10px] uppercase tracking-wider text-[#4D5670] font-semibold"
                        >
                          Upload Supporting File (Optional)
                        </label>
                        <div className="rounded-xl border border-dashed border-[#C4BBA8] bg-[#FBFBFC] p-3 space-y-2">
                          <input
                            id={`file-${reqItem.id}`}
                            type="file"
                            accept=".pdf,.xlsx,.xls,.pptx,.docx,.csv,.txt"
                            onChange={(e) => {
                              const picked = e.target.files?.[0] ?? null;
                              setFilesByRequest((prev) => ({ ...prev, [reqItem.id]: picked }));
                            }}
                            className="block w-full text-xs text-[#121A2E] file:mr-3 file:rounded-lg file:border-0 file:bg-[#0E1A36] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#FBFBFC] hover:file:bg-[#1C2A52]"
                          />
                          <div className="text-[11px] text-[#5E6680] font-mono">
                            {selectedFile
                              ? `Selected: ${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`
                              : `Accepted: ${ALLOWED_EXTENSIONS_LABEL}`}
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor={`answer-${reqItem.id}`}
                          className="block font-mono text-[10px] uppercase tracking-wider text-[#4D5670] font-semibold"
                        >
                          Written Response / Clarification Note
                        </label>
                        <textarea
                          id={`answer-${reqItem.id}`}
                          rows={3}
                          value={answerDraft}
                          onChange={(e) =>
                            setAnswersByRequest((prev) => ({
                              ...prev,
                              [reqItem.id]: e.target.value,
                            }))
                          }
                          placeholder="Provide context, accounting basis, reporting period, or answers to this request…"
                          className="w-full rounded-xl border border-[#D9DCE5] bg-white px-3 py-2 text-xs text-[#121A2E] placeholder:text-[#8A8D98] focus:border-[#0E1A36] focus:outline-none"
                        />
                      </div>
                    </div>

                    {errMsg && (
                      <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                        {errMsg}
                      </div>
                    )}

                    {receipt && (
                      <div className="rounded-lg border border-[#9CA8D2] bg-[#EBF7F5] px-3.5 py-2.5 text-xs text-[#0E7A55] flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          <span>
                            Submission recorded ({receipt.submissionId})
                            {receipt.filename ? ` · File: ${receipt.filename}` : ''}
                            {typeof receipt.extractedFactsCount === 'number'
                              ? ` · Parsed ${receipt.extractedFactsCount} structured line item(s)`
                              : ''}
                          </span>
                        </div>
                        <span className="font-mono text-[10px]">
                          {receipt.submittedAt.slice(0, 19).replace('T', ' ')} UTC
                        </span>
                      </div>
                    )}

                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        disabled={isSubmitting}
                        onClick={() => void handleSubmit(reqItem)}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-4 py-2 text-xs font-semibold transition-colors disabled:opacity-60"
                      >
                        {isSubmitting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8EA2F7]" />
                        ) : selectedFile ? (
                          <Upload className="w-3.5 h-3.5 text-[#8EA2F7]" />
                        ) : (
                          <Send className="w-3.5 h-3.5 text-[#8EA2F7]" />
                        )}
                        {isSubmitting
                          ? 'Uploading & Verifying…'
                          : selectedFile
                            ? 'Upload Document & Submit'
                            : 'Submit Written Response'}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Submission History */}
        <section className="dossier-sheet rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#EEF0F5] pb-3">
            <div className="flex items-center gap-2">
              <FileCheck2 className="w-4 h-4 text-[#0E7A55]" />
              <h2 className="font-serif text-lg font-semibold text-[#0E1A36]">
                Submission History ({portal.submissions.length})
              </h2>
            </div>
            <span className="font-mono text-[10px] text-[#5E6680] uppercase">
              Timestamped Audit Receipts
            </span>
          </div>

          {portal.submissions.length === 0 ? (
            <p className="text-xs text-[#5E6680] py-4 text-center">
              No submissions recorded yet on this portal invite.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#EEF0F5] font-mono text-[10px] uppercase text-[#5E6680]">
                    <th className="py-2 pr-3">Submitted At</th>
                    <th className="py-2 pr-3">Request</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2">Document / Response</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F5]">
                  {portal.submissions.map((s) => (
                    <tr key={s.id} className="align-top">
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-[#4D5670] whitespace-nowrap tabular-nums">
                        {s.submittedAt.slice(0, 19).replace('T', ' ')}
                      </td>
                      <td className="py-2.5 pr-3 font-medium text-[#121A2E]">
                        {(s.requestId && requestTitleById.get(s.requestId)) || s.requestId || '—'}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="rounded bg-[#FBFBFC] border border-[#D9DCE5] px-2 py-0.5 font-mono text-[10px] text-[#4D5670] whitespace-nowrap">
                          {s.submissionType.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 text-[#343A4E]">
                        {s.filename && (
                          <div className="inline-flex items-center gap-1 font-mono text-[11px] text-[#0E1A36] font-semibold mr-2">
                            <FileText className="w-3.5 h-3.5 text-[#1E3FBF]" />
                            {s.filename}
                          </div>
                        )}
                        {s.answerText && <p className="mt-0.5 text-xs">{s.answerText}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#D9DCE5] bg-[#FBFBFC] py-4 px-4 sm:px-6 text-center text-[11px] font-mono text-[#5E6680]">
        MeridianVC Secure External Founder Portal · Scoped &amp; Isolated · Invite ID:{' '}
        {portal.inviteId}
      </footer>
    </div>
  );
}
