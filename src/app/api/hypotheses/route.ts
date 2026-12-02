import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { APP_PLATFORM_CONFIG } from '@/lib/platform/appConfig';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  appendAuditLog,
  canPrincipalAccessRecord,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import type { PlatformState, RequestPrincipal } from '@/lib/platform/types';
import {
  buildSeededStudioRecords,
  classifyDriftVsOperatingVariance,
  classifyRetrospectiveQuadrant,
  makeDomainId,
  type DecisionRetrospective,
  type HypothesisCategory,
  type HypothesisRecord,
  type HypothesisStatus,
  type InterventionStatus,
  type PortfolioIntervention,
  type RetrospectiveOutcomeStatus,
} from '@/lib/vc/hypotheses';

export const runtime = 'nodejs';

function getOrgCollections(
  state: PlatformState,
  principal: RequestPrincipal
): {
  hypotheses: HypothesisRecord[];
  interventions: PortfolioIntervention[];
  retrospectives: DecisionRetrospective[];
} {
  const domain = state.domainData[principal.orgId] ?? {};
  const hypotheses = Array.isArray(domain.hypotheses)
    ? (domain.hypotheses as HypothesisRecord[])
    : [];
  const interventions = Array.isArray(domain.interventions)
    ? (domain.interventions as PortfolioIntervention[])
    : [];
  const retrospectives = Array.isArray(domain.retrospectives)
    ? (domain.retrospectives as DecisionRetrospective[])
    : [];

  // Seed rich institutional defaults ONLY for the default demo org on first load
  if (
    principal.orgId === APP_PLATFORM_CONFIG.defaultOrgId &&
    hypotheses.length === 0 &&
    interventions.length === 0 &&
    retrospectives.length === 0
  ) {
    const seeded = buildSeededStudioRecords(principal.orgId, APP_PLATFORM_CONFIG.defaultAdminEmail);
    if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
    state.domainData[principal.orgId].hypotheses = seeded.hypotheses;
    state.domainData[principal.orgId].interventions = seeded.interventions;
    state.domainData[principal.orgId].retrospectives = seeded.retrospectives;
    return seeded;
  }

  return { hypotheses, interventions, retrospectives };
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const companyFilter = req.nextUrl.searchParams.get('companyName')?.trim().toLowerCase() || '';
  const entityFilter = req.nextUrl.searchParams.get('entityId')?.trim() || '';

  const state = await loadPlatformState();
  const raw = getOrgCollections(state, principal);

  const filterFn = <T extends { orgId: string; restrictedRoomId?: string; companyName: string; entityId?: string }>(
    list: T[]
  ) =>
    list.filter((item) => {
      if (!canPrincipalAccessRecord(principal, item)) return false;
      if (entityFilter && item.entityId !== entityFilter) return false;
      if (companyFilter && !item.companyName.toLowerCase().includes(companyFilter)) return false;
      return true;
    });

  return NextResponse.json({
    orgId: principal.orgId,
    hypotheses: filterFn(raw.hypotheses),
    interventions: filterFn(raw.interventions),
    retrospectives: filterFn(raw.retrospectives),
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.role === 'viewer') {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot create hypotheses, interventions, or retrospectives.' },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const kind = String(body.kind || 'hypothesis');

  if (kind === 'hypothesis') {
    const companyName = String(body.companyName || '').trim();
    const title = String(body.title || '').trim();
    const statement = String(body.statement || '').trim();
    if (!companyName || !title || !statement) {
      return NextResponse.json(
        { error: 'companyName, title, and statement are required for a hypothesis.' },
        { status: 400 }
      );
    }

    const restrictedRoomId =
      typeof body.restrictedRoomId === 'string' && body.restrictedRoomId.trim()
        ? body.restrictedRoomId.trim()
        : undefined;
    if (
      restrictedRoomId &&
      !canPrincipalAccessRecord(principal, { orgId: principal.orgId, restrictedRoomId })
    ) {
      return NextResponse.json(
        { error: `FORBIDDEN: Access denied to restricted room "${restrictedRoomId}".` },
        { status: 403 }
      );
    }

    const record = await mutatePlatformState((state) => {
      const cols = getOrgCollections(state, principal);
      const now = new Date().toISOString();

      let status = (body.status as HypothesisStatus) || 'untested';
      let varianceClassification: HypothesisRecord['varianceClassification'];
      let autoNote = 'Initial hypothesis registered.';

      if (
        typeof body.linkedMetricKey === 'string' &&
        typeof body.underwrittenTarget === 'number' &&
        typeof body.observedActual === 'number'
      ) {
        const allowedKeys = ['grossMarginPct', 'nrrPct', 'burnMultiple', 'momGrowthPct', 'takeRatePct'] as const;
        if ((allowedKeys as readonly string[]).includes(body.linkedMetricKey)) {
          const evalRes = classifyDriftVsOperatingVariance({
            metricKey: body.linkedMetricKey as (typeof allowedKeys)[number],
            underwrittenTarget: body.underwrittenTarget,
            observedActual: body.observedActual,
            qualitativeContext: typeof body.qualitativeContext === 'string' ? body.qualitativeContext : statement,
          });
          varianceClassification = evalRes.classification;
          if (!body.status) {
            status = evalRes.recommendedHypothesisStatus;
          }
          autoNote = evalRes.explanation;
        }
      }

      const hyp: HypothesisRecord = {
        id: makeDomainId('hyp'),
        orgId: principal.orgId,
        entityId: typeof body.entityId === 'string' ? body.entityId : undefined,
        restrictedRoomId,
        companyName,
        title,
        statement,
        category: ((body.category as HypothesisCategory) || 'unit_economics'),
        status,
        confidencePct:
          typeof body.confidencePct === 'number'
            ? Math.max(0, Math.min(100, Math.round(body.confidencePct)))
            : 50,
        falsificationCriteria:
          String(body.falsificationCriteria || '').trim() ||
          'Explicit falsification criteria must be confirmed prior to IC vote.',
        supportingEvidenceIds: Array.isArray(body.supportingEvidenceIds)
          ? (body.supportingEvidenceIds as string[])
          : [],
        contradictingEvidenceIds: Array.isArray(body.contradictingEvidenceIds)
          ? (body.contradictingEvidenceIds as string[])
          : [],
        linkedMetricKey: typeof body.linkedMetricKey === 'string' ? body.linkedMetricKey : undefined,
        underwrittenTarget: typeof body.underwrittenTarget === 'number' ? body.underwrittenTarget : null,
        observedActual: typeof body.observedActual === 'number' ? body.observedActual : null,
        varianceClassification,
        owner: String(body.owner || principal.email),
        createdAt: now,
        updatedAt: now,
        history: [
          {
            timestamp: now,
            previousStatus: 'untested',
            newStatus: status,
            rationale: autoNote,
            actor: principal.email,
          },
        ],
      };

      if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
      state.domainData[principal.orgId].hypotheses = [hyp, ...cols.hypotheses];

      // Mirror to Org Memory
      state.memories.unshift({
        id: `mem_hyp_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        layer: status === 'falsified' ? 'episodic' : 'semantic',
        entityId: hyp.entityId,
        restrictedRoomId: hyp.restrictedRoomId,
        title: `Hypothesis [${status.toUpperCase()}]: ${companyName} — ${title}`,
        content: `${statement} | Falsification criteria: ${hyp.falsificationCriteria}`,
        tags: ['hypothesis', hyp.category, status],
        sourceRef: `hypothesis:${hyp.id}`,
        immutableOriginal: true,
        createdBy: principal.userId,
        createdAt: now,
      });

      appendAuditLog(state, {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'hypothesis.created',
        resourceType: 'hypothesis',
        resourceId: hyp.id,
        details: { companyName, title, status, varianceClassification },
      });

      return hyp;
    });

    return NextResponse.json({ hypothesis: record }, { status: 201 });
  }

  if (kind === 'intervention') {
    const companyName = String(body.companyName || '').trim();
    const title = String(body.title || '').trim();
    const expectedImpact = String(body.expectedImpact || '').trim();
    if (!companyName || !title || !expectedImpact) {
      return NextResponse.json(
        { error: 'companyName, title, and expectedImpact are required for an intervention.' },
        { status: 400 }
      );
    }

    const record = await mutatePlatformState((state) => {
      const cols = getOrgCollections(state, principal);
      const now = new Date().toISOString();
      const iv: PortfolioIntervention = {
        id: makeDomainId('int'),
        orgId: principal.orgId,
        entityId: typeof body.entityId === 'string' ? body.entityId : undefined,
        companyName,
        title,
        category: (body.category as PortfolioIntervention['category']) || 'margin_recovery',
        severity: (body.severity as PortfolioIntervention['severity']) || 'high',
        owner: String(body.owner || principal.displayName),
        status: (body.status as InterventionStatus) || 'planned',
        driftVsVariance:
          body.driftVsVariance === 'operating_variance' ? 'operating_variance' : 'thesis_drift',
        targetDate:
          typeof body.targetDate === 'string' && body.targetDate
            ? body.targetDate
            : new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
        expectedImpact,
        observedOutcome: typeof body.observedOutcome === 'string' ? body.observedOutcome : undefined,
        createdAt: now,
        updatedAt: now,
      };

      if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
      state.domainData[principal.orgId].interventions = [iv, ...cols.interventions];

      state.memories.unshift({
        id: `mem_int_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        layer: 'working',
        entityId: iv.entityId,
        title: `Portfolio Intervention: ${companyName} — ${title}`,
        content: `Owner: ${iv.owner} | Type: ${iv.driftVsVariance} | Expected: ${iv.expectedImpact}`,
        tags: ['intervention', iv.category, iv.driftVsVariance],
        sourceRef: `intervention:${iv.id}`,
        immutableOriginal: true,
        createdBy: principal.userId,
        createdAt: now,
      });

      appendAuditLog(state, {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'intervention.created',
        resourceType: 'portfolio_intervention',
        resourceId: iv.id,
        details: { companyName, title, owner: iv.owner, driftVsVariance: iv.driftVsVariance },
      });

      return iv;
    });

    return NextResponse.json({ intervention: record }, { status: 201 });
  }

  if (kind === 'retrospective') {
    const companyName = String(body.companyName || '').trim();
    const underwritingThesisSnapshot = String(body.underwritingThesisSnapshot || '').trim();
    if (!companyName || !underwritingThesisSnapshot) {
      return NextResponse.json(
        { error: 'companyName and underwritingThesisSnapshot are required for a retrospective.' },
        { status: 400 }
      );
    }

    const processQualityScore =
      typeof body.processQualityScore === 'number' ? body.processQualityScore : 65;
    const outcomeStatus: RetrospectiveOutcomeStatus =
      (body.outcomeStatus as RetrospectiveOutcomeStatus) || 'PENDING';
    const classified = classifyRetrospectiveQuadrant(processQualityScore, outcomeStatus);

    const record = await mutatePlatformState((state) => {
      const cols = getOrgCollections(state, principal);
      const now = new Date().toISOString();
      const proceduralLessons = Array.isArray(body.proceduralLessons)
        ? (body.proceduralLessons as string[]).filter((s) => typeof s === 'string' && s.trim())
        : [];

      const retro: DecisionRetrospective = {
        id: makeDomainId('ret'),
        orgId: principal.orgId,
        entityId: typeof body.entityId === 'string' ? body.entityId : undefined,
        companyName,
        decisionDate:
          typeof body.decisionDate === 'string' && body.decisionDate
            ? body.decisionDate
            : now.slice(0, 10),
        decisionMade: (body.decisionMade as DecisionRetrospective['decisionMade']) || 'INVESTED',
        underwritingThesisSnapshot,
        knownFactsAtUnderwriting: Array.isArray(body.knownFactsAtUnderwriting)
          ? (body.knownFactsAtUnderwriting as string[])
          : [],
        knownUnknownsAtUnderwriting: Array.isArray(body.knownUnknownsAtUnderwriting)
          ? (body.knownUnknownsAtUnderwriting as string[])
          : [],
        processQualityScore: Math.max(0, Math.min(100, Math.round(processQualityScore))),
        processQualityAssessment: classified.processQualityAssessment,
        outcomeStatus,
        realizedOrCurrentMoic:
          typeof body.realizedOrCurrentMoic === 'number' ? body.realizedOrCurrentMoic : null,
        quadrantLabel: classified.quadrantLabel,
        hindsightBiasGuardNote: classified.hindsightBiasGuardNote,
        proceduralLessons,
        createdBy: principal.email,
        createdAt: now,
        updatedAt: now,
      };

      if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
      state.domainData[principal.orgId].retrospectives = [retro, ...cols.retrospectives];

      // Mirror institutional learning to procedural Org Memory
      state.memories.unshift({
        id: `mem_ret_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        layer: 'procedural',
        entityId: retro.entityId,
        title: `Decision Retrospective (${retro.quadrantLabel}): ${companyName}`,
        content: `Process Score ${retro.processQualityScore}/100 vs Outcome ${retro.outcomeStatus}. ${retro.hindsightBiasGuardNote} Lessons: ${proceduralLessons.join('; ') || 'None recorded.'}`,
        tags: ['retrospective', 'anti-hindsight-bias', retro.processQualityAssessment.toLowerCase()],
        sourceRef: `retrospective:${retro.id}`,
        immutableOriginal: true,
        createdBy: principal.userId,
        createdAt: now,
      });

      appendAuditLog(state, {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'retrospective.created',
        resourceType: 'decision_retrospective',
        resourceId: retro.id,
        details: {
          companyName,
          processQualityScore: retro.processQualityScore,
          outcomeStatus: retro.outcomeStatus,
          quadrantLabel: retro.quadrantLabel,
        },
      });

      return retro;
    });

    return NextResponse.json({ retrospective: record }, { status: 201 });
  }

  return NextResponse.json({ error: `Unsupported kind "${kind}".` }, { status: 400 });
}

export async function PATCH(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.role === 'viewer') {
    return NextResponse.json({ error: 'FORBIDDEN: Viewer role cannot update records.' }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const kind = String(body.kind || 'hypothesis');
  const id = String(body.id || '').trim();
  if (!id) {
    return NextResponse.json({ error: 'Record id is required.' }, { status: 400 });
  }

  try {
    const updated = await mutatePlatformState((state) => {
      const cols = getOrgCollections(state, principal);
      const now = new Date().toISOString();

      if (kind === 'hypothesis') {
        const hyp = cols.hypotheses.find(
          (h) => h.id === id && canPrincipalAccessRecord(principal, h)
        );
        if (!hyp) throw new Error('Hypothesis not found or access denied.');

        const prevStatus = hyp.status;
        if (typeof body.observedActual === 'number') hyp.observedActual = body.observedActual;
        if (typeof body.confidencePct === 'number') {
          hyp.confidencePct = Math.max(0, Math.min(100, Math.round(body.confidencePct)));
        }
        if (Array.isArray(body.supportingEvidenceIds)) {
          hyp.supportingEvidenceIds = body.supportingEvidenceIds as string[];
        }
        if (Array.isArray(body.contradictingEvidenceIds)) {
          hyp.contradictingEvidenceIds = body.contradictingEvidenceIds as string[];
        }

        // Auto-classify drift vs operating variance if numeric metric & target present
        let driftNote: string | undefined;
        if (
          hyp.linkedMetricKey &&
          typeof hyp.underwrittenTarget === 'number' &&
          typeof hyp.observedActual === 'number'
        ) {
          const allowedKeys = ['grossMarginPct', 'nrrPct', 'burnMultiple', 'momGrowthPct', 'takeRatePct'] as const;
          if ((allowedKeys as readonly string[]).includes(hyp.linkedMetricKey)) {
            const evalRes = classifyDriftVsOperatingVariance({
              metricKey: hyp.linkedMetricKey as (typeof allowedKeys)[number],
              underwrittenTarget: hyp.underwrittenTarget,
              observedActual: hyp.observedActual,
              qualitativeContext: typeof body.rationale === 'string' ? body.rationale : undefined,
            });
            hyp.varianceClassification = evalRes.classification;
            driftNote = evalRes.explanation;
            if (!body.status) {
              hyp.status = evalRes.recommendedHypothesisStatus;
            }
          }
        }

        if (typeof body.status === 'string') {
          hyp.status = body.status as HypothesisStatus;
        }
        hyp.updatedAt = now;

        const rationale =
          (typeof body.rationale === 'string' && body.rationale.trim()) ||
          driftNote ||
          `Status updated from ${prevStatus} to ${hyp.status}.`;
        hyp.history.unshift({
          timestamp: now,
          previousStatus: prevStatus,
          newStatus: hyp.status,
          rationale,
          actor: principal.email,
        });

        if (hyp.status === 'falsified' || hyp.status === 'weakened') {
          state.memories.unshift({
            id: `mem_hyp_upd_${crypto.randomBytes(4).toString('hex')}`,
            orgId: principal.orgId,
            layer: 'episodic',
            entityId: hyp.entityId,
            restrictedRoomId: hyp.restrictedRoomId,
            title: `Hypothesis ${hyp.status.toUpperCase()}: ${hyp.companyName} — ${hyp.title}`,
            content: rationale,
            tags: ['hypothesis-update', hyp.status, hyp.varianceClassification || 'review'],
            sourceRef: `hypothesis:${hyp.id}`,
            immutableOriginal: true,
            createdBy: principal.userId,
            createdAt: now,
          });
        }

        appendAuditLog(state, {
          orgId: principal.orgId,
          actorId: principal.userId,
          actorRole: principal.role,
          action: 'hypothesis.updated',
          resourceType: 'hypothesis',
          resourceId: hyp.id,
          details: { prevStatus, newStatus: hyp.status, varianceClassification: hyp.varianceClassification },
        });
        return { hypothesis: hyp };
      }

      if (kind === 'intervention') {
        const iv = cols.interventions.find(
          (i) => i.id === id && i.orgId === principal.orgId
        );
        if (!iv) throw new Error('Intervention not found or access denied.');

        if (typeof body.status === 'string') {
          iv.status = body.status as InterventionStatus;
          if ((iv.status === 'delivered' || iv.status === 'verified_outcome') && !iv.deliveredAt) {
            iv.deliveredAt = now.slice(0, 10);
          }
        }
        if (typeof body.owner === 'string' && body.owner.trim()) iv.owner = body.owner.trim();
        if (typeof body.observedOutcome === 'string') iv.observedOutcome = body.observedOutcome.trim();
        iv.updatedAt = now;

        appendAuditLog(state, {
          orgId: principal.orgId,
          actorId: principal.userId,
          actorRole: principal.role,
          action: 'intervention.updated',
          resourceType: 'portfolio_intervention',
          resourceId: iv.id,
          details: { status: iv.status, observedOutcome: iv.observedOutcome },
        });
        return { intervention: iv };
      }

      if (kind === 'retrospective') {
        const retro = cols.retrospectives.find(
          (r) => r.id === id && r.orgId === principal.orgId
        );
        if (!retro) throw new Error('Retrospective not found or access denied.');

        if (typeof body.processQualityScore === 'number') {
          retro.processQualityScore = Math.max(0, Math.min(100, Math.round(body.processQualityScore)));
        }
        if (typeof body.outcomeStatus === 'string') {
          retro.outcomeStatus = body.outcomeStatus as RetrospectiveOutcomeStatus;
        }
        if (typeof body.realizedOrCurrentMoic === 'number') {
          retro.realizedOrCurrentMoic = body.realizedOrCurrentMoic;
        }
        const reclass = classifyRetrospectiveQuadrant(
          retro.processQualityScore,
          retro.outcomeStatus
        );
        retro.processQualityAssessment = reclass.processQualityAssessment;
        retro.quadrantLabel = reclass.quadrantLabel;
        retro.hindsightBiasGuardNote = reclass.hindsightBiasGuardNote;
        retro.updatedAt = now;

        appendAuditLog(state, {
          orgId: principal.orgId,
          actorId: principal.userId,
          actorRole: principal.role,
          action: 'retrospective.updated',
          resourceType: 'decision_retrospective',
          resourceId: retro.id,
          details: { quadrantLabel: retro.quadrantLabel, outcomeStatus: retro.outcomeStatus },
        });
        return { retrospective: retro };
      }

      throw new Error(`Unsupported kind "${kind}".`);
    });

    return NextResponse.json(updated);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Update failed.' },
      { status: 400 }
    );
  }
}
