// MeridianVC — Project Ascension V4
// Institutional Memory 2.0 — Fund Knowledge Graph & Anti-Hindsight Historical Q&A
//
// Builds a permission-aware Fund Knowledge Graph spanning 6 entity types:
//   - sector
//   - company
//   - assumption
//   - decision
//   - person
//   - outcome
//
// Core Guarantees:
//   1. Strict tenant (orgId) and restricted-room ACL enforcement on every node, edge, and Q&A citation.
//   2. Anti-hindsight discipline: separates decision-time snapshots (what was known on decisionDate)
//      from post-decision outcomes and retrospective annotations.
//   3. Insufficient-data guard: refuses to over-generalize patterns when accessible sample size < threshold.

import crypto from 'node:crypto';
import { getRelationalDb } from '@/lib/platform/db';
import type { RequestPrincipal } from '@/lib/platform/types';
import {
  listInstitutionalMemory,
  type InstitutionalMemoryEntry,
} from './institutionalMemory';

export type FundKnowledgeNodeType =
  | 'sector'
  | 'company'
  | 'assumption'
  | 'decision'
  | 'person'
  | 'outcome';

export type FundKnowledgeEdgeType =
  | 'operates_in_sector'
  | 'underwrote_assumption'
  | 'recorded_decision'
  | 'involved_person'
  | 'resulted_in_outcome'
  | 'noted_blind_spot'
  | 'informed_sector_learning';

export interface FundKnowledgeNode {
  id: string;
  nodeType: FundKnowledgeNodeType;
  label: string;
  summary: string;
  sourceDocId?: string;
  decisionDate?: string;
  restrictedRoomId?: string;
  metadata: Record<string, unknown>;
}

export interface FundKnowledgeEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  edgeType: FundKnowledgeEdgeType;
  citation: string;
}

export interface FundKnowledgeGraphResult {
  orgId: string;
  builtAt: string;
  nodes: FundKnowledgeNode[];
  edges: FundKnowledgeEdge[];
  countsByType: Record<FundKnowledgeNodeType, number>;
  accessibleMemoryEntriesCount: number;
  accessibleDecisionRecordsCount: number;
  aclEnforced: true;
}

export interface CitedDecisionTimeRecord {
  documentId: string;
  companyName: string;
  sector: string;
  stage: string;
  decisionDate: string;
  /** Strictly what was known AT decision time (anti-hindsight snapshot) */
  decisionTimeSnapshot: {
    originalDecisionVerbatim: string;
    assumptionsAtEntry: string[];
    sourceFileName?: string;
  };
  /** Strictly separated post-decision reality */
  postDecisionReality: {
    outcomeTag: string;
    postDecisionAnnotations: Array<{ addedAt: string; addedBy: string; lessonLearned: string; outcomeUpdate?: string }>;
    diligenceBlindSpots: string[];
  };
  relevanceScore: number;
  matchedTerms: string[];
}

export interface InstitutionalMemoryQaResult {
  question: string;
  answeredAt: string;
  orgId: string;
  sufficiencyStatus: 'no_accessible_data' | 'insufficient_sample_for_pattern' | 'sufficient_for_synthesis';
  canGeneralizePattern: boolean;
  minimumSampleRequiredForPattern: number;
  matchedAccessibleRecordsCount: number;
  totalAccessibleRecordsCount: number;
  answerSummary: string;
  hindsightBiasGuardNote: string;
  generalizationGuardNote: string | null;
  citedRecords: CitedDecisionTimeRecord[];
  recurringPatterns: Array<{ pattern: string; supportingDocumentIds: string[]; count: number }>;
  blindSpotsIdentified: Array<{ blindSpot: string; companyName: string; documentId: string; decisionDate: string }>;
}

function stableNodeId(type: FundKnowledgeNodeType, key: string): string {
  const hash = crypto.createHash('sha256').update(`${type}:${key.trim().toLowerCase()}`).digest('hex').slice(0, 10);
  return `fkg_${type}_${hash}`;
}

function tokenize(text: string): string[] {
  const stop = new Set([
    'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'were', 'was',
    'are', 'not', 'but', 'into', 'over', 'after', 'before', 'about', 'their',
    'our', 'has', 'had', 'will', 'would', 'could', 'should', 'what', 'which',
    'when', 'where', 'why', 'how', 'does', 'did', 'been', 'always', 'never',
  ]);
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stop.has(w));
}

