// MeridianVC — Project Ascension
// Structured Hypothesis Management, 6-Perspective Adversarial Virtual IC,
// Section-by-Section Memo Studio (8 Export Formats from 1 Verified Twin),
// Portfolio Interventions & Anti-Hindsight Decision Retrospectives.
// GOVERNANCE RULE: AI Virtual IC perspectives are explicitly labeled "AI-Simulated IC Perspective"
// and NEVER autonomously approve an investment.

import crypto from 'node:crypto';
import type { EvidenceRecord } from '@/lib/platform/types';
import type { FinancialLabResult } from './financials';
import type { SectorFrameworkAuditResult } from './frameworks';
import type { ConflictRecord } from './intakeReconciler';

// ============================================================================
// 1. STRUCTURED INVESTMENT HYPOTHESES & DRIFT VS OPERATING VARIANCE
// ============================================================================

export type HypothesisStatus = 'untested' | 'validated' | 'weakened' | 'falsified';
export type HypothesisCategory = 'market' | 'unit_economics' | 'moat' | 'gtm' | 'team' | 'exit';

export interface HypothesisTransition {
  timestamp: string;
  previousStatus: HypothesisStatus;
  newStatus: HypothesisStatus;
  rationale: string;
  actor: string;
}

export interface HypothesisRecord {
  id: string;
  orgId: string;
  entityId?: string;
  restrictedRoomId?: string;
  companyName: string;
  title: string;
  statement: string;
  category: HypothesisCategory;
  status: HypothesisStatus;
  confidencePct: number;
  falsificationCriteria: string;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  linkedMetricKey?: string;
  underwrittenTarget?: number | null;
  observedActual?: number | null;
  varianceClassification?: 'aligned' | 'operating_variance' | 'thesis_drift';
  owner: string;
  createdAt: string;
  updatedAt: string;
  history: HypothesisTransition[];
}

export interface DriftClassificationResult {
  classification: 'aligned' | 'operating_variance' | 'thesis_drift';
  recommendedHypothesisStatus: HypothesisStatus;
  severity: 'low' | 'medium' | 'critical';
  explanation: string;
}

/**
 * Distinguishes structural Thesis Drift (broken core underwriting premise) from
 * tactical Operating Variance (recoverable seasonal/execution fluctuation).
 */
export function classifyDriftVsOperatingVariance(input: {
  metricKey: 'grossMarginPct' | 'nrrPct' | 'burnMultiple' | 'momGrowthPct' | 'takeRatePct';
  underwrittenTarget: number;
  observedActual: number;
  qualitativeContext?: string;
}): DriftClassificationResult {
  const ctx = (input.qualitativeContext || '').toLowerCase();
  const structuralKeywords =
    /\b(managed service|freight brokerage|services mix|agency|pivot|disintermediat|subsidy|white-label|bridge cliff|churn spike|lost anchor)\b/.test(
      ctx
    );
  const seasonalKeywords =
    /\b(seasonality|q1 procurement|holiday|timing slip|delayed signature|one-time hiring|temporary)\b/.test(
      ctx
    );

  const delta = input.observedActual - input.underwrittenTarget;

  if (input.metricKey === 'grossMarginPct') {
    if (delta <= -10 || (delta <= -6 && structuralKeywords)) {
      return {
        classification: 'thesis_drift',
        recommendedHypothesisStatus: 'falsified',
        severity: 'critical',
        explanation: `Structural Thesis Drift: Gross margin fell ${Math.abs(Math.round(delta * 10) / 10)}pp below underwriting (${input.underwrittenTarget}% -> ${input.observedActual}%)${structuralKeywords ? ' driven by business-model mix shift' : ''}. Core software economics hypothesis is falsified.`,
      };
    }
    if (delta <= -3) {
      return {
        classification: 'operating_variance',
        recommendedHypothesisStatus: 'weakened',
        severity: 'medium',
        explanation: `Operating Variance: Gross margin dipped ${Math.abs(Math.round(delta * 10) / 10)}pp (${input.underwrittenTarget}% -> ${input.observedActual}%), recoverable via hosting/inference optimization without breaking core thesis.`,
      };
    }
  }

  if (input.metricKey === 'nrrPct') {
    if (delta <= -15 || input.observedActual < 92) {
      return {
        classification: 'thesis_drift',
        recommendedHypothesisStatus: 'falsified',
        severity: 'critical',
        explanation: `Structural Thesis Drift: NRR collapsed from ${input.underwrittenTarget}% underwritten to ${input.observedActual}%, breaking architected-retention assumptions.`,
      };
    }
    if (delta <= -5) {
      return {
        classification: 'operating_variance',
        recommendedHypothesisStatus: 'weakened',
        severity: 'medium',
        explanation: `Operating Variance: NRR softened ${Math.abs(Math.round(delta))}pp to ${input.observedActual}% while remaining net-retentive.`,
      };
    }
  }

  if (input.metricKey === 'burnMultiple') {
    if (input.observedActual >= input.underwrittenTarget * 1.75 || input.observedActual >= 2.8) {
      return {
        classification: 'thesis_drift',
        recommendedHypothesisStatus: 'falsified',
        severity: 'critical',
        explanation: `Structural Thesis Drift: Burn multiple escalated from ${input.underwrittenTarget}x to ${input.observedActual}x, violating capital efficiency underwriting.`,
      };
    }
    if (input.observedActual > input.underwrittenTarget * 1.2) {
      return {
        classification: 'operating_variance',
        recommendedHypothesisStatus: 'weakened',
        severity: 'medium',
        explanation: `Operating Variance: Burn multiple rose moderately to ${input.observedActual}x vs ${input.underwrittenTarget}x target.`,
      };
    }
  }

  if (input.metricKey === 'momGrowthPct') {
    if (delta <= -6 && structuralKeywords) {
      return {
        classification: 'thesis_drift',
        recommendedHypothesisStatus: 'falsified',
        severity: 'critical',
        explanation: `Structural Thesis Drift: Growth decelerated ${Math.abs(Math.round(delta * 10) / 10)}pp alongside structural ICP/business-model breakdown.`,
      };
    }
    if (delta < 0 && (Math.abs(delta) <= 4 || seasonalKeywords)) {
      return {
        classification: 'operating_variance',
        recommendedHypothesisStatus: 'validated',
        severity: 'low',
        explanation: `Operating Variance (Not Thesis Drift): Modest growth variance (${input.underwrittenTarget}% -> ${input.observedActual}% MoM)${seasonalKeywords ? ' consistent with procurement/seasonal timing' : ''}; underlying unit economics intact.`,
      };
    }
    if (delta <= -5) {
      return {
        classification: 'operating_variance',
        recommendedHypothesisStatus: 'weakened',
        severity: 'medium',
        explanation: `Operating Variance: Growth lagged baseline (${input.underwrittenTarget}% -> ${input.observedActual}% MoM); monitor 2 quarters before declaring thesis drift.`,
      };
    }
  }

  if (input.metricKey === 'takeRatePct') {
    if (delta <= -5 || input.observedActual < 5) {
      return {
        classification: 'thesis_drift',
        recommendedHypothesisStatus: 'falsified',
        severity: 'critical',
        explanation: `Structural Thesis Drift: Net take rate compressed to ${input.observedActual}% vs ${input.underwrittenTarget}% baseline, signaling commoditization or subsidy trap.`,
      };
    }
  }

  return {
    classification: 'aligned',
    recommendedHypothesisStatus: 'validated',
    severity: 'low',
    explanation: `Aligned with underwriting target (${input.observedActual} vs ${input.underwrittenTarget} target).`,
  };
}

// ============================================================================
// 2. 6-PERSPECTIVE ADVERSARIAL VIRTUAL IC (AI-SIMULATED, NEVER APPROVES)
// ============================================================================

