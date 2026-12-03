// MeridianVC — Project Ascension V3
// Real Executable Autonomous Diligence & Portfolio Drift Control-Plane Handlers
// Registers 6 real domain step handlers into src/lib/platform/controlPlane.ts:
//   1. vc.ingest_documents
//   2. vc.reconcile_contradictions
//   3. vc.run_deep_diligence
//   4. vc.compute_financials_captable
//   5. vc.prepare_ic_memo
//   6. vc.check_portfolio_drift
//
// STRICT BEHAVIOURAL INVARIANTS:
//   - Pauses / marks 'blocked' when critical diligence evidence is missing (never fakes completion).
//   - NEVER treats missing portfolio founder reports as poor performance ('reporting_missing' != 'thesis_drift').
//   - AI-Simulated IC Perspectives NEVER cast binding votes or approve deals.

import crypto from 'node:crypto';
import {
  registerStepHandler,
  type StepExecutionContext,
  type StepExecutionResult,
} from '@/lib/platform/controlPlane';
import { loadPlatformState, mutatePlatformState } from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { runContradictionEngine } from './contradictionEngine';
import {
  getDealRoom,
  getOrCreateFundIcPolicy,
  listPortfolioHoldingsV3,
  saveDealRoom,
  savePortfolioHoldingV3,
  type DealRoomRecord,
} from './dealRoomStore';
import { runBusinessModelFinancials } from './financialStudio';
import { evaluateSectorFramework } from './frameworks';
import {
  buildInitialMemoSections,
  generateAiSimulatedIcPerspectives,
} from './icWorkflow';
import { retrieveInstitutionalPrecedents } from './institutionalMemory';
import type { HypothesisRecord, PortfolioIntervention } from './hypotheses';

let handlersRegistered = false;

function buildInternalPrincipal(ctx: StepExecutionContext): RequestPrincipal {
  return {
    authenticated: true,
    authMode: 'scheduler-token',
    userId: ctx.run.createdBy || 'system_worker',
    email: 'control-plane@meridianvc.internal',
    displayName: 'Autonomous Control Plane',
    orgId: ctx.run.orgId,
    orgName: 'Organisation',
    orgSlug: 'org',
    role: 'admin',
    restrictedRoomIds: ctx.run.restrictedRoomId ? [ctx.run.restrictedRoomId] : [],
    availableOrgs: [],
  };
}

function getDealRoomIdFromCtx(ctx: StepExecutionContext): string {
  const fromStep = typeof ctx.step.input?.dealRoomId === 'string' ? ctx.step.input.dealRoomId : '';
  const fromRun = typeof ctx.run.inputRefs?.dealRoomId === 'string' ? ctx.run.inputRefs.dealRoomId : '';
  return fromStep || fromRun || ctx.run.entityId || '';
}

