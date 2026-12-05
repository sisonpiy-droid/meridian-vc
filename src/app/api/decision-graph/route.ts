// MeridianVC — Project Ascension V4
// Investment Decision Graph & Incremental Impact Propagation API

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import type { EpistemicClassV4, EvidenceGraphEdgeType, ExtractionAccuracy, VerificationStatus } from '@/lib/platform/evidenceGraph';
import {
  addDecisionGraphNode,
  getDecisionGraphView,
  linkDecisionGraphNodes,
  reviewDecisionRevisionProposal,
  supersedeAndPropagateDecisionImpact,
  type DecisionGraphNodeRole,
} from '@/lib/vc/decisionGraphV4';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const dealRoomId = req.nextUrl.searchParams.get('dealRoomId')?.trim() || req.nextUrl.searchParams.get('entityScopeId')?.trim();
  if (!dealRoomId) {
    return NextResponse.json({
      orgId: principal.orgId,
      dealRoomId: null,
      nodes: [],
      edges: [],
      revisions: [],
      proposals: [],
      historicalVersionChains: [],
      stats: {
        totalActiveNodes: 0,
        supersededNodes: 0,
        totalEdges: 0,
        pendingProposals: 0,
        byRole: {},
      },
      note: 'Select a deal room to inspect its decision graph.',
    });
  }
  const includeSuperseded = req.nextUrl.searchParams.get('includeSuperseded') === 'true';
  const view = await getDecisionGraphView(principal, dealRoomId, { includeSuperseded });
  return NextResponse.json(view);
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
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || 'add_node');

    if (action === 'link_nodes') {
      const edge = await linkDecisionGraphNodes(principal, {
        fromNodeId: String(body.fromNodeId || ''),
        toNodeId: String(body.toNodeId || ''),
        edgeType: String(body.edgeType || 'supports') as EvidenceGraphEdgeType,
        weight: typeof body.weight === 'number' ? body.weight : 1,
        rationale: typeof body.rationale === 'string' ? body.rationale : '',
      });
      return NextResponse.json({ edge }, { status: 201 });
    }

    if (action === 'supersede_and_propagate') {
      const res = await supersedeAndPropagateDecisionImpact(principal, {
        dealRoomId: String(body.dealRoomId || ''),
        supersedesNodeId: String(body.supersedesNodeId || ''),
        role: String(body.role || 'counterevidence') as DecisionGraphNodeRole,
        label: String(body.label || 'Updated Node'),
        updatedContent: String(body.updatedContent || ''),
        changeDescription: String(body.changeDescription || 'Updated evidence in decision graph'),
        epistemicClass: body.epistemicClass ? (String(body.epistemicClass) as EpistemicClassV4) : undefined,
        extractionAccuracy: body.extractionAccuracy ? (String(body.extractionAccuracy) as ExtractionAccuracy) : undefined,
        verificationStatus: body.verificationStatus ? (String(body.verificationStatus) as VerificationStatus) : undefined,
        documentLocation: typeof body.documentLocation === 'string' ? body.documentLocation : undefined,
        beforeSnapshot: (body.beforeSnapshot as Record<string, unknown>) || undefined,
        proposedAfter: (body.proposedAfter as Record<string, unknown>) || undefined,
        restrictedRoomId: typeof body.restrictedRoomId === 'string' ? body.restrictedRoomId : undefined,
      });
      return NextResponse.json(res, { status: 201 });
    }

    if (action === 'review_proposal') {
      const proposal = await reviewDecisionRevisionProposal(
        principal,
        String(body.proposalId || ''),
        body.decision === 'accepted' ? 'accepted' : 'rejected'
      );
      return NextResponse.json({ proposal });
    }

    const node = await addDecisionGraphNode(principal, {
      id: typeof body.id === 'string' ? body.id : undefined,
      dealRoomId: String(body.dealRoomId || ''),
      restrictedRoomId: typeof body.restrictedRoomId === 'string' ? body.restrictedRoomId : undefined,
      role: String(body.role || 'hypothesis') as DecisionGraphNodeRole,
      label: String(body.label || 'Untitled Decision Node'),
      content: String(body.content || ''),
      epistemicClass: body.epistemicClass ? (String(body.epistemicClass) as EpistemicClassV4) : undefined,
      extractionAccuracy: body.extractionAccuracy ? (String(body.extractionAccuracy) as ExtractionAccuracy) : undefined,
      verificationStatus: body.verificationStatus ? (String(body.verificationStatus) as VerificationStatus) : undefined,
      sourceId: typeof body.sourceId === 'string' ? body.sourceId : undefined,
      documentLocation: typeof body.documentLocation === 'string' ? body.documentLocation : undefined,
      sourceDate: typeof body.sourceDate === 'string' ? body.sourceDate : undefined,
      reliabilityScore: typeof body.reliabilityScore === 'number' ? body.reliabilityScore : undefined,
      supersedesNodeId: typeof body.supersedesNodeId === 'string' ? body.supersedesNodeId : undefined,
      falsificationCondition: typeof body.falsificationCondition === 'string' ? body.falsificationCondition : undefined,
      conviction: body.conviction as 'high' | 'medium' | 'low' | 'unrated' | undefined,
      decisionValue: body.decisionValue as 'INVEST' | 'CONDITIONAL' | 'PASS' | 'DEFER' | 'FOLLOW_ON' | 'DECLINE' | undefined,
      underwritingSnapshot: (body.underwritingSnapshot as Record<string, unknown>) || undefined,
      metadata: (body.metadata as Record<string, unknown>) || undefined,
    });

    return NextResponse.json({ node }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Decision graph operation failed.' },
      { status: 400 }
    );
  }
}