export type VirtualIcLens =
  | 'growth'
  | 'downside'
  | 'technical'
  | 'market'
  | 'portfolio_construction'
  | 'commercial_operator';

export interface VirtualIcPerspective {
  id: string;
  lens: VirtualIcLens;
  title: string;
  badge: 'AI-Simulated IC Perspective';
  sourceType: 'ai_simulated_ic_perspective';
  canApproveInvestment: false;
  stance: 'SUPPORTIVE' | 'CONDITIONAL' | 'SKEPTICAL' | 'CONCERNED';
  convictionScore: number; // 0-100 analytical conviction (NOT a binding vote)
  thesisSummary: string;
  keyPoints: string[];
  challengeQuestions: string[];
  dealBreakers: string[];
  citedEvidenceIds: string[];
}

export interface VirtualIcPanelResult {
  generatedAt: string;
  companyName: string;
  sector: string;
  governanceBanner: string;
  perspectives: VirtualIcPerspective[];
  synthesis: {
    strongestBullArgument: string;
    strongestBearArgument: string;
    unresolvedConflictsCount: number;
    falsifiedHypothesesCount: number;
    analyticalReadiness: 'READY_FOR_HUMAN_IC' | 'REQUIRES_DILIGENCE_CLOSURE' | 'HIGH_RISK_FLAGS';
  };
  humanApprovalGate: {
    status: 'PENDING_HUMAN_PARTNER_VOTE';
    aiAutonomousApprovalPermitted: false;
    requiredPartnerQuorum: number;
    note: string;
  };
}

export interface DealDigitalTwinContext {
  companyName: string;
  sector: string;
  stage: string;
  geography?: string;
  fundName?: string;
  fundSizeM?: number;
  checkSizeM?: number;
  preMoneyValuationM?: number;
  pitchSummary?: string;
  claimedMoat?: string;
  evidence: EvidenceRecord[];
  conflicts: ConflictRecord[];
  hypotheses: HypothesisRecord[];
  financialLab?: FinancialLabResult | null;
  sectorAudit?: SectorFrameworkAuditResult | null;
  recalledPrecedents?: Array<{ id: string; title: string; content: string }>;
}

function pickEvidenceIds(ev: EvidenceRecord[], limit = 3): string[] {
  return ev.slice(0, limit).map((e) => e.id);
}

/**
 * Generates all 6 Adversarial Virtual IC Perspectives grounded in the company's verified twin.
 * Strictly marks every output as AI-Simulated and enforces human-only approval gate.
 */
