// MeridianVC — Project Ascension V3
// Institutional Investment Memory & Permission-Aware Precedent Retrieval Engine
// Imports historical memos, rejected deals, IC decisions, diligence reports, and founder notes
// into tenant & restricted-room-scoped storage while preserving historical decisions verbatim.

import crypto from 'node:crypto';
import {
  appendAuditLog,
  canPrincipalAccessRecord,
  getDomainRecord,
  listDomainRecords,
  mutatePlatformState,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';

export type HistoricalArtifactType =
  | 'historical_memo'
  | 'rejected_deal'
  | 'ic_decision'
  | 'diligence_report'
  | 'founder_note';

export interface InstitutionalMemoryAnnotation {
  id: string;
  addedBy: string;
  addedAt: string;
  outcomeUpdate?: string;
  lessonLearned: string;
}

export interface InstitutionalMemoryEntry {
  id: string;
  orgId: string;
  restrictedRoomId?: string;
  artifactType: HistoricalArtifactType;
  companyName: string;
  sector: string;
  stage: string;
  decisionDate: string;
  /** Preserved verbatim — NEVER overwritten or paraphrased after import! */
  originalDecisionVerbatim: string;
  outcomeTag: 'invested' | 'passed' | 'deferred' | 'exited' | 'written_off' | 'unknown';
  title: string;
  fullText: string;
  keyAssumptionsAtEntry: string[];
  diligenceBlindSpots: string[];
  underestimatedRisks: string[];
  sectorLearnings: string[];
  tags: string[];
  sourceFileName?: string;
  importedBy: string;
  importedAt: string;
  immutableOriginal: true;
  annotations: InstitutionalMemoryAnnotation[];
}

export interface PrecedentMatchItem {
  entry: InstitutionalMemoryEntry;
  relevanceScore: number;
  matchedTerms: string[];
  matchReason: string;
}

export interface PrecedentRetrievalResult {
  query: string;
  sectorFilter?: string;
  totalAccessibleEntries: number;
  similarPastDeals: PrecedentMatchItem[];
  historicalAssumptions: Array<{ companyName: string; assumption: string; sourceId: string }>;
  commonDiligenceBlindSpots: Array<{ companyName: string; blindSpot: string; sourceId: string }>;
  underestimatedRisks: Array<{ companyName: string; risk: string; sourceId: string }>;
  sectorLearnings: Array<{ sector: string; learning: string; sourceId: string }>;
}

const DOMAIN_RECORD_TYPE = 'institutional_memory_entry';

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'were', 'was',
  'are', 'not', 'but', 'into', 'over', 'after', 'before', 'about', 'their',
  'our', 'has', 'had', 'will', 'would', 'could', 'should', 'they', 'them',
]);

function extractStructuredSignalsFromText(text: string): {
  assumptions: string[];
  blindSpots: string[];
  risks: string[];
  learnings: string[];
} {
  const lines = text
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 18);

  const assumptions: string[] = [];
  const blindSpots: string[] = [];
  const risks: string[] = [];
  const learnings: string[] = [];

  for (const line of lines) {
    if (/\b(assum(?:ed|ption)|underwrote|expected|projected|bet\s+that|thesis\s+was)\b/i.test(line)) {
      assumptions.push(line.slice(0, 240));
    }
    if (/\b(blind\s*spot|missed|overlooked|did\s+not\s+check|failed\s+to\s+verify|unverified|omitted)\b/i.test(line)) {
      blindSpots.push(line.slice(0, 240));
    }
    if (/\b(risk|underestimated|erosion|compressed|churn|burn|fraud|concentration|dependency|delay|regulatory)\b/i.test(line)) {
      risks.push(line.slice(0, 240));
    }
    if (/\b(lesson|learning|takeaway|going\s+forward|rule|never|always\s+verify|playbook)\b/i.test(line)) {
      learnings.push(line.slice(0, 240));
    }
  }

  return {
    assumptions: Array.from(new Set(assumptions)).slice(0, 5),
    blindSpots: Array.from(new Set(blindSpots)).slice(0, 5),
    risks: Array.from(new Set(risks)).slice(0, 5),
    learnings: Array.from(new Set(learnings)).slice(0, 5),
  };
}

