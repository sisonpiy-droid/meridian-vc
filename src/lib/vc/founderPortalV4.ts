// MeridianVC — Project Ascension V4
// Secure Founder-Facing Data Room & Diligence Portal
//
// Persisted strictly in normalized V4 SQL tables:
//   - `diligence_requests`
//   - `founder_portal_invites`
//   - `founder_submissions`
//   - `documents` & `document_versions` (with visibility='founder_submitted')
//
// Security & Isolation Invariants:
//   1. HMAC-SHA256 signed expiring invite tokens; ONLY sha256(token) stored in DB.
//   2. Strict visibility isolation: founders NEVER see internal IC memos, partner votes,
//      AI-simulated perspectives, internal scores, hypotheses, or other deals/orgs.
//   3. Strict file upload validation (allowed extensions, size limit, no path traversal).
//   4. Submissions trigger ONLY relevant affected diligence workflows incrementally.

import { refreshRoomMismatches } from './roomMismatches';
import crypto from 'node:crypto';
import path from 'node:path';
import { getRelationalDb } from '@/lib/platform/db';
import type { RequestPrincipal } from '@/lib/platform/types';
import {
  markCapabilitiesForIncrementalRerun,
  type DiligenceCapabilityId,
} from './autonomousDiligenceV4';
import { getDealRoom, saveDealRoom } from './dealRoomStore';
import {
  ingestDocumentBuffer,
  type DealDocCategory,
  type DocumentOrigin,
} from './documentIngestor';

export type DiligenceRequestCategory =
  | 'financial_statements'
  | 'cap_table'
  | 'contradiction_explanation'
  | 'customer_references'
  | 'legal_regulatory'
  | 'product_technical'
  | 'commercial_gtm'
  | 'governance'
  | 'general';

