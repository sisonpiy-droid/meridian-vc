// MeridianVC — Project Ascension V3
// Human Investment Committee Workflow & Governance API
// Configurable IC roster, quorum, approval threshold, conflict-of-interest recusal,
// partner comments/change requests, binding human votes & decisions, and clearly separated
// non-binding "AI-Simulated IC Perspectives".

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { insertSingleAuditLogRow } from '@/lib/platform/store';
import {
  getDealRoom,
  getOrCreateFundIcPolicy,
  listDealRooms,
  saveDealRoom,
  saveFundIcPolicy,
} from '@/lib/vc/dealRoomStore';
import {
  applyConflictRecusal,
  applyEditMemoSection,
  applyHumanIcVote,
  applyPartnerCommentOrChangeRequest,
  applyRecordHumanDecision,
  applySubmitForPartnerReview,
  computeQuorumStatus,
  generateAiSimulatedIcPerspectives,
  type EditableMemoSectionKey,
  type FinalIcDecisionValue,
  type FundIcPolicy,
  type HumanIcVoteValue,
} from '@/lib/vc/icWorkflow';
import { retrieveInstitutionalPrecedents } from '@/lib/vc/institutionalMemory';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const policy = await getOrCreateFundIcPolicy(principal);
  const dealRoomId = req.nextUrl.searchParams.get('dealRoomId')?.trim();

  if (dealRoomId) {
    const room = await getDealRoom(principal, dealRoomId);
    if (!room) {
      return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
    }
    room.icWorkflow.quorumStatus = computeQuorumStatus(
      policy,
      room.icWorkflow.recusals,
      room.icWorkflow.humanVotes
    );
    return NextResponse.json({ policy, dealRoom: room, icWorkflow: room.icWorkflow });
  }

  const rooms = await listDealRooms(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    policy,
    dealWorkflows: rooms.map((r) => ({
      dealRoomId: r.id,
      companyName: r.companyName,
      sector: r.sector,
      stage: r.icWorkflow.stage,
      quorumStatus: computeQuorumStatus(policy, r.icWorkflow.recusals, r.icWorkflow.humanVotes),
      finalDecision: r.icWorkflow.finalDecision ?? null,
      openContradictions: r.contradictions.filter((c) => c.resolution.status === 'open').length,
      updatedAt: r.icWorkflow.updatedAt,
    })),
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
    action?:
      | 'update_policy'
      | 'edit_memo'
      | 'submit_for_review'
      | 'partner_comment'
      | 'request_changes'
      | 'declare_recusal'
      | 'cast_human_vote'
      | 'record_decision'
      | 'generate_ai_perspectives';
    dealRoomId?: string;
    policy?: Partial<FundIcPolicy>;
    sectionId?: EditableMemoSectionKey;
    content?: string;
    note?: string;
    comment?: string;
    reason?: string;
    vote?: HumanIcVoteValue;
    rationale?: string;
    conditions?: string[];
    decision?: FinalIcDecisionValue;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const action = body.action;
  if (!action) {
    return NextResponse.json({ error: 'action is required.' }, { status: 400 });
  }

  if (action === 'update_policy') {
    if (principal.authenticated) {
      try {
        assertRole(principal, 'partner');
      } catch (err) {
        return NextResponse.json(
          { error: err instanceof Error ? err.message : 'Forbidden: Partner role required.' },
          { status: 403 }
        );
      }
    }
    const current = await getOrCreateFundIcPolicy(principal);
    const nextPolicy = await saveFundIcPolicy(principal, {
      ...current,
      ...(body.policy ?? {}),
      icRoster: Array.isArray(body.policy?.icRoster) ? body.policy.icRoster : current.icRoster,
      quorumRequiredCount:
        typeof body.policy?.quorumRequiredCount === 'number'
          ? Math.max(1, Math.round(body.policy.quorumRequiredCount))
          : current.quorumRequiredCount,
      approvalThresholdPct:
        typeof body.policy?.approvalThresholdPct === 'number'
          ? Math.max(50, Math.min(100, body.policy.approvalThresholdPct))
          : current.approvalThresholdPct,
      aiAutonomousApprovalPermitted: false, // Hardcoded governance invariant!
    });
    return NextResponse.json({ policy: nextPolicy });
  }

  if (!body.dealRoomId) {
    return NextResponse.json({ error: 'dealRoomId is required.' }, { status: 400 });
  }
  const room = await getDealRoom(principal, body.dealRoomId);
  if (!room) {
    return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
  }
  const policy = await getOrCreateFundIcPolicy(principal);

  try {
    if (action === 'edit_memo') {
      if (!body.sectionId || typeof body.content !== 'string') {
        return NextResponse.json({ error: 'sectionId and content are required.' }, { status: 400 });
      }
      room.icWorkflow = applyEditMemoSection(room.icWorkflow, {
        sectionId: body.sectionId,
        content: body.content,
        actorEmail: principal.email,
        actorName: principal.displayName,
        note: body.note,
      });
      const saved = await saveDealRoom(principal, room);
      return NextResponse.json({ icWorkflow: saved.icWorkflow, room: saved });
    }

    if (action === 'submit_for_review') {
      const uploadedCats = room.documents.map((d) => d.docCategory);
      const res = applySubmitForPartnerReview(room.icWorkflow, policy, uploadedCats, {
        email: principal.email,
        name: principal.displayName,
      });
      room.icWorkflow = res.workflow;
      const saved = await saveDealRoom(principal, room);
      return NextResponse.json({
        icWorkflow: saved.icWorkflow,
        missingRequiredDocs: res.missingRequiredDocs,
      });
    }

    if (action === 'partner_comment' || action === 'request_changes') {
      if (!body.comment?.trim()) {
        return NextResponse.json({ error: 'comment is required.' }, { status: 400 });
      }
      if (action === 'request_changes' && principal.authenticated) {
        assertRole(principal, 'partner');
      }
      room.icWorkflow = applyPartnerCommentOrChangeRequest(room.icWorkflow, {
        sectionId: body.sectionId,
        comment: body.comment,
        kind: action === 'request_changes' ? 'change_request' : 'comment',
        actorEmail: principal.email,
        actorName: principal.displayName,
      });
      const saved = await saveDealRoom(principal, room);
      return NextResponse.json({ icWorkflow: saved.icWorkflow });
    }

    if (action === 'declare_recusal') {
      if (!body.reason?.trim()) {
        return NextResponse.json({ error: 'reason is required to declare conflict-of-interest recusal.' }, { status: 400 });
      }
      room.icWorkflow = applyConflictRecusal(room.icWorkflow, policy, {
        memberEmail: principal.email,
        memberName: principal.displayName,
        reason: body.reason,
      });
      const saved = await saveDealRoom(principal, room);
      return NextResponse.json({ icWorkflow: saved.icWorkflow });
    }

    if (action === 'cast_human_vote') {
      if (principal.authenticated) {
        assertRole(principal, 'partner');
      }
      if (!body.vote || !body.rationale?.trim()) {
        return NextResponse.json({ error: 'vote and rationale are required.' }, { status: 400 });
      }
      room.icWorkflow = applyHumanIcVote(room.icWorkflow, policy, {
        memberEmail: principal.email,
        memberName: principal.displayName,
        actorRole: principal.authenticated ? principal.role : 'partner',
        vote: body.vote,
        rationale: body.rationale,
        conditions: body.conditions,
      });
      const saved = await saveDealRoom(principal, room);
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'ic.human_vote_cast',
        resourceType: 'deal_room',
        resourceId: room.id,
        details: { companyName: room.companyName, vote: body.vote },
      });
      return NextResponse.json({ icWorkflow: saved.icWorkflow });
    }

    if (action === 'record_decision') {
      if (principal.authenticated) {
        assertRole(principal, 'partner');
      }
      if (!body.decision || !body.rationale?.trim()) {
        return NextResponse.json({ error: 'decision and rationale are required.' }, { status: 400 });
      }
      room.icWorkflow = applyRecordHumanDecision(room.icWorkflow, policy, {
        decision: body.decision,
        decidedByEmail: principal.email,
        decidedByName: principal.displayName,
        rationale: body.rationale,
        conditions: body.conditions,
      });
      const saved = await saveDealRoom(principal, room);
      await insertSingleAuditLogRow({
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'ic.human_decision_recorded',
        resourceType: 'deal_room',
        resourceId: room.id,
        details: {
          companyName: room.companyName,
          decision: body.decision,
          votesCast: saved.icWorkflow.quorumStatus.votesCastCount,
        },
      });
      return NextResponse.json({ icWorkflow: saved.icWorkflow });
    }

    if (action === 'generate_ai_perspectives') {
      const precedents = await retrieveInstitutionalPrecedents(principal, {
        query: `${room.companyName} ${room.sector}`,
        sector: room.sector,
        limit: 3,
      });
      const perspectives = await generateAiSimulatedIcPerspectives({
        companyName: room.companyName,
        sector: room.sector,
        facts: room.extractedFacts,
        contradictions: room.contradictions,
        precedentNotes: precedents.sectorLearnings.map((l) => l.learning),
        enableLiveLlm: true,
      });
      room.icWorkflow.aiSimulatedPerspectives = perspectives;
      room.icWorkflow.updatedAt = new Date().toISOString();
      const saved = await saveDealRoom(principal, room);
      return NextResponse.json({
        aiSimulatedPerspectives: saved.icWorkflow.aiSimulatedPerspectives,
        aiAutonomousApprovalPermitted: false,
        icWorkflow: saved.icWorkflow,
      });
    }

    return NextResponse.json({ error: `Unsupported IC workflow action "${action}".` }, { status: 400 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'IC workflow action failed.';
    const status = msg.startsWith('FORBIDDEN') || msg.startsWith('NOT_ON_IC_ROSTER') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
