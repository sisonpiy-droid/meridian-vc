// MeridianVC — Project Ascension V4
// Portfolio Interventions Workflow & Thesis Drift Timeline Engine
//
// Persisted strictly in normalized V4 SQL tables:
//   - `portfolio_companies`
//   - `portfolio_metrics`
//   - `portfolio_interventions`  (strict workflow: proposed -> approved -> completed -> observed_outcome)
//   - `thesis_monitoring_events` (chronological Thesis Drift timeline)
//
// Governance & Analytical Invariants:
//   1. Strict state transitions: proposed -> approved -> completed -> observed_outcome (cannot skip!).
//   2. Only 'partner' or 'admin' roles can approve an intervention (`assertRole(principal, 'partner')`).
//   3. Missing founder reporting (`reporting_status = 'reporting_missing'`) is NEVER conflated with
//      poor performance or `thesis_drift`.

import crypto from 'node:crypto';
import { assertRole } from '@/lib/platform/auth';
import { getRelationalDb } from '@/lib/platform/db';
import type { RequestPrincipal } from '@/lib/platform/types';
import type { SupportedCurrency } from './currencyPolicy';
import { classifyDriftVsOperatingVariance } from './hypotheses';

export type PortfolioInterventionStatusV4 =
  | 'proposed'
  | 'approved'
  | 'completed'
  | 'observed_outcome';