export function generateVirtualIcPanel(ctx: DealDigitalTwinContext): VirtualIcPanelResult {
  const gm = ctx.financialLab?.metrics.grossMarginPct?.value ?? null;
  const nrr = ctx.financialLab?.metrics.nrrPct?.value ?? null;
  const growth = ctx.financialLab?.metrics.revenueGrowthPct?.value ?? null;
  const burnMult = ctx.financialLab?.metrics.burnMultiple?.value ?? null;
  const runway = ctx.financialLab?.metrics.runwayMonths?.value ?? null;
  const ltvCac = ctx.financialLab?.metrics.ltvCacRatio?.value ?? null;
  const payback = ctx.financialLab?.metrics.cacPaybackMonths?.value ?? null;
  const baseScenario = ctx.financialLab?.scenarios.find((s) => s.id === 'base');
  const upsideScenario = ctx.financialLab?.scenarios.find((s) => s.id === 'upside');
  const tam = ctx.financialLab?.marketSizing;
  const redFlags = ctx.sectorAudit?.triggeredRedFlags ?? [];
  const criticalConflicts = ctx.conflicts.filter((c) => c.severity === 'critical');
  const falsifiedHyps = ctx.hypotheses.filter((h) => h.status === 'falsified');
  const evIds = pickEvidenceIds(ctx.evidence, 4);
  const evTag = evIds.length > 0 ? `[${evIds.join(', ')}]` : '[NO_PRIMARY_EVIDENCE_LINKED]';

  const growthStance: VirtualIcPerspective['stance'] =
    (growth !== null && growth >= 100) || (nrr !== null && nrr >= 120)
      ? 'SUPPORTIVE'
      : redFlags.length >= 2
        ? 'SKEPTICAL'
        : 'CONDITIONAL';

  const downsideStance: VirtualIcPerspective['stance'] =
    criticalConflicts.length > 0 || falsifiedHyps.length > 0 || redFlags.length > 0
      ? 'CONCERNED'
      : 'SKEPTICAL';

  const techStance: VirtualIcPerspective['stance'] =
    /wrapper|first-mover|better ui|white-label/i.test(`${ctx.claimedMoat || ''} ${ctx.pitchSummary || ''}`)
      ? 'CONCERNED'
      : gm !== null && gm >= 72
        ? 'SUPPORTIVE'
        : 'CONDITIONAL';

  const marketStance: VirtualIcPerspective['stance'] =
    tam?.unsupportedTopDownTam ? 'CONCERNED' : tam?.verdict === 'CREDIBLE' ? 'SUPPORTIVE' : 'CONDITIONAL';

  const portStance: VirtualIcPerspective['stance'] =
    baseScenario?.grossMoic !== null && baseScenario?.grossMoic !== undefined && baseScenario.grossMoic >= 5
      ? 'SUPPORTIVE'
      : baseScenario?.grossMoic !== null && baseScenario?.grossMoic !== undefined && baseScenario.grossMoic < 3
        ? 'CONCERNED'
        : 'CONDITIONAL';

  const commStance: VirtualIcPerspective['stance'] =
    (payback !== null && payback <= 16) || (ltvCac !== null && ltvCac >= 3.5)
      ? 'SUPPORTIVE'
      : payback !== null && payback > 24
        ? 'CONCERNED'
        : 'CONDITIONAL';

  const perspectives: VirtualIcPerspective[] = [
    {
      id: 'vic_growth',
      lens: 'growth',
      title: 'Growth & Asymmetric Upside Champion',
      badge: 'AI-Simulated IC Perspective',
      sourceType: 'ai_simulated_ic_perspective',
      canApproveInvestment: false,
      stance: growthStance,
      convictionScore: growthStance === 'SUPPORTIVE' ? 79 : growthStance === 'CONDITIONAL' ? 62 : 41,
      thesisSummary: `Evaluates whether ${ctx.companyName} can compound into a category-defining $100M+ ARR outlier in ${ctx.sector} ${evTag}.`,
      keyPoints: [
        growth !== null
          ? `Observed YoY ARR growth of ${growth}% ${growth >= 100 ? 'supports top-decile compounding velocity.' : 'requires expansion acceleration to clear power-law scale.'}`
          : 'YoY ARR growth is currently Unknown — must verify audited trailing 4-quarter revenue progression.',
        nrr !== null
          ? `Net Revenue Retention at ${nrr}% ${nrr >= 120 ? 'demonstrates strong land-and-expand flywheel.' : 'limits organic net compounding without high new-logo velocity.'}`
          : 'NRR is undisclosed; request cohort expansion schedule to underwrite upside.',
        upsideScenario?.exitValuationM
          ? `Upside scenario reaches $${upsideScenario.exitValuationM}M EV (${upsideScenario.grossMoic}x Gross / ${upsideScenario.netMoic}x Net MOIC).`
          : 'Exit upside remains unmodeled until ARR and cap-table entry terms are verified.',
      ],
      challengeQuestions: [
        'What second-act product module doubles ACV within existing accounts over the next 24 months?',
        'Which distribution wedge allows non-linear expansion without linear AE headcount scaling?',
      ],
      dealBreakers: [
        'Growth solely driven by unsustainable discounting or non-recurring services.',
      ],
      citedEvidenceIds: evIds,
    },
    {
      id: 'vic_downside',
      lens: 'downside',
      title: 'Downside & Capital Preservation Bear',
      badge: 'AI-Simulated IC Perspective',
      sourceType: 'ai_simulated_ic_perspective',
      canApproveInvestment: false,
      stance: downsideStance,
      convictionScore: downsideStance === 'CONCERNED' ? 28 : 48,
      thesisSummary: `Stress-tests capital impairment pathways, document contradictions (${ctx.conflicts.length}), and margin/liquidity traps ${evTag}.`,
      keyPoints: [
        ctx.conflicts.length > 0
          ? `CRITICAL: ${ctx.conflicts.length} cross-document discrepancy(ies) detected (e.g., ${ctx.conflicts[0].explanation}). Do not proceed to term sheet until audited reconciliation is signed.`
          : 'No cross-document metric conflicts currently logged, but verify unaudited disclosures.',
        burnMult !== null
          ? `Burn multiple stands at ${burnMult}x${runway !== null ? ` with ${runway} months runway` : ''}.`
          : `Burn multiple is Unknown${runway !== null ? ` (runway: ${runway}m)` : ' and runway is Unknown'} — opaque cash burn is a primary capital-loss predictor.`,
        ctx.recalledPrecedents && ctx.recalledPrecedents.length > 0
          ? `Institutional Precedent Warning: "${ctx.recalledPrecedents[0].title}" highlights historical loss patterns relevant to this deal.`
          : 'Verify no structural similarity to prior written-off margin-drift holdings.',
      ],
      challengeQuestions: [
        'If ARR growth slows by 50% next year, what is the exact cost-cut plan to achieve default-alive status?',
        'Reconcile every discrepancy between pitch deck slides and GAAP P&L CSV line by line.',
      ],
      dealBreakers: [
        ...ctx.conflicts.map((c) => `Unresolved ${c.metricLabel} conflict (${c.docA.formatted} vs ${c.docB.formatted}).`),
        ...redFlags.filter((r) => r.severity === 'critical').map((r) => `${r.label}: ${r.detail}`),
        ...(ctx.conflicts.length === 0 && redFlags.length === 0
          ? ['Omission of bank-reconciled cash/burn statements prior to signing.']
          : []),
      ],
      citedEvidenceIds: evIds,
    },
    {
      id: 'vic_technical',
      lens: 'technical',
      title: 'Technical & Architecture Diligence Lead',
      badge: 'AI-Simulated IC Perspective',
      sourceType: 'ai_simulated_ic_perspective',
      canApproveInvestment: false,
      stance: techStance,
      convictionScore: techStance === 'SUPPORTIVE' ? 76 : techStance === 'CONDITIONAL' ? 58 : 34,
      thesisSummary: `Audits architectural defensibility, COGS scalability, and immunity to frontier-model or incumbent commoditization ${evTag}.`,
      keyPoints: [
        gm !== null
          ? `Gross margin of ${gm}% ${gm >= 72 ? 'supports scalable software/AI architecture.' : 'signals elevated GPU inference, human-in-the-loop QA, or manual ops burden.'}`
          : 'Gross margin is Unknown — cannot verify inference/hosting cost structure.',
        ctx.claimedMoat
          ? `Claimed moat ("${ctx.claimedMoat.slice(0, 140)}") must be validated via technical architecture review and customer switching-cost interviews.`
          : 'No structural moat documented; explicitly test proprietary IP, data graph, or workflow lock-in.',
        `Sector-specific technical gate (${ctx.sectorAudit?.frameworkName || ctx.sector}): audit core system-of-record dependencies and security posture.`,
      ],
      challengeQuestions: [
        'Are 100% of compute/inference/QA engineering costs allocated inside COGS rather than capitalized in R&D?',
        'Walk through the proprietary data or systems moat that survives a 10x drop in generic model pricing.',
      ],
      dealBreakers: [
        'Thin UI wrapper over third-party APIs with zero proprietary evaluation data or workflow lock-in.',
      ],
      citedEvidenceIds: evIds,
    },
    {
      id: 'vic_market',
      lens: 'market',
      title: 'Market Structure & Competitive Strategist',
      badge: 'AI-Simulated IC Perspective',
      sourceType: 'ai_simulated_ic_perspective',
      canApproveInvestment: false,
      stance: marketStance,
      convictionScore: marketStance === 'SUPPORTIVE' ? 75 : marketStance === 'CONDITIONAL' ? 56 : 32,
      thesisSummary: `Reconciles bottom-up buyer×ACV addressable market against top-down vendor claims and competitive pricing power ${evTag}.`,
      keyPoints: [
        tam
          ? `${tam.verdict}: ${tam.explanation}`
          : 'Bottom-up TAM model not yet populated — reject third-party top-down market size quotes until verified.',
        `Geography (${ctx.geography || 'Global'}) and stage (${ctx.stage}) require clear budget-owner willingness to pay without hitting local pricing walls.`,
        'Map incumbent response timelines and buyer switching friction across top 3 competitive alternatives.',
      ],
      challengeQuestions: [
        'How many verifiable target accounts exist today with an active budget line item matching your ACV?',
        'In competitive bake-offs over the last 6 months, what was your win rate and primary loss reason?',
      ],
      dealBreakers: [
        'Bottom-up addressable market below $250M with no credible adjacent expansion path.',
      ],
      citedEvidenceIds: evIds,
    },
    {
      id: 'vic_portfolio',
      lens: 'portfolio_construction',
      title: 'Portfolio Construction & Fund Economist',
      badge: 'AI-Simulated IC Perspective',
      sourceType: 'ai_simulated_ic_perspective',
      canApproveInvestment: false,
      stance: portStance,
      convictionScore: portStance === 'SUPPORTIVE' ? 77 : portStance === 'CONDITIONAL' ? 60 : 37,
      thesisSummary: `Evaluates entry ownership, multi-round dilution, follow-on reserve burden, and power-law fund-returner math ${evTag}.`,
      keyPoints: [
        ctx.financialLab?.capTable.valid
          ? `Entry ownership ${ctx.financialLab.capTable.entryOwnershipPct}% dilutes to ${ctx.financialLab.capTable.finalOwnershipPct}% (${ctx.financialLab.capTable.totalDilutionPct}% total dilution) across modeled follow-on rounds ($${ctx.financialLab.capTable.totalFundInvestedM}M total capital).`
          : 'Cap table entry terms missing — model pre-money, check size, and Series B/C dilution before IC vote.',
        baseScenario?.netMoic !== null && baseScenario?.netMoic !== undefined
          ? `Base case projects ${baseScenario.grossMoic}x Gross / ${baseScenario.netMoic}x Net MOIC (${baseScenario.netIrrPct}% Net IRR) at $${baseScenario.exitValuationM}M exit.`
          : 'Return distribution unmodeled pending verified ARR and entry terms.',
        `Assess sector correlation with existing ${ctx.fundName || 'fund'} holdings and reserve capacity needed to defend pro-rata.`,
      ],
      challengeQuestions: [
        'What exit valuation is required for this single position to return 1.0x of total fund size after dilution?',
        'How much follow-on reserve capital must be earmarked over the next 2 rounds to hold target ownership?',
      ],
      dealBreakers: [
        'Entry valuation compresses ownership so severely that even a top-decile exit fails to move fund TVPI.',
      ],
      citedEvidenceIds: evIds,
    },
    {
      id: 'vic_operator',
      lens: 'commercial_operator',
      title: 'Commercial Operator & GTM Executive',
      badge: 'AI-Simulated IC Perspective',
      sourceType: 'ai_simulated_ic_perspective',
      canApproveInvestment: false,
      stance: commStance,
      convictionScore: commStance === 'SUPPORTIVE' ? 78 : commStance === 'CONDITIONAL' ? 59 : 36,
      thesisSummary: `Audits sales repeatability, CAC payback, procurement friction, and post-sale customer deployment velocity ${evTag}.`,
      keyPoints: [
        ltvCac !== null && payback !== null
          ? `Unit GTM economics: LTV:CAC ${ltvCac}x with ${payback}-month gross-margin CAC payback.`
          : `GTM unit economics incomplete (LTV:CAC=${ltvCac ?? 'Unknown'}, Payback=${payback ?? 'Unknown'}) — require S&M funnel cohort data.`,
        'Separate founder-led hero deals from quota-carrying AE productivity and inbound/outbound pipeline coverage.',
        'Reference check 3 active production customers and 2 churned/lost prospects directly (backchannel).',
      ],
      challengeQuestions: [
        'What is median sales cycle length from first call to live production billing, and where do deals stall?',
        'Show quota attainment across every non-founder sales rep hired in the last 12 months.',
      ],
      dealBreakers: [
        'Zero non-founder sales repeatability combined with >24 month CAC payback.',
      ],
      citedEvidenceIds: evIds,
    },
  ];

  const analyticalReadiness: VirtualIcPanelResult['synthesis']['analyticalReadiness'] =
    criticalConflicts.length > 0 || falsifiedHyps.length > 0
      ? 'HIGH_RISK_FLAGS'
      : ctx.conflicts.length > 0 || redFlags.length > 0 || (ctx.financialLab?.unknownMetricKeys.length ?? 0) > 6
        ? 'REQUIRES_DILIGENCE_CLOSURE'
        : 'READY_FOR_HUMAN_IC';

  return {
    generatedAt: new Date().toISOString(),
    companyName: ctx.companyName,
    sector: ctx.sector,
    governanceBanner:
      'AI-Simulated IC Perspective — Analytical challenge only. AI NEVER autonomously approves an investment; formal Human Partner IC Vote & Quorum is mandatory.',
    perspectives,
    synthesis: {
      strongestBullArgument: perspectives[0].keyPoints[0],
      strongestBearArgument: perspectives[1].keyPoints[0],
      unresolvedConflictsCount: ctx.conflicts.length,
      falsifiedHypothesesCount: falsifiedHyps.length,
      analyticalReadiness,
    },
    humanApprovalGate: {
      status: 'PENDING_HUMAN_PARTNER_VOTE',
      aiAutonomousApprovalPermitted: false,
      requiredPartnerQuorum: 2,
      note: 'Record binding partner votes in the Partner IC Voting Ledger. Virtual IC outputs are strictly advisory.',
    },
  };
}