export async function importInstitutionalMemoryEntry(
  principal: RequestPrincipal,
  input: {
    artifactType: HistoricalArtifactType;
    companyName: string;
    sector: string;
    stage?: string;
    decisionDate?: string;
    originalDecisionVerbatim: string;
    outcomeTag?: InstitutionalMemoryEntry['outcomeTag'];
    title: string;
    fullText: string;
    keyAssumptionsAtEntry?: string[];
    diligenceBlindSpots?: string[];
    underestimatedRisks?: string[];
    sectorLearnings?: string[];
    tags?: string[];
    sourceFileName?: string;
    restrictedRoomId?: string;
  }
): Promise<InstitutionalMemoryEntry> {
  if (!input.companyName.trim() || !input.originalDecisionVerbatim.trim()) {
    throw new Error('companyName and originalDecisionVerbatim are required.');
  }

  if (
    input.restrictedRoomId &&
    !canPrincipalAccessRecord(principal, {
      orgId: principal.orgId,
      restrictedRoomId: input.restrictedRoomId,
    })
  ) {
    throw new Error(`FORBIDDEN: Access denied to restricted room "${input.restrictedRoomId}".`);
  }

  const autoExtracted = extractStructuredSignalsFromText(
    `${input.originalDecisionVerbatim}\n${input.fullText}`
  );
  const now = new Date().toISOString();
  const id = `imem_${crypto.randomBytes(5).toString('hex')}`;

  const entry: InstitutionalMemoryEntry = {
    id,
    orgId: principal.orgId,
    restrictedRoomId: input.restrictedRoomId,
    artifactType: input.artifactType,
    companyName: input.companyName.trim(),
    sector: input.sector.trim() || 'General',
    stage: input.stage?.trim() || 'Seed',
    decisionDate: input.decisionDate?.trim() || now.slice(0, 10),
    originalDecisionVerbatim: input.originalDecisionVerbatim, // Stored verbatim!
    outcomeTag: input.outcomeTag || (input.artifactType === 'rejected_deal' ? 'passed' : 'unknown'),
    title: input.title.trim() || `${input.companyName} — ${input.artifactType}`,
    fullText: input.fullText,
    keyAssumptionsAtEntry:
      input.keyAssumptionsAtEntry && input.keyAssumptionsAtEntry.length > 0
        ? input.keyAssumptionsAtEntry
        : autoExtracted.assumptions,
    diligenceBlindSpots:
      input.diligenceBlindSpots && input.diligenceBlindSpots.length > 0
        ? input.diligenceBlindSpots
        : autoExtracted.blindSpots,
    underestimatedRisks:
      input.underestimatedRisks && input.underestimatedRisks.length > 0
        ? input.underestimatedRisks
        : autoExtracted.risks,
    sectorLearnings:
      input.sectorLearnings && input.sectorLearnings.length > 0
        ? input.sectorLearnings
        : autoExtracted.learnings,
    tags: Array.from(
      new Set([
        input.artifactType,
        input.sector.toLowerCase(),
        ...(input.tags ?? []).map((t) => t.toLowerCase().trim()).filter(Boolean),
      ])
    ),
    sourceFileName: input.sourceFileName,
    importedBy: principal.email,
    importedAt: now,
    immutableOriginal: true,
    annotations: [],
  };

  await upsertDomainRecord(principal, DOMAIN_RECORD_TYPE, id, entry, entry.restrictedRoomId);

  // Mirror into normalized memory_items + audit_logs with identical restrictedRoomId
  await mutatePlatformState((state) => {
    state.memories.unshift({
      id: `mem_${id}`,
      orgId: principal.orgId,
      layer: entry.artifactType === 'diligence_report' ? 'procedural' : 'episodic',
      restrictedRoomId: entry.restrictedRoomId,
      title: `[Historical ${entry.artifactType}] ${entry.companyName} (${entry.decisionDate})`,
      content: `${entry.originalDecisionVerbatim}\n${entry.fullText.slice(0, 700)}`,
      tags: entry.tags,
      sourceRef: `institutional_memory:${id}`,
      immutableOriginal: true,
      createdBy: principal.userId,
      createdAt: now,
    });
    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'institutional_memory.imported',
      resourceType: 'institutional_memory',
      resourceId: id,
      details: {
        companyName: entry.companyName,
        artifactType: entry.artifactType,
        sector: entry.sector,
        restrictedRoomId: entry.restrictedRoomId ?? null,
      },
    });
  });

  return entry;
}

export async function appendMemoryAnnotation(
  principal: RequestPrincipal,
  entryId: string,
  input: { lessonLearned: string; outcomeUpdate?: string }
): Promise<InstitutionalMemoryEntry> {
  const existing = await getDomainRecord<InstitutionalMemoryEntry>(
    principal,
    DOMAIN_RECORD_TYPE,
    entryId
  );
  if (!existing) {
    throw new Error('Institutional memory record not found or access denied.');
  }
  const now = new Date().toISOString();
  const updated: InstitutionalMemoryEntry = {
    ...existing.payload,
    // NEVER mutate originalDecisionVerbatim!
    annotations: [
      {
        id: `ann_${crypto.randomBytes(4).toString('hex')}`,
        addedBy: principal.email,
        addedAt: now,
        outcomeUpdate: input.outcomeUpdate?.trim() || undefined,
        lessonLearned: input.lessonLearned.trim(),
      },
      ...existing.payload.annotations,
    ],
  };

  await upsertDomainRecord(principal, DOMAIN_RECORD_TYPE, entryId, updated, updated.restrictedRoomId);
  return updated;
}