export interface DiligenceRequestRecord {
  id: string;
  orgId: string;
  dealRoomId: string;
  title: string;
  category: DiligenceRequestCategory;
  description: string;
  linkedContradictionId?: string;
  dueDate?: string;
  status: 'requested' | 'submitted' | 'in_review' | 'accepted' | 'clarification_needed';
  founderResponse?: string;
  submittedDocumentIds: string[];
  triggeredWorkflowIds: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface FounderPortalInviteRecord {
  id: string;
  orgId: string;
  dealRoomId: string;
  companyName: string;
  founderEmail: string;
  allowedRequestIds: string[];
  expiresAt: string;
  revokedAt?: string;
  createdBy: string;
  createdAt: string;
}

export interface FounderSubmissionRecord {
  id: string;
  orgId: string;
  inviteId: string;
  dealRoomId: string;
  requestId?: string;
  submissionType: 'document_upload' | 'questionnaire_answer' | 'contradiction_explanation';
  filename?: string;
  answerText?: string;
  payloadHash: string;
  submittedByEmail: string;
  submittedAt: string;
}

/**
 * Strictly isolated founder portal view — NEVER contains internal IC memos,
 * human/AI IC votes, internal scores, internal hypotheses, or other companies.
 */
export interface FounderIsolatedPortalView {
  portalScope: 'founder_external_isolated';
  inviteId: string;
  dealRoomId: string;
  companyName: string;
  founderEmail: string;
  expiresAt: string;
  requests: Array<{
    id: string;
    title: string;
    category: DiligenceRequestCategory;
    description: string;
    dueDate?: string;
    status: DiligenceRequestRecord['status'];
    founderResponse?: string;
    submittedDocumentIds: string[];
  }>;
  submissions: Array<{
    id: string;
    requestId?: string;
    submissionType: FounderSubmissionRecord['submissionType'];
    filename?: string;
    answerText?: string;
    submittedAt: string;
  }>;
  visibilityIsolation: {
    internalIcMemosExposed: false;
    internalIcVotesExposed: false;
    internalScoresExposed: false;
    internalHypothesesExposed: false;
    internalPartnerNotesExposed: false;
  };
}

const EPHEMERAL_PORTAL_SECRET = crypto.randomBytes(32).toString('hex');
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.xlsx', '.xls', '.pptx', '.docx', '.csv', '.txt']);

function getPortalSigningSecret(): string {
  return process.env.FOUNDER_PORTAL_SECRET || process.env.AUTH_SECRET || EPHEMERAL_PORTAL_SECRET;
}

function signPortalPayload(payload: string): string {
  return crypto.createHmac('sha256', getPortalSigningSecret()).update(payload).digest('hex');
}

function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function safeParseArr(v: unknown): string[] {
  if (typeof v !== 'string') return [];
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function rowToRequest(r: Record<string, unknown>): DiligenceRequestRecord {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    dealRoomId: String(r.deal_room_id),
    title: String(r.title),
    category: String(r.category) as DiligenceRequestCategory,
    description: String(r.description),
    linkedContradictionId: r.linked_contradiction_id ? String(r.linked_contradiction_id) : undefined,
    dueDate: r.due_date ? String(r.due_date) : undefined,
    status: String(r.status) as DiligenceRequestRecord['status'],
    founderResponse: r.founder_response ? String(r.founder_response) : undefined,
    submittedDocumentIds: safeParseArr(r.submitted_document_ids_json),
    triggeredWorkflowIds: safeParseArr(r.triggered_workflow_ids_json),
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToInvite(r: Record<string, unknown>): FounderPortalInviteRecord {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    dealRoomId: String(r.deal_room_id),
    companyName: String(r.company_name),
    founderEmail: String(r.founder_email),
    allowedRequestIds: safeParseArr(r.allowed_request_ids_json),
    expiresAt: String(r.expires_at),
    revokedAt: r.revoked_at ? String(r.revoked_at) : undefined,
    createdBy: String(r.created_by),
    createdAt: String(r.created_at),
  };
}

function rowToSubmission(r: Record<string, unknown>): FounderSubmissionRecord {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    inviteId: String(r.invite_id),
    dealRoomId: String(r.deal_room_id),
    requestId: r.request_id ? String(r.request_id) : undefined,
    submissionType: String(r.submission_type) as FounderSubmissionRecord['submissionType'],
    filename: r.filename ? String(r.filename) : undefined,
    answerText: r.answer_text ? String(r.answer_text) : undefined,
    payloadHash: String(r.payload_hash),
    submittedByEmail: String(r.submitted_by_email),
    submittedAt: String(r.submitted_at),
  };
}

export function mapRequestCategoryToAffectedCapabilities(
  category: DiligenceRequestCategory
): DiligenceCapabilityId[] {
  switch (category) {
    case 'financial_statements':
      return ['financial', 'commercial', 'valuation', 'evidence_verification'];
    case 'cap_table':
      return ['cap_table', 'valuation'];
    case 'contradiction_explanation':
      return ['financial', 'evidence_verification', 'adversarial'];
    case 'customer_references':
      return ['customer', 'commercial'];
    case 'legal_regulatory':
      return ['regulatory', 'risk'];
    case 'product_technical':
      return ['product', 'technical'];
    case 'commercial_gtm':
      return ['commercial', 'distribution'];
    case 'governance':
      return ['founder_market_fit', 'cap_table', 'risk'];
    case 'general':
    default:
      return ['evidence_verification'];
  }
}

function mapRequestCategoryToDocCategory(category: DiligenceRequestCategory): DealDocCategory {
  switch (category) {
    case 'financial_statements':
      return 'management_accounts';
    case 'cap_table':
      return 'cap_table';
    case 'customer_references':
      return 'reference_note';
    case 'contradiction_explanation':
    case 'commercial_gtm':
    case 'governance':
      return 'founder_update';
    case 'legal_regulatory':
    case 'product_technical':
      return 'diligence_report';
    default:
      return 'other';
  }
}

export function validateFounderUploadFile(filename: string, byteLength: number): {
  ok: true;
  sanitizedName: string;
} | { ok: false; error: string } {
  const raw = (filename || '').trim();
  if (!raw) return { ok: false, error: 'Filename is required for document uploads.' };
  if (raw.includes('..') || raw.includes('/') || raw.includes('\\')) {
    return { ok: false, error: 'INVALID_FILENAME: Path traversal characters are forbidden.' };
  }
  const ext = path.extname(raw).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `DISALLOWED_FILE_TYPE: Extension "${ext || 'none'}" is not permitted. Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}.`,
    };
  }
  if (byteLength <= 0) {
    return { ok: false, error: 'EMPTY_FILE: Uploaded file cannot be 0 bytes.' };
  }
  if (byteLength > MAX_UPLOAD_BYTES) {
    return { ok: false, error: `FILE_TOO_LARGE: Maximum permitted size is ${MAX_UPLOAD_BYTES / (1024 * 1024)}MB.` };
  }
  const sanitizedName = raw.replace(/[^a-zA-Z0-9._\-\s]/g, '_').slice(0, 140);
  return { ok: true, sanitizedName };
}

