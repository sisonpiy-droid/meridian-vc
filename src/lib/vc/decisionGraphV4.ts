// MeridianVC — Project Ascension V4
// Investment Decision Graph Engine
//
// Connects all 11 institutional VC decision entities on top of shared evidenceGraph.ts
// + normalized `investment_hypotheses` and `investment_decisions` tables:
//   1. hypothesis
//   2. supporting_evidence
//   3. counterevidence
//   4. financial_assumption
//   5. risk
//   6. diligence_finding
//   7. unanswered_question
//   8. investment_condition
//   9. ic_decision
//  10. portfolio_milestone
//  11. actual_outcome
//
// Enforces incremental impact propagation while strictly preserving historical reasoning
// (superseding nodes NEVER delete or overwrite prior versions or decision-time snapshots).

import crypto from 'node:crypto';
import { getRelationalDb } from '@/lib/platform/db';
import {
  linkEvidenceGraphNodes,
  propagateEvidenceChange,
  queryEvidenceGraph,
  reviewRevisionProposal,
  upsertEvidenceGraphNode,
  type EpistemicClassV4,
  type EvidenceGraphEdge,
  type EvidenceGraphEdgeType,
  type EvidenceGraphNode,
  type EvidenceGraphNodeType,
  type ExtractionAccuracy,
  type RevisionProposal,
  type VerificationStatus,
} from '@/lib/platform/evidenceGraph';
import type { RequestPrincipal } from '@/lib/platform/types';

export type DecisionGraphNodeRole =
  | 'hypothesis'
  | 'supporting_evidence'
  | 'counterevidence'
  | 'financial_assumption'
  | 'risk'
  | 'diligence_finding'
  | 'unanswered_question'
  | 'investment_condition'
  | 'ic_decision'
  | 'portfolio_milestone'
  | 'actual_outcome';

export const DECISION_GRAPH_ROLES: DecisionGraphNodeRole[] = [
  'hypothesis',
  'supporting_evidence',
  'counterevidence',
  'financial_assumption',
  'risk',
  'diligence_finding',
  'unanswered_question',
  'investment_condition',
  'ic_decision',
  'portfolio_milestone',
  'actual_outcome',
];

function roleToGraphNodeType(role: DecisionGraphNodeRole): EvidenceGraphNodeType {
  switch (role) {
    case 'hypothesis':
      return 'hypothesis';
    case 'financial_assumption':
      return 'assumption';
    case 'risk':
      return 'risk';
    case 'investment_condition':
      return 'recommendation';
    case 'ic_decision':
      return 'decision';
    case 'portfolio_milestone':
    case 'actual_outcome':
      return 'outcome';
    case 'supporting_evidence':
    case 'counterevidence':
    case 'diligence_finding':
    case 'unanswered_question':
    default:
      return 'claim';
  }
}

function defaultEpistemicClassForRole(role: DecisionGraphNodeRole): EpistemicClassV4 {
  switch (role) {
    case 'unanswered_question':
      return 'unknown_information';
    case 'financial_assumption':
      return 'user_provided_assumption';
    case 'hypothesis':
    case 'risk':
    case 'diligence_finding':
    case 'investment_condition':
    case 'ic_decision':
      return 'analytical_inference';
    case 'supporting_evidence':
    case 'counterevidence':
      return 'company_reported_information';
    case 'portfolio_milestone':
    case 'actual_outcome':
      return 'founder_reported_information';
  }
}

