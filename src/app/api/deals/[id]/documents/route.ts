// MeridianVC — Project Ascension V3
// Multi-Format Deal Document Upload, Native Binary Parse & Auto-Reconciliation API
// Supports multipart/form-data real files (PDF, XLSX, PPTX, DOCX, CSV, TXT) AND JSON base64/text payloads.
// Stores versioned documents separately from extracted facts, logs EvidenceRecord citations, and runs ContradictionEngine.

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { getDb } from '@/lib/platform/db';
import { computeEvidenceHash } from '@/lib/platform/evidence';
import { insertSingleAuditLogRow, insertSingleEvidenceRow } from '@/lib/platform/store';
import type { EvidenceRecord } from '@/lib/platform/types';
import { runContradictionEngine } from '@/lib/vc/contradictionEngine';
import { getDealRoom, saveDealRoom } from '@/lib/vc/dealRoomStore';
import {
  ingestDocumentBuffer,
  type DealDocCategory,
  type ExtractedDocumentFact,
  type StoredDealDocument,
  type SupportedDocCurrency,
} from '@/lib/vc/documentIngestor';
import { buildInitialMemoSections } from '@/lib/vc/icWorkflow';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const principal = await resolvePrincipal(req);
  const { id } = await context.params;
  const room = await getDealRoom(principal, id);
  if (!room) {
    return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
  }
  return NextResponse.json({
    dealRoomId: room.id,
    companyName: room.companyName,
    documents: room.documents,
    extractedFacts: room.extractedFacts,
    contradictions: room.contradictions,
    contradictionReport: room.contradictionReport,
  });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(req);
  if (principal.authenticated) {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Forbidden' },
        { status: 403 }
      );
    }
  }

  const { id } = await context.params;
  const room = await getDealRoom(principal, id);
  if (!room) {
    return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
  }

  const contentType = req.headers.get('content-type') || '';
  const uploads: Array<{
    fileName: string;
    buffer: Buffer;
    mimeType?: string;
    docCategory?: DealDocCategory;
    currencyHint?: SupportedDocCurrency;
    periodHint?: string;
  }> = [];

  if (contentType.includes('multipart/form-data')) {
    const form = await req.formData();
    const docCategoryRaw = form.get('docCategory');
    const currencyHintRaw = form.get('currencyHint');
    const periodHintRaw = form.get('periodHint');

    for (const [key, value] of form.entries()) {
      if ((key === 'file' || key === 'files') && value instanceof File) {
        const arrBuf = await value.arrayBuffer();
        uploads.push({
          fileName: value.name || 'uploaded_document.bin',
          buffer: Buffer.from(arrBuf),
          mimeType: value.type || undefined,
          docCategory: typeof docCategoryRaw === 'string' && docCategoryRaw ? (docCategoryRaw as DealDocCategory) : undefined,
          currencyHint: typeof currencyHintRaw === 'string' && currencyHintRaw ? (currencyHintRaw as SupportedDocCurrency) : undefined,
          periodHint: typeof periodHintRaw === 'string' && periodHintRaw ? periodHintRaw : undefined,
        });
      }
    }
  } else {
    let body: {
      fileName?: string;
      contentBase64?: string;
      contentText?: string;
      mimeType?: string;
      docCategory?: DealDocCategory;
      currencyHint?: SupportedDocCurrency;
      periodHint?: string;
      files?: Array<{
        fileName: string;
        contentBase64?: string;
        contentText?: string;
        mimeType?: string;
        docCategory?: DealDocCategory;
        currencyHint?: SupportedDocCurrency;
        periodHint?: string;
      }>;
    };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: 'Invalid request payload.' }, { status: 400 });
    }

    const items = Array.isArray(body.files)
      ? body.files
      : body.fileName
        ? [
            {
              fileName: body.fileName,
              contentBase64: body.contentBase64,
              contentText: body.contentText,
              mimeType: body.mimeType,
              docCategory: body.docCategory,
              currencyHint: body.currencyHint,
              periodHint: body.periodHint,
            },
          ]
        : [];

    for (const item of items) {
      const buf = item.contentBase64
        ? Buffer.from(item.contentBase64, 'base64')
        : Buffer.from(item.contentText ?? '', 'utf-8');
      uploads.push({
        fileName: item.fileName,
        buffer: buf,
        mimeType: item.mimeType,
        docCategory: item.docCategory,
        currencyHint: item.currencyHint,
        periodHint: item.periodHint,
      });
    }
  }

  if (uploads.length === 0) {
    return NextResponse.json({ error: 'No files provided for upload.' }, { status: 400 });
  }

  const newlyIngestedDocs: StoredDealDocument[] = [];
  const newlyExtractedFacts: ExtractedDocumentFact[] = [];

  for (const up of uploads) {
    const priorVersions = room.documents.filter(
      (d) => d.fileName.toLowerCase() === up.fileName.toLowerCase()
    );
    const maxVersion = priorVersions.reduce((mx, d) => Math.max(mx, d.version), 0);

    const ingested = await ingestDocumentBuffer({
      dealRoomId: room.id,
      orgId: principal.orgId,
      fileName: up.fileName,
      buffer: up.buffer,
      mimeType: up.mimeType,
      docCategory: up.docCategory,
      uploadedBy: principal.email,
      existingVersion: maxVersion,
      currencyHint: up.currencyHint,
      periodHint: up.periodHint,
    });

    room.documents.unshift(ingested.document);
    // Keep extracted facts separate & tagged with documentId + documentVersion
    room.extractedFacts.unshift(...ingested.facts);
    newlyIngestedDocs.push(ingested.document);
    newlyExtractedFacts.push(...ingested.facts);
  }

  // Re-run Contradiction Engine automatically across latest version of each document filename
  const latestDocIdByName = new Map<string, string>();
  for (const d of room.documents) {
    const key = d.fileName.toLowerCase();
    if (!latestDocIdByName.has(key)) latestDocIdByName.set(key, d.id);
  }
  const activeDocIds = new Set(latestDocIdByName.values());
  const activeFacts = room.extractedFacts.filter((f) => activeDocIds.has(f.documentId));

  const contradictionReport = await runContradictionEngine({
    dealRoomId: room.id,
    facts: activeFacts,
    enableAiEnrichment: true,
  });

  // Preserve any existing human resolution decisions
  const prevRes = new Map(
    room.contradictions.map((c) => [`${c.metricCategory}::${c.claimA.sourceLocation}::${c.claimB.sourceLocation}`, c.resolution])
  );
  room.contradictions = contradictionReport.contradictions.map((c) => {
    const k = `${c.metricCategory}::${c.claimA.sourceLocation}::${c.claimB.sourceLocation}`;
    const existing = prevRes.get(k);
    return existing ? { ...c, resolution: existing } : c;
  });
  room.contradictionReport = { ...contradictionReport, contradictions: room.contradictions };

  // Refresh unedited v1 memo sections with newly extracted citations & contradictions
  const freshSections = buildInitialMemoSections({
    companyName: room.companyName,
    sector: room.sector,
    stage: room.stage,
    currency: room.currency,
    facts: activeFacts,
    contradictions: room.contradictions,
    authorEmail: principal.email,
  });
  const currentById = new Map(room.icWorkflow.memoSections.map((s) => [s.id, s]));
  room.icWorkflow.memoSections = freshSections.map((fs) => {
    const cur = currentById.get(fs.id);
    return cur && cur.version > 1 ? cur : fs;
  });

  // Refresh diligence gaps
  const gaps: string[] = [];
  if (!room.documents.some((d) => d.docCategory === 'pitch_deck')) {
    gaps.push('Upload primary pitch deck (PDF or PPTX)');
  }
  if (!room.documents.some((d) => d.docCategory === 'financial_model' || d.docCategory === 'management_accounts')) {
    gaps.push('Upload financial model / P&L workbook (XLSX or CSV)');
  }
  room.diligenceGaps = gaps;

  const savedRoom = await saveDealRoom(principal, room);

  // Persist EvidenceRecords + Audit Log via targeted single-row inserts (avoids 16-table full-state rewrite)
  const persistedEvidenceIds: string[] = [];
  const db = await getDb();
  await db.transaction(async (tx) => {
    const now = new Date().toISOString();
    for (const fact of newlyExtractedFacts) {
      const evId = `EV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const rec: EvidenceRecord = {
        id: evId,
        orgId: principal.orgId,
        entityId: room.id,
        restrictedRoomId: room.restrictedRoomId,
        claim: `${room.companyName} — ${fact.metricLabel}: ${fact.rawQuote}`,
        classification:
          fact.verificationStatus === 'independently_verified'
            ? 'verified_fact'
            : fact.epistemicClass === 'company_reported_information'
              ? 'reported_claim'
              : 'founder_provided',
        documentRef: fact.sourceLocation,
        excerpt: `${fact.rawQuote} [Period: ${fact.period}; Basis: ${fact.accountingBasis}; Verification: ${fact.verificationStatus}]`,
        sourceType: fact.docCategory === 'financial_model' ? 'financial_model' : 'uploaded_document',
        sourceReliability: fact.confidence,
        sectionRef: fact.sourceLocation,
        extractionMethod: fact.extractionMethod,
        evidenceVersion: fact.documentVersion,
        retrievedAt: now,
        citedEvidenceIds: [],
        contradictsEvidenceIds: [],
        reviewStatus: 'unreviewed',
        contentHash: computeEvidenceHash({
          documentRef: fact.sourceLocation,
          excerpt: fact.rawQuote,
        }),
      };
      await insertSingleEvidenceRow(rec, tx);
      persistedEvidenceIds.push(evId);
    }

    await insertSingleAuditLogRow(
      {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'deal_room.documents_ingested',
        resourceType: 'deal_room',
        resourceId: room.id,
        details: {
          files: newlyIngestedDocs.map((d) => `${d.fileName} (v${d.version}, ${d.extractionStatus})`),
          factsExtracted: newlyExtractedFacts.length,
          contradictionsDetected: savedRoom.contradictions.length,
        },
      },
      tx
    );
  });

  return NextResponse.json(
    {
      room: savedRoom,
      ingestedDocuments: newlyIngestedDocs,
      extractedFacts: newlyExtractedFacts,
      contradictionReport: savedRoom.contradictionReport,
      persistedEvidenceIds,
    },
    { status: 201 }
  );
}