/* -------------------------------------------------------------------------- */
/* Investor-Side Portal Management                                            */
/* -------------------------------------------------------------------------- */

export async function createDiligenceRequest(
  principal: RequestPrincipal,
  input: {
    dealRoomId: string;
    title: string;
    category: DiligenceRequestCategory;
    description: string;
    linkedContradictionId?: string;
    dueDate?: string;
  }
): Promise<DiligenceRequestRecord> {
  if (!input.dealRoomId.trim() || !input.title.trim()) {
    throw new Error('dealRoomId and title are required to create a diligence request.');
  }
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  const id = `dreq_${crypto.randomBytes(6).toString('hex')}`;

  await db.query(
    `INSERT INTO diligence_requests (
      id, org_id, deal_room_id, title, category, description, linked_contradiction_id,
      due_date, status, founder_response, submitted_document_ids_json, triggered_workflow_ids_json,
      created_by, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)`,
    [
      id,
      principal.orgId,
      input.dealRoomId.trim(),
      input.title.trim(),
      input.category,
      input.description.trim(),
      input.linkedContradictionId?.trim() || null,
      input.dueDate?.trim() || null,
      'requested',
      null,
      '[]',
      '[]',
      principal.email,
      now,
      now,
    ]
  );

  return {
    id,
    orgId: principal.orgId,
    dealRoomId: input.dealRoomId.trim(),
    title: input.title.trim(),
    category: input.category,
    description: input.description.trim(),
    linkedContradictionId: input.linkedContradictionId?.trim() || undefined,
    dueDate: input.dueDate?.trim() || undefined,
    status: 'requested',
    submittedDocumentIds: [],
    triggeredWorkflowIds: [],
    createdBy: principal.email,
    createdAt: now,
    updatedAt: now,
  };
}

export async function issueFounderPortalInvite(
  principal: RequestPrincipal,
  input: {
    dealRoomId: string;
    companyName: string;
    founderEmail: string;
    allowedRequestIds?: string[];
    expiresInHours?: number;
    /** Optional explicit ISO expiry override (useful for testing expiration deterministically) */
    expiresAtOverride?: string;
  }
): Promise<{
  invite: FounderPortalInviteRecord;
  /** Returned ONCE upon creation; DB stores ONLY sha256(token). */
  signedToken: string;
  portalPath: string;
}> {
  const founderEmail = input.founderEmail.trim().toLowerCase();
  if (!founderEmail || !founderEmail.includes('@')) {
    throw new Error('Valid founderEmail is required.');
  }
  if (!input.dealRoomId.trim() || !input.companyName.trim()) {
    throw new Error('dealRoomId and companyName are required.');
  }

  const db = await getRelationalDb();
  const now = new Date();
  const expiresAtDate = input.expiresAtOverride
    ? new Date(input.expiresAtOverride)
    : new Date(now.getTime() + Math.max(1, Math.min(720, input.expiresInHours ?? 168)) * 3600_000);
  const expiresAtIso = expiresAtDate.toISOString();
  const expiresEpochMs = expiresAtDate.getTime();

  const inviteId = `finv_${crypto.randomBytes(6).toString('hex')}`;
  const nonce = crypto.randomBytes(16).toString('hex');
  const payload = `${inviteId}.${nonce}.${expiresEpochMs}`;
  const sig = signPortalPayload(payload);
  const signedToken = `${payload}.${sig}`;
  const tokenHash = hashToken(signedToken);
  const allowedIds = Array.from(new Set(input.allowedRequestIds ?? []));

  await db.query(
    `INSERT INTO founder_portal_invites (
      id, org_id, deal_room_id, company_name, founder_email, token_hash,
      allowed_request_ids_json, expires_at, revoked_at, created_by, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      inviteId,
      principal.orgId,
      input.dealRoomId.trim(),
      input.companyName.trim(),
      founderEmail,
      tokenHash,
      JSON.stringify(allowedIds),
      expiresAtIso,
      null,
      principal.email,
      now.toISOString(),
    ]
  );

  await db.query(
    `INSERT INTO audit_logs (id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      `aud_${crypto.randomBytes(6).toString('hex')}`,
      principal.orgId,
      principal.userId,
      principal.role,
      'founder_portal.invite_issued',
      'founder_portal_invite',
      inviteId,
      JSON.stringify({ dealRoomId: input.dealRoomId, founderEmail, expiresAt: expiresAtIso, allowedRequestCount: allowedIds.length }),
      now.toISOString(),
    ]
  );

  return {
    invite: {
      id: inviteId,
      orgId: principal.orgId,
      dealRoomId: input.dealRoomId.trim(),
      companyName: input.companyName.trim(),
      founderEmail,
      allowedRequestIds: allowedIds,
      expiresAt: expiresAtIso,
      createdBy: principal.email,
      createdAt: now.toISOString(),
    },
    signedToken,
    portalPath: `/api/founder-portal/${signedToken}`,
  };
}