export interface AddDecisionGraphNodeInput {
  id?: string;
  dealRoomId: string;
  restrictedRoomId?: string;
  role: DecisionGraphNodeRole;
  label: string;
  content: string;
  epistemicClass?: EpistemicClassV4;
  extractionAccuracy?: ExtractionAccuracy;
  verificationStatus?: VerificationStatus;
  sourceId?: string;
  documentLocation?: string;
  sourceDate?: string;
  reliabilityScore?: number;
  supersedesNodeId?: string;
  /** Optional structured fields for hypotheses & IC decisions */
  falsificationCondition?: string;
  conviction?: 'high' | 'medium' | 'low' | 'unrated';
  decisionValue?: 'INVEST' | 'CONDITIONAL' | 'PASS' | 'DEFER' | 'FOLLOW_ON' | 'DECLINE';
  underwritingSnapshot?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface DecisionGraphTypedNode extends EvidenceGraphNode {
  decisionRole: DecisionGraphNodeRole;
}

export interface DecisionGraphView {
  dealRoomId: string;
  orgId: string;
  nodes: DecisionGraphTypedNode[];
  edges: EvidenceGraphEdge[];
  proposals: RevisionProposal[];
  byRole: Record<DecisionGraphNodeRole, DecisionGraphTypedNode[]>;
  historicalVersionChains: Array<{
    latestNodeId: string;
    label: string;
    decisionRole: DecisionGraphNodeRole;
    versions: Array<{ id: string; version: number; content: string; createdAt: string; supersededBy?: string }>;
  }>;
  stats: {
    totalActiveNodes: number;
    totalHistoricalSupersededNodes: number;
    totalEdges: number;
    hypothesesCount: number;
    supportingEvidenceCount: number;
    counterevidenceCount: number;
    unansweredQuestionsCount: number;
    openConditionsCount: number;
    recordedDecisionsCount: number;
    actualOutcomesCount: number;
    pendingRevisionProposals: number;
  };
}

function inferRoleFromNode(node: EvidenceGraphNode): DecisionGraphNodeRole {
  const fromMeta = node.metadata?.decisionRole;
  if (typeof fromMeta === 'string' && DECISION_GRAPH_ROLES.includes(fromMeta as DecisionGraphNodeRole)) {
    return fromMeta as DecisionGraphNodeRole;
  }
  switch (node.nodeType) {
    case 'hypothesis':
      return 'hypothesis';
    case 'assumption':
    case 'financial_input':
      return 'financial_assumption';
    case 'risk':
      return 'risk';
    case 'recommendation':
      return 'investment_condition';
    case 'decision':
      return 'ic_decision';
    case 'outcome':
      return 'actual_outcome';
    default:
      return node.epistemicClass === 'unknown_information' ? 'unanswered_question' : 'supporting_evidence';
  }
}

export async function addDecisionGraphNode(
  principal: RequestPrincipal,
  input: AddDecisionGraphNodeInput
): Promise<DecisionGraphTypedNode> {
  const db = await getRelationalDb();
  const epistemicClass = input.epistemicClass ?? defaultEpistemicClassForRole(input.role);
  const node = await upsertEvidenceGraphNode(principal, {
    id: input.id,
    entityScopeId: input.dealRoomId,
    restrictedRoomId: input.restrictedRoomId,
    nodeType: roleToGraphNodeType(input.role),
    label: input.label,
    content: input.content,
    epistemicClass,
    extractionAccuracy: input.extractionAccuracy,
    verificationStatus: input.verificationStatus,
    sourceId: input.sourceId,
    documentLocation: input.documentLocation,
    sourceDate: input.sourceDate,
    reliabilityScore: input.reliabilityScore,
    supersedesNodeId: input.supersedesNodeId,
    metadata: {
      ...(input.metadata ?? {}),
      decisionRole: input.role,
      falsificationCondition: input.falsificationCondition,
      conviction: input.conviction,
      decisionValue: input.decisionValue,
    },
  });

  const now = new Date().toISOString();

  // Mirror hypotheses into normalized `investment_hypotheses`
  if (input.role === 'hypothesis') {
    await db.query(
      `INSERT INTO investment_hypotheses (
        id, org_id, entity_scope_id, restricted_room_id, statement, status, conviction,
        falsification_condition, supporting_node_ids_json, counter_node_ids_json,
        conditions_json, created_by, created_at, updated_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
      ON CONFLICT (id) DO UPDATE SET
        statement = excluded.statement,
        conviction = excluded.conviction,
        falsification_condition = excluded.falsification_condition,
        updated_at = excluded.updated_at`,
      [
        node.id,
        principal.orgId,
        input.dealRoomId,
        input.restrictedRoomId ?? null,
        input.content,
        'open',
        input.conviction ?? 'unrated',
        input.falsificationCondition ?? '',
        '[]',
        '[]',
        '[]',
        principal.email,
        now,
        now,
      ]
    );
  }

  // Mirror IC decisions into immutable `investment_decisions` preserving decision-time underwriting snapshot
  if (input.role === 'ic_decision') {
    await db.query(
      `INSERT INTO investment_decisions (
        id, org_id, deal_room_id, review_id, decision, rubric_version_used,
        underwriting_snapshot_json, rationale, recorded_by, recorded_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      ON CONFLICT (id) DO NOTHING`,
      [
        `idec_${crypto.randomBytes(5).toString('hex')}`,
        principal.orgId,
        input.dealRoomId,
        null,
        input.decisionValue ?? 'CONDITIONAL',
        null,
        JSON.stringify({
          graphNodeId: node.id,
          label: input.label,
          capturedAt: now,
          ...(input.underwritingSnapshot ?? {}),
        }),
        input.content,
        principal.email,
        now,
      ]
    );
  }

  return {
    ...node,
    decisionRole: input.role,
  };
}

export async function linkDecisionGraphNodes(
  principal: RequestPrincipal,
  input: {
    fromNodeId: string;
    toNodeId: string;
    edgeType: EvidenceGraphEdgeType;
    weight?: number;
    rationale?: string;
  }
): Promise<EvidenceGraphEdge> {
  const edge = await linkEvidenceGraphNodes(principal, input);
  const db = await getRelationalDb();

  // Keep investment_hypotheses supporting/counter arrays in sync when linking evidence to a hypothesis
  if (input.edgeType === 'supports' || input.edgeType === 'contradicts' || input.edgeType === 'challenges' || input.edgeType === 'triggers_condition') {
    const hypRes = await db.query<{
      id: string;
      supporting_node_ids_json: string;
      counter_node_ids_json: string;
      conditions_json: string;
    }>('SELECT id, supporting_node_ids_json, counter_node_ids_json, conditions_json FROM investment_hypotheses WHERE org_id = $1 AND id = $2', [
      principal.orgId,
      input.toNodeId,
    ]);
    const row = hypRes.rows[0];
    if (row) {
      const parseArr = (s: string) => {
        try {
          const v = JSON.parse(s);
          return Array.isArray(v) ? v.map(String) : [];
        } catch {
          return [];
        }
      };
      const sup = parseArr(row.supporting_node_ids_json);
      const ctr = parseArr(row.counter_node_ids_json);
      const cond = parseArr(row.conditions_json);

      if (input.edgeType === 'supports' && !sup.includes(input.fromNodeId)) sup.push(input.fromNodeId);
      if ((input.edgeType === 'contradicts' || input.edgeType === 'challenges') && !ctr.includes(input.fromNodeId)) {
        ctr.push(input.fromNodeId);
      }
      if (input.edgeType === 'triggers_condition' && !cond.includes(input.fromNodeId)) {
        cond.push(input.fromNodeId);
      }

      const nextStatus = ctr.length > 0 ? 'challenged' : sup.length > 0 ? 'supported' : 'open';
      await db.query(
        `UPDATE investment_hypotheses
         SET supporting_node_ids_json = $1, counter_node_ids_json = $2, conditions_json = $3,
             status = $4, updated_at = $5
         WHERE org_id = $6 AND id = $7`,
        [
          JSON.stringify(sup),
          JSON.stringify(ctr),
          JSON.stringify(cond),
          nextStatus,
          new Date().toISOString(),
          principal.orgId,
          row.id,
        ]
      );
    }
  }

  return edge;
}

/**
 * Incrementally supersedes an existing node (or injects counterevidence) WITHOUT deleting
 * historical reasoning, re-links downstream impact edges, and propagates changes through
 * connected hypotheses, financial assumptions, risks, conditions, and decisions.
 */
export async function supersedeAndPropagateDecisionImpact(
  principal: RequestPrincipal,
  input: {
    dealRoomId: string;
    supersedesNodeId: string;
    role: DecisionGraphNodeRole;
    label: string;
    updatedContent: string;
    changeDescription: string;
    epistemicClass?: EpistemicClassV4;
    extractionAccuracy?: ExtractionAccuracy;
    verificationStatus?: VerificationStatus;
    documentLocation?: string;
    materiality?: RevisionProposal['materiality'];
    beforeSnapshot?: Record<string, unknown>;
    proposedAfter?: Record<string, unknown>;
    restrictedRoomId?: string;
  }
): Promise<{
  newNode: DecisionGraphTypedNode;
  supersededNodeId: string;
  proposal: RevisionProposal;
  affectedNodes: DecisionGraphTypedNode[];
  impactedByRole: Record<string, string[]>;
  traversalDepth: number;
  historicalReasoningPreserved: true;
}> {
  // Capture existing edges touching the superseded node BEFORE creating v2
  const priorGraph = await queryEvidenceGraph(principal, {
    entityScopeId: input.dealRoomId,
    includeSuperseded: true,
  });
  const priorNode = priorGraph.nodes.find((n) => n.id === input.supersedesNodeId);
  if (!priorNode) {
    throw new Error(`Node "${input.supersedesNodeId}" not found in deal room "${input.dealRoomId}".`);
  }

  // Create new versioned node that supersedes priorNode while keeping priorNode immutable in history
  const newNode = await addDecisionGraphNode(principal, {
    dealRoomId: input.dealRoomId,
    restrictedRoomId: input.restrictedRoomId ?? priorNode.restrictedRoomId,
    role: input.role,
    label: input.label,
    content: input.updatedContent,
    epistemicClass: input.epistemicClass ?? priorNode.epistemicClass,
    extractionAccuracy: input.extractionAccuracy ?? priorNode.extractionAccuracy,
    verificationStatus: input.verificationStatus ?? priorNode.verificationStatus,
    documentLocation: input.documentLocation ?? priorNode.documentLocation,
    supersedesNodeId: input.supersedesNodeId,
    metadata: {
      ...priorNode.metadata,
      decisionRole: input.role,
      supersededFromContent: priorNode.content,
    },
  });

  // Carry forward downstream edges to the new node so incremental propagation traverses cleanly
  for (const e of priorGraph.edges) {
    if (e.edgeType === 'supersedes') continue;
    if (e.fromNodeId === input.supersedesNodeId) {
      await linkDecisionGraphNodes(principal, {
        fromNodeId: newNode.id,
        toNodeId: e.toNodeId,
        edgeType: e.edgeType,
        weight: e.weight,
        rationale: `Propagated from v${priorNode.version} (${priorNode.id}): ${e.rationale}`,
      });
    } else if (e.toNodeId === input.supersedesNodeId && (e.edgeType === 'depends_on' || e.edgeType === 'derives_from')) {
      await linkDecisionGraphNodes(principal, {
        fromNodeId: e.fromNodeId,
        toNodeId: newNode.id,
        edgeType: e.edgeType,
        weight: e.weight,
        rationale: `Dependency re-anchored to v${newNode.version} (${newNode.id})`,
      });
    }
  }

  const prop = await propagateEvidenceChange(principal, {
    entityScopeId: input.dealRoomId,
    triggerNodeId: newNode.id,
    changeDescription: input.changeDescription,
    beforeSnapshot: input.beforeSnapshot ?? {
      nodeId: priorNode.id,
      version: priorNode.version,
      content: priorNode.content,
    },
    proposedAfter: input.proposedAfter ?? {
      nodeId: newNode.id,
      version: newNode.version,
      content: newNode.content,
    },
    materiality: input.materiality,
  });

  const typedAffected: DecisionGraphTypedNode[] = prop.affectedNodes.map((n) => ({
    ...n,
    decisionRole: inferRoleFromNode(n),
  }));

  const impactedByRole: Record<string, string[]> = {};
  for (const n of typedAffected) {
    if (!impactedByRole[n.decisionRole]) impactedByRole[n.decisionRole] = [];
    impactedByRole[n.decisionRole].push(`${n.label} (${n.id})`);
  }

  return {
    newNode,
    supersededNodeId: input.supersedesNodeId,
    proposal: prop.proposal,
    affectedNodes: typedAffected,
    impactedByRole,
    traversalDepth: prop.traversalDepth,
    historicalReasoningPreserved: true,
  };
}

export async function getDecisionGraphView(
  principal: RequestPrincipal,
  dealRoomId: string,
  options?: { includeSuperseded?: boolean }
): Promise<DecisionGraphView> {
  const allGraph = await queryEvidenceGraph(principal, {
    entityScopeId: dealRoomId,
    includeSuperseded: true,
  });

  const allTyped: DecisionGraphTypedNode[] = allGraph.nodes.map((n) => ({
    ...n,
    decisionRole: inferRoleFromNode(n),
  }));

  const activeNodes = allTyped.filter((n) => !n.supersededBy);
  const supersededNodes = allTyped.filter((n) => Boolean(n.supersededBy));
  const displayedNodes = options?.includeSuperseded ? allTyped : activeNodes;

  const byRole = {} as Record<DecisionGraphNodeRole, DecisionGraphTypedNode[]>;
  for (const r of DECISION_GRAPH_ROLES) {
    byRole[r] = displayedNodes.filter((n) => n.decisionRole === r);
  }

  // Reconstruct version chains showing preserved historical reasoning
  const supersedesEdges = allGraph.edges.filter((e) => e.edgeType === 'supersedes');
  const nodeById = new Map(allTyped.map((n) => [n.id, n]));
  const olderByNewer = new Map<string, string>();
  for (const e of supersedesEdges) {
    olderByNewer.set(e.fromNodeId, e.toNodeId);
  }

  const historicalVersionChains: DecisionGraphView['historicalVersionChains'] = [];
  for (const node of activeNodes) {
    if (!olderByNewer.has(node.id)) continue;
    const versions: Array<{ id: string; version: number; content: string; createdAt: string; supersededBy?: string }> = [];
    let cur: DecisionGraphTypedNode | undefined = node;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      versions.push({
        id: cur.id,
        version: cur.version,
        content: cur.content,
        createdAt: cur.createdAt,
        supersededBy: cur.supersededBy,
      });
      const prevId = olderByNewer.get(cur.id);
      cur = prevId ? nodeById.get(prevId) : undefined;
    }
    versions.reverse();
    historicalVersionChains.push({
      latestNodeId: node.id,
      label: node.label,
      decisionRole: node.decisionRole,
      versions,
    });
  }

