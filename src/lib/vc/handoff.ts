// MeridianVC — Project Ascension
// Cross-Product Handoff Contract with ThesisRadar (ascension-handoff-1.0)
// Converts incoming ThesisRadar packets directly into MeridianVC deal twins,
// evidence records, and falsifiable hypotheses without duplicate research.

import crypto from 'node:crypto';
import {
  classifyExtractedDocumentEvidence,
  type EpistemicClassV4,
  type ExtractionAccuracy,
  type VerificationStatus,
} from '@/lib/platform/evidenceGraph';
import type { EvidenceRecord } from '@/lib/platform/types';
import type { HypothesisRecord } from './hypotheses';

export interface ThesisRadarSignal {
  id: string;
  channel: string;
  label: string;
  evidence: string;
}

export interface ThesisRadarMeridianHandoffPacket {
  schemaVersion: 'ascension-handoff-1.0';
  packetId: string;
  sentAt: string;
  sourceOrgName: string;
  companyName: string;
  websiteUrl?: string;
  githubRepo?: string;
  sector: string;
  stage: string;
  geography: string;
  founderSummary: string;
  pitchSummary: string;
  thesisMatchScore: number;
  researchConfidence: number;
  signals: ThesisRadarSignal[];
  knownUnknowns: string[];
  researchPriorities: string[];
  recommendedCheckM?: number;
}

export type MeridianFeedbackStatus =
  | 'progressed'
  | 'rejected'
  | 'thesis_mismatch'
  | 'missing_evidence'
  | 'mandate_update';

export interface MeridianFeedbackToRadar {
  packetId: string;
  companyName: string;
  status: MeridianFeedbackStatus;
  reason: string;
  missingEvidence?: string[];
  updatedAt: string;
}

export interface PersistedHandoffRecord {
  packet: ThesisRadarMeridianHandoffPacket;
  importedAt: string;
  importedBy: string;
  entityId: string;
  evidenceIds: string[];
  hypothesisIds: string[];
  currentStatus: 'imported' | MeridianFeedbackStatus;
  latestFeedback?: MeridianFeedbackToRadar;
}

export interface PersistedFeedbackRecord extends MeridianFeedbackToRadar {
  id: string;
  orgId: string;
  recordedBy: string;
  webhookDispatched: boolean;
  webhookTarget?: string;
  webhookStatus?: string;
}

export function validateHandoffPacket(raw: unknown): {
  ok: true;
  packet: ThesisRadarMeridianHandoffPacket;
} | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Handoff payload must be a JSON object.' };
  }
  const p = raw as Partial<ThesisRadarMeridianHandoffPacket>;
  if (p.schemaVersion !== 'ascension-handoff-1.0') {
    return {
      ok: false,
      error: `Unsupported schemaVersion "${String(p.schemaVersion)}". Expected "ascension-handoff-1.0".`,
    };
  }
  if (!p.packetId || typeof p.packetId !== 'string' || !p.packetId.trim()) {
    return { ok: false, error: 'packetId is required.' };
  }
  if (!p.companyName || typeof p.companyName !== 'string' || !p.companyName.trim()) {
    return { ok: false, error: 'companyName is required.' };
  }
  if (!p.sector || typeof p.sector !== 'string') {
    return { ok: false, error: 'sector is required.' };
  }
  if (!Array.isArray(p.signals)) {
    return { ok: false, error: 'signals array is required.' };
  }

  const normalized: ThesisRadarMeridianHandoffPacket = {
    schemaVersion: 'ascension-handoff-1.0',
    packetId: p.packetId.trim(),
    sentAt: typeof p.sentAt === 'string' && p.sentAt ? p.sentAt : new Date().toISOString(),
    sourceOrgName: typeof p.sourceOrgName === 'string' && p.sourceOrgName.trim() ? p.sourceOrgName.trim() : 'ThesisRadar Sourcing',
    companyName: p.companyName.trim(),
    websiteUrl: typeof p.websiteUrl === 'string' && p.websiteUrl.trim() ? p.websiteUrl.trim() : undefined,
    githubRepo: typeof p.githubRepo === 'string' && p.githubRepo.trim() ? p.githubRepo.trim() : undefined,
    sector: p.sector.trim(),
    stage: typeof p.stage === 'string' && p.stage.trim() ? p.stage.trim() : 'Seed',
    geography: typeof p.geography === 'string' && p.geography.trim() ? p.geography.trim() : 'Global',
    founderSummary: typeof p.founderSummary === 'string' ? p.founderSummary.trim() : '',
    pitchSummary: typeof p.pitchSummary === 'string' ? p.pitchSummary.trim() : '',
    thesisMatchScore: typeof p.thesisMatchScore === 'number' && Number.isFinite(p.thesisMatchScore)
      ? Math.max(0, Math.min(100, Math.round(p.thesisMatchScore)))
      : 0,
    researchConfidence: typeof p.researchConfidence === 'number' && Number.isFinite(p.researchConfidence)
      ? Math.max(0, Math.min(100, Math.round(p.researchConfidence)))
      : 0,
    signals: p.signals
      .filter((s) => s && typeof s.label === 'string' && typeof s.evidence === 'string')
      .map((s, idx) => ({
        id: s.id || `sig_${idx + 1}`,
        channel: s.channel || 'sourcing',
        label: s.label.trim(),
        evidence: s.evidence.trim(),
      })),
    knownUnknowns: Array.isArray(p.knownUnknowns)
      ? p.knownUnknowns.filter((u): u is string => typeof u === 'string' && Boolean(u.trim()))
      : [],
    researchPriorities: Array.isArray(p.researchPriorities)
      ? p.researchPriorities.filter((u): u is string => typeof u === 'string' && Boolean(u.trim()))
      : [],
    recommendedCheckM:
      typeof p.recommendedCheckM === 'number' && Number.isFinite(p.recommendedCheckM)
        ? p.recommendedCheckM
        : undefined,
  };

  return { ok: true, packet: normalized };
}

