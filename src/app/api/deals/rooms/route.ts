// MeridianVC — Project Ascension V3
// Deal Rooms API: GET (list), POST (create or launch autonomous diligence run), PATCH (update / resolve contradiction / save model)

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { createControlPlaneRun } from '@/lib/platform/controlPlane';
import { resolveContradictionItem, type ContradictionResolutionStatus } from '@/lib/vc/contradictionEngine';
import {
  createDealRoom,
  getDealRoom,
  listDealRooms,
  saveDealRoom,
} from '@/lib/vc/dealRoomStore';
import {
  runBusinessModelFinancials,
  type BusinessModelFinancialInputs,
  type BusinessModelTemplateId,
} from '@/lib/vc/financialStudio';
import { applyEditMemoSection, type EditableMemoSectionKey } from '@/lib/vc/icWorkflow';
import { buildDealDiligenceSteps, registerMeridianV3Handlers } from '@/lib/vc/v3Handlers';

registerMeridianV3Handlers();

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (id) {
    const room = await getDealRoom(principal, id);
    if (!room) {
      return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
    }
    return NextResponse.json({ room });
  }
  const rooms = await listDealRooms(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    rooms,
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

  let body: {
    action?: 'create' | 'run_autonomous_diligence';
    dealRoomId?: string;
    companyName?: string;
    sector?: string;
    businessModel?: BusinessModelTemplateId;
    stage?: string;
    geography?: string;
    currency?: 'USD' | 'INR';
    websiteUrl?: string;
    restrictedRoomId?: string;
    requireCompleteEvidence?: boolean;
    queueOnly?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (body.action === 'run_autonomous_diligence') {
    if (!body.dealRoomId) {
      return NextResponse.json({ error: 'dealRoomId is required.' }, { status: 400 });
    }
    const room = await getDealRoom(principal, body.dealRoomId);
    if (!room) {
      return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
    }
    const { run } = await createControlPlaneRun(principal, {
      workflowType: 'vc_autonomous_diligence',
      loopType: 'A_research',
      objective: `Autonomous diligence, contradiction reconciliation & IC prep for ${room.companyName}`,
      entityId: room.id,
      restrictedRoomId: room.restrictedRoomId,
      approvalRequired: false,
      queueOnly: Boolean(body.queueOnly),
      inputRefs: {
        dealRoomId: room.id,
        companyName: room.companyName,
        requireCompleteEvidence: body.requireCompleteEvidence !== false,
      },
      customSteps: buildDealDiligenceSteps(room.id),
    });
    const refreshed = await getDealRoom(principal, room.id);
    return NextResponse.json({ run, room: refreshed ?? room }, { status: 201 });
  }

  try {
    const room = await createDealRoom(principal, {
      companyName: body.companyName || '',
      sector: body.sector,
      businessModel: body.businessModel,
      stage: body.stage,
      geography: body.geography,
      currency: body.currency,
      websiteUrl: body.websiteUrl,
      restrictedRoomId: body.restrictedRoomId,
    });
    return NextResponse.json({ room }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create deal room.';
    return NextResponse.json({ error: msg }, { status: msg.startsWith('FORBIDDEN') ? 403 : 400 });
  }
}

export async function PATCH(req: NextRequest) {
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

  let body: {
    dealRoomId?: string;
    action?: 'resolve_contradiction' | 'edit_memo_section' | 'compute_financials';
    contradictionId?: string;
    resolutionStatus?: ContradictionResolutionStatus;
    acceptedBasis?: 'claim_a' | 'claim_b' | 'custom_reconciled';
    resolutionNote?: string;
    founderResponse?: string;
    sectionId?: EditableMemoSectionKey;
    content?: string;
    editNote?: string;
    financialInputs?: BusinessModelFinancialInputs;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!body.dealRoomId) {
    return NextResponse.json({ error: 'dealRoomId is required.' }, { status: 400 });
  }
  const room = await getDealRoom(principal, body.dealRoomId);
  if (!room) {
    return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
  }

  if (body.action === 'resolve_contradiction') {
    if (!body.contradictionId || !body.resolutionStatus) {
      return NextResponse.json(
        { error: 'contradictionId and resolutionStatus are required.' },
        { status: 400 }
      );
    }
    let matched = false;
    room.contradictions = room.contradictions.map((c) => {
      if (c.id !== body.contradictionId) return c;
      matched = true;
      return resolveContradictionItem(c, {
        status: body.resolutionStatus!,
        resolvedBy: principal.email,
        acceptedBasis: body.acceptedBasis,
        resolutionNote: body.resolutionNote,
        founderResponse: body.founderResponse,
      });
    });
    if (!matched) {
      return NextResponse.json({ error: 'Contradiction not found.' }, { status: 404 });
    }
    if (room.contradictionReport) {
      room.contradictionReport.contradictions = room.contradictions;
    }
    const saved = await saveDealRoom(principal, room);
    return NextResponse.json({ room: saved });
  }

  if (body.action === 'edit_memo_section') {
    if (!body.sectionId || typeof body.content !== 'string') {
      return NextResponse.json({ error: 'sectionId and content are required.' }, { status: 400 });
    }
    room.icWorkflow = applyEditMemoSection(room.icWorkflow, {
      sectionId: body.sectionId,
      content: body.content,
      actorEmail: principal.email,
      actorName: principal.displayName,
      note: body.editNote,
    });
    const saved = await saveDealRoom(principal, room);
    return NextResponse.json({ room: saved });
  }

  if (body.action === 'compute_financials' && body.financialInputs) {
    const model = runBusinessModelFinancials({
      ...body.financialInputs,
      companyName: body.financialInputs.companyName || room.companyName,
    });
    room.financialInputs = body.financialInputs;
    room.financialModel = model;
    room.businessModel = body.financialInputs.templateId;
    room.currency = body.financialInputs.currency;
    const saved = await saveDealRoom(principal, room);
    return NextResponse.json({ room: saved, financialModel: model });
  }

  return NextResponse.json({ error: 'Unsupported PATCH action.' }, { status: 400 });
}
