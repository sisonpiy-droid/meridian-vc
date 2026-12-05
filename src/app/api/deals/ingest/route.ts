import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { computeEvidenceHash } from '@/lib/platform/evidence';
import { canonicalizeEntityKey } from '@/lib/platform/memory';
import {
  appendAuditLog,
  canPrincipalAccessRecord,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import type { EntityNode, EvidenceRecord } from '@/lib/platform/types';
import { evaluateSectorFramework, type SectorMetricSnapshot } from '@/lib/vc/frameworks';
import {
  reconcileDealDocuments,
  type DealIntakeReconciliationResult,
  type IntakeDocument,
} from '@/lib/vc/intakeReconciler';

export const runtime = 'nodejs';

interface PersistedDealIntakeRecord {
  id: string;
  orgId: string;
  entityId: string;
  restrictedRoomId?: string;
  companyName: string;
  sector: string;
  reconciliation: DealIntakeReconciliationResult;
  persistedEvidenceIds: string[];
  createdBy: string;
  createdAt: string;
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();
  const domain = state.domainData[principal.orgId] ?? {};
  const intakes = Array.isArray(domain.dealIntakes)
    ? (domain.dealIntakes as PersistedDealIntakeRecord[])
    : [];
  const accessible = intakes.filter((item) => canPrincipalAccessRecord(principal, item));
  return NextResponse.json({ intakes: accessible });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && principal.role === 'viewer') {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot ingest deal documents.' },
      { status: 403 }
    );
  }

  let body: {
    companyName?: string;
    sector?: string;
    stage?: string;
    geography?: string;
    websiteUrl?: string;
    restrictedRoomId?: string;
    documents?: IntakeDocument[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const companyName = (body.companyName || '').trim();
  const sector = (body.sector || 'B2B SaaS').trim();
  const documents = Array.isArray(body.documents) ? body.documents : [];

  if (!companyName) {
    return NextResponse.json({ error: 'companyName is required.' }, { status: 400 });
  }
  if (documents.length === 0) {
    return NextResponse.json(
      { error: 'At least one deal document is required for intake reconciliation.' },
      { status: 400 }
    );
  }

  if (
    body.restrictedRoomId &&
    !canPrincipalAccessRecord(principal, {
      orgId: principal.orgId,
      restrictedRoomId: body.restrictedRoomId,
    })
  ) {
    return NextResponse.json(
      { error: `FORBIDDEN: You do not have access to restricted room "${body.restrictedRoomId}".` },
      { status: 403 }
    );
  }

  const reconciliation = reconcileDealDocuments({
    companyName,
    sector,
    documents,
  });

  // Evaluate sector-specific diligence framework from normalized metrics (never fabricates unknown metrics)
  const nm = reconciliation.normalizedMetrics;
  const metricSnapshot: SectorMetricSnapshot = {
    grossMarginPct: nm.grossMarginPct.value,
    contributionMarginPct: nm.contributionMarginPct.value,
    nrrPct: nm.nrrPct.value,
    grrPct: nm.grrPct.value,
    ltvCacRatio:
      nm.ltvUsd.value !== null && nm.cacUsd.value !== null && nm.cacUsd.value > 0
        ? Math.round((nm.ltvUsd.value / nm.cacUsd.value) * 100) / 100
        : null,
    runwayMonths:
      nm.cashOnHandM.value !== null &&
      nm.monthlyBurnK.value !== null &&
      nm.monthlyBurnK.value > 0
        ? Math.round(((nm.cashOnHandM.value * 1000) / nm.monthlyBurnK.value) * 10) / 10
        : null,
  };
  const combinedText = documents.map((d) => d.content).join('\n');
  const sectorAudit = evaluateSectorFramework(sector, metricSnapshot, combinedText);

  const persisted = await mutatePlatformState((state) => {
    const now = new Date().toISOString();
    const canonicalKey = canonicalizeEntityKey(body.websiteUrl || companyName);

    // Upsert Entity Digital Twin without erasing prior snapshots
    let entity = state.entities.find(
      (e) =>
        e.orgId === principal.orgId &&
        (e.canonicalKey === canonicalKey ||
          e.canonicalKey === canonicalizeEntityKey(companyName) ||
          e.aliases.some((a) => canonicalizeEntityKey(a) === canonicalKey))
    );

    const snapshotAttrs: Record<string, unknown> = {
      sector: sectorAudit.frameworkName,
      stage: body.stage || 'Series A',
      geography: body.geography || 'Global',
      arrM: nm.arrM.value,
      grossMarginPct: nm.grossMarginPct.value,
      nrrPct: nm.nrrPct.value,
      monthlyBurnK: nm.monthlyBurnK.value,
      cashOnHandM: nm.cashOnHandM.value,
      activeConflictCount: reconciliation.conflicts.length,
      auditReadiness: reconciliation.confidenceSummary.auditReadiness,
    };

    const snapshotSummary =
      reconciliation.conflicts.length > 0
        ? `Multi-doc intake (${documents.length} docs): detected ${reconciliation.conflicts.length} discrepancy(ies) across ${reconciliation.conflicts.map((c) => c.metricLabel).join(', ')}.`
        : `Multi-doc intake (${documents.length} docs): reconciled ${reconciliation.confidenceSummary.disclosedCoreMetrics}/${reconciliation.confidenceSummary.totalCoreMetrics} core metrics with zero conflicts.`;

    if (entity) {
      entity.attributes = { ...entity.attributes, ...snapshotAttrs };
      entity.snapshots.push({
        timestamp: now,
        sourceRef: `intake:${reconciliation.reconciliationId}`,
        summary: snapshotSummary,
        attributes: snapshotAttrs,
      });
      entity.updatedAt = now;
    } else {
      const createdEntity: EntityNode = {
        id: `ent_${crypto.randomBytes(5).toString('hex')}`,
        orgId: principal.orgId,
        canonicalKey,
        entityType: body.restrictedRoomId ? 'restricted_deal' : 'deal_company',
        name: companyName,
        aliases: body.websiteUrl ? [body.websiteUrl] : [],
        restrictedRoomId: body.restrictedRoomId,
        attributes: snapshotAttrs,
        snapshots: [
          {
            timestamp: now,
            sourceRef: `intake:${reconciliation.reconciliationId}`,
            summary: snapshotSummary,
            attributes: snapshotAttrs,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      state.entities.unshift(createdEntity);
      entity = createdEntity;
    }

    // Assign real Evidence IDs first so reciprocal contradictsEvidenceIds link cleanly
    const draftToEvId = new Map<string, string>();
    for (const draft of reconciliation.evidenceDrafts) {
      draftToEvId.set(draft.draftId, `EV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`);
    }

    const persistedEvidenceIds: string[] = [];
    for (const draft of reconciliation.evidenceDrafts) {
      const evId = draftToEvId.get(draft.draftId)!;
      const contentHash = computeEvidenceHash({
        documentRef: draft.documentRef,
        excerpt: draft.excerpt,
      });
      const prior = state.evidence.filter(
        (e) => e.orgId === principal.orgId && e.contentHash === contentHash
      );
      const evidenceVersion =
        prior.length > 0 ? Math.max(...prior.map((p) => p.evidenceVersion)) + 1 : 1;

      const contradictsEvidenceIds = draft.contradictsDraftIds
        .map((id) => draftToEvId.get(id))
        .filter((x): x is string => Boolean(x));

      const evRecord: EvidenceRecord = {
        id: evId,
        orgId: principal.orgId,
        entityId: entity.id,
        restrictedRoomId: body.restrictedRoomId,
        claim: draft.claim,
        classification: draft.classification,
        documentRef: draft.documentRef,
        excerpt: draft.excerpt,
        sourceType: draft.sourceType,
        sourceReliability: draft.sourceReliability,
        sectionRef: draft.sectionRef,
        extractionMethod: draft.extractionMethod,
        evidenceVersion,
        retrievedAt: now,
        citedEvidenceIds: [],
        contradictsEvidenceIds,
        contentHash,
      };
      state.evidence.unshift(evRecord);
      persistedEvidenceIds.push(evId);
    }

    // Mirror conflicts into Org Memory & Notifications
    if (reconciliation.conflicts.length > 0) {
      state.memories.unshift({
        id: `mem_conf_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        layer: 'episodic',
        entityId: entity.id,
        restrictedRoomId: body.restrictedRoomId,
        title: `${companyName} — ${reconciliation.conflicts.length} Cross-Document Conflict(s) Detected`,
        content: reconciliation.conflicts.map((c) => c.explanation).join(' | '),
        tags: ['conflict-detection', 'multi-doc-intake', canonicalKey],
        sourceRef: `intake:${reconciliation.reconciliationId}`,
        immutableOriginal: true,
        createdBy: principal.userId,
        createdAt: now,
      });

      state.notifications.unshift({
        id: `ntf_conf_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        severity: reconciliation.confidenceSummary.criticalConflictCount > 0 ? 'critical' : 'warning',
        title: `Deal Intake Conflict: ${companyName}`,
        body: reconciliation.conflicts[0].explanation,
        entityId: entity.id,
        createdAt: now,
      });
    }

    // Persist reconciliation record into org domainData
    if (!state.domainData[principal.orgId]) {
      state.domainData[principal.orgId] = {};
    }
    const domain = state.domainData[principal.orgId];
    const existingIntakes = Array.isArray(domain.dealIntakes)
      ? (domain.dealIntakes as PersistedDealIntakeRecord[])
      : [];

    const intakeRecord: PersistedDealIntakeRecord = {
      id: reconciliation.reconciliationId,
      orgId: principal.orgId,
      entityId: entity.id,
      restrictedRoomId: body.restrictedRoomId,
      companyName,
      sector: sectorAudit.frameworkName,
      reconciliation,
      persistedEvidenceIds,
      createdBy: principal.email,
      createdAt: now,
    };
    domain.dealIntakes = [intakeRecord, ...existingIntakes].slice(0, 50);

    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'deal.ingested_reconciled',
      resourceType: 'deal_intake',
      resourceId: intakeRecord.id,
      details: {
        companyName,
        documentsCount: documents.length,
        conflictsCount: reconciliation.conflicts.length,
        evidenceCreated: persistedEvidenceIds.length,
      },
    });

    return { entity, persistedEvidenceIds, intakeRecord };
  });

  return NextResponse.json(
    {
      reconciliation,
      sectorAudit,
      entity: persisted.entity,
      persistedEvidenceIds: persisted.persistedEvidenceIds,
      conflicts: reconciliation.conflicts,
    },
    { status: 201 }
  );
}