export function validateFeedbackInput(raw: unknown): {
  ok: true;
  feedback: MeridianFeedbackToRadar;
  webhookUrl?: string;
  dryRun?: boolean;
} | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Feedback payload must be a JSON object.' };
  }
  const f = raw as Partial<MeridianFeedbackToRadar> & { webhookUrl?: string; dryRun?: boolean };
  const allowedStatuses: MeridianFeedbackStatus[] = [
    'progressed',
    'rejected',
    'thesis_mismatch',
    'missing_evidence',
    'mandate_update',
  ];
  if (!f.packetId || typeof f.packetId !== 'string' || !f.packetId.trim()) {
    return { ok: false, error: 'packetId is required.' };
  }
  if (!f.companyName || typeof f.companyName !== 'string' || !f.companyName.trim()) {
    return { ok: false, error: 'companyName is required.' };
  }
  if (!f.status || !allowedStatuses.includes(f.status)) {
    return { ok: false, error: `status must be one of: ${allowedStatuses.join(', ')}.` };
  }
  if (!f.reason || typeof f.reason !== 'string' || !f.reason.trim()) {
    return { ok: false, error: 'reason is required.' };
  }

  return {
    ok: true,
    feedback: {
      packetId: f.packetId.trim(),
      companyName: f.companyName.trim(),
      status: f.status,
      reason: f.reason.trim(),
      missingEvidence: Array.isArray(f.missingEvidence)
        ? f.missingEvidence.filter((m): m is string => typeof m === 'string' && Boolean(m.trim()))
        : undefined,
      updatedAt: typeof f.updatedAt === 'string' && f.updatedAt ? f.updatedAt : new Date().toISOString(),
    },
    webhookUrl: typeof f.webhookUrl === 'string' && f.webhookUrl.trim() ? f.webhookUrl.trim() : undefined,
    dryRun: typeof f.dryRun === 'boolean' ? f.dryRun : true,
  };
}

/**
 * Converts a validated ThesisRadar packet into ready-to-persist Evidence drafts & Initial Hypotheses.
 */