export interface PortfolioCompanyV4 {
  id: string;
  orgId: string;
  dealRoomId?: string;
  companyName: string;
  sector: string;
  stage: string;
  currency: SupportedCurrency;
  investedAmount: number;
  ownershipPct: number;
  underwriting: {
    targetGrossMarginPct?: number | null;
    targetNrrPct?: number | null;
    targetBurnMultiple?: number | null;
    targetMomGrowthPct?: number | null;
    targetMinRunwayMonths?: number | null;
    coreThesisSummary?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioMetricPeriodV4 {
  id: string;
  orgId: string;
  portfolioCompanyId: string;
  periodLabel: string;
  metrics: {
    revenue?: number | null;
    grossMarginPct?: number | null;
    nrrPct?: number | null;
    burnMultiple?: number | null;
    momGrowthPct?: number | null;
    runwayMonths?: number | null;
    qualitativeNotes?: string;
  };
  sourceType: 'founder_update' | 'audited_financials' | 'board_pack' | 'reporting_missing';
  reportingStatus: 'submitted' | 'reporting_missing' | 'stale_report';
  recordedAt: string;
}

export interface PortfolioInterventionV4 {
  id: string;
  orgId: string;
  portfolioCompanyId: string;
  companyName?: string;
  title: string;
  category: string;
  rationale: string;
  responsiblePartner: string;
  status: PortfolioInterventionStatusV4;
  approvedBy?: string;
  observedOutcome?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ThesisDriftTimelineEvent {
  id: string;
  orgId: string;
  thesisId: string; // portfolioCompanyId
  sourceCategory: string;
  whatWeBelieved: string;
  whatWeLearned: string;
  whatChanged: string;
  whyItChanged: string;
  decisionImplication: string;
  materiality: 'low' | 'medium' | 'high' | 'critical';
  affectedClaimIds: string[];
  createdAt: string;
}

function safeParseObj(v: unknown): Record<string, unknown> {
  if (typeof v !== 'string') return {};
  try {
    const parsed = JSON.parse(v);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function safeParseArr(v: unknown): string[] {
  if (typeof v !== 'string') return [];
  try {
    const parsed = JSON.parse(v);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

function rowToCompany(r: Record<string, unknown>): PortfolioCompanyV4 {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    dealRoomId: r.deal_room_id ? String(r.deal_room_id) : undefined,
    companyName: String(r.company_name),
    sector: String(r.sector),
    stage: String(r.stage),
    currency: String(r.currency || 'INR') as SupportedCurrency,
    investedAmount: Number(r.invested_amount ?? 0),
    ownershipPct: Number(r.ownership_pct ?? 0),
    underwriting: safeParseObj(r.underwriting_json) as PortfolioCompanyV4['underwriting'],
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToIntervention(r: Record<string, unknown>): PortfolioInterventionV4 {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    portfolioCompanyId: String(r.portfolio_company_id),
    companyName: r.company_name ? String(r.company_name) : undefined,
    title: String(r.title),
    category: String(r.category),
    rationale: String(r.rationale),
    responsiblePartner: String(r.responsible_partner),
    status: String(r.status) as PortfolioInterventionStatusV4,
    approvedBy: r.approved_by ? String(r.approved_by) : undefined,
    observedOutcome: r.observed_outcome ? String(r.observed_outcome) : undefined,
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  };
}

function rowToTimelineEvent(r: Record<string, unknown>): ThesisDriftTimelineEvent {
  return {
    id: String(r.id),
    orgId: String(r.org_id),
    thesisId: String(r.thesis_id),
    sourceCategory: String(r.source_category),
    whatWeBelieved: String(r.what_we_believed),
    whatWeLearned: String(r.what_we_learned),
    whatChanged: String(r.what_changed),
    whyItChanged: String(r.why_it_changed),
    decisionImplication: String(r.decision_implication),
    materiality: String(r.materiality || 'medium') as ThesisDriftTimelineEvent['materiality'],
    affectedClaimIds: safeParseArr(r.affected_claim_ids_json),
    createdAt: String(r.created_at),
  };
}

export async function upsertPortfolioCompanyV4(
  principal: RequestPrincipal,
  input: {
    id?: string;
    dealRoomId?: string;
    companyName: string;
    sector: string;
    stage: string;
    currency?: SupportedCurrency;
    investedAmount?: number;
    ownershipPct?: number;
    underwriting?: PortfolioCompanyV4['underwriting'];
  }
): Promise<PortfolioCompanyV4> {
  if (!input.companyName.trim()) throw new Error('companyName is required.');
  const db = await getRelationalDb();
  const now = new Date().toISOString();
  const id = input.id?.trim() || `pco_${crypto.randomBytes(5).toString('hex')}`;
  const currency: SupportedCurrency = input.currency ?? 'INR';

  await db.query(
    `INSERT INTO portfolio_companies (
      id, org_id, deal_room_id, company_name, sector, stage, currency,
      invested_amount, ownership_pct, underwriting_json, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT (id) DO UPDATE SET
      company_name = excluded.company_name,
      sector = excluded.sector,
      stage = excluded.stage,
      currency = excluded.currency,
      invested_amount = excluded.invested_amount,
      ownership_pct = excluded.ownership_pct,
      underwriting_json = excluded.underwriting_json,
      updated_at = excluded.updated_at`,
    [
      id,
      principal.orgId,
      input.dealRoomId ?? null,
      input.companyName.trim(),
      input.sector.trim(),
      input.stage.trim(),
      currency,
      input.investedAmount ?? 0,
      input.ownershipPct ?? 0,
      JSON.stringify(input.underwriting ?? {}),
      now,
      now,
    ]
  );

  return {
    id,
    orgId: principal.orgId,
    dealRoomId: input.dealRoomId,
    companyName: input.companyName.trim(),
    sector: input.sector.trim(),
    stage: input.stage.trim(),
    currency,
    investedAmount: input.investedAmount ?? 0,
    ownershipPct: input.ownershipPct ?? 0,
    underwriting: input.underwriting ?? {},
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Records a periodic portfolio metric report into `portfolio_metrics` and evaluates
 * Thesis Drift vs Operating Variance vs Missing Reporting cleanly into `thesis_monitoring_events`.
 */
export async function recordPortfolioMetricAndEvaluateDrift(
  principal: RequestPrincipal,
  input: {
    portfolioCompanyId: string;
    periodLabel: string;
    sourceType?: PortfolioMetricPeriodV4['sourceType'];
    reportingStatus?: PortfolioMetricPeriodV4['reportingStatus'];
    metrics: PortfolioMetricPeriodV4['metrics'];
  }
): Promise<{
  metricRecord: PortfolioMetricPeriodV4;
  driftStatus: 'reporting_missing' | 'on_track' | 'operating_variance' | 'thesis_drift';
  timelineEventsCreated: ThesisDriftTimelineEvent[];
}> {
  const db = await getRelationalDb();
  const coRes = await db.query(
    'SELECT * FROM portfolio_companies WHERE org_id = $1 AND id = $2',
    [principal.orgId, input.portfolioCompanyId]
  );
  if (!coRes.rows[0]) {
    throw new Error(`Portfolio company "${input.portfolioCompanyId}" not found.`);
  }
  const company = rowToCompany(coRes.rows[0]);
  const now = new Date().toISOString();
  const metricId = `pmet_${crypto.randomBytes(5).toString('hex')}`;

  const hasNumericMetrics = Object.entries(input.metrics).some(
    ([k, v]) => k !== 'qualitativeNotes' && typeof v === 'number' && Number.isFinite(v)
  );
  const reportingStatus: PortfolioMetricPeriodV4['reportingStatus'] =
    input.reportingStatus ?? (hasNumericMetrics ? 'submitted' : 'reporting_missing');
  const sourceType: PortfolioMetricPeriodV4['sourceType'] =
    input.sourceType ?? (reportingStatus === 'reporting_missing' ? 'reporting_missing' : 'founder_update');

  await db.query(
    `INSERT INTO portfolio_metrics (
      id, org_id, portfolio_company_id, period_label, metrics_json, source_type, reporting_status, recorded_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (portfolio_company_id, period_label) DO UPDATE SET
      metrics_json = excluded.metrics_json,
      source_type = excluded.source_type,
      reporting_status = excluded.reporting_status,
      recorded_at = excluded.recorded_at`,
    [
      metricId,
      principal.orgId,
      company.id,
      input.periodLabel.trim(),
      JSON.stringify(input.metrics),
      sourceType,
      reportingStatus,
      now,
    ]
  );

  const metricRecord: PortfolioMetricPeriodV4 = {
    id: metricId,
    orgId: principal.orgId,
    portfolioCompanyId: company.id,
    periodLabel: input.periodLabel.trim(),
    metrics: input.metrics,
    sourceType,
    reportingStatus,
    recordedAt: now,
  };

  const timelineEventsCreated: ThesisDriftTimelineEvent[] = [];

  // CRITICAL INVARIANT: Missing founder report is NEVER labeled thesis_drift / poor performance!
  if (reportingStatus === 'reporting_missing' || !hasNumericMetrics) {
    const evId = `tme_${crypto.randomBytes(5).toString('hex')}`;
    const ev: ThesisDriftTimelineEvent = {
      id: evId,
      orgId: principal.orgId,
      thesisId: company.id,
      sourceCategory: 'reporting_missing',
      whatWeBelieved: company.underwriting.coreThesisSummary || `Expected regular periodic reporting for ${company.companyName}.`,
      whatWeLearned: `No financial report received yet for period ${input.periodLabel}.`,
      whatChanged: 'Reporting compliance pending — operating performance remains unassessed.',
      whyItChanged: 'Founder periodic update not yet submitted.',
      decisionImplication: 'Send structured reporting reminder (do NOT penalize performance rating without actuals).',
      materiality: 'low',
      affectedClaimIds: [metricId],
      createdAt: now,
    };
    await db.query(
      `INSERT INTO thesis_monitoring_events (
        id, org_id, thesis_id, source_category, what_we_believed, what_we_learned,
        what_changed, why_it_changed, decision_implication, materiality, affected_claim_ids_json, created_at
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        ev.id, ev.orgId, ev.thesisId, ev.sourceCategory, ev.whatWeBelieved, ev.whatWeLearned,
        ev.whatChanged, ev.whyItChanged, ev.decisionImplication, ev.materiality,
        JSON.stringify(ev.affectedClaimIds), ev.createdAt,
      ]
    );
    timelineEventsCreated.push(ev);
    return { metricRecord, driftStatus: 'reporting_missing', timelineEventsCreated };
  }

  let worstDrift: 'on_track' | 'operating_variance' | 'thesis_drift' = 'on_track';
  const checks: Array<{
    key: 'grossMarginPct' | 'nrrPct' | 'burnMultiple' | 'momGrowthPct';
    label: string;
    target?: number | null;
    actual?: number | null;
  }> = [
    { key: 'grossMarginPct', label: 'Gross Margin %', target: company.underwriting.targetGrossMarginPct, actual: input.metrics.grossMarginPct },
    { key: 'nrrPct', label: 'NRR %', target: company.underwriting.targetNrrPct, actual: input.metrics.nrrPct },
    { key: 'burnMultiple', label: 'Burn Multiple', target: company.underwriting.targetBurnMultiple, actual: input.metrics.burnMultiple },
    { key: 'momGrowthPct', label: 'MoM Growth %', target: company.underwriting.targetMomGrowthPct, actual: input.metrics.momGrowthPct },
  ];

  for (const ch of checks) {
    if (typeof ch.target !== 'number' || typeof ch.actual !== 'number') continue;
    const res = classifyDriftVsOperatingVariance({
      metricKey: ch.key,
      underwrittenTarget: ch.target,
      observedActual: ch.actual,
      qualitativeContext: input.metrics.qualitativeNotes,
    });
    if (res.classification === 'thesis_drift') worstDrift = 'thesis_drift';
    else if (res.classification === 'operating_variance' && worstDrift === 'on_track') {
      worstDrift = 'operating_variance';
    }

    if (res.classification !== 'aligned') {
      const evId = `tme_${crypto.randomBytes(5).toString('hex')}`;
      const ev: ThesisDriftTimelineEvent = {
        id: evId,
        orgId: principal.orgId,
        thesisId: company.id,
        sourceCategory: res.classification,
        whatWeBelieved: `Underwrote ${ch.label} at ${ch.target} for ${company.companyName}.`,
        whatWeLearned: `${input.periodLabel} actual ${ch.label} reported at ${ch.actual} (${sourceType}).`,
        whatChanged: `${res.classification.toUpperCase()}: ${res.explanation}`,
        whyItChanged: input.metrics.qualitativeNotes || `Observed quantitative variance (${ch.target} -> ${ch.actual}).`,
        decisionImplication:
          res.classification === 'thesis_drift'
            ? 'Propose formal partner-approved portfolio intervention and pause uncommitted follow-on reserve deployment.'
            : 'Monitor next quarter operating plan; core underwriting thesis remains intact.',
        materiality: res.severity === 'critical' ? 'critical' : res.severity === 'medium' ? 'medium' : 'low',
        affectedClaimIds: [metricId],
        createdAt: now,
      };
      await db.query(
        `INSERT INTO thesis_monitoring_events (
          id, org_id, thesis_id, source_category, what_we_believed, what_we_learned,
          what_changed, why_it_changed, decision_implication, materiality, affected_claim_ids_json, created_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          ev.id, ev.orgId, ev.thesisId, ev.sourceCategory, ev.whatWeBelieved, ev.whatWeLearned,
          ev.whatChanged, ev.whyItChanged, ev.decisionImplication, ev.materiality,
          JSON.stringify(ev.affectedClaimIds), ev.createdAt,
        ]
      );
      timelineEventsCreated.push(ev);
    }
  }

  return { metricRecord, driftStatus: worstDrift, timelineEventsCreated };
}

/* -------------------------------------------------------------------------- */
/* Strict State-Machine Portfolio Interventions Workflow                      */
/* proposed -> approved -> completed -> observed_outcome                      */
/* -------------------------------------------------------------------------- */

export async function proposePortfolioIntervention(
  principal: RequestPrincipal,
  input: {
    portfolioCompanyId: string;
    title: string;
    category: string;
    rationale: string;
    responsiblePartner: string;
  }
): Promise<PortfolioInterventionV4> {
  if (!input.title.trim() || !input.rationale.trim() || !input.responsiblePartner.trim()) {
    throw new Error('title, rationale, and responsiblePartner are required.');
  }
  const db = await getRelationalDb();
  const coRes = await db.query<{ id: string; company_name: string }>(
    'SELECT id, company_name FROM portfolio_companies WHERE org_id = $1 AND id = $2',
    [principal.orgId, input.portfolioCompanyId]
  );
  if (!coRes.rows[0]) {
    throw new Error(`Portfolio company "${input.portfolioCompanyId}" not found.`);
  }

  const now = new Date().toISOString();
  const id = `pint_${crypto.randomBytes(6).toString('hex')}`;

  await db.query(
    `INSERT INTO portfolio_interventions (
      id, org_id, portfolio_company_id, title, category, rationale,
      responsible_partner, status, approved_by, observed_outcome, created_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      id,
      principal.orgId,
      input.portfolioCompanyId,
      input.title.trim(),
      input.category.trim() || 'margin_recovery',
      input.rationale.trim(),
      input.responsiblePartner.trim(),
      'proposed',
      null,
      null,
      now,
      now,
    ]
  );

  await db.query(
    `INSERT INTO audit_logs (id, org_id, actor_id, actor_role, action, resource_type, resource_id, details_json, created_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [
      `aud_${crypto.randomBytes(5).toString('hex')}`,
      principal.orgId,
      principal.userId,
      principal.role,
      'portfolio_intervention.proposed',
      'portfolio_intervention',
      id,
      JSON.stringify({ portfolioCompanyId: input.portfolioCompanyId, title: input.title }),
      now,
    ]
  );

  return {
    id,
    orgId: principal.orgId,
    portfolioCompanyId: input.portfolioCompanyId,
    companyName: coRes.rows[0].company_name,
    title: input.title.trim(),
    category: input.category.trim() || 'margin_recovery',
    rationale: input.rationale.trim(),
    responsiblePartner: input.responsiblePartner.trim(),
    status: 'proposed',
    createdAt: now,
    updatedAt: now,
  };
}

export async function approvePortfolioIntervention(
  principal: RequestPrincipal,
  interventionId: string
): Promise<PortfolioInterventionV4> {
  // Governance rule: Authenticated users require Partner or Admin role to approve a portfolio intervention
  if (principal.authenticated) {
    assertRole(principal, 'partner');
  }

  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT * FROM portfolio_interventions WHERE org_id = $1 AND id = $2',
    [principal.orgId, interventionId]
  );
  if (!res.rows[0]) {
    throw new Error(`Portfolio intervention "${interventionId}" not found.`);
  }
  const current = rowToIntervention(res.rows[0]);
  if (current.status !== 'proposed') {
    throw new Error(`INVALID_STATE_TRANSITION: Cannot approve intervention in status "${current.status}" (expected "proposed").`);
  }

  const now = new Date().toISOString();
  await db.query(
    `UPDATE portfolio_interventions
     SET status = $1, approved_by = $2, updated_at = $3
     WHERE org_id = $4 AND id = $5`,
    ['approved', principal.email, now, principal.orgId, interventionId]
  );

  return {
    ...current,
    status: 'approved',
    approvedBy: principal.email,
    updatedAt: now,
  };
}

export async function completePortfolioIntervention(
  principal: RequestPrincipal,
  interventionId: string
): Promise<PortfolioInterventionV4> {
  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT * FROM portfolio_interventions WHERE org_id = $1 AND id = $2',
    [principal.orgId, interventionId]
  );
  if (!res.rows[0]) {
    throw new Error(`Portfolio intervention "${interventionId}" not found.`);
  }
  const current = rowToIntervention(res.rows[0]);
  if (current.status !== 'approved') {
    throw new Error(`INVALID_STATE_TRANSITION: Cannot complete intervention in status "${current.status}" (must be "approved" first).`);
  }

  const now = new Date().toISOString();
  await db.query(
    `UPDATE portfolio_interventions SET status = $1, updated_at = $2 WHERE org_id = $3 AND id = $4`,
    ['completed', now, principal.orgId, interventionId]
  );

  return {
    ...current,
    status: 'completed',
    updatedAt: now,
  };
}

export async function recordPortfolioInterventionOutcome(
  principal: RequestPrincipal,
  interventionId: string,
  input: {
    observedOutcome: string;
    materiality?: ThesisDriftTimelineEvent['materiality'];
  }
): Promise<{
  intervention: PortfolioInterventionV4;
  timelineEvent: ThesisDriftTimelineEvent;
}> {
  if (!input.observedOutcome.trim()) {
    throw new Error('observedOutcome is required.');
  }
  const db = await getRelationalDb();
  const res = await db.query(
    'SELECT * FROM portfolio_interventions WHERE org_id = $1 AND id = $2',
    [principal.orgId, interventionId]
  );
  if (!res.rows[0]) {
    throw new Error(`Portfolio intervention "${interventionId}" not found.`);
  }
  const current = rowToIntervention(res.rows[0]);
  if (current.status !== 'completed') {
    throw new Error(`INVALID_STATE_TRANSITION: Cannot record observed outcome while intervention is "${current.status}" (must be "completed" first).`);
  }

  const now = new Date().toISOString();
  await db.query(
    `UPDATE portfolio_interventions
     SET status = $1, observed_outcome = $2, updated_at = $3
     WHERE org_id = $4 AND id = $5`,
    ['observed_outcome', input.observedOutcome.trim(), now, principal.orgId, interventionId]
  );

  // Also record into `thesis_monitoring_events` & `outcomes` for institutional learning
  const ev: ThesisDriftTimelineEvent = {
    id: `tme_${crypto.randomBytes(5).toString('hex')}`,
    orgId: principal.orgId,
    thesisId: current.portfolioCompanyId,
    sourceCategory: 'intervention_outcome',
    whatWeBelieved: `Proposed intervention "${current.title}" to address: ${current.rationale}`,
    whatWeLearned: input.observedOutcome.trim(),
    whatChanged: `Intervention completed and verified outcome recorded by ${principal.email}.`,
    whyItChanged: `Executed under ${current.responsiblePartner} (approved by ${current.approvedBy || 'Partner'}).`,
    decisionImplication: 'Feed observed intervention efficacy into Institutional Memory & future reserve decisions.',
    materiality: input.materiality ?? 'medium',
    affectedClaimIds: [interventionId],
    createdAt: now,
  };

  await db.query(
    `INSERT INTO thesis_monitoring_events (
      id, org_id, thesis_id, source_category, what_we_believed, what_we_learned,
      what_changed, why_it_changed, decision_implication, materiality, affected_claim_ids_json, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      ev.id, ev.orgId, ev.thesisId, ev.sourceCategory, ev.whatWeBelieved, ev.whatWeLearned,
      ev.whatChanged, ev.whyItChanged, ev.decisionImplication, ev.materiality,
      JSON.stringify(ev.affectedClaimIds), ev.createdAt,
    ]
  );

  await db.query(
    `INSERT INTO outcomes (
      id, org_id, run_id, entity_id, category, metric_basis, recommendation_accepted,
      rework_required, expected_outcome, actual_outcome, recorded_by, created_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [
      `out_${crypto.randomBytes(5).toString('hex')}`,
      principal.orgId,
      null,
      current.portfolioCompanyId,
      `portfolio_intervention:${current.category}`,
      'measured',
      1,
      0,
      current.rationale,
      input.observedOutcome.trim(),
      principal.email,
      now,
    ]
  );

  return {
    intervention: {
      ...current,
      status: 'observed_outcome',
      observedOutcome: input.observedOutcome.trim(),
      updatedAt: now,
    },
    timelineEvent: ev,
  };
}

export async function getPortfolioInterventionsAndDriftTimeline(
  principal: RequestPrincipal,
  portfolioCompanyId?: string
): Promise<{
  companies: PortfolioCompanyV4[];
  interventions: PortfolioInterventionV4[];
  timeline: ThesisDriftTimelineEvent[];
}> {
  const db = await getRelationalDb();
  const coParams: unknown[] = [principal.orgId];
  const coWhere = portfolioCompanyId ? ' AND id = $2' : '';
  if (portfolioCompanyId) coParams.push(portfolioCompanyId);

  const intParams: unknown[] = [principal.orgId];
  const intWhere = portfolioCompanyId ? ' AND pi.portfolio_company_id = $2' : '';
  if (portfolioCompanyId) intParams.push(portfolioCompanyId);

  const tlParams: unknown[] = [principal.orgId];
  const tlWhere = portfolioCompanyId ? ' AND thesis_id = $2' : '';
  if (portfolioCompanyId) tlParams.push(portfolioCompanyId);

  const [coRes, intRes, tlRes] = await Promise.all([
    db.query(`SELECT * FROM portfolio_companies WHERE org_id = $1${coWhere} ORDER BY updated_at DESC`, coParams),
    db.query(
      `SELECT pi.*, pc.company_name
       FROM portfolio_interventions pi
       LEFT JOIN portfolio_companies pc ON pc.id = pi.portfolio_company_id
       WHERE pi.org_id = $1${intWhere}
       ORDER BY pi.updated_at DESC`,
      intParams
    ),
    db.query(
      `SELECT * FROM thesis_monitoring_events WHERE org_id = $1${tlWhere} ORDER BY created_at DESC LIMIT 200`,
      tlParams
    ),
  ]);

  return {
    companies: coRes.rows.map(rowToCompany),
    interventions: intRes.rows.map(rowToIntervention),
    timeline: tlRes.rows.map(rowToTimelineEvent),
  };
}