async function handleIngestDocuments(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const principal = buildInternalPrincipal(ctx);
  const dealRoomId = getDealRoomIdFromCtx(ctx);
  if (!dealRoomId) {
    return {
      status: 'blocked',
      summary: 'Blocked: dealRoomId missing in run inputRefs.',
      output: { missingRequirement: 'dealRoomId' },
      error: 'MISSING_DEAL_ROOM_ID',
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  const room = await getDealRoom(principal, dealRoomId);
  if (!room) {
    return {
      status: 'failed',
      summary: `Deal room "${dealRoomId}" not found.`,
      output: {},
      error: 'DEAL_ROOM_NOT_FOUND',
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  if (room.documents.length === 0) {
    return {
      status: 'blocked',
      summary: `Paused/Incomplete: Deal room "${room.companyName}" has 0 uploaded documents. Upload pitch deck & financials before continuing.`,
      output: {
        dealRoomId: room.id,
        companyName: room.companyName,
        documentsCount: 0,
        missingEvidence: ['Primary pitch deck (PDF/PPTX)', 'Financial statements / P&L (XLSX/CSV)'],
      },
      error: 'MISSING_CRITICAL_DOCUMENTS',
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  const evidenceIds: string[] = [];
  for (const fact of room.extractedFacts.slice(0, 20)) {
    const classification =
      fact.verificationStatus === 'independently_verified'
        ? 'verified_fact'
        : fact.epistemicClass === 'company_reported_information'
          ? 'reported_claim'
          : 'founder_provided';
    const ev = await ctx.recordEvidence({
      claim: `${room.companyName} — ${fact.metricLabel}: ${fact.rawQuote}`,
      classification,
      documentRef: fact.sourceLocation,
      excerpt: `${fact.rawQuote} [Period: ${fact.period}; Basis: ${fact.accountingBasis}; Verification: ${fact.verificationStatus}]`,
      sourceType: fact.docCategory === 'financial_model' ? 'financial_model' : 'uploaded_document',
      sourceReliability: fact.confidence,
      extractionMethod: fact.extractionMethod,
    });
    evidenceIds.push(ev.id);
  }

  const unreadableDocs = room.documents
    .filter((d) => d.extractionStatus === 'scanned_or_unreadable' || d.extractionStatus === 'empty')
    .map((d) => d.fileName);

  return {
    status: 'completed',
    summary: `Indexed ${room.documents.length} versioned document(s) and ${room.extractedFacts.length} cited fact(s) for ${room.companyName}.${unreadableDocs.length > 0 ? ` Unreadable/scanned: ${unreadableDocs.join(', ')}.` : ''}`,
    output: {
      dealRoomId: room.id,
      companyName: room.companyName,
      documentsCount: room.documents.length,
      factsCount: room.extractedFacts.length,
      unreadableDocs,
      docCategories: [...new Set(room.documents.map((d) => d.docCategory))],
      recordedEvidenceIds: evidenceIds,
    },
    evidenceIds,
    claimsProduced: Math.max(1, room.extractedFacts.length),
    claimsSupported: evidenceIds.length,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleReconcileContradictions(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const principal = buildInternalPrincipal(ctx);
  const dealRoomId = getDealRoomIdFromCtx(ctx);
  const room = dealRoomId ? await getDealRoom(principal, dealRoomId) : null;
  if (!room) {
    return {
      status: 'failed',
      summary: `Deal room "${dealRoomId}" not found for contradiction reconciliation.`,
      output: {},
      error: 'DEAL_ROOM_NOT_FOUND',
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  const report = await runContradictionEngine({
    dealRoomId: room.id,
    facts: room.extractedFacts,
    enableAiEnrichment: ctx.run.inputRefs?.disableLiveLlm !== true,
  });

  // Preserve existing human resolutions when re-running reconciliation
  const prevByPair = new Map(
    room.contradictions.map((c) => [`${c.metricCategory}::${c.claimA.sourceLocation}::${c.claimB.sourceLocation}`, c.resolution])
  );
  const mergedContradictions = report.contradictions.map((c) => {
    const key = `${c.metricCategory}::${c.claimA.sourceLocation}::${c.claimB.sourceLocation}`;
    const existingRes = prevByPair.get(key);
    return existingRes ? { ...c, resolution: existingRes } : c;
  });

  room.contradictionReport = { ...report, contradictions: mergedContradictions };
  room.contradictions = mergedContradictions;
  await saveDealRoom(principal, room);

  const evidenceIds: string[] = [];
  for (const c of mergedContradictions.slice(0, 8)) {
    const ev = await ctx.recordEvidence({
      claim: `[CONTRADICTION · ${c.materiality.toUpperCase()}] ${room.companyName} ${c.metricLabel}: ${c.quantitativeDelta.summary}`,
      classification: 'model_inference',
      documentRef: `${c.claimA.sourceLocation} vs ${c.claimB.sourceLocation}`,
      excerpt: `${c.investigationPrompt}`,
      sourceType: 'financial_model',
      sourceReliability: 90,
      extractionMethod: 'v3-contradiction-engine',
    });
    evidenceIds.push(ev.id);
  }

  return {
    status: 'completed',
    summary: `Reconciled ${report.factsAnalyzed} fact(s): ${mergedContradictions.length} contradiction(s) (${report.summary.criticalCount} critical, ${report.summary.highCount} high) and ${report.reconciledMatches.length} clean match(es).`,
    output: {
      dealRoomId: room.id,
      contradictionsCount: mergedContradictions.length,
      criticalCount: report.summary.criticalCount,
      highCount: report.summary.highCount,
      reconciledMatchesCount: report.reconciledMatches.length,
      definitionWarningsCount: report.definitionWarnings.length,
    },
    evidenceIds,
    claimsProduced: Math.max(1, mergedContradictions.length + report.reconciledMatches.length),
    claimsSupported: Math.max(evidenceIds.length, report.reconciledMatches.length > 0 ? 1 : 0),
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleRunDeepDiligence(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const principal = buildInternalPrincipal(ctx);
  const dealRoomId = getDealRoomIdFromCtx(ctx);
  const room = dealRoomId ? await getDealRoom(principal, dealRoomId) : null;
  if (!room) {
    return {
      status: 'failed',
      summary: `Deal room "${dealRoomId}" not found for deep diligence.`,
      output: {},
      error: 'DEAL_ROOM_NOT_FOUND',
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  // Check for critical missing diligence evidence — pause/mark blocked honestly!
  const missingCritical: string[] = [];
  const hasDeck = room.documents.some((d) => d.docCategory === 'pitch_deck');
  const hasFinancials = room.documents.some(
    (d) => d.docCategory === 'financial_model' || d.docCategory === 'management_accounts'
  );
  if (!hasDeck && room.documents.length === 0) missingCritical.push('Company pitch deck / overview document');
  if (!hasFinancials && !room.financialInputs) {
    missingCritical.push('Financial statements / P&L workbook (XLSX or CSV)');
  }

  const requireCompleteEvidence = ctx.run.inputRefs?.requireCompleteEvidence !== false;
  if (requireCompleteEvidence && missingCritical.length > 0) {
    room.diligenceGaps = missingCritical;
    await saveDealRoom(principal, room);
    return {
      status: 'blocked',
      summary: `Diligence paused — missing critical evidence for ${room.companyName}: ${missingCritical.join('; ')}.`,
      output: {
        dealRoomId: room.id,
        companyName: room.companyName,
        incomplete: true,
        missingCriticalEvidence: missingCritical,
      },
      error: `MISSING_CRITICAL_EVIDENCE: ${missingCritical.join('; ')}`,
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  // Pull permission-aware historical precedents from Institutional Memory
  const precedents = await retrieveInstitutionalPrecedents(principal, {
    query: `${room.companyName} ${room.sector} unit economics gross margin`,
    sector: room.sector,
    limit: 5,
  });

  // Extract latest numeric metrics from facts/model for sector framework audit
  const pickFact = (cat: string) =>
    room.extractedFacts.find((f) => f.metricCategory === cat)?.normalizedValue ?? null;
  const gmPct = room.financialModel?.metrics.grossMarginPct?.value ?? pickFact('gross_margin');
  const cmPct = room.financialModel?.metrics.contributionMarginPct?.value ?? pickFact('channel_economics');
  const nrrPct = room.financialModel?.metrics.nrrPct?.value ?? pickFact('retention');
  const runwayMo = room.financialModel?.metrics.runwayMonths?.value ?? pickFact('runway');

  const sectorAudit = evaluateSectorFramework(
    room.sector,
    {
      grossMarginPct: gmPct,
      contributionMarginPct: cmPct,
      nrrPct,
      runwayMonths: runwayMo,
    },
    room.documents.map((d) => d.rawTextPreview).join('\n')
  );

  // Register structured falsifiable hypotheses if none exist for this company yet
  const createdHypotheses: string[] = [];
  await mutatePlatformState((state) => {
    if (!state.domainData[principal.orgId]) state.domainData[principal.orgId] = {};
    const dom = state.domainData[principal.orgId];
    const existing = Array.isArray(dom.hypotheses) ? (dom.hypotheses as HypothesisRecord[]) : [];
    const alreadyForCompany = existing.some(
      (h) => h.companyName.toLowerCase() === room.companyName.toLowerCase()
    );
    if (!alreadyForCompany) {
      const now = new Date().toISOString();
      const baseHyp: HypothesisRecord = {
        id: `hyp_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        entityId: room.id,
        restrictedRoomId: room.restrictedRoomId,
        companyName: room.companyName,
        title: `Core Unit-Economics Durability (${room.sector})`,
        statement: `Verify ${room.companyName} sustains positive unit contribution and verified P&L gross margin without hidden subsidy drag.`,
        category: 'unit_economics',
        status: room.contradictions.some((c) => c.materiality === 'critical') ? 'weakened' : 'untested',
        confidencePct: room.contradictions.length > 0 ? 40 : 60,
        falsificationCriteria:
          'Falsified if audited P&L Gross Margin falls >5pp below pitch claims or net contribution stays negative for 2 consecutive quarters.',
        supportingEvidenceIds: [],
        contradictingEvidenceIds: [],
        linkedMetricKey: 'grossMarginPct',
        underwrittenTarget: gmPct ?? 60,
        observedActual: gmPct,
        owner: ctx.run.createdBy,
        createdAt: now,
        updatedAt: now,
        history: [
          {
            timestamp: now,
            previousStatus: 'untested',
            newStatus: room.contradictions.some((c) => c.materiality === 'critical') ? 'weakened' : 'untested',
            rationale: 'Auto-created by vc.run_deep_diligence autonomous handler.',
            actor: 'vc.run_deep_diligence',
          },
        ],
      };
      dom.hypotheses = [baseHyp, ...existing];
      createdHypotheses.push(baseHyp.id);
    }
  });

  room.diligenceGaps = sectorAudit.diligenceChecklist
    .filter((c) => c.status === 'missing_evidence')
    .map((c) => c.title);
  await saveDealRoom(principal, room);

  const ev = await ctx.recordEvidence({
    claim: `${room.companyName} Deep Diligence (${sectorAudit.frameworkName}): ${sectorAudit.coveragePct}% KPI coverage, ${sectorAudit.triggeredRedFlags.length} red flag(s), ${precedents.similarPastDeals.length} institutional precedent(s) retrieved.`,
    classification: 'model_inference',
    documentRef: `deal_room:${room.id}`,
    excerpt: `Red flags: ${sectorAudit.triggeredRedFlags.map((r) => r.label).join('; ') || 'None'}. Sector learnings: ${precedents.sectorLearnings.slice(0, 2).map((l) => l.learning).join('; ') || 'None'}.`,
    sourceType: 'internal_eval',
    sourceReliability: 88,
    extractionMethod: 'vc-deep-diligence-handler',
  });

  return {
    status: 'completed',
    summary: `Deep diligence completed for ${room.companyName} (${sectorAudit.frameworkName}): ${sectorAudit.triggeredRedFlags.length} red flag(s), ${precedents.similarPastDeals.length} precedent(s), ${createdHypotheses.length} hypothesis tracked.`,
    output: {
      dealRoomId: room.id,
      frameworkName: sectorAudit.frameworkName,
      kpiCoveragePct: sectorAudit.coveragePct,
      triggeredRedFlags: sectorAudit.triggeredRedFlags,
      precedentsMatched: precedents.similarPastDeals.length,
      sectorLearnings: precedents.sectorLearnings,
      createdHypothesisIds: createdHypotheses,
      remainingDiligenceGaps: room.diligenceGaps,
    },
    evidenceIds: [ev.id],
    claimsProduced: 1,
    claimsSupported: 1,
    toolCallsExecuted: 2,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handleComputeFinancialsCaptable(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const principal = buildInternalPrincipal(ctx);
  const dealRoomId = getDealRoomIdFromCtx(ctx);
  const room = dealRoomId ? await getDealRoom(principal, dealRoomId) : null;
  if (!room) {
    return {
      status: 'failed',
      summary: `Deal room "${dealRoomId}" not found.`,
      output: {},
      error: 'DEAL_ROOM_NOT_FOUND',
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  // Derive deterministic model inputs from saved financialInputs or extracted facts
  const findMoney = (cat: string): number | null => {
    const f = room.extractedFacts
      .filter((x) => x.metricCategory === cat)
      .sort((a, b) => b.confidence - a.confidence)[0];
    if (!f) return null;
    return room.currency === 'INR' ? f.inrCrores : f.usdMillions;
  };
  const findPct = (cat: string): number | null => {
    const f = room.extractedFacts
      .filter((x) => x.metricCategory === cat && x.normalizedUnit === 'PCT')
      .sort((a, b) => b.confidence - a.confidence)[0];
    return f ? f.normalizedValue : null;
  };

  const rev = room.financialInputs?.annualRevenueM ?? findMoney('revenue') ?? findMoney('arr');
  const gm = findPct('gross_margin');
  const inferredCogs =
    room.financialInputs?.annualCogsM ??
    (rev !== null && gm !== null ? Math.round(rev * (1 - gm / 100) * 100) / 100 : null);

  const inputs = room.financialInputs ?? {
    templateId: room.businessModel,
    companyName: room.companyName,
    currency: room.currency,
    annualRevenueM: rev,
    annualCogsM: inferredCogs,
    monthlyNetBurnM: findMoney('cash_burn'),
    cashOnHandM: null,
  };

  const model = runBusinessModelFinancials(inputs);
  room.financialInputs = inputs;
  room.financialModel = model;
  await saveDealRoom(principal, room);

  const ev = await ctx.recordEvidence({
    claim: `${room.companyName} deterministic ${model.templateName} model computed: Revenue ${model.metrics.revenue?.formatted ?? 'Unknown'}, Gross Margin ${model.metrics.grossMarginPct?.formatted ?? 'Unknown'}, Unknown metrics: ${model.unknownKeys.length}.`,
    classification: 'model_inference',
    documentRef: `financial_studio:${room.id}`,
    excerpt: `Template: ${model.templateName}. Cap table validated: ${room.capTable ? (room.capTable.ownershipSumsTo100 ? 'YES (100%)' : 'FLAGGED') : 'Not yet uploaded'}.`,
    sourceType: 'financial_model',
    sourceReliability: 90,
    extractionMethod: 'deterministic-financial-studio-v3',
  });

  return {
    status: 'completed',
    summary: `Computed deterministic ${model.templateName} model for ${room.companyName} (${model.metricList.length - model.unknownKeys.length}/${model.metricList.length} populated metrics).`,
    output: {
      dealRoomId: room.id,
      templateId: model.templateId,
      revenue: model.metrics.revenue?.formatted ?? 'Unknown',
      grossMarginPct: model.metrics.grossMarginPct?.formatted ?? 'Unknown',
      unknownCount: model.unknownKeys.length,
      capTableOwnershipValid: room.capTable?.ownershipSumsTo100 ?? null,
    },
    evidenceIds: [ev.id],
    claimsProduced: 1,
    claimsSupported: 1,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

async function handlePrepareIcMemo(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const principal = buildInternalPrincipal(ctx);
  const dealRoomId = getDealRoomIdFromCtx(ctx);
  const room = dealRoomId ? await getDealRoom(principal, dealRoomId) : null;
  if (!room) {
    return {
      status: 'failed',
      summary: `Deal room "${dealRoomId}" not found.`,
      output: {},
      error: 'DEAL_ROOM_NOT_FOUND',
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
    };
  }

  const policy = await getOrCreateFundIcPolicy(principal);
  const precedents = await retrieveInstitutionalPrecedents(principal, {
    query: `${room.companyName} ${room.sector}`,
    sector: room.sector,
    limit: 3,
  });

  const refreshedSections = buildInitialMemoSections({
    companyName: room.companyName,
    sector: room.sector,
    stage: room.stage,
    currency: room.currency,
    facts: room.extractedFacts,
    contradictions: room.contradictions,
    authorEmail: principal.email,
  });

  // Preserve any human-edited sections (version > 1)
  const existingById = new Map(room.icWorkflow.memoSections.map((s) => [s.id, s]));
  room.icWorkflow.memoSections = refreshedSections.map((fresh) => {
    const prev = existingById.get(fresh.id);
    return prev && prev.version > 1 ? prev : fresh;
  });

  // Generate explicitly non-binding AI-Simulated IC Perspectives (NEVER votes or approves!)
  const simulated = await generateAiSimulatedIcPerspectives({
    companyName: room.companyName,
    sector: room.sector,
    facts: room.extractedFacts,
    contradictions: room.contradictions,
    precedentNotes: precedents.sectorLearnings.map((l) => l.learning),
    enableLiveLlm: ctx.run.inputRefs?.disableLiveLlm !== true,
  });

  room.icWorkflow.aiSimulatedPerspectives = simulated;
  room.icWorkflow.updatedAt = new Date().toISOString();
  await saveDealRoom(principal, room);

  return {
    status: 'completed',
    summary: `Prepared editable IC memo (${room.icWorkflow.memoSections.length} sections) and ${simulated.length} non-binding AI-Simulated IC Perspectives for ${room.companyName}. Human IC quorum (${policy.quorumRequiredCount}) required for binding decision.`,
    output: {
      dealRoomId: room.id,
      memoSectionsCount: room.icWorkflow.memoSections.length,
      aiSimulatedPerspectivesCount: simulated.length,
      aiAutonomousApprovalPermitted: false,
      humanQuorumRequired: policy.quorumRequiredCount,
    },
    evidenceIds: ctx.run.evidenceIds,
    claimsProduced: 1,
    claimsSupported: ctx.run.evidenceIds.length > 0 ? 1 : 0,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

/**
 * Portfolio Thesis Drift Handler:
 * STRICT RULE: NEVER treats missing reports as poor performance!
 * Separates 'reporting_missing' (action: request founder update) from genuine 'thesis_drift'
 * computed ONLY from actual submitted metrics.
 */
async function handleCheckPortfolioDrift(ctx: StepExecutionContext): Promise<StepExecutionResult> {
  const principal = buildInternalPrincipal(ctx);
  const holdings = await listPortfolioHoldingsV3(principal);
  const state = await loadPlatformState();
  const domain = state.domainData[principal.orgId] ?? {};
  const hypotheses = Array.isArray(domain.hypotheses) ? (domain.hypotheses as HypothesisRecord[]) : [];

  if (holdings.length === 0) {
    return {
      status: 'completed',
      summary: 'No portfolio holdings configured yet. Import real portfolio data to enable thesis-drift monitoring.',
      output: {
        holdingsChecked: 0,
        reportingMissingCount: 0,
        thesisDriftCount: 0,
        operatingVarianceCount: 0,
        onTrackCount: 0,
        interventionsCreated: 0,
      },
      claimsProduced: 0,
      claimsSupported: 0,
      toolCallsExecuted: 1,
      telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
    };
  }

  let reportingMissingCount = 0;
  let thesisDriftCount = 0;
  let operatingVarianceCount = 0;
  let onTrackCount = 0;
  const newInterventions: PortfolioIntervention[] = [];
  const findings: Array<{
    companyId: string;
    companyName: string;
    reportingStatus: string;
    performanceStatus: string;
    alerts: string[];
  }> = [];

  const nowMs = Date.now();
  const STALE_DAYS = 90;

  for (const h of holdings) {
    const submitted = h.latestSubmittedMetrics;
    const hasActualMetrics =
      Boolean(submitted) &&
      Object.values(submitted ?? {}).some((v) => typeof v === 'number' && Number.isFinite(v));

    if (!h.latestReportSubmittedAt || !hasActualMetrics) {
      // CRITICAL INVARIANT: Missing report is NEVER treated as poor performance!
      h.reportingStatus = 'reporting_missing';
      h.performanceStatus = 'unassessed_missing_report';
      h.driftAlerts = [
        'Founder reporting pending: no submitted financial metrics on file. Performance is NOT marked drifting — send monthly reporting reminder.',
      ];
      await savePortfolioHoldingV3(principal, h);
      reportingMissingCount += 1;
      findings.push({
        companyId: h.id,
        companyName: h.companyName,
        reportingStatus: h.reportingStatus,
        performanceStatus: h.performanceStatus,
        alerts: h.driftAlerts,
      });
      continue;
    }

    const ageDays = Math.floor((nowMs - new Date(h.latestReportSubmittedAt).getTime()) / 86_400_000);
    h.reportingStatus = ageDays > STALE_DAYS ? 'stale_report' : 'up_to_date';

    const alerts: string[] = [];
    let severeBreaches = 0;
    let minorVariances = 0;

    if (
      typeof h.targetGrossMarginPct === 'number' &&
      typeof submitted?.grossMarginPct === 'number'
    ) {
      const gmDelta = submitted.grossMarginPct - h.targetGrossMarginPct;
      if (gmDelta <= -10) {
        severeBreaches += 1;
        alerts.push(
          `Thesis Drift (Gross Margin): submitted ${submitted.grossMarginPct}% is ${Math.abs(Math.round(gmDelta * 10) / 10)}pp below underwritten ${h.targetGrossMarginPct}%.`
        );
      } else if (gmDelta <= -4) {
        minorVariances += 1;
        alerts.push(
          `Operating Variance (Gross Margin): submitted ${submitted.grossMarginPct}% vs target ${h.targetGrossMarginPct}%.`
        );
      }
    }

    if (
      typeof h.targetBurnMultiple === 'number' &&
      typeof submitted?.burnMultiple === 'number'
    ) {
      if (submitted.burnMultiple >= h.targetBurnMultiple * 1.6) {
        severeBreaches += 1;
        alerts.push(
          `Thesis Drift (Burn Multiple): submitted ${submitted.burnMultiple}x exceeds underwritten ceiling ${h.targetBurnMultiple}x.`
        );
      } else if (submitted.burnMultiple > h.targetBurnMultiple * 1.15) {
        minorVariances += 1;
        alerts.push(
          `Operating Variance (Burn Multiple): submitted ${submitted.burnMultiple}x vs target ${h.targetBurnMultiple}x.`
        );
      }
    }

    if (
      typeof h.targetMinRunwayMonths === 'number' &&
      typeof submitted?.runwayMonths === 'number' &&
      submitted.runwayMonths < h.targetMinRunwayMonths
    ) {
      severeBreaches += 1;
      alerts.push(
        `Liquidity Watch (Runway): submitted ${submitted.runwayMonths} months is below minimum guardrail (${h.targetMinRunwayMonths} months).`
      );
    }

    // Cross-check falsified hypotheses for this portfolio company
    const falsifiedForCo = hypotheses.filter(
      (hyp) =>
        hyp.companyName.toLowerCase() === h.companyName.toLowerCase() &&
        hyp.status === 'falsified'
    );
    if (falsifiedForCo.length > 0) {
      severeBreaches += 1;
      alerts.push(
        `${falsifiedForCo.length} underwritten investment hypothesis falsified (${falsifiedForCo[0].title}).`
      );
    }

    if (severeBreaches > 0) {
      h.performanceStatus = 'thesis_drift';
      thesisDriftCount += 1;
      newInterventions.push({
        id: `int_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        entityId: h.id,
        companyName: h.companyName,
        title: `Board Review: ${alerts[0].slice(0, 72)}`,
        category: /runway|burn/i.test(alerts[0]) ? 'runway_extension' : 'margin_recovery',
        severity: 'high',
        owner: ctx.run.createdBy || 'Partner Lead',
        status: 'planned',
        driftVsVariance: 'thesis_drift',
        targetDate: new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10),
        expectedImpact: 'Reconcile structural variance vs entry underwriting and approve corrective operating plan.',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } else if (minorVariances > 0) {
      h.performanceStatus = 'operating_variance';
      operatingVarianceCount += 1;
    } else {
      h.performanceStatus = 'on_track';
      onTrackCount += 1;
    }

    h.driftAlerts = alerts;
    await savePortfolioHoldingV3(principal, h);

    findings.push({
      companyId: h.id,
      companyName: h.companyName,
      reportingStatus: h.reportingStatus,
      performanceStatus: h.performanceStatus,
      alerts,
    });
  }

  if (newInterventions.length > 0) {
    await mutatePlatformState((st) => {
      if (!st.domainData[principal.orgId]) st.domainData[principal.orgId] = {};
      const dom = st.domainData[principal.orgId];
      const prev = Array.isArray(dom.interventions) ? (dom.interventions as PortfolioIntervention[]) : [];
      dom.interventions = [...newInterventions, ...prev].slice(0, 100);
    });
  }

  const ev = await ctx.recordEvidence({
    claim: `Portfolio Drift Check across ${holdings.length} holding(s): ${thesisDriftCount} thesis drift, ${operatingVarianceCount} operating variance, ${onTrackCount} on track, ${reportingMissingCount} awaiting founder report (NOT penalized).`,
    classification: 'reported_claim',
    documentRef: `portfolio_drift_run:${ctx.run.id}`,
    excerpt: findings.map((f) => `${f.companyName}: ${f.performanceStatus} [${f.reportingStatus}]`).join(' | '),
    sourceType: 'financial_model',
    sourceReliability: 88,
    extractionMethod: 'vc-portfolio-drift-handler',
  });

  return {
    status: 'completed',
    summary: `Checked ${holdings.length} holding(s): ${thesisDriftCount} thesis drift, ${operatingVarianceCount} operating variance, ${onTrackCount} on track, ${reportingMissingCount} reporting missing (separately tracked).`,
    output: {
      holdingsChecked: holdings.length,
      reportingMissingCount,
      thesisDriftCount,
      operatingVarianceCount,
      onTrackCount,
      interventionsCreated: newInterventions.length,
      findings,
    },
    evidenceIds: [ev.id],
    claimsProduced: 1,
    claimsSupported: 1,
    toolCallsExecuted: 1,
    telemetry: { source: 'deterministic_local', tokensInput: null, tokensOutput: null, costUsd: null },
  };
}

export function registerMeridianV3Handlers(): void {
  if (handlersRegistered) return;
  registerStepHandler('vc.ingest_documents', handleIngestDocuments);
  registerStepHandler('vc.reconcile_contradictions', handleReconcileContradictions);
  registerStepHandler('vc.run_deep_diligence', handleRunDeepDiligence);
  registerStepHandler('vc.compute_financials_captable', handleComputeFinancialsCaptable);
  registerStepHandler('vc.prepare_ic_memo', handlePrepareIcMemo);
  registerStepHandler('vc.check_portfolio_drift', handleCheckPortfolioDrift);
  handlersRegistered = true;
}

registerMeridianV3Handlers();

export function buildDealDiligenceSteps(dealRoomId: string): Array<{
  stepId: string;
  handlerKey: string;
  agentId: string;
  name: string;
  dependsOn: string[];
  input: Record<string, unknown>;
}> {
  return [
    {
      stepId: 'vc_1_ingest',
      handlerKey: 'vc.ingest_documents',
      agentId: 'vc_document_reconciler',
      name: 'Ingest & Cite Deal-Room Documents',
      dependsOn: [],
      input: { dealRoomId },
    },
    {
      stepId: 'vc_2_reconcile',
      handlerKey: 'vc.reconcile_contradictions',
      agentId: 'vc_document_reconciler',
      name: 'Reconcile Deck vs P&L Contradictions',
      dependsOn: ['vc_1_ingest'],
      input: { dealRoomId },
    },
    {
      stepId: 'vc_3_diligence',
      handlerKey: 'vc.run_deep_diligence',
      agentId: 'vc_institutional_memory',
      name: 'Run Sector Diligence & Precedent Recall',
      dependsOn: ['vc_2_reconcile'],
      input: { dealRoomId },
    },
    {
      stepId: 'vc_4_financials',
      handlerKey: 'vc.compute_financials_captable',
      agentId: 'vc_financial_modeller',
      name: 'Compute Deterministic Financial Model & Cap Table',
      dependsOn: ['vc_3_diligence'],
      input: { dealRoomId },
    },
    {
      stepId: 'vc_5_memo',
      handlerKey: 'vc.prepare_ic_memo',
      agentId: 'vc_adversarial_ic',
      name: 'Prepare Editable IC Memo & Non-Binding AI Perspectives',
      dependsOn: ['vc_4_financials'],
      input: { dealRoomId },
    },
  ];
}

export type { DealRoomRecord };