function isPatternSeekingQuestion(q: string): boolean {
  return /\b(pattern|always|generally|typical|tend\s+to|why\s+do|track\s+record|across|most|usually|rule|lessons|common|correlat|predict|win\s+rate|hit\s+rate)\b/i.test(
    q
  );
}

/**
 * Builds the permission-aware Fund Knowledge Graph spanning:
 * sectors <-> companies <-> assumptions <-> decisions <-> people <-> outcomes.
 */
export async function buildFundKnowledgeGraph(
  principal: RequestPrincipal,
  filter?: { sector?: string; companyName?: string }
): Promise<FundKnowledgeGraphResult> {
  // listInstitutionalMemory strictly enforces principal.orgId and restrictedRoomId ACL!
  let entries = await listInstitutionalMemory(principal);

  if (filter?.sector) {
    const sLow = filter.sector.toLowerCase();
    entries = entries.filter((e) => e.sector.toLowerCase().includes(sLow));
  }
  if (filter?.companyName) {
    const cLow = filter.companyName.toLowerCase();
    entries = entries.filter((e) => e.companyName.toLowerCase().includes(cLow));
  }

  const nodeMap = new Map<string, FundKnowledgeNode>();
  const edgeMap = new Map<string, FundKnowledgeEdge>();

  const addNode = (n: FundKnowledgeNode) => {
    if (!nodeMap.has(n.id)) nodeMap.set(n.id, n);
  };
  const addEdge = (fromNodeId: string, toNodeId: string, edgeType: FundKnowledgeEdgeType, citation: string) => {
    const key = `${fromNodeId}::${toNodeId}::${edgeType}`;
    if (!edgeMap.has(key)) {
      edgeMap.set(key, {
        id: `fkge_${crypto.createHash('sha256').update(key).digest('hex').slice(0, 10)}`,
        fromNodeId,
        toNodeId,
        edgeType,
        citation,
      });
    }
  };

  for (const e of entries) {
    const secId = stableNodeId('sector', e.sector);
    addNode({
      id: secId,
      nodeType: 'sector',
      label: e.sector,
      summary: `Sector cluster: ${e.sector}`,
      metadata: { sector: e.sector },
    });

    const coId = stableNodeId('company', e.companyName);
    addNode({
      id: coId,
      nodeType: 'company',
      label: e.companyName,
      summary: `${e.companyName} (${e.sector}, ${e.stage})`,
      sourceDocId: e.id,
      decisionDate: e.decisionDate,
      restrictedRoomId: e.restrictedRoomId,
      metadata: { stage: e.stage, sector: e.sector, outcomeTag: e.outcomeTag },
    });
    addEdge(coId, secId, 'operates_in_sector', `${e.id} (${e.decisionDate})`);

    // Decision node (immutable verbatim decision-time snapshot)
    const decId = stableNodeId('decision', `${e.id}:${e.decisionDate}`);
    addNode({
      id: decId,
      nodeType: 'decision',
      label: `${e.companyName} — ${e.outcomeTag.toUpperCase()} (${e.decisionDate})`,
      summary: e.originalDecisionVerbatim,
      sourceDocId: e.id,
      decisionDate: e.decisionDate,
      restrictedRoomId: e.restrictedRoomId,
      metadata: {
        artifactType: e.artifactType,
        immutableOriginal: true,
        decisionDate: e.decisionDate,
        sourceFileName: e.sourceFileName,
      },
    });
    addEdge(coId, decId, 'recorded_decision', `${e.id} (${e.decisionDate})`);

    // Person node (importer / decision recorder + annotation authors)
    const ownerId = stableNodeId('person', e.importedBy);
    addNode({
      id: ownerId,
      nodeType: 'person',
      label: e.importedBy,
      summary: `Investment team member (${e.importedBy})`,
      metadata: { email: e.importedBy },
    });
    addEdge(decId, ownerId, 'involved_person', `${e.id}`);

    // Assumptions at entry
    for (const assumption of e.keyAssumptionsAtEntry) {
      const aId = stableNodeId('assumption', `${e.id}:${assumption}`);
      addNode({
        id: aId,
        nodeType: 'assumption',
        label: assumption.slice(0, 90),
        summary: assumption,
        sourceDocId: e.id,
        decisionDate: e.decisionDate,
        restrictedRoomId: e.restrictedRoomId,
        metadata: { companyName: e.companyName, capturedAtDecisionTime: true },
      });
      addEdge(coId, aId, 'underwrote_assumption', `${e.id} (${e.decisionDate})`);
    }

    // Outcome node (explicitly separated from decision-time snapshot!)
    const outId = stableNodeId('outcome', `${e.id}:${e.outcomeTag}`);
    addNode({
      id: outId,
      nodeType: 'outcome',
      label: `${e.companyName}: ${e.outcomeTag.toUpperCase()}`,
      summary:
        e.annotations.length > 0
          ? `Outcome: ${e.outcomeTag}. Post-decision annotations: ${e.annotations.map((a) => a.lessonLearned).join(' | ')}`
          : `Outcome status: ${e.outcomeTag} (recorded ${e.decisionDate}).`,
      sourceDocId: e.id,
      decisionDate: e.decisionDate,
      restrictedRoomId: e.restrictedRoomId,
      metadata: {
        outcomeTag: e.outcomeTag,
        annotationsCount: e.annotations.length,
        diligenceBlindSpots: e.diligenceBlindSpots,
      },
    });
    addEdge(decId, outId, 'resulted_in_outcome', `${e.id}`);

    for (const ann of e.annotations) {
      const annPersonId = stableNodeId('person', ann.addedBy);
      addNode({
        id: annPersonId,
        nodeType: 'person',
        label: ann.addedBy,
        summary: `Post-decision reviewer (${ann.addedBy})`,
        metadata: { email: ann.addedBy },
      });
      addEdge(outId, annPersonId, 'involved_person', `${e.id}#${ann.id}`);
    }
  }

  // Also enrich with normalized `investment_decisions` & `portfolio_interventions` for this org
  const db = await getRelationalDb();
  const decRes = await db.query<{
    id: string;
    deal_room_id: string;
    decision: string;
    rationale: string;
    recorded_by: string;
    recorded_at: string;
    underwriting_snapshot_json: string;
  }>('SELECT * FROM investment_decisions WHERE org_id = $1 ORDER BY recorded_at DESC LIMIT 100', [
    principal.orgId,
  ]);

  let accessibleDecisionRecordsCount = 0;
  for (const row of decRes.rows) {
    let snap: Record<string, unknown> = {};
    try {
      snap = JSON.parse(row.underwriting_snapshot_json || '{}');
    } catch {
      snap = {};
    }
    const restrictedRoom = typeof snap.restrictedRoomId === 'string' ? snap.restrictedRoomId : undefined;
    if (
      restrictedRoom &&
      principal.role !== 'admin' &&
      principal.role !== 'partner' &&
      !principal.restrictedRoomIds.includes(restrictedRoom)
    ) {
      continue;
    }
    accessibleDecisionRecordsCount += 1;
    const decId = stableNodeId('decision', `db:${row.id}`);
    addNode({
      id: decId,
      nodeType: 'decision',
      label: `IC Decision ${row.decision} (${row.recorded_at.slice(0, 10)})`,
      summary: row.rationale,
      sourceDocId: row.id,
      decisionDate: row.recorded_at.slice(0, 10),
      restrictedRoomId: restrictedRoom,
      metadata: { dealRoomId: row.deal_room_id, decision: row.decision, underwritingSnapshot: snap },
    });
    const pId = stableNodeId('person', row.recorded_by);
    addNode({
      id: pId,
      nodeType: 'person',
      label: row.recorded_by,
      summary: `IC decision recorder (${row.recorded_by})`,
      metadata: { email: row.recorded_by },
    });
    addEdge(decId, pId, 'involved_person', row.id);
  }

  const nodes = Array.from(nodeMap.values());
  const edges = Array.from(edgeMap.values());
  const countsByType: Record<FundKnowledgeNodeType, number> = {
    sector: nodes.filter((n) => n.nodeType === 'sector').length,
    company: nodes.filter((n) => n.nodeType === 'company').length,
    assumption: nodes.filter((n) => n.nodeType === 'assumption').length,
    decision: nodes.filter((n) => n.nodeType === 'decision').length,
    person: nodes.filter((n) => n.nodeType === 'person').length,
    outcome: nodes.filter((n) => n.nodeType === 'outcome').length,
  };

  return {
    orgId: principal.orgId,
    builtAt: new Date().toISOString(),
    nodes,
    edges,
    countsByType,
    accessibleMemoryEntriesCount: entries.length,
    accessibleDecisionRecordsCount,
    aclEnforced: true,
  };
}

