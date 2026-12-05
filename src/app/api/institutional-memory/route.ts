// MeridianVC — Project Ascension V3
// Institutional Investment Memory API
// Supports multipart file upload (DOCX/PDF/TXT) or JSON import of historical memos, rejected deals,
// IC decisions, diligence reports, and founder notes; permission-aware precedent retrieval.

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { ingestDocumentBuffer } from '@/lib/vc/documentIngestor';
import {
  appendMemoryAnnotation,
  importInstitutionalMemoryEntry,
  listInstitutionalMemory,
  retrieveInstitutionalPrecedents,
  type HistoricalArtifactType,
  type InstitutionalMemoryEntry,
} from '@/lib/vc/institutionalMemory';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const query = req.nextUrl.searchParams.get('query')?.trim() || '';
  const sector = req.nextUrl.searchParams.get('sector')?.trim() || undefined;
  const limitParam = Number(req.nextUrl.searchParams.get('limit') || '10');
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(30, limitParam) : 10;

  if (query || sector) {
    const precedents = await retrieveInstitutionalPrecedents(principal, {
      query,
      sector,
      limit,
    });
    return NextResponse.json({
      orgId: principal.orgId,
      mode: 'precedent_search',
      precedents,
    });
  }

  const entries = await listInstitutionalMemory(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    mode: 'list',
    entries,
  });
}

export async function POST(req: NextRequest) {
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

  const contentType = req.headers.get('content-type') || '';

  try {
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      const companyName = String(form.get('companyName') || '').trim();
      const sector = String(form.get('sector') || 'General').trim();
      const stage = String(form.get('stage') || 'Seed').trim();
      const decisionDate = String(form.get('decisionDate') || '').trim() || undefined;
      const originalDecisionVerbatim = String(form.get('originalDecisionVerbatim') || '').trim();
      const artifactType = (String(form.get('artifactType') || 'historical_memo') as HistoricalArtifactType);
      const outcomeTag = (String(form.get('outcomeTag') || 'unknown') as InstitutionalMemoryEntry['outcomeTag']);
      const restrictedRoomId = String(form.get('restrictedRoomId') || '').trim() || undefined;
      let fullText = String(form.get('fullText') || '').trim();
      let sourceFileName: string | undefined;

      if (file instanceof File) {
        const arrBuf = await file.arrayBuffer();
        const parsed = await ingestDocumentBuffer({
          dealRoomId: 'institutional_memory',
          orgId: principal.orgId,
          fileName: file.name,
          buffer: Buffer.from(arrBuf),
          mimeType: file.type,
          docCategory: 'historical_memo',
          uploadedBy: principal.email,
        });
        sourceFileName = file.name;
        const extractedText = parsed.document.segments.map((s) => s.text).filter(Boolean).join('\n');
        fullText = fullText ? `${fullText}\n\n${extractedText}` : extractedText;
      }

      const entry = await importInstitutionalMemoryEntry(principal, {
        artifactType,
        companyName: companyName || sourceFileName || 'Historical Deal',
        sector,
        stage,
        decisionDate,
        originalDecisionVerbatim: originalDecisionVerbatim || fullText.slice(0, 240) || 'Historical memo imported.',
        outcomeTag,
        title: String(form.get('title') || `${companyName || 'Historical'} (${artifactType})`),
        fullText,
        sourceFileName,
        restrictedRoomId,
      });

      return NextResponse.json({ entry }, { status: 201 });
    }

    const body = (await req.json()) as {
      action?: 'import' | 'annotate';
      entryId?: string;
      lessonLearned?: string;
      outcomeUpdate?: string;
      artifactType?: HistoricalArtifactType;
      companyName?: string;
      sector?: string;
      stage?: string;
      decisionDate?: string;
      originalDecisionVerbatim?: string;
      outcomeTag?: InstitutionalMemoryEntry['outcomeTag'];
      title?: string;
      fullText?: string;
      keyAssumptionsAtEntry?: string[];
      assumptionsAtEntry?: string[];
      diligenceBlindSpots?: string[];
      underestimatedRisks?: string[];
      sectorLearnings?: string[];
      tags?: string[];
      restrictedRoomId?: string;
    };

    if (body.action === 'annotate') {
      if (!body.entryId || !body.lessonLearned?.trim()) {
        return NextResponse.json({ error: 'entryId and lessonLearned are required.' }, { status: 400 });
      }
      const updated = await appendMemoryAnnotation(principal, body.entryId, {
        lessonLearned: body.lessonLearned,
        outcomeUpdate: body.outcomeUpdate,
      });
      return NextResponse.json({ entry: updated });
    }

    const entry = await importInstitutionalMemoryEntry(principal, {
      artifactType: body.artifactType || 'historical_memo',
      companyName: body.companyName || '',
      sector: body.sector || 'General',
      stage: body.stage,
      decisionDate: body.decisionDate,
      originalDecisionVerbatim: body.originalDecisionVerbatim || '',
      outcomeTag: body.outcomeTag,
      title: body.title || `${body.companyName || 'Deal'} — Historical Memo`,
      fullText: body.fullText || '',
      keyAssumptionsAtEntry: body.keyAssumptionsAtEntry ?? body.assumptionsAtEntry,
      diligenceBlindSpots: body.diligenceBlindSpots,
      underestimatedRisks: body.underestimatedRisks,
      sectorLearnings: body.sectorLearnings,
      tags: body.tags,
      restrictedRoomId: body.restrictedRoomId,
    });
    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Institutional memory operation failed.';
    return NextResponse.json({ error: msg }, { status: msg.startsWith('FORBIDDEN') ? 403 : 400 });
  }
}