// ============================================================================
// 3. SECTION-BY-SECTION MEMO STUDIO & 8 EXPORT FORMATS FROM 1 VERIFIED TWIN
// ============================================================================

export type MemoSectionId =
  | 'executive_summary'
  | 'thesis_and_hypotheses'
  | 'market_and_tam'
  | 'product_and_moat'
  | 'financials_and_unit_economics'
  | 'risks_and_conflicts'
  | 'deal_terms_and_fund_math'
  | 'diligence_plan_and_ic_gate';

export interface MemoSection {
  id: MemoSectionId;
  title: string;
  content: string;
  version: number;
  lastRegeneratedAt: string;
  provenanceTags: string[];
}

export type ExportFormatId =
  | 'one_page_brief'
  | 'detailed_memo'
  | 'partner_briefing'
  | 'ic_deck_outline'
  | 'founder_questions'
  | 'diligence_checklist'
  | 'portfolio_review'
  | 'quarterly_lp_update';

export interface ExportFormatDefinition {
  id: ExportFormatId;
  label: string;
  audience: string;
  description: string;
}

export const EXPORT_FORMATS: ExportFormatDefinition[] = [
  { id: 'one_page_brief', label: '1-Page Executive Brief', audience: 'Managing Partners', description: 'Tight 1-page decision summary, key numbers, conflicts, and IC readiness.' },
  { id: 'detailed_memo', label: 'Detailed IC Investment Memo', audience: 'Full Investment Committee', description: 'Complete 8-section institutional IC memo with provenance and Virtual IC critiques.' },
  { id: 'partner_briefing', label: 'Partner Pre-Read Briefing', audience: 'Monday Partner Meeting', description: 'Debate agenda, bull vs bear clash points, and unresolved diligence blockers.' },
  { id: 'ic_deck_outline', label: 'IC Deck Outline', audience: 'Deal Team / IC Presentation', description: '10-slide structured IC deck outline tied to verified metrics and evidence IDs.' },
  { id: 'founder_questions', label: 'Founder Diligence Questions', audience: 'Founder / Management Call', description: 'Dynamic sector-specific questions triggered by conflicts and missing disclosures.' },
  { id: 'diligence_checklist', label: 'Sector Diligence Checklist', audience: 'Associate / VDR Team', description: 'Sector-calibrated checklist separating covered vs missing VDR items.' },
  { id: 'portfolio_review', label: 'Portfolio Review Packet', audience: 'Quarterly Portfolio Ops', description: 'Underwriting hypothesis status, thesis drift vs variance audit, and interventions.' },
  { id: 'quarterly_lp_update', label: 'Quarterly LP Update Excerpt', audience: 'Limited Partners (LPs)', description: 'Institutional LP-safe company summary with strict reported/calculated separation.' },
];