export async function revokeFounderPortalInvite(
  principal: RequestPrincipal,
  inviteId: string
): Promise<void> {
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  const res = await db.query(
    'UPDATE founder_portal_invites SET revoked_at = $1 WHERE org_id = $2 AND id = $3',
    [now, principal.orgId, inviteId]
  );
  if (res.rowCount === 0) {
    throw new Error(`Founder invite "${inviteId}" not found.`);
  }
}

export async function listFounderPortalAdminSummary(
  principal: RequestPrincipal,
  dealRoomId?: string
): Promise<{
  requests: DiligenceRequestRecord[];
  invites: FounderPortalInviteRecord[];
  submissions: FounderSubmissionRecord[];
}> {
  const db = await getRelationalDb();
  const params: unknown[] = [principal.orgId];
  const scopeClause = dealRoomId ? ` AND deal_room_id = $2` : '';
  if (dealRoomId) params.push(dealRoomId);

  const [reqRes, invRes, subRes] = await Promise.all([
    db.query(`SELECT * FROM diligence_requests WHERE org_id = $1${scopeClause} ORDER BY created_at DESC`, params),
    db.query(`SELECT * FROM founder_portal_invites WHERE org_id = $1${scopeClause} ORDER BY created_at DESC`, params),
    db.query(`SELECT * FROM founder_submissions WHERE org_id = $1${scopeClause} ORDER BY submitted_at DESC`, params),
  ]);

  return {
    requests: reqRes.rows.map(rowToRequest),
    invites: invRes.rows.map(rowToInvite),
    submissions: subRes.rows.map(rowToSubmission),
  };
}

/* -------------------------------------------------------------------------- */
/* External Founder Token Verification & Isolated Portal Operations           */
/* -------------------------------------------------------------------------- */

export async function verifyFounderPortalToken(rawToken: string): Promise<
  | { ok: true; invite: FounderPortalInviteRecord }
  | { ok: false; code: 'PORTAL_TOKEN_INVALID' | 'PORTAL_TOKEN_EXPIRED' | 'PORTAL_TOKEN_REVOKED'; error: string }
> {
  const trimmed = (rawToken || '').trim();
  const parts = trimmed.split('.');
  if (parts.length !== 4) {
    return { ok: false, code: 'PORTAL_TOKEN_INVALID', error: 'Malformed founder portal token.' };
  }
  const [inviteId, nonce, expStr, providedSig] = parts;
  const payload = `${inviteId}.${nonce}.${expStr}`;
  const expectedSig = signPortalPayload(payload);

  const a = Buffer.from(providedSig, 'utf-8');
  const b = Buffer.from(expectedSig, 'utf-8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, code: 'PORTAL_TOKEN_INVALID', error: 'Invalid HMAC signature on founder portal token.' };
  }

  const expMs = Number(expStr);
  if (!Number.isFinite(expMs) || expMs <= Date.now()) {
    return { ok: false, code: 'PORTAL_TOKEN_EXPIRED', error: 'Founder portal invite token has expired.' };
  }

  const db = await getRelationalDb();
  const tokenHash = hashToken(trimmed);
  const res = await db.query(
    'SELECT * FROM founder_portal_invites WHERE id = $1 AND token_hash = $2',
    [inviteId, tokenHash]
  );
  const row = res.rows[0];
  if (!row) {
    return { ok: false, code: 'PORTAL_TOKEN_INVALID', error: 'Founder portal invite not found.' };
  }

  const invite = rowToInvite(row);
  if (invite.revokedAt) {
    return { ok: false, code: 'PORTAL_TOKEN_REVOKED', error: 'Founder portal invite has been revoked.' };
  }
  if (new Date(invite.expiresAt).getTime() <= Date.now()) {
    return { ok: false, code: 'PORTAL_TOKEN_EXPIRED', error: 'Founder portal invite has expired.' };
  }

  return { ok: true, invite };
}