/**
 * Permission-aware historical Q&A engine citing exact internal document IDs and preserving
 * decision-time snapshots without hindsight bias. Enforces an insufficient-data guard that
 * explicitly refuses to over-generalize when accessible precedent count is below threshold.
 */
export async function answerInstitutionalMemoryQuestion(
  principal: RequestPrincipal,
  params: {
    question: string;
    sector?: string;
    companyName?: string;
    minSampleSizeForPattern?: number;
  }
): Promise<InstitutionalMemoryQaResult> {
  const question = params.question.trim();
  const minSample = Math.max(2, Math.min(10, params.minSampleSizeForPattern ?? 3));
  const now = new Date().toISOString();

  // Strictly permission-filtered retrieval
  const accessible = await listInstitutionalMemory(principal);
  const queryTokens = tokenize(`${question} ${params.sector || ''} ${params.companyName || ''}`);
  const sectorLow = (params.sector || '').trim().toLowerCase();
  const coLow = (params.companyName || '').trim().toLowerCase();

  const scored: Array<{ entry: InstitutionalMemoryEntry; score: number; matchedTerms: string[] }> = [];

  for (const entry of accessible) {
    const corpus = [
      entry.companyName,
      entry.sector,
      entry.stage,
      entry.title,
      entry.originalDecisionVerbatim,
      entry.fullText,
      entry.keyAssumptionsAtEntry.join(' '),
      entry.diligenceBlindSpots.join(' '),
      entry.underestimatedRisks.join(' '),
      entry.sectorLearnings.join(' '),
      entry.annotations.map((a) => `${a.lessonLearned} ${a.outcomeUpdate || ''}`).join(' '),
      entry.tags.join(' '),
    ]
      .join(' ')
      .toLowerCase();

    const matchedTerms = Array.from(new Set(queryTokens.filter((t) => corpus.includes(t))));
    let score = matchedTerms.length * 14;
    if (sectorLow && entry.sector.toLowerCase().includes(sectorLow)) score += 28;
    if (coLow && entry.companyName.toLowerCase().includes(coLow)) score += 38;

    const matchesFilter =
      (!sectorLow || entry.sector.toLowerCase().includes(sectorLow)) &&
      (!coLow || entry.companyName.toLowerCase().includes(coLow));

    if (matchesFilter && (matchedTerms.length > 0 || sectorLow || coLow)) {
      scored.push({ entry, score: Math.min(100, Math.max(10, score)), matchedTerms });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, 12);

  const citedRecords: CitedDecisionTimeRecord[] = top.map((item) => ({
    documentId: item.entry.id,
    companyName: item.entry.companyName,
    sector: item.entry.sector,
    stage: item.entry.stage,
    decisionDate: item.entry.decisionDate,
    decisionTimeSnapshot: {
      originalDecisionVerbatim: item.entry.originalDecisionVerbatim,
      assumptionsAtEntry: item.entry.keyAssumptionsAtEntry,
      sourceFileName: item.entry.sourceFileName,
    },
    postDecisionReality: {
      outcomeTag: item.entry.outcomeTag,
      postDecisionAnnotations: item.entry.annotations.map((a) => ({
        addedAt: a.addedAt,
        addedBy: a.addedBy,
        lessonLearned: a.lessonLearned,
        outcomeUpdate: a.outcomeUpdate,
      })),
      diligenceBlindSpots: item.entry.diligenceBlindSpots,
    },
    relevanceScore: item.score,
    matchedTerms: item.matchedTerms,
  }));

  const blindSpotsIdentified = citedRecords.flatMap((rec) =>
    rec.postDecisionReality.diligenceBlindSpots.map((b) => ({
      blindSpot: b,
      companyName: rec.companyName,
      documentId: rec.documentId,
      decisionDate: rec.decisionDate,
    }))
  );

  const hindsightBiasGuardNote =
    'ANTI-HINDSIGHT DISCIPLINE: Decision-time snapshots preserve verbatim rationale and assumptions recorded on the original decisionDate, strictly separated from post-decision outcomes and later annotations.';

  if (citedRecords.length === 0) {
    return {
      question,
      answeredAt: now,
      orgId: principal.orgId,
      sufficiencyStatus: 'no_accessible_data',
      canGeneralizePattern: false,
      minimumSampleRequiredForPattern: minSample,
      matchedAccessibleRecordsCount: 0,
      totalAccessibleRecordsCount: accessible.length,
      answerSummary:
        'Insufficient accessible institutional memory: 0 historical records match this query within your permission scope. Refusing to fabricate or infer fund history.',
      hindsightBiasGuardNote,
      generalizationGuardNote:
        'INSUFFICIENT_DATA_GUARD: Zero accessible matching records; no fund-level generalization permitted.',
      citedRecords: [],
      recurringPatterns: [],
      blindSpotsIdentified: [],
    };
  }

  const canGeneralizePattern = citedRecords.length >= minSample;
  const patternRequested = isPatternSeekingQuestion(question);

  if (!canGeneralizePattern) {
    const caseCitations = citedRecords
      .map(
        (c) =>
          `${c.companyName} [${c.documentId}, decided ${c.decisionDate}]: "${c.decisionTimeSnapshot.originalDecisionVerbatim}" (Post-decision outcome: ${c.postDecisionReality.outcomeTag})`
      )
      .join(' | ');
    const guardNote = `INSUFFICIENT_DATA_GUARD: Only ${citedRecords.length} accessible precedent(s) found (minimum ${minSample} required for pattern generalization). Citing individual decision-time record(s) ONLY and explicitly refusing to over-generalize into a fund-wide rule.`;

    return {
      question,
      answeredAt: now,
      orgId: principal.orgId,
      sufficiencyStatus: 'insufficient_sample_for_pattern',
      canGeneralizePattern: false,
      minimumSampleRequiredForPattern: minSample,
      matchedAccessibleRecordsCount: citedRecords.length,
      totalAccessibleRecordsCount: accessible.length,
      answerSummary: `${patternRequested ? 'Cannot generalize a fund-wide pattern from this small sample. ' : ''}Accessible individual case record(s): ${caseCitations}.`,
      hindsightBiasGuardNote,
      generalizationGuardNote: guardNote,
      citedRecords,
      recurringPatterns: [],
      blindSpotsIdentified,
    };
  }

  // Synthesize recurring patterns ONLY when N >= minSample, citing every supporting document ID
  const patternBuckets = new Map<string, Set<string>>();
  for (const rec of citedRecords) {
    const themeCorpus = [
      rec.decisionTimeSnapshot.originalDecisionVerbatim,
      ...rec.decisionTimeSnapshot.assumptionsAtEntry,
      ...rec.postDecisionReality.diligenceBlindSpots,
    ]
      .join(' ')
      .toLowerCase();

    const themes: Array<{ label: string; regex: RegExp }> = [
      { label: 'Gross-to-net revenue / discounting & ad-spend leakage', regex: /discount|gross|ad\s+spend|promo|cm3|take\s+rate|subsid/ },
      { label: 'Gross margin compression / hidden COGS / services mix', regex: /margin|cogs|services|inference|fulfillment|freight/ },
      { label: 'Retention / repeat-cohort durability gap', regex: /retention|repeat|churn|nrr|grr|cohort/ },
      { label: 'Working capital / receivables / inventory drag', regex: /working\s+capital|receivable|inventory|dso|dio|cash/ },
      { label: 'Governance / founder alignment or cap-table risk', regex: /governance|founder|cap\s*table|conflict|control/ },
    ];
    for (const t of themes) {
      if (t.regex.test(themeCorpus)) {
        const set = patternBuckets.get(t.label) ?? new Set<string>();
        set.add(rec.documentId);
        patternBuckets.set(t.label, set);
      }
    }
  }

  const recurringPatterns = Array.from(patternBuckets.entries())
    .filter(([, ids]) => ids.size >= 2)
    .map(([pattern, ids]) => ({
      pattern,
      supportingDocumentIds: Array.from(ids),
      count: ids.size,
    }))
    .sort((a, b) => b.count - a.count);

  const citationList = citedRecords.map((c) => `${c.companyName} [${c.documentId}, ${c.decisionDate}]`).join(', ');
  const summaryParts = [
    `Synthesized across ${citedRecords.length} accessible historical record(s) (${citationList}).`,
    recurringPatterns.length > 0
      ? `Recurring themes observed in >=2 cited deals: ${recurringPatterns.map((p) => `${p.pattern} (${p.count} deals: ${p.supportingDocumentIds.join(', ')})`).join('; ')}.`
      : 'Individual deals carry distinct decision-time theses without a single dominant failure mode.',
  ];

  return {
    question,
    answeredAt: now,
    orgId: principal.orgId,
    sufficiencyStatus: 'sufficient_for_synthesis',
    canGeneralizePattern: true,
    minimumSampleRequiredForPattern: minSample,
    matchedAccessibleRecordsCount: citedRecords.length,
    totalAccessibleRecordsCount: accessible.length,
    answerSummary: summaryParts.join(' '),
    hindsightBiasGuardNote,
    generalizationGuardNote: null,
    citedRecords,
    recurringPatterns,
    blindSpotsIdentified,
  };
}