export function generateSingleMemoSection(
  ctx: DealDigitalTwinContext,
  sectionId: MemoSectionId,
  virtualIc?: VirtualIcPanelResult,
  customDirective?: string,
  prevVersion = 0
): MemoSection {
  const now = new Date().toISOString();
  const fin = ctx.financialLab;
  const fw = ctx.sectorAudit;
  const directiveNote = customDirective?.trim()
    ? `\n\n_Custom Regeneration Focus:_ ${customDirective.trim()}`
    : '';

  const fmtMetric = (key: string): string => {
    const m = fin?.metrics[key];
    if (!m) return 'Unknown [UNKNOWN]';
    const tag =
      m.provenance === 'independently_calculated'
        ? '[VERIFIED/CALCULATED]'
        : m.provenance === 'company_reported'
          ? '[REPORTED]'
          : '[UNKNOWN]';
    return `${m.formatted} ${tag}`;
  };

  switch (sectionId) {
    case 'executive_summary':
      return {
        id: sectionId,
        title: '1. Executive Summary & IC Readiness',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: ['VERIFIED', 'REPORTED', 'AI-SIMULATED'],
        content: [
          `**Company:** ${ctx.companyName} | **Sector:** ${fw?.frameworkName || ctx.sector} | **Stage:** ${ctx.stage} | **Geography:** ${ctx.geography || 'Global'}`,
          `**Analytical Readiness:** ${virtualIc?.synthesis.analyticalReadiness || 'UNDER_REVIEW'} (${ctx.conflicts.length} active doc conflicts, ${ctx.evidence.length} provenance records linked).`,
          `**Headline Metrics:** YoY Growth ${fmtMetric('revenueGrowthPct')} · Gross Margin ${fmtMetric('grossMarginPct')} · NRR ${fmtMetric('nrrPct')} · Burn Multiple ${fmtMetric('burnMultiple')} · Runway ${fmtMetric('runwayMonths')}.`,
          ctx.pitchSummary ? `**Summary:** ${ctx.pitchSummary}` : '',
          `**Governance Gate:** AI Virtual IC provides analytical stress-testing only; binding investment approval requires formal Human Partner IC Vote.`,
        ]
          .filter(Boolean)
          .join('\n') + directiveNote,
      };

    case 'thesis_and_hypotheses':
      return {
        id: sectionId,
        title: '2. Core Investment Thesis & Falsifiable Hypotheses',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: ['HYPOTHESIS_LEDGER'],
        content:
          ctx.hypotheses.length > 0
            ? ctx.hypotheses
                .map(
                  (h, i) =>
                    `${i + 1}. **[${h.status.toUpperCase()}] ${h.title}** (${h.category}, confidence ${h.confidencePct}%): ${h.statement}\n   - _Falsification Criteria:_ ${h.falsificationCriteria}`
                )
                .join('\n') + directiveNote
            : `No structured investment hypotheses logged yet for ${ctx.companyName}. Add at least 3 falsifiable hypotheses (Market, Unit Economics, Moat) prior to IC vote.${directiveNote}`,
      };

    case 'market_and_tam':
      return {
        id: sectionId,
        title: '3. Market Structure & Bottom-Up vs Top-Down TAM',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: [fin?.marketSizing.bottomUpTamM ? 'CALCULATED' : 'UNKNOWN'],
        content: [
          fin?.marketSizing
            ? `**TAM Audit Verdict:** ${fin.marketSizing.verdict}\n- **Claimed Top-Down TAM:** ${fin.marketSizing.claimedTopDownTamB !== null ? `$${fin.marketSizing.claimedTopDownTamB}B [REPORTED]` : 'Not claimed'}\n- **Bottom-Up Addressable TAM:** ${fin.marketSizing.bottomUpTamM !== null ? `$${fin.marketSizing.bottomUpTamM}M [CALCULATED]` : 'Unknown [UNKNOWN]'}\n- **Bottom-Up SAM / SOM:** ${fin.marketSizing.bottomUpSamM !== null ? `$${fin.marketSizing.bottomUpSamM}M` : 'Unknown'} / ${fin.marketSizing.bottomUpSomM !== null ? `$${fin.marketSizing.bottomUpSomM}M` : 'Unknown'}\n- **Inflation Ratio:** ${fin.marketSizing.inflationRatio !== null ? `${fin.marketSizing.inflationRatio}x` : 'N/A'}\n- **Assessment:** ${fin.marketSizing.explanation}`
            : 'Bottom-up market sizing inputs not yet provided — explicitly marked Unknown.',
          `**Valuation Basis (${fw?.frameworkName || ctx.sector}):** ${fw?.valuationBasis || 'ARR / Contribution Multiple'}.`,
        ].join('\n') + directiveNote,
      };

    case 'product_and_moat':
      return {
        id: sectionId,
        title: '4. Product Architecture & Structural Defensibility',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: ['SECTOR_FRAMEWORK'],
        content: [
          `**Claimed Moat:** ${ctx.claimedMoat || 'Undisclosed [UNKNOWN]'}`,
          `**Sector Red Flags (${fw?.triggeredRedFlags.length ?? 0} triggered):**`,
          ...(fw && fw.triggeredRedFlags.length > 0
            ? fw.triggeredRedFlags.map((r) => `- **[${r.severity.toUpperCase()}] ${r.label}:** ${r.detail}`)
            : ['- None currently triggered against disclosed inputs (verify unknown KPIs).']),
          ...(ctx.recalledPrecedents && ctx.recalledPrecedents.length > 0
            ? [
                '**Institutional Memory Precedents:**',
                ...ctx.recalledPrecedents.slice(0, 2).map((p) => `- _${p.title}:_ ${p.content}`),
              ]
            : []),
        ].join('\n') + directiveNote,
      };

    case 'financials_and_unit_economics':
      return {
        id: sectionId,
        title: '5. Financial Intelligence & Unit Economics (Inspectable Formulas)',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: ['CALCULATED', 'REPORTED', 'UNKNOWN'],
        content: [
          `- **YoY ARR Growth:** ${fmtMetric('revenueGrowthPct')}`,
          `- **Gross Margin:** ${fmtMetric('grossMarginPct')}`,
          `- **Contribution Margin:** ${fmtMetric('contributionMarginPct')}`,
          `- **EBITDA / Margin:** ${fmtMetric('ebitdaM')} / ${fmtMetric('ebitdaMarginPct')}`,
          `- **Monthly Net Burn / Runway:** ${fmtMetric('monthlyBurnK')} / ${fmtMetric('runwayMonths')}`,
          `- **Burn Multiple:** ${fmtMetric('burnMultiple')}`,
          `- **CAC / LTV / LTV:CAC / Payback:** ${fmtMetric('cacUsd')} / ${fmtMetric('ltvUsd')} / ${fmtMetric('ltvCacRatio')} / ${fmtMetric('cacPaybackMonths')}`,
          `- **NRR / GRR:** ${fmtMetric('nrrPct')} / ${fmtMetric('grrPct')}`,
          `- **Cash Conversion Cycle / Break-Even ARR:** ${fmtMetric('workingCapitalDays')} / ${fmtMetric('breakEvenArrM')}`,
          fin && fin.variances.length > 0
            ? `\n**Reported vs Calculated Variances:**\n${fin.variances.map((v) => `- ${v.explanation}`).join('\n')}`
            : '',
        ]
          .filter(Boolean)
          .join('\n') + directiveNote,
      };

    case 'risks_and_conflicts':
      return {
        id: sectionId,
        title: '6. Cross-Document Conflicts, Risks & Adversarial Virtual IC',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: ['CONFLICT_AUDIT', 'AI-SIMULATED'],
        content: [
          `**Document Discrepancies (${ctx.conflicts.length}):**`,
          ...(ctx.conflicts.length > 0
            ? ctx.conflicts.map(
                (c) =>
                  `- **[${c.severity.toUpperCase()}] ${c.metricLabel}:** ${c.docA.title} (${c.docA.formatted}) vs ${c.docB.title} (${c.docB.formatted}) — Truth anchor: ${c.recommendedTruthSource}.`
              )
            : ['- No cross-document conflicts detected across ingested documents.']),
          '',
          '**AI-Simulated 6-Perspective Virtual IC Summary (Advisory Only):**',
          ...(virtualIc
            ? virtualIc.perspectives.map(
                (p) => `- **${p.title} [${p.stance} · ${p.convictionScore}/100]:** ${p.keyPoints[0]}`
              )
            : ['- Generate Virtual IC panel to populate 6 adversarial perspectives.']),
        ].join('\n') + directiveNote,
      };

    case 'deal_terms_and_fund_math':
      return {
        id: sectionId,
        title: '7. Deal Terms, Multi-Round Dilution & Power-Law Exit Scenarios',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: ['CAP_TABLE_MODEL'],
        content: [
          fin?.capTable.valid
            ? `**Cap Table Ownership:** Entry ${fin.capTable.entryOwnershipPct}% -> Exit ${fin.capTable.finalOwnershipPct}% (${fin.capTable.totalDilutionPct}% dilution across ${fin.capTable.rounds.length} round(s), $${fin.capTable.totalFundInvestedM}M total capital).`
            : 'Cap table dilution not yet modeled (enter check size & pre-money valuation).',
          ...(fin?.scenarios ?? []).map(
            (s) =>
              `- **${s.label} (${s.arrCagrPct}% CAGR, ${s.exitMultiple}x Exit):** Terminal ARR ${s.terminalArrM !== null ? `$${s.terminalArrM}M` : 'Unknown'} -> EV ${s.exitValuationM !== null ? `$${s.exitValuationM}M` : 'Unknown'} -> Gross ${s.grossMoic !== null ? `${s.grossMoic}x` : 'Unknown'} / Net ${s.netMoic !== null ? `${s.netMoic}x` : 'Unknown'} (${s.netIrrPct !== null ? `${s.netIrrPct}% Net IRR` : 'Unknown'}).`
          ),
        ].join('\n') + directiveNote,
      };

    case 'diligence_plan_and_ic_gate':
    default:
      return {
        id: 'diligence_plan_and_ic_gate',
        title: '8. Open Diligence Questions & Human Partner IC Gate',
        version: prevVersion + 1,
        lastRegeneratedAt: now,
        provenanceTags: ['HUMAN_IC_GATE'],
        content: [
          '**Priority Founder Diligence Questions:**',
          ...(fw?.founderDiligenceQuestions.slice(0, 5).map((q, i) => `${i + 1}. ${q}`) ?? [
            '1. Provide audited P&L CSV and customer cohort retention schedule.',
          ]),
          '',
          '**Binding Human Partner IC Gate:**',
          '- Status: **PENDING HUMAN PARTNER VOTE** (`aiAutonomousApprovalPermitted: false`).',
          '- Required Actions: Resolve critical document conflicts, verify unknown KPIs, and record Partner IC quorum votes.',
        ].join('\n') + directiveNote,
      };
  }
}

