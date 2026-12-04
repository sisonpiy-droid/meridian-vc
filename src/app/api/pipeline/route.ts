// MeridianVC — Project Ascension V5
// Monday Partner Meeting Deal Pipeline & Conviction Velocity API
// Full CRUD (GET, POST, PATCH, DELETE) with strict org tenant isolation, RBAC & CSRF protection.
// Strict Empty-Workspace: zero fake default deals on new or unauthenticated workspaces.

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  computePipelineAnalytics,
  createPipelineDeal,
  deletePipelineDeal,
  getPipelineDeal,
  isValidCurrency,
  isValidPipelineStage,
  isValidSourceChannel,
  listPipelineDeals,
  updatePipelineDeal,
  type CreatePipelineDealInput,
  type PipelineListFilters,
  type UpdatePipelineDealInput,
} from '@/lib/vc/dealPipeline';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (id) {
    const deal = await getPipelineDeal(principal, id);
    if (!deal) {
      return NextResponse.json({ error: 'Pipeline deal not found or access denied.' }, { status: 404 });
    }
    return NextResponse.json({ orgId: principal.orgId, deal });
  }

  const stageParam = req.nextUrl.searchParams.get('stage')?.trim();
  const currencyParam = req.nextUrl.searchParams.get('currency')?.trim();
  const sourceParam = req.nextUrl.searchParams.get('sourceChannel')?.trim();
  const partnerOwner = req.nextUrl.searchParams.get('partnerOwner')?.trim() || undefined;
  const fundName = req.nextUrl.searchParams.get('fundName')?.trim() || undefined;

  const filters: PipelineListFilters = {
    stage: stageParam && isValidPipelineStage(stageParam) ? stageParam : undefined,
    currency: currencyParam && isValidCurrency(currencyParam) ? currencyParam : undefined,
    sourceChannel: sourceParam && isValidSourceChannel(sourceParam) ? sourceParam : undefined,
    partnerOwner,
    fundName,
  };

  const allOrgDeals = await listPipelineDeals(principal);
  const filteredDeals =
    filters.stage || filters.currency || filters.sourceChannel || filters.partnerOwner || filters.fundName
      ? await listPipelineDeals(principal, filters)
      : allOrgDeals;

  const analytics = computePipelineAnalytics(allOrgDeals);

  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    deals: filteredDeals,
    analytics,
  });
}

export async function POST(req: NextRequest) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }

  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unauthorized' },
      { status: principal.authenticated ? 403 : 401 }
    );
  }

  let body: CreatePipelineDealInput;
  try {
    body = (await req.json()) as CreatePipelineDealInput;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  try {
    const deal = await createPipelineDeal(principal, body);
    const allOrgDeals = await listPipelineDeals(principal);
    const analytics = computePipelineAnalytics(allOrgDeals);
    return NextResponse.json({ deal, analytics }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to create pipeline deal.';
    return NextResponse.json({ error: msg }, { status: msg.startsWith('FORBIDDEN') ? 403 : 400 });
  }
}

export async function PATCH(req: NextRequest) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }

  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unauthorized' },
      { status: principal.authenticated ? 403 : 401 }
    );
  }

  let body: UpdatePipelineDealInput & { id?: string };
  try {
    body = (await req.json()) as UpdatePipelineDealInput & { id?: string };
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  if (!id) {
    return NextResponse.json({ error: 'Pipeline deal id is required.' }, { status: 400 });
  }

  try {
    const deal = await updatePipelineDeal(principal, id, body);
    if (!deal) {
      return NextResponse.json({ error: 'Pipeline deal not found or access denied.' }, { status: 404 });
    }
    const allOrgDeals = await listPipelineDeals(principal);
    const analytics = computePipelineAnalytics(allOrgDeals);
    return NextResponse.json({ deal, analytics }, { status: 200 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Failed to update pipeline deal.';
    return NextResponse.json({ error: msg }, { status: msg.startsWith('FORBIDDEN') ? 403 : 400 });
  }
}

export async function DELETE(req: NextRequest) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }

  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unauthorized' },
      { status: principal.authenticated ? 403 : 401 }
    );
  }

  let id = req.nextUrl.searchParams.get('id')?.trim() || '';
  if (!id) {
    try {
      const body = (await req.json()) as { id?: string };
      id = typeof body?.id === 'string' ? body.id.trim() : '';
    } catch {
      // ignore empty body when query param was expected
    }
  }

  if (!id) {
    return NextResponse.json({ error: 'Pipeline deal id is required.' }, { status: 400 });
  }

  const deleted = await deletePipelineDeal(principal, id);
  if (!deleted) {
    return NextResponse.json({ error: 'Pipeline deal not found or access denied.' }, { status: 404 });
  }

  const allOrgDeals = await listPipelineDeals(principal);
  const analytics = computePipelineAnalytics(allOrgDeals);
  return NextResponse.json({ deleted: true, id, analytics }, { status: 200 });
}
