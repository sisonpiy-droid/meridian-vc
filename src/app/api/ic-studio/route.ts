import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { searchOrgMemory } from '@/lib/platform/memory';
import {
  appendAuditLog,
  canPrincipalAccessRecord,
  loadPlatformState,
  mutatePlatformState,
} from '@/lib/platform/store';
import type { FinancialLabResult } from '@/lib/vc/financials';
import { evaluateSectorFramework, type SectorFrameworkAuditResult } from '@/lib/vc/frameworks';
import {
  EXPORT_FORMATS,
  buildExportArtifact,
  generateAllMemoSections,
  generateSingleMemoSection,
  generateVirtualIcPanel,
  type DealDigitalTwinContext,
  type ExportFormatId,
  type HypothesisRecord,
  type MemoSection,
  type MemoSectionId,
  type PortfolioIntervention,
  type VirtualIcPanelResult,
} from '@/lib/vc/hypotheses';
import type { ConflictRecord, DealIntakeReconciliationResult } from '@/lib/vc/intakeReconciler';

export const runtime = 'nodejs';

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);

  let body: {
    action?: 'generate' | 'regenerate_section' | 'export';
    companyName?: string;
    sector?: string;
    stage?: string;
    geography?: string;
    fundName?: string;
    entityId?: string;
    pitchSummary?: string;
    claimedMoat?: string;
    financialLab?: FinancialLabResult | null;
    sectorAudit?: SectorFrameworkAuditResult | null;
    conflicts?: ConflictRecord[];
    existingSections?: MemoSection[];
    existingVirtualIc?: VirtualIcPanelResult;
    sectionId?: MemoSectionId;
    customDirective?: string;
    exportFormat?: ExportFormatId;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const companyName = (body.companyName || '').trim();
  if (!companyName) {
    return NextResponse.json({ error: 'companyName is required.' }, { status: 400 });
  }

  const sector = (body.sector || 'B2B SaaS').trim();
  const stage = (body.stage || 'Series A').trim();
  const action = body.action || 'generate';

  const state = await loadPlatformState();
  const nameLower = companyName.toLowerCase();

  // Gather tenant-scoped & restricted-room-filtered Evidence
  const scopedEvidence = state.evidence.filter((e) => {
    if (!canPrincipalAccessRecord(principal, e)) return false;
    if (body.entityId && e.entityId === body.entityId) return true;
    return (
      e.claim.toLowerCase().includes(nameLower) ||
      e.documentRef.toLowerCase().includes(nameLower)
    );
  });

  // Pull scoped hypotheses, interventions, and latest intake conflicts for this company
  const domain = state.domainData[principal.orgId] ?? {};
  const allHyps = Array.isArray(domain.hypotheses) ? (domain.hypotheses as HypothesisRecord[]) : [];
  const scopedHypotheses = allHyps.filter(
    (h) =>
      canPrincipalAccessRecord(principal, h) &&
      (h.companyName.toLowerCase().includes(nameLower) ||
        (body.entityId && h.entityId === body.entityId))
  );

  const allInterventions = Array.isArray(domain.interventions)
    ? (domain.interventions as PortfolioIntervention[])
    : [];
  const scopedInterventions = allInterventions.filter(
    (iv) => iv.orgId === principal.orgId && iv.companyName.toLowerCase().includes(nameLower)
  );

  const intakes = Array.isArray(domain.dealIntakes)
    ? (domain.dealIntakes as Array<{
        orgId: string;
        restrictedRoomId?: string;
        companyName: string;
        reconciliation: DealIntakeReconciliationResult;
      }>)
    : [];
  const matchedIntake = intakes.find(
    (i) =>
      canPrincipalAccessRecord(principal, i) &&
      i.companyName.toLowerCase() === nameLower
  );

  const conflicts: ConflictRecord[] =
    body.conflicts && body.conflicts.length > 0
      ? body.conflicts
      : matchedIntake?.reconciliation.conflicts ?? [];

  // Recall relevant organisational memory precedents (strictly permission-scoped!)
  const memSearch = await searchOrgMemory(principal, {
    query: `${companyName} ${sector} gross margin unit economics drift`,
    limit: 4,
  });

  const sectorAudit =
    body.sectorAudit ??
    evaluateSectorFramework(
      sector,
      {
        grossMarginPct: body.financialLab?.metrics.grossMarginPct?.value ?? null,
        contributionMarginPct: body.financialLab?.metrics.contributionMarginPct?.value ?? null,
        nrrPct: body.financialLab?.metrics.nrrPct?.value ?? null,
        grrPct: body.financialLab?.metrics.grrPct?.value ?? null,
        burnMultiple: body.financialLab?.metrics.burnMultiple?.value ?? null,
        cacPaybackMonths: body.financialLab?.metrics.cacPaybackMonths?.value ?? null,
        ltvCacRatio: body.financialLab?.metrics.ltvCacRatio?.value ?? null,
        runwayMonths: body.financialLab?.metrics.runwayMonths?.value ?? null,
      },
      `${body.pitchSummary || ''} ${body.claimedMoat || ''}`
    );

  const twinContext: DealDigitalTwinContext = {
    companyName,
    sector,
    stage,
    geography: body.geography,
    fundName: body.fundName || principal.orgName,
    pitchSummary: body.pitchSummary,
    claimedMoat: body.claimedMoat,
    evidence: scopedEvidence,
    conflicts,
    hypotheses: scopedHypotheses,
    financialLab: body.financialLab ?? null,
    sectorAudit,
    recalledPrecedents: memSearch.memories.map((m) => ({
      id: m.id,
      title: m.title,
      content: m.content,
    })),
  };

  if (action === 'regenerate_section') {
    if (!body.sectionId) {
      return NextResponse.json({ error: 'sectionId is required for regenerate_section.' }, { status: 400 });
    }
    const virtualIc = body.existingVirtualIc ?? generateVirtualIcPanel(twinContext);
    const existing = body.existingSections?.find((s) => s.id === body.sectionId);
    const regenerated = generateSingleMemoSection(
      twinContext,
      body.sectionId,
      virtualIc,
      body.customDirective,
      existing?.version ?? 1
    );
    return NextResponse.json({
      section: regenerated,
      virtualIc,
    });
  }

  const virtualIc = body.existingVirtualIc ?? generateVirtualIcPanel(twinContext);
  const sections =
    body.existingSections && body.existingSections.length > 0 && action === 'export'
      ? body.existingSections
      : generateAllMemoSections(twinContext, virtualIc);

  if (action === 'export') {
    const format: ExportFormatId = body.exportFormat || 'detailed_memo';
    const artifact = buildExportArtifact(twinContext, format, sections, virtualIc, scopedInterventions);
    return NextResponse.json({
      artifact,
      availableFormats: EXPORT_FORMATS,
    });
  }

  // Generate full Virtual IC + Memo Studio + requested/default export & persist snapshot
  const exportFormat: ExportFormatId = body.exportFormat || 'detailed_memo';
  const activeExport = buildExportArtifact(
    twinContext,
    exportFormat,
    sections,
    virtualIc,
    scopedInterventions
  );

  const packetId = `icp_${crypto.randomBytes(4).toString('hex')}`;
  if (principal.role !== 'viewer') {
    await mutatePlatformState((st) => {
      if (!st.domainData[principal.orgId]) st.domainData[principal.orgId] = {};
      const dom = st.domainData[principal.orgId];
      const existing = Array.isArray(dom.icPackets) ? (dom.icPackets as unknown[]) : [];
      dom.icPackets = [
        {
          id: packetId,
          orgId: principal.orgId,
          companyName,
          sector: sectorAudit.frameworkName,
          analyticalReadiness: virtualIc.synthesis.analyticalReadiness,
          perspectivesCount: virtualIc.perspectives.length,
          sectionsCount: sections.length,
          createdBy: principal.email,
          createdAt: new Date().toISOString(),
        },
        ...existing,
      ].slice(0, 30);

      appendAuditLog(st, {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'ic_studio.generated',
        resourceType: 'ic_packet',
        resourceId: packetId,
        details: {
          companyName,
          sector: sectorAudit.frameworkName,
          conflictsCount: conflicts.length,
          aiAutonomousApprovalPermitted: false,
        },
      });
    });
  }

  return NextResponse.json({
    packetId,
    virtualIc,
    sections,
    activeExport,
    availableFormats: EXPORT_FORMATS,
    recalledPrecedents: twinContext.recalledPrecedents,
    linkedEvidenceCount: scopedEvidence.length,
    linkedHypothesesCount: scopedHypotheses.length,
  });
}
