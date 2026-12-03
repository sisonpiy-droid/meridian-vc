// MeridianVC — Project Ascension V4
// 20-Check Institutional Financial Forensics & 8-Dimension Quality Assessment API

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { getDealRoom } from '@/lib/vc/dealRoomStore';
import {
  persistForensicsReportV4,
  runFinancialForensicsV4,
  type ForensicFinancialStatementsInput,
} from '@/lib/vc/financialForensicsV4';

export const runtime = 'nodejs';

function isSameOriginMutation(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('host');
  if (!host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const dealRoomId = req.nextUrl.searchParams.get('dealRoomId')?.trim();
  if (!dealRoomId) {
    return NextResponse.json({
      service: 'meridian-vc-financial-forensics-v4',
      totalChecks: 20,
      qualityDimensions: 8,
      message: 'Supply ?dealRoomId=<id> to run forensics over deal room documents, or POST structured statements.',
    });
  }

  const room = await getDealRoom(principal, dealRoomId);
  if (!room) {
    return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
  }

  const report = runFinancialForensicsV4({
    dealRoomId: room.id,
    companyName: room.companyName,
    reportingCurrency: room.currency,
    extractedFacts: room.extractedFacts,
  });

  return NextResponse.json({ orgId: principal.orgId, report });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginMutation(req)) {
    return NextResponse.json({ error: 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Analyst role required.' },
      { status: principal.authenticated ? 403 : 401 }
    );
  }

  try {
    const body = (await req.json()) as Partial<ForensicFinancialStatementsInput> & {
      persistToEvidenceGraph?: boolean;
    };

    const dealRoomId = String(body.dealRoomId || '').trim();
    if (!dealRoomId) {
      return NextResponse.json({ error: 'dealRoomId is required.' }, { status: 400 });
    }

    const room = await getDealRoom(principal, dealRoomId);
    const input: ForensicFinancialStatementsInput = {
      ...body,
      dealRoomId,
      companyName: body.companyName?.trim() || room?.companyName || 'Target Company',
      reportingCurrency: body.reportingCurrency || room?.currency || 'INR',
      extractedFacts: body.extractedFacts ?? room?.extractedFacts ?? [],
    };

    const report = runFinancialForensicsV4(input);
    let persistence: { persistedNodeIds: string[]; persistedObservationCount: number } | null = null;
    if (body.persistToEvidenceGraph !== false) {
      persistence = await persistForensicsReportV4(principal, report, room?.restrictedRoomId);
    }

    return NextResponse.json(
      {
        orgId: principal.orgId,
        report,
        persistence,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Financial forensics evaluation failed.' },
      { status: 400 }
    );
  }
}