export function buildMeridianArtifactsFromHandoff(
  packet: ThesisRadarMeridianHandoffPacket,
  orgId: string,
  entityId: string,
  actorEmail: string
): {
  evidencePayloads: Array<{
    claim: string;
    classification: EvidenceRecord['classification'];
    epistemicClass: EpistemicClassV4;
    extractionAccuracy: ExtractionAccuracy;
    verificationStatus: VerificationStatus;
    sourceUrl?: string;
    documentRef: string;
    excerpt: string;
    sourceType: EvidenceRecord['sourceType'];
    sourceReliability: number;
    sectionRef: string;
    extractionMethod: string;
  }>;
  hypotheses: HypothesisRecord[];
} {
  const now = new Date().toISOString();

  const evidencePayloads = packet.signals.map((sig) => {
    const channelLower = sig.channel.toLowerCase();
    const sourceType: EvidenceRecord['sourceType'] = channelLower.includes('github')
      ? 'github_api'
      : channelLower.includes('hn') || channelLower.includes('hacker')
        ? 'hn_api'
        : channelLower.includes('web') || channelLower.includes('site')
          ? 'live_web'
          : 'crm_record';
    // Audit Finding #6: Handoff signals are NEVER automatically marked 'verified_fact' / independently verified.
    const epistemic = classifyExtractedDocumentEvidence({
      documentOrigin: channelLower.includes('github') || channelLower.includes('customer')
        ? 'third_party_customer_evidence'
        : 'market_research_report',
      extractionConfidence: (packet.researchConfidence || 78) / 100,
    });
    return {
      claim: `[ThesisRadar Signal · ${sig.channel}] ${packet.companyName}: ${sig.label}`,
      classification: 'reported_claim' as EvidenceRecord['classification'],
      epistemicClass: epistemic.epistemicClass,
      extractionAccuracy: epistemic.extractionAccuracy,
      verificationStatus: epistemic.verificationStatus,
      sourceUrl:
        channelLower.includes('github') && packet.githubRepo
          ? `https://github.com/${packet.githubRepo.replace(/^https?:\/\/github\.com\//, '')}`
          : packet.websiteUrl,
      documentRef: `ThesisRadarPacket:${packet.packetId}`,
      excerpt: sig.evidence,
      sourceType,
      sourceReliability: Math.max(55, Math.min(95, packet.researchConfidence || 78)),
      sectionRef: `Signal:${sig.id} (${sig.channel})`,
      extractionMethod: 'thesisradar-ascension-handoff-1.0',
    };
  });

  // Convert knownUnknowns & researchPriorities into falsifiable hypotheses directly (zero duplicate research!)
  const seedItems = [
    ...packet.knownUnknowns.map((u) => ({ kind: 'unknown' as const, text: u })),
    ...packet.researchPriorities.map((r) => ({ kind: 'priority' as const, text: r })),
  ].slice(0, 5);

  const hypotheses: HypothesisRecord[] = seedItems.map((item, idx) => ({
    id: `hyp_tr_${crypto.randomBytes(4).toString('hex')}`,
    orgId,
    entityId,
    companyName: packet.companyName,
    title:
      item.kind === 'unknown'
        ? `Resolve Known Unknown #${idx + 1}: ${item.text.slice(0, 68)}`
        : `Verify Research Priority #${idx + 1}: ${item.text.slice(0, 64)}`,
    statement: `Transferred from ${packet.sourceOrgName} (${packet.packetId}): ${item.text}`,
    category: /margin|arr|burn|pricing|cac|ltv|unit/i.test(item.text)
      ? 'unit_economics'
      : /tam|market|buyer|competi/i.test(item.text)
        ? 'market'
        : /moat|ip|model|infra|switch/i.test(item.text)
          ? 'moat'
          : 'gtm',
    status: 'untested',
    confidencePct: Math.max(25, Math.min(75, Math.round((packet.researchConfidence || 60) * 0.7))),
    falsificationCriteria: `Disproved if primary diligence or audited financials fail to confirm: ${item.text}`,
    supportingEvidenceIds: [],
    contradictingEvidenceIds: [],
    owner: actorEmail,
    createdAt: now,
    updatedAt: now,
    history: [
      {
        timestamp: now,
        previousStatus: 'untested',
        newStatus: 'untested',
        rationale: `Auto-generated from ThesisRadar handoff packet ${packet.packetId} (match ${packet.thesisMatchScore}/100).`,
        actor: actorEmail,
      },
    ],
  }));

  return { evidencePayloads, hypotheses };
}

export const SAMPLE_THESISRADAR_PACKET: ThesisRadarMeridianHandoffPacket = {
  schemaVersion: 'ascension-handoff-1.0',
  packetId: 'pkt_tr_tensorgrid_2026_01',
  sentAt: '2026-11-28T10:30:00.000Z',
  sourceOrgName: 'ThesisRadar Sourcing Desk',
  companyName: 'TensorGrid Inference Systems',
  websiteUrl: 'https://tensorgrid.dev',
  githubRepo: 'tensorgrid/runtime-kernel',
  sector: 'AI Infra / Applied AI',
  stage: 'Series A',
  geography: 'US & Europe Enterprise',
  founderSummary: 'Ex-NVIDIA TensorRT kernel lead + Ex-Databricks Enterprise VP Sales.',
  pitchSummary:
    'Deterministic GPU inference compiler cutting enterprise LLM serving latency by 58% and inference COGS by 44% on-prem and VPC.',
  thesisMatchScore: 91,
  researchConfidence: 84,
  signals: [
    {
      id: 'sig_gh_01',
      channel: 'github',
      label: '4,820 GitHub stars (+64% 90d) with 19 external enterprise contributors',
      evidence: 'Repository tensorgrid/runtime-kernel grew from 2,940 to 4,820 stars over 90 days with active PRs from 3 Fortune 500 ML teams.',
    },
    {
      id: 'sig_pilot_02',
      channel: 'customer_signal',
      label: '9 paid production VPC deployments across fintech & healthcare AI teams',
      evidence: 'Public engineering blog posts and customer case study confirm $2.1M contracted annual production deployments.',
    },
  ],
  knownUnknowns: [
    'Inference-adjusted gross margin after forward-deployed solutions engineering costs is not yet verified via audited P&L CSV.',
    'Contracted 12-month renewal rate on first enterprise VPC cohort requires customer reference validation.',
  ],
  researchPriorities: [
    'Audit whether NVIDIA native TensorRT-LLM updates narrow compiler speed moat over next 12 months.',
  ],
  recommendedCheckM: 3.5,
};