/**
 * Returns the strictly isolated founder-facing portal view.
 * NEVER leaks internal IC memos, votes, scores, partner notes, or hypotheses.
 */
export async function getFounderPortalSessionView(rawToken: string): Promise<
  | { ok: true; view: FounderIsolatedPortalView }
  | { ok: false; code: string; error: string }
> {
  const verified = await verifyFounderPortalToken(rawToken);
  if (!verified.ok) return verified;

  const { invite } = verified;
  const db = await getRelationalDb();
  const [reqRes, subRes] = await Promise.all([
    db.query(
      'SELECT * FROM diligence_requests WHERE org_id = $1 AND deal_room_id = $2 ORDER BY created_at ASC',
      [invite.orgId, invite.dealRoomId]
    ),
    db.query(
      'SELECT * FROM founder_submissions WHERE org_id = $1 AND invite_id = $2 ORDER BY submitted_at DESC',
      [invite.orgId, invite.id]
    ),
  ]);

  const allReqs = reqRes.rows.map(rowToRequest);
  const scopedReqs =
    invite.allowedRequestIds.length > 0
      ? allReqs.filter((r) => invite.allowedRequestIds.includes(r.id))
      : allReqs;

  const submissions = subRes.rows.map(rowToSubmission);

  return {
    ok: true,
    view: {
      portalScope: 'founder_external_isolated',
      inviteId: invite.id,
      dealRoomId: invite.dealRoomId,
      companyName: invite.companyName,
      founderEmail: invite.founderEmail,
      expiresAt: invite.expiresAt,
      requests: scopedReqs.map((r) => ({
        id: r.id,
        title: r.title,
        category: r.category,
        description: r.description,
        dueDate: r.dueDate,
        status: r.status,
        founderResponse: r.founderResponse,
        submittedDocumentIds: r.submittedDocumentIds,
      })),
      submissions: submissions.map((s) => ({
        id: s.id,
        requestId: s.requestId,
        submissionType: s.submissionType,
        filename: s.filename,
        answerText: s.answerText,
        submittedAt: s.submittedAt,
      })),
      visibilityIsolation: {
        internalIcMemosExposed: false,
        internalIcVotesExposed: false,
        internalScoresExposed: false,
        internalHypothesesExposed: false,
        internalPartnerNotesExposed: false,
      },
    },
  };
}

/**
 * Validates and persists a founder upload or questionnaire answer, ingests any uploaded file
 * with strict non-verified epistemic classification (`founder_spreadsheet` / `management_accounts_pnl`),
 * and triggers ONLY the relevant affected diligence capabilities incrementally.
 */
export async function submitToFounderPortal(
  rawToken: string,
  input: {
    requestId: string;
    submissionType: FounderSubmissionRecord['submissionType'];
    answerText?: string;
    file?: {
      filename: string;
      buffer: Buffer;
      mimeType?: string;
      /** Founders cannot self-certify audited statutory status without investor verification; defaults to founder_spreadsheet/management_accounts_pnl */
      declaredOrigin?: 'management_accounts_pnl' | 'founder_spreadsheet' | 'pitch_deck';
    };
  }
): Promise<
  | {
      ok: true;
      submission: FounderSubmissionRecord;
      updatedRequest: DiligenceRequestRecord;
      ingestedDocumentId?: string;
      extractedFactsCount: number;
      triggeredCapabilities: DiligenceCapabilityId[];
      triggeredWorkflowIds: string[];
    }
  | { ok: false; status: number; code: string; error: string }