export function generateAllMemoSections(
  ctx: DealDigitalTwinContext,
  virtualIc?: VirtualIcPanelResult
): MemoSection[] {
  const order: MemoSectionId[] = [
    'executive_summary',
    'thesis_and_hypotheses',
    'market_and_tam',
    'product_and_moat',
    'financials_and_unit_economics',
    'risks_and_conflicts',
    'deal_terms_and_fund_math',
    'diligence_plan_and_ic_gate',
  ];
  return order.map((id) => generateSingleMemoSection(ctx, id, virtualIc));
}

/**
 * Derives any of the 8 institutional export formats deterministically from ONE verified Deal Digital Twin.
 */
export function buildExportArtifact(
  ctx: DealDigitalTwinContext,
  format: ExportFormatId,
  sections: MemoSection[],
  virtualIc: VirtualIcPanelResult,
  interventions: PortfolioIntervention[] = []
): { format: ExportFormatId; label: string; filename: string; markdown: string } {
  const def = EXPORT_FORMATS.find((f) => f.id === format) ?? EXPORT_FORMATS[0];
  const slug = ctx.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'deal';
  const fin = ctx.financialLab;
  const fw = ctx.sectorAudit;

  const getSec = (id: MemoSectionId) => sections.find((s) => s.id === id)?.content || '';

  let markdown = '';

  switch (format) {
    case 'one_page_brief':
      markdown = [
        `# 1-Page Executive Investment Brief — ${ctx.companyName}`,
        `_${ctx.fundName || 'Meridian Capital Partners'} · ${fw?.frameworkName || ctx.sector} · ${ctx.stage} · Generated ${new Date().toISOString().slice(0, 10)}_`,
        '',
        `> **Governance Notice:** ${virtualIc.governanceBanner}`,
        '',
        '## Deal Snapshot',
        getSec('executive_summary'),
        '',
        '## Key Financial Facts (Zero Fabrication)',
        getSec('financials_and_unit_economics'),
        '',
        '## Top Conflicts & Bear Case',
        `- **Active Document Conflicts:** ${ctx.conflicts.length}`,
        `- **Strongest Bull:** ${virtualIc.synthesis.strongestBullArgument}`,
        `- **Strongest Bear:** ${virtualIc.synthesis.strongestBearArgument}`,
        '',
        '## Required Next Step',
        'Human Partner IC quorum vote required after closing open VDR items.',
      ].join('\n');
      break;

    case 'detailed_memo':
      markdown = [
        `# Institutional Investment Committee Memo — ${ctx.companyName}`,
        `_${ctx.fundName || 'Meridian Capital Partners'} · Sector Framework: ${fw?.frameworkName || ctx.sector} · Evidence Linked: ${ctx.evidence.length}_`,
        '',
        `> **Governance Notice:** ${virtualIc.governanceBanner}`,
        '',
        ...sections.flatMap((s) => [`## ${s.title}`, s.content, '']),
        '## Linked Provenance Evidence Ledger',
        ...(ctx.evidence.length > 0
          ? ctx.evidence.map((e) => `- **[${e.id}]** (${e.classification}, ${e.documentRef}): ${e.claim}`)
          : ['- No primary evidence records persisted yet.']),
      ].join('\n');
      break;

    case 'partner_briefing':
      markdown = [
        `# Partner Pre-Read Briefing — ${ctx.companyName}`,
        `**Readiness:** ${virtualIc.synthesis.analyticalReadiness} | **Conflicts:** ${ctx.conflicts.length} | **Falsified Hypotheses:** ${virtualIc.synthesis.falsifiedHypothesesCount}`,
        '',
        `> ${virtualIc.governanceBanner}`,
        '',
        '## 6-Perspective Adversarial Virtual IC Matrix (AI-Simulated)',
        ...virtualIc.perspectives.map(
          (p) =>
            `### ${p.title} — ${p.stance} (${p.convictionScore}/100)\n- **Summary:** ${p.thesisSummary}\n- **Key Challenge:** ${p.challengeQuestions[0]}\n- **Deal-Breaker:** ${p.dealBreakers[0] || 'None flagged'}`
        ),
        '',
        '## Decisions Required from Human Partners Today',
        '1. Confirm whether cross-document discrepancies block term sheet issuance.',
        '2. Assign Partner Lead to validate falsifiable hypotheses before quorum vote.',
      ].join('\n');
      break;

    case 'ic_deck_outline':
      markdown = [
        `# IC Presentation Deck Outline (10 Slides) — ${ctx.companyName}`,
        '',
        `1. **Slide 1 — Cover & Mandate Fit:** ${ctx.companyName} (${fw?.frameworkName || ctx.sector}, ${ctx.stage}) · Analytical Readiness: ${virtualIc.synthesis.analyticalReadiness}.`,
        `2. **Slide 2 — Executive Verdict & Human IC Gate:** AI-Simulated Virtual IC challenges vs Human Partner Vote checklist.`,
        `3. **Slide 3 — Bottom-Up TAM Reality Check:** ${fin?.marketSizing.verdict || 'UNKNOWN'} (${fin?.marketSizing.bottomUpTamM ? `$${fin.marketSizing.bottomUpTamM}M bottom-up` : 'bottom-up inputs pending'}).`,
        `4. **Slide 4 — Product Architecture & Structural Moat:** ${ctx.claimedMoat || 'Verify defensibility'}.`,
        `5. **Slide 5 — Verified Financials vs Reported Deck Claims:** ${ctx.conflicts.length} conflict(s) reconciled; GM ${fin?.metrics.grossMarginPct?.formatted || 'Unknown'}.`,
        `6. **Slide 6 — Sector KPI Scorecard (${fw?.frameworkName || ctx.sector}):** Coverage ${fw?.coveragePct ?? 0}%, ${fw?.triggeredRedFlags.length ?? 0} red flag(s).`,
        `7. **Slide 7 — Core Falsifiable Hypotheses (${ctx.hypotheses.length}):** Status breakdown across market, unit economics, and moat.`,
        `8. **Slide 8 — Multi-Round Cap Table & 5x5 MOIC/IRR Matrix:** Entry ${fin?.capTable.entryOwnershipPct ?? 'Unknown'}% -> Exit ${fin?.capTable.finalOwnershipPct ?? 'Unknown'}%.`,
        `9. **Slide 9 — 6-Perspective Adversarial Bear Risks & Precedents:** Key failure modes and institutional memory precedents.`,
        `10. **Slide 10 — Open Diligence Plan & Term-Sheet Conditions:** Founder questions and closing conditions.`,
      ].join('\n');
      break;

    case 'founder_questions':
      markdown = [
        `# Dynamic Founder Diligence Questions — ${ctx.companyName}`,
        `_Generated from ${fw?.frameworkName || ctx.sector} framework, ${ctx.conflicts.length} conflict(s), and ${fin?.unknownMetricKeys.length ?? 0} undisclosed metrics._`,
        '',
        ...(ctx.conflicts.length > 0
          ? [
              '## Priority 1: Mandatory Reconciliation of Document Conflicts',
              ...ctx.conflicts.map(
                (c, i) =>
                  `${i + 1}. **${c.metricLabel} Discrepancy:** ${c.docA.title} states ${c.docA.formatted}, while ${c.docB.title} yields ${c.docB.formatted}. Please provide audited backing reconciling the ${c.deltaAbs} ${c.metricKey.includes('Pct') ? 'pp' : ''} gap.`
              ),
              '',
            ]
          : []),
        '## Priority 2: Sector-Specific & Disclosure Questions',
        ...(fw?.founderDiligenceQuestions.map((q, i) => `${i + 1}. ${q}`) ?? []),
        '',
        '## Priority 3: Adversarial IC Challenge Questions',
        ...virtualIc.perspectives.map((p, i) => `${i + 1}. _(${p.lens})_ ${p.challengeQuestions[0]}`),
      ].join('\n');
      break;

    case 'diligence_checklist':
      markdown = [
        `# Sector Diligence Checklist — ${ctx.companyName} (${fw?.frameworkName || ctx.sector})`,
        `**KPI Coverage:** ${fw?.coveragePct ?? 0}% | **Valuation Basis:** ${fw?.valuationBasis || 'N/A'}`,
        '',
        '## Required Diligence Workstreams',
        ...(fw?.diligenceChecklist.map(
          (c) =>
            `- [${c.status === 'covered' ? 'x' : ' '}] **${c.title}** (${c.criticality.toUpperCase()} · ${c.category}) — _Evidence:_ ${c.evidenceRequired}`
        ) ?? []),
        '',
        '## Missing / Unknown Financial Inputs',
        ...(fin && fin.unknownMetricKeys.length > 0
          ? fin.unknownMetricKeys.map((k) => `- [ ] Disclose inputs required to verify \`${k}\` (${fin.metrics[k]?.note || 'missing'})`)
          : ['- All tracked Financial Lab inputs verified or reported.']),
      ].join('\n');
      break;

    case 'portfolio_review':
      markdown = [
        `# Post-Investment Portfolio Review Packet — ${ctx.companyName}`,
        `_Derived from verified Deal/Portfolio Digital Twin (${new Date().toISOString().slice(0, 10)})_`,
        '',
        '## Underwriting Hypothesis Ledger (Drift vs Operating Variance)',
        ...(ctx.hypotheses.length > 0
          ? ctx.hypotheses.map(
              (h) =>
                `- **[${h.status.toUpperCase()}] ${h.title}** (Variance: ${h.varianceClassification || 'unclassified'}) — Target: ${h.underwrittenTarget ?? 'N/A'} vs Actual: ${h.observedActual ?? 'N/A'}`
            )
          : ['- No post-investment hypotheses linked yet.']),
        '',
        '## Active Portfolio Interventions',
        ...(interventions.length > 0
          ? interventions.map(
              (iv) =>
                `- **[${iv.status.toUpperCase()}] ${iv.title}** (Owner: ${iv.owner}, Type: ${iv.driftVsVariance}) — Expected: ${iv.expectedImpact}${iv.observedOutcome ? ` | Observed: ${iv.observedOutcome}` : ''}`
            )
          : ['- No interventions logged yet.']),
      ].join('\n');
      break;

    case 'quarterly_lp_update':
    default:
      markdown = [
        `# Quarterly LP Update Excerpt — ${ctx.companyName}`,
        `_Confidential · ${ctx.fundName || 'Meridian Capital Partners'} · Strictly Provenance-Labeled_`,
        '',
        `- **Company & Mandate:** ${ctx.companyName} (${fw?.frameworkName || ctx.sector}, ${ctx.stage})`,
        `- **Verified / Reported Performance:** YoY Growth ${fin?.metrics.revenueGrowthPct?.formatted || 'Unknown'} (${fin?.metrics.revenueGrowthPct?.provenance || 'unknown'}) · Gross Margin ${fin?.metrics.grossMarginPct?.formatted || 'Unknown'} (${fin?.metrics.grossMarginPct?.provenance || 'unknown'}) · NRR ${fin?.metrics.nrrPct?.formatted || 'Unknown'} · Runway ${fin?.metrics.runwayMonths?.formatted || 'Unknown'}.`,
        `- **Ownership & Carrying Outlook:** Modeled Ownership ${fin?.capTable.finalOwnershipPct !== null && fin?.capTable.finalOwnershipPct !== undefined ? `${fin.capTable.finalOwnershipPct}%` : 'Pending entry verification'}.`,
        `- **Governance & Audit Discipline:** All metrics distinguish independently calculated P&L figures from company-reported numbers; undisclosed metrics are reported as Unknown.`,
      ].join('\n');
      break;
  }

  return {
    format,
    label: def.label,
    filename: `${slug}-${format.replace(/_/g, '-')}.md`,
    markdown,
  };
}

