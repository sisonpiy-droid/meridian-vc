import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { computeEvidenceHash } from '@/lib/platform/evidence';
import { canonicalizeEntityKey } from '@/lib/platform/memory';
import { appendAuditLog, loadPlatformState, mutatePlatformState } from '@/lib/platform/store';
import type { EntityNode, EvidenceRecord } from '@/lib/platform/types';
import {
  buildMeridianArtifactsFromHandoff,
  validateHandoffPacket,
  type PersistedFeedbackRecord,
  type PersistedHandoffRecord,
} from '@/lib/vc/handoff';
import { createDealRoom, listDealRooms } from '@/lib/vc/dealRoomStore';
import type { HypothesisRecord } from '@/lib/vc/hypotheses';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();
  const domain = state.domainData[principal.orgId] ?? {};
  const inbox = Array.isArray(domain.handoffInbox)
    ? (domain.handoffInbox as PersistedHandoffRecord[])
    : [];
  const feedback = Array.isArray(domain.handoffFeedback)
    ? (domain.handoffFeedback as PersistedFeedbackRecord[])
    : [];

  return NextResponse.json({
    orgId: principal.orgId,
    inbox,
    feedback,
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && principal.role === 'viewer') {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot import ThesisRadar handoff packets.' },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const validated = validateHandoffPacket(body);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }
  const packet = validated.packet;

  const result = await mutatePlatformState((state) => {
    if (!state.domainData[principal.orgId]) {
      state.domainData[principal.orgId] = {};
    }
    const domain = state.domainData[principal.orgId];
    const inbox = Array.isArray(domain.handoffInbox)
      ? (domain.handoffInbox as PersistedHandoffRecord[])
      : [];

    // Idempotent duplicate protection per org by packetId
    const existing = inbox.find((item) => item.packet.packetId === packet.packetId);
    if (existing) {
      const entity = state.entities.find(
        (e) => e.id === existing.entityId && e.orgId === principal.orgId
      );
      return {
        deduplicated: true,
        record: existing,
        entity: entity ?? null,
        evidenceCreated: [] as EvidenceRecord[],
        hypothesesCreated: [] as HypothesisRecord[],
      };
    }

    const now = new Date().toISOString();
    const canonicalKey = canonicalizeEntityKey(packet.websiteUrl || packet.companyName);

    // Upsert Deal Entity Twin directly from ThesisRadar packet (no duplicate research!)
    let entity = state.entities.find(
      (e) =>
        e.orgId === principal.orgId &&
        (e.canonicalKey === canonicalKey ||
          e.canonicalKey === canonicalizeEntityKey(packet.companyName))
    );

    const attrs: Record<string, unknown> = {
      sector: packet.sector,
      stage: packet.stage,
      geography: packet.geography,
      websiteUrl: packet.websiteUrl,
      githubRepo: packet.githubRepo,
      thesisMatchScore: packet.thesisMatchScore,
      researchConfidence: packet.researchConfidence,
      recommendedCheckM: packet.recommendedCheckM ?? null,
      sourceHandoffPacketId: packet.packetId,
      sourceOrgName: packet.sourceOrgName,
      status: 'Imported from ThesisRadar',
    };

    const snapSummary = `Imported from ${packet.sourceOrgName} (${packet.packetId}): match ${packet.thesisMatchScore}/100, confidence ${packet.researchConfidence}/100, ${packet.signals.length} pre-verified signals.`;

    if (entity) {
      entity.attributes = { ...entity.attributes, ...attrs };
      entity.snapshots.push({
        timestamp: now,
        sourceRef: `handoff:${packet.packetId}`,
        summary: snapSummary,
        attributes: attrs,
      });
      entity.updatedAt = now;
    } else {
      const created: EntityNode = {
        id: `ent_${crypto.randomBytes(5).toString('hex')}`,
        orgId: principal.orgId,
        canonicalKey,
        entityType: 'deal_company',
        name: packet.companyName,
        aliases: [packet.websiteUrl, packet.githubRepo].filter((x): x is string => Boolean(x)),
        attributes: attrs,
        snapshots: [
          {
            timestamp: now,
            sourceRef: `handoff:${packet.packetId}`,
            summary: snapSummary,
            attributes: attrs,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      state.entities.unshift(created);
      entity = created;
    }

    const artifacts = buildMeridianArtifactsFromHandoff(
      packet,
      principal.orgId,
      entity.id,
      principal.email
    );

    const evidenceCreated: EvidenceRecord[] = [];
    for (const ep of artifacts.evidencePayloads) {
      const contentHash = computeEvidenceHash({
        sourceUrl: ep.sourceUrl,
        documentRef: ep.documentRef,
        excerpt: ep.excerpt,
      });
      const rec: EvidenceRecord = {
        id: `EV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        orgId: principal.orgId,
        entityId: entity.id,
        claim: ep.claim,
        classification: ep.classification,
        sourceUrl: ep.sourceUrl,
        documentRef: ep.documentRef,
        excerpt: ep.excerpt,
        sourceType: ep.sourceType,
        sourceReliability: ep.sourceReliability,
        sectionRef: ep.sectionRef,
        extractionMethod: ep.extractionMethod,
        evidenceVersion: 1,
        publishedAt: packet.sentAt,
        retrievedAt: now,
        citedEvidenceIds: [],
        contradictsEvidenceIds: [],
        contentHash,
      };
      state.evidence.unshift(rec);
      evidenceCreated.push(rec);
    }

    // Link imported evidence IDs to newly created hypotheses
    const evIds = evidenceCreated.map((e) => e.id);
    const existingHyps = Array.isArray(domain.hypotheses)
      ? (domain.hypotheses as HypothesisRecord[])
      : [];
    const hypothesesCreated = artifacts.hypotheses.map((h) => ({
      ...h,
      supportingEvidenceIds: evIds.slice(0, 2),
    }));
    domain.hypotheses = [...hypothesesCreated, ...existingHyps];

    // Mirror handoff into episodic Org Memory
    state.memories.unshift({
      id: `mem_ho_${crypto.randomBytes(4).toString('hex')}`,
      orgId: principal.orgId,
      layer: 'episodic',
      entityId: entity.id,
      title: `ThesisRadar Handoff Imported: ${packet.companyName} (${packet.packetId})`,
      content: `${packet.pitchSummary || packet.founderSummary} | Match: ${packet.thesisMatchScore}/100 | Known Unknowns: ${packet.knownUnknowns.join('; ') || 'None'}.`,
      tags: ['thesisradar-handoff', packet.sector.toLowerCase(), canonicalKey],
      sourceRef: `handoff:${packet.packetId}`,
      immutableOriginal: true,
      createdBy: principal.userId,
      createdAt: now,
    });

    const record: PersistedHandoffRecord = {
      packet,
      importedAt: now,
      importedBy: principal.email,
      entityId: entity.id,
      evidenceIds: evIds,
      hypothesisIds: hypothesesCreated.map((h) => h.id),
      currentStatus: 'imported',
    };
    domain.handoffInbox = [record, ...inbox].slice(0, 100);

    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'handoff.imported_from_thesisradar',
      resourceType: 'handoff_packet',
      resourceId: packet.packetId,
      details: {
        companyName: packet.companyName,
        entityId: entity.id,
        evidenceCount: evIds.length,
        hypothesesCount: hypothesesCreated.length,
      },
    });

    return {
      deduplicated: false,
      record,
      entity,
      evidenceCreated,
      hypothesesCreated,
    };
  });

  // Also ensure a linked MeridianVC Deal Room exists for seamless V3 diligence workflow
  let dealRoomId: string | undefined;
  try {
    const existingRooms = await listDealRooms(principal);
    const matchedRoom = existingRooms.find(
      (r) =>
        r.sourceHandoffPacketId === packet.packetId ||
        r.companyName.toLowerCase() === packet.companyName.toLowerCase()
    );
    if (matchedRoom) {
      dealRoomId = matchedRoom.id;
    } else {
      const createdRoom = await createDealRoom(principal, {
        companyName: packet.companyName,
        sector: packet.sector,
        stage: packet.stage,
        geography: packet.geography,
        websiteUrl: packet.websiteUrl,
        sourceHandoffPacketId: packet.packetId,
      });
      dealRoomId = createdRoom.id;
    }
  } catch {
    // Non-fatal if principal lacks room creation rights
  }

  return NextResponse.json(
    {
      imported: true,
      dealRoomId,
      ...result,
    },
    { status: result.deduplicated ? 200 : 201 }
  );
}