> {
  const verified = await verifyFounderPortalToken(rawToken);
  if (!verified.ok) {
    return { ok: false, status: verified.code === 'PORTAL_TOKEN_EXPIRED' ? 401 : 403, code: verified.code, error: verified.error };
  }

  const { invite } = verified;
  const db = await getRelationalDb();

  // Validate requestId belongs strictly to this org & dealRoomId & invite scope
  const reqRes = await db.query(
    'SELECT * FROM diligence_requests WHERE org_id = $1 AND deal_room_id = $2 AND id = $3',
    [invite.orgId, invite.dealRoomId, input.requestId]
  );
  if (!reqRes.rows[0]) {
    return {
      ok: false,
      status: 404,
      code: 'REQUEST_NOT_FOUND',
      error: `Diligence request "${input.requestId}" does not exist in this portal scope.`,
    };
  }
  const reqRecord = rowToRequest(reqRes.rows[0]);
  if (invite.allowedRequestIds.length > 0 && !invite.allowedRequestIds.includes(reqRecord.id)) {
    return {
      ok: false,
      status: 403,
      code: 'REQUEST_OUT_OF_SCOPE',
      error: 'This invite token is not authorized to submit against the specified request.',
    };
  }

  let sanitizedFilename: string | undefined;
  let ingestedDocumentId: string | undefined;
  let extractedFactsCount = 0;

  if (input.submissionType === 'document_upload' || input.file) {
    if (!input.file) {
      return { ok: false, status: 400, code: 'FILE_REQUIRED', error: 'File payload is required for document_upload.' };
    }
    const fileCheck = validateFounderUploadFile(input.file.filename, input.file.buffer.length);
    if (!fileCheck.ok) {
      return { ok: false, status: 400, code: 'INVALID_UPLOAD', error: fileCheck.error };
    }
    sanitizedFilename = fileCheck.sanitizedName;
  } else if (!input.answerText || !input.answerText.trim()) {
    return {
      ok: false,
      status: 400,
      code: 'ANSWER_REQUIRED',
      error: 'answerText is required for questionnaire_answer or contradiction_explanation submissions.',
    };
  }

  const now = new Date().toISOString();
  const payloadHash = crypto
    .createHash('sha256')
    .update(input.file ? input.file.buffer : Buffer.from(input.answerText || '', 'utf-8'))
    .digest('hex');

  // If file supplied, parse & store into normalized `documents` + `document_versions` AND Deal Room
  const internalPrincipal: RequestPrincipal = {
    authenticated: true,
    authMode: 'scheduler-token',
    userId: `founder_portal:${invite.id}`,
    email: invite.founderEmail,
    displayName: `Founder (${invite.companyName})`,
    orgId: invite.orgId,
    orgName: invite.companyName,
    orgSlug: 'founder-portal',
    role: 'admin',
    restrictedRoomIds: [],
    availableOrgs: [],
  };

  if (input.file && sanitizedFilename) {
    const docCategory = mapRequestCategoryToDocCategory(reqRecord.category);
    // Audit Finding #6: founder uploads NEVER receive 'independently_verified_fact'!
    const origin: DocumentOrigin = input.file.declaredOrigin ?? (
      reqRecord.category === 'financial_statements' ? 'management_accounts_pnl' : 'founder_spreadsheet'
    );
    const ingested = await ingestDocumentBuffer({
      dealRoomId: invite.dealRoomId,
      orgId: invite.orgId,
      fileName: sanitizedFilename,
      buffer: input.file.buffer,
      mimeType: input.file.mimeType,
      docCategory,
      documentOrigin: origin,
      uploadedBy: invite.founderEmail,
    });
    ingestedDocumentId = ingested.document.id;
    extractedFactsCount = ingested.facts.length;

    await db.query(
      `INSERT INTO documents (
        id, org_id, deal_room_id, restricted_room_id, filename, mime_type, doc_category,
        visibility, current_version, sha256_hash, uploaded_by, uploaded_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        ingested.document.id,
        invite.orgId,
        invite.dealRoomId,
        null,
        sanitizedFilename,
        ingested.document.mimeType,
        docCategory,
        'founder_submitted',
        ingested.document.version,
        ingested.document.sha256,
        invite.founderEmail,
        now,
      ]
    );
    await db.query(
      `INSERT INTO document_versions (
        id, org_id, document_id, version, sha256_hash, extracted_json, uploaded_by, uploaded_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [
        `dver_${crypto.randomBytes(5).toString('hex')}`,
        invite.orgId,
        ingested.document.id,
        ingested.document.version,
        ingested.document.sha256,
        JSON.stringify({
          extractionStatus: ingested.document.extractionStatus,
          factsCount: ingested.facts.length,
          documentOrigin: origin,
        }),
        invite.founderEmail,
        now,
      ]
    );

    // Attach to deal room if it exists
    const room = await getDealRoom(internalPrincipal, invite.dealRoomId);
    if (room) {
      room.documents.unshift(ingested.document);
      room.extractedFacts.unshift(...ingested.facts);
      await refreshRoomMismatches(room);
      await saveDealRoom(internalPrincipal, room);
    }
  }

  const submissionId = `fsub_${crypto.randomBytes(6).toString('hex')}`;
  await db.query(
    `INSERT INTO founder_submissions (
      id, org_id, invite_id, deal_room_id, request_id, submission_type, filename,
      answer_text, payload_hash, submitted_by_email, submitted_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      submissionId,
      invite.orgId,
      invite.id,
      invite.dealRoomId,
      reqRecord.id,
      input.submissionType,
      sanitizedFilename ?? null,
      input.answerText?.trim() || null,
      payloadHash,
      invite.founderEmail,
      now,
    ]
  );

  // Trigger ONLY relevant affected diligence workflows incrementally!
  const affectedCapabilities = mapRequestCategoryToAffectedCapabilities(reqRecord.category);
  const triggeredWorkflowIds = affectedCapabilities.map((cap) => `wf_inc_${cap}_${submissionId.slice(-6)}`);

  await markCapabilitiesForIncrementalRerun(
    internalPrincipal,
    invite.dealRoomId,
    affectedCapabilities,
    `Founder submission ${submissionId} against request "${reqRecord.title}" (${reqRecord.category}).`
  );

  const nextDocIds = ingestedDocumentId
    ? Array.from(new Set([...reqRecord.submittedDocumentIds, ingestedDocumentId]))
    : reqRecord.submittedDocumentIds;
  const nextWorkflowIds = Array.from(new Set([...reqRecord.triggeredWorkflowIds, ...triggeredWorkflowIds]));
  const nextResponse = input.answerText?.trim() || reqRecord.founderResponse || null;

  await db.query(
    `UPDATE diligence_requests
     SET status = $1, founder_response = $2, submitted_document_ids_json = $3,
         triggered_workflow_ids_json = $4, updated_at = $5
     WHERE org_id = $6 AND id = $7`,
    [
      'submitted',
      nextResponse,
      JSON.stringify(nextDocIds),
      JSON.stringify(nextWorkflowIds),
      now,
      invite.orgId,
      reqRecord.id,
    ]
  );

  await db.query(
    `INSERT INTO notifications (id, org_id, severity, title, body, entity_id, run_id, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      `ntf_${crypto.randomBytes(6).toString('hex')}`,
      invite.orgId,
      'info',
      `Founder Submission Received: ${invite.companyName}`,
      `Submission for "${reqRecord.title}" triggered targeted incremental diligence capabilities: ${affectedCapabilities.join(', ')}.`,
      invite.dealRoomId,
      null,
      now,
    ]
  );

  return {
    ok: true,
    submission: {
      id: submissionId,
      orgId: invite.orgId,
      inviteId: invite.id,
      dealRoomId: invite.dealRoomId,
      requestId: reqRecord.id,
      submissionType: input.submissionType,
      filename: sanitizedFilename,
      answerText: input.answerText?.trim() || undefined,
      payloadHash,
      submittedByEmail: invite.founderEmail,
      submittedAt: now,
    },
    updatedRequest: {
      ...reqRecord,
      status: 'submitted',
      founderResponse: nextResponse ?? undefined,
      submittedDocumentIds: nextDocIds,
      triggeredWorkflowIds: nextWorkflowIds,
      updatedAt: now,
    },
    ingestedDocumentId,
    extractedFactsCount,
    triggeredCapabilities: affectedCapabilities,
    triggeredWorkflowIds,
  };
}