  return {
    dealRoomId,
    orgId: principal.orgId,
    nodes: displayedNodes,
    edges: allGraph.edges,
    proposals: allGraph.proposals,
    byRole,
    historicalVersionChains,
    stats: {
      totalActiveNodes: activeNodes.length,
      totalHistoricalSupersededNodes: supersededNodes.length,
      totalEdges: allGraph.edges.length,
      hypothesesCount: activeNodes.filter((n) => n.decisionRole === 'hypothesis').length,
      supportingEvidenceCount: activeNodes.filter((n) => n.decisionRole === 'supporting_evidence').length,
      counterevidenceCount: activeNodes.filter((n) => n.decisionRole === 'counterevidence').length,
      unansweredQuestionsCount: activeNodes.filter((n) => n.decisionRole === 'unanswered_question').length,
      openConditionsCount: activeNodes.filter((n) => n.decisionRole === 'investment_condition').length,
      recordedDecisionsCount: activeNodes.filter((n) => n.decisionRole === 'ic_decision').length,
      actualOutcomesCount: activeNodes.filter((n) => n.decisionRole === 'actual_outcome').length,
      pendingRevisionProposals: allGraph.proposals.filter((p) => p.status === 'pending_review').length,
    },
  };
}

export async function reviewDecisionRevisionProposal(
  principal: RequestPrincipal,
  proposalId: string,
  decision: 'accepted' | 'rejected'
): Promise<RevisionProposal> {
  return reviewRevisionProposal(principal, proposalId, decision);
}