export async function listInstitutionalMemory(
  principal: RequestPrincipal
): Promise<InstitutionalMemoryEntry[]> {
  const rows = await listDomainRecords<InstitutionalMemoryEntry>(principal, DOMAIN_RECORD_TYPE);
  return rows.map((r) => r.payload);
}

export async function retrieveInstitutionalPrecedents(
  principal: RequestPrincipal,
  params: {
    query: string;
    sector?: string;
    limit?: number;
  }
): Promise<PrecedentRetrievalResult> {
  const entries = await listInstitutionalMemory(principal);
  const queryTokens = tokenize(`${params.query} ${params.sector || ''}`);
  const sectorLower = (params.sector || '').trim().toLowerCase();

  const scored: PrecedentMatchItem[] = [];

  for (const entry of entries) {
    const corpus = [
      entry.companyName,
      entry.sector,
      entry.title,
      entry.originalDecisionVerbatim,
      entry.fullText,
      entry.keyAssumptionsAtEntry.join(' '),
      entry.diligenceBlindSpots.join(' '),
      entry.underestimatedRisks.join(' '),
      entry.sectorLearnings.join(' '),
      entry.tags.join(' '),
    ]
      .join(' ')
      .toLowerCase();

    const matchedTerms = Array.from(new Set(queryTokens.filter((t) => corpus.includes(t))));
    let score = 0;

    if (queryTokens.length === 0) {
      score = 10;
    } else {
      score += matchedTerms.length * 14;
    }

    if (sectorLower && entry.sector.toLowerCase().includes(sectorLower)) {
      score += 25;
    }
    if (params.query.trim() && entry.companyName.toLowerCase().includes(params.query.trim().toLowerCase())) {
      score += 35;
    }
    if (entry.diligenceBlindSpots.length > 0 || entry.underestimatedRisks.length > 0) {
      score += 5;
    }

    if (queryTokens.length === 0 || matchedTerms.length > 0 || (sectorLower && entry.sector.toLowerCase().includes(sectorLower))) {
      const reasons: string[] = [];
      if (sectorLower && entry.sector.toLowerCase().includes(sectorLower)) {
        reasons.push(`Same sector (${entry.sector})`);
      }
      if (matchedTerms.length > 0) {
        reasons.push(`Matched keywords: ${matchedTerms.slice(0, 6).join(', ')}`);
      }
      scored.push({
        entry,
        relevanceScore: Math.min(100, score),
        matchedTerms,
        matchReason: reasons.join(' · ') || 'Recent institutional record',
      });
    }
  }

  scored.sort((a, b) => b.relevanceScore - a.relevanceScore);
  const top = scored.slice(0, params.limit ?? 8);

  const historicalAssumptions: PrecedentRetrievalResult['historicalAssumptions'] = [];
  const commonDiligenceBlindSpots: PrecedentRetrievalResult['commonDiligenceBlindSpots'] = [];
  const underestimatedRisks: PrecedentRetrievalResult['underestimatedRisks'] = [];
  const sectorLearnings: PrecedentRetrievalResult['sectorLearnings'] = [];

  for (const m of top) {
    for (const a of m.entry.keyAssumptionsAtEntry) {
      historicalAssumptions.push({ companyName: m.entry.companyName, assumption: a, sourceId: m.entry.id });
    }
    for (const b of m.entry.diligenceBlindSpots) {
      commonDiligenceBlindSpots.push({ companyName: m.entry.companyName, blindSpot: b, sourceId: m.entry.id });
    }
    for (const r of m.entry.underestimatedRisks) {
      underestimatedRisks.push({ companyName: m.entry.companyName, risk: r, sourceId: m.entry.id });
    }
    for (const l of m.entry.sectorLearnings) {
      sectorLearnings.push({ sector: m.entry.sector, learning: l, sourceId: m.entry.id });
    }
    for (const ann of m.entry.annotations) {
      sectorLearnings.push({
        sector: m.entry.sector,
        learning: `[Post-Decision Annotation · ${ann.addedAt.slice(0, 10)}] ${ann.lessonLearned}`,
        sourceId: m.entry.id,
      });
    }
  }

  return {
    query: params.query,
    sectorFilter: params.sector,
    totalAccessibleEntries: entries.length,
    similarPastDeals: top,
    historicalAssumptions: historicalAssumptions.slice(0, 12),
    commonDiligenceBlindSpots: commonDiligenceBlindSpots.slice(0, 12),
    underestimatedRisks: underestimatedRisks.slice(0, 12),
    sectorLearnings: sectorLearnings.slice(0, 12),
  };
}