// ============================================================================
// 4. PORTFOLIO INTERVENTIONS & ANTI-HINDSIGHT DECISION RETROSPECTIVES
// ============================================================================

export type InterventionStatus = 'planned' | 'in_progress' | 'delivered' | 'verified_outcome' | 'stalled';

export interface PortfolioIntervention {
  id: string;
  orgId: string;
  entityId?: string;
  companyName: string;
  title: string;
  category:
    | 'margin_recovery'
    | 'runway_extension'
    | 'gtm_hiring'
    | 'pricing_reset'
    | 'governance'
    | 'customer_intros';
  severity: 'high' | 'medium' | 'low';
  owner: string;
  status: InterventionStatus;
  driftVsVariance: 'thesis_drift' | 'operating_variance';
  targetDate: string;
  deliveredAt?: string;
  expectedImpact: string;
  observedOutcome?: string;
  createdAt: string;
  updatedAt: string;
}

export type RetrospectiveOutcomeStatus =
  | 'PENDING'
  | 'OUTPERFORMING'
  | 'ON_TRACK'
  | 'UNDERPERFORMING'
  | 'WRITTEN_OFF';

export type RetrospectiveQuadrant =
  | 'Earned Success (Good Process + Good Outcome)'
  | 'Unlucky Miss (Good Process + Bad Outcome)'
  | 'Lucky Break (Flawed Process + Good Outcome)'
  | 'Preventable Error (Flawed Process + Bad Outcome)'
  | 'In-Flight (Outcome Pending)';

