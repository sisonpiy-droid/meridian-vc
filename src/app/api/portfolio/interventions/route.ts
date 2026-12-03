// MeridianVC — Project Ascension V4
// Portfolio Interventions Workflow & Thesis Drift Timeline API
// Strict state transitions: proposed -> approved (Partner+) -> completed -> observed_outcome

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import type { SupportedCurrency } from '@/lib/vc/currencyPolicy';
import {
  approvePortfolioIntervention,
  completePortfolioIntervention,
  getPortfolioInterventionsAndDriftTimeline,
  proposePortfolioIntervention,
  recordPortfolioInterventionOutcome,
  recordPortfolioMetricAndEvaluateDrift,
  upsertPortfolioCompanyV4,
  type PortfolioCompanyV4,
  type PortfolioMetricPeriodV4,
  type ThesisDriftTimelineEvent,
} from '@/lib/vc/portfolioInterventionsV4';

export const runtime = 'nodejs';

function isSameOriginMutation(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('host');
  if (!host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const portfolioCompanyId = req.nextUrl.searchParams.get('portfolioCompanyId')?.trim() || undefined;
  const data = await getPortfolioInterventionsAndDriftTimeline(principal, portfolioCompanyId);
  return NextResponse.json({ orgId: principal.orgId, ...data });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginMutation(req)) {
    return NextResponse.json({ error: 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Analyst role required.' },
      { status: principal.authenticated ? 403 : 401 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || 'propose');

    if (action === 'upsert_company') {
      const company = await upsertPortfolioCompanyV4(principal, {
        id: typeof body.id === 'string' ? body.id : undefined,
        dealRoomId: typeof body.dealRoomId === 'string' ? body.dealRoomId : undefined,
        companyName: String(body.companyName || ''),
        sector: String(body.sector || 'General'),
        stage: String(body.stage || 'Seed'),
        currency: (body.currency as SupportedCurrency) || 'INR',
        investedAmount: typeof body.investedAmount === 'number' ? body.investedAmount : 0,
        ownershipPct: typeof body.ownershipPct === 'number' ? body.ownershipPct : 0,
        underwriting: (body.underwriting as PortfolioCompanyV4['underwriting']) || {},
      });
      return NextResponse.json({ company }, { status: 201 });
    }

    if (action === 'record_metric') {
      const res = await recordPortfolioMetricAndEvaluateDrift(principal, {
        portfolioCompanyId: String(body.portfolioCompanyId || ''),
        periodLabel: String(body.periodLabel || ''),
        sourceType: body.sourceType as PortfolioMetricPeriodV4['sourceType'] | undefined,
        reportingStatus: body.reportingStatus as PortfolioMetricPeriodV4['reportingStatus'] | undefined,
        metrics: (body.metrics as PortfolioMetricPeriodV4['metrics']) || {},
      });
      return NextResponse.json(res, { status: 201 });
    }

    if (action === 'approve') {
      const intervention = await approvePortfolioIntervention(principal, String(body.interventionId || ''));
      return NextResponse.json({ intervention }, { status: 200 });
    }

    if (action === 'complete') {
      const intervention = await completePortfolioIntervention(principal, String(body.interventionId || ''));
      return NextResponse.json({ intervention }, { status: 200 });
    }

    if (action === 'record_outcome') {
      const res = await recordPortfolioInterventionOutcome(principal, String(body.interventionId || ''), {
        observedOutcome: String(body.observedOutcome || ''),
        materiality: body.materiality as ThesisDriftTimelineEvent['materiality'] | undefined,
      });
      return NextResponse.json(res, { status: 200 });
    }

    const intervention = await proposePortfolioIntervention(principal, {
      portfolioCompanyId: String(body.portfolioCompanyId || ''),
      title: String(body.title || ''),
      category: String(body.category || 'margin_recovery'),
      rationale: String(body.rationale || ''),
      responsiblePartner: String(body.responsiblePartner || principal.displayName),
    });
    return NextResponse.json({ intervention }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Portfolio intervention operation failed.';
    const status = msg.startsWith('FORBIDDEN') ? 403 : 400;
    return NextResponse.json({ error: msg }, { status });
  }
}