export interface DecisionRetrospective {
  id: string;
  orgId: string;
  entityId?: string;
  companyName: string;
  decisionDate: string;
  decisionMade: 'INVESTED' | 'PASSED' | 'FOLLOWED_ON' | 'DECLINED_BRIDGE';
  underwritingThesisSnapshot: string;
  knownFactsAtUnderwriting: string[];
  knownUnknownsAtUnderwriting: string[];
  processQualityScore: number; // 0-100 evaluated strictly on information available AT underwriting time
  processQualityAssessment: 'STRONG_PROCESS' | 'SOUND_PROCESS' | 'FLAWED_PROCESS';
  outcomeStatus: RetrospectiveOutcomeStatus;
  realizedOrCurrentMoic: number | null;
  quadrantLabel: RetrospectiveQuadrant;
  hindsightBiasGuardNote: string;
  proceduralLessons: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Pure Anti-Hindsight Bias Classifier:
 * Explicitly decouples underwriting process quality (at decision time) from eventual financial outcome.
 */
export function classifyRetrospectiveQuadrant(
  processQualityScore: number,
  outcomeStatus: RetrospectiveOutcomeStatus
): {
  processQualityAssessment: DecisionRetrospective['processQualityAssessment'];
  quadrantLabel: RetrospectiveQuadrant;
  hindsightBiasGuardNote: string;
} {
  const score = Math.max(0, Math.min(100, Math.round(processQualityScore)));
  const processQualityAssessment: DecisionRetrospective['processQualityAssessment'] =
    score >= 75 ? 'STRONG_PROCESS' : score >= 55 ? 'SOUND_PROCESS' : 'FLAWED_PROCESS';
  const goodProcess = score >= 65;

  if (outcomeStatus === 'PENDING') {
    return {
      processQualityAssessment,
      quadrantLabel: 'In-Flight (Outcome Pending)',
      hindsightBiasGuardNote:
        'Outcome is still pending; evaluate underwriting rigor solely on pre-decision facts and documented unknowns.',
    };
  }

  const goodOutcome = outcomeStatus === 'OUTPERFORMING' || outcomeStatus === 'ON_TRACK';

  if (goodProcess && goodOutcome) {
    return {
      processQualityAssessment,
      quadrantLabel: 'Earned Success (Good Process + Good Outcome)',
      hindsightBiasGuardNote:
        'Disciplined underwriting process aligned with eventual performance; codify repeatable diligence signals into procedural memory.',
    };
  }
  if (goodProcess && !goodOutcome) {
    return {
      processQualityAssessment,
      quadrantLabel: 'Unlucky Miss (Good Process + Bad Outcome)',
      hindsightBiasGuardNote:
        'ANTI-HINDSIGHT GUARD: Underwriting process was rigorous given pre-decision facts. Do NOT over-penalize sound process due to exogenous tail risk.',
    };
  }
  if (!goodProcess && goodOutcome) {
    return {
      processQualityAssessment,
      quadrantLabel: 'Lucky Break (Flawed Process + Good Outcome)',
      hindsightBiasGuardNote:
        'ANTI-HINDSIGHT GUARD: Strong financial outcome masked skipped diligence / unresolved conflicts at underwriting time. Fix process gaps despite positive MOIC.',
    };
  }
  return {
    processQualityAssessment,
    quadrantLabel: 'Preventable Error (Flawed Process + Bad Outcome)',
    hindsightBiasGuardNote:
      'Both underwriting process and financial outcome failed; convert missed pre-decision warning signs into mandatory procedural checklist gates.',
  };
}

export function buildSeededStudioRecords(orgId: string, actorEmail: string): {
  hypotheses: HypothesisRecord[];
  interventions: PortfolioIntervention[];
  retrospectives: DecisionRetrospective[];
} {
  const now = new Date().toISOString();
  const daysAgo = (d: number) => new Date(Date.now() - d * 86_400_000).toISOString();

  const hypotheses: HypothesisRecord[] = [
    {
      id: 'hyp_kinetix_gm',
      orgId,
      entityId: 'ent_kinetix_med',
      companyName: 'Kinetix Clinical AI',
      title: 'Inference-Adjusted Software Gross Margin >= 75%',
      statement: 'Kinetix maintains >=75% recurring software GM even after fully expensing GPU inference and clinical QA review inside COGS.',
      category: 'unit_economics',
      status: 'weakened',
      confidencePct: 62,
      falsificationCriteria: 'Audited P&L CSV shows recurring software GM < 72% or GPU inference COGS > 30% of ARR.',
      supportingEvidenceIds: ['EV-MER-001'],
      contradictingEvidenceIds: ['EV-MER-003'],
      linkedMetricKey: 'grossMarginPct',
      underwrittenTarget: 81,
      observedActual: 76,
      varianceClassification: 'operating_variance',
      owner: actorEmail,
      createdAt: daysAgo(10),
      updatedAt: daysAgo(3),
      history: [
        {
          timestamp: daysAgo(3),
          previousStatus: 'untested',
          newStatus: 'weakened',
          rationale: 'P&L CSV reconciled GM to 76.0% vs 81% claimed in Deck Slide 6 (still above 75% floor, requires inference unit-cost curve audit).',
          actor: actorEmail,
        },
      ],
    },
    {
      id: 'hyp_novagrid_saas',
      orgId,
      entityId: 'ent_novagrid_port',
      companyName: 'NovaGrid Logistics OS',
      title: 'Pure SaaS WMS Delivery Without Managed Brokerage Drag',
      statement: 'NovaGrid scales ARR purely through SaaS WMS licenses at >=75% gross margin without taking freight execution balance-sheet/ops risk.',
      category: 'unit_economics',
      status: 'falsified',
      confidencePct: 18,
      falsificationCriteria: 'Managed freight brokerage exceeds 20% of revenue or blended GM falls below 65%.',
      supportingEvidenceIds: [],
      contradictingEvidenceIds: ['EV-MER-002'],
      linkedMetricKey: 'grossMarginPct',
      underwrittenTarget: 78,
      observedActual: 51,
      varianceClassification: 'thesis_drift',
      owner: actorEmail,
      createdAt: daysAgo(180),
      updatedAt: daysAgo(5),
      history: [
        {
          timestamp: daysAgo(5),
          previousStatus: 'validated',
          newStatus: 'falsified',
          rationale: 'Nov 2026 founder update confirmed 34% managed freight mix shift compressing GM from 78% to 51% (structural Thesis Drift).',
          actor: actorEmail,
        },
      ],
    },
  ];

  const interventions: PortfolioIntervention[] = [
    {
      id: 'int_novagrid_margin',
      orgId,
      entityId: 'ent_novagrid_port',
      companyName: 'NovaGrid Logistics OS',
      title: 'Ring-Fence Managed Freight & Enforce SaaS-Only Pricing Reset',
      category: 'margin_recovery',
      severity: 'high',
      owner: 'Ananya Deshmukh (General Partner)',
      status: 'in_progress',
      driftVsVariance: 'thesis_drift',
      targetDate: new Date(Date.now() + 45 * 86_400_000).toISOString().slice(0, 10),
      expectedImpact: 'Recover blended gross margin from 51% toward >=68% and cut burn multiple from 2.4x to <1.6x within 2 quarters.',
      createdAt: daysAgo(4),
      updatedAt: now,
    },
  ];

  const retroClass = classifyRetrospectiveQuadrant(48, 'UNDERPERFORMING');
  const retrospectives: DecisionRetrospective[] = [
    {
      id: 'ret_novagrid_2026',
      orgId,
      entityId: 'ent_novagrid_port',
      companyName: 'NovaGrid Logistics OS',
      decisionDate: daysAgo(180).slice(0, 10),
      decisionMade: 'INVESTED',
      underwritingThesisSnapshot: 'Backed as pure SaaS WMS targeting 78% GM and <1.4x burn multiple across regional freight operators.',
      knownFactsAtUnderwriting: [
        'Initial 14 pilot logos deployed pure WMS software with 78% gross margin.',
        'Founding team had strong logistics engineering background.',
      ],
      knownUnknownsAtUnderwriting: [
        'Enterprise buyers asked for bundled freight dispatch support during pilot references.',
        'No contractual guardrail capped managed-services revenue share.',
      ],
      processQualityScore: 48,
      processQualityAssessment: retroClass.processQualityAssessment,
      outcomeStatus: 'UNDERPERFORMING',
      realizedOrCurrentMoic: 0.85,
      quadrantLabel: retroClass.quadrantLabel,
      hindsightBiasGuardNote: retroClass.hindsightBiasGuardNote,
      proceduralLessons: [
        'Always verify services-vs-software revenue mix caps during logistics SaaS diligence.',
      ],
      createdBy: actorEmail,
      createdAt: daysAgo(4),
      updatedAt: daysAgo(4),
    },
  ];

  return { hypotheses, interventions, retrospectives };
}

export function makeDomainId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(5).toString('hex')}`;
}
