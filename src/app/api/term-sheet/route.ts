// MeridianVC — Project Ascension V5
// Deterministic Term Sheet, SAFE/CCPS Conversion & Liquidation Preference Waterfall API
// Simulation (save=false/omitted) works immediately for any visitor without login.
// Saving (save=true) and deletion are strictly org-scoped in Neon PostgreSQL / SQLite (`recordType = 'term_sheet_scenario'`).

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  canPrincipalAccessRecord,
  deleteDomainRecord,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import {
  evaluateTermSheet,
  type TermSheetEvaluationResult,
  type TermSheetInputs,
} from '@/lib/vc/termSheetEngine';

export const runtime = 'nodejs';

const TERM_SHEET_RECORD_TYPE = 'term_sheet_scenario';

interface SavedTermSheetScenario {
  id: string;
  orgId: string;
  scenarioName: string;
  companyName: string;
  dealRoomId?: string | null;
  restrictedRoomId?: string;
  inputs: TermSheetInputs;
  result: TermSheetEvaluationResult;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const rows = await listDomainRecords<SavedTermSheetScenario>(
    principal,
    TERM_SHEET_RECORD_TYPE
  );
  const scenarios = rows.map((r) => r.payload);
  return NextResponse.json({
    orgId: principal.orgId,
    authenticated: principal.authenticated,
    scenarios,
  });
}

export async function POST(req: NextRequest) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'TermSheetInputs JSON payload is required.' }, { status: 400 });
  }

  const rawInputs =
    body.inputs && typeof body.inputs === 'object'
      ? (body.inputs as TermSheetInputs)
      : (body as unknown as TermSheetInputs);

  const inputs: TermSheetInputs = {
    ...rawInputs,
    scenarioName:
      typeof body.scenarioName === 'string' && body.scenarioName.trim()
        ? body.scenarioName.trim()
        : rawInputs.scenarioName,
  };

  const result = evaluateTermSheet(inputs);
  if (!result.validation.valid) {
    return NextResponse.json(
      {
        error: 'Term sheet input validation failed.',
        validation: result.validation,
        result,
      },
      { status: 400 }
    );
  }

  const shouldSave = body.save === true;
  if (!shouldSave) {
    return NextResponse.json({ result, saved: false }, { status: 200 });
  }

  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Unauthorized to save term sheet scenario.' },
      { status: principal.authenticated ? 403 : 401 }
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

  const now = new Date().toISOString();
  const id =
    typeof body.scenarioId === 'string' && body.scenarioId.trim()
      ? body.scenarioId.trim()
      : `ts_${crypto.randomBytes(5).toString('hex')}`;

  const scenario: SavedTermSheetScenario = {
    id,
    orgId: principal.orgId,
    scenarioName: result.scenarioName,
    companyName: result.companyName,
    dealRoomId:
      typeof body.dealRoomId === 'string' && body.dealRoomId.trim()
        ? body.dealRoomId.trim()
        : null,
    restrictedRoomId,
    inputs,
    result,
    createdBy: principal.email,
    createdAt: now,
    updatedAt: now,
  };

  await upsertDomainRecord(
    principal,
    TERM_SHEET_RECORD_TYPE,
    id,
    scenario,
    restrictedRoomId
  );

  return NextResponse.json({ result, saved: true, scenario }, { status: 201 });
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
      { error: err instanceof Error ? err.message : 'Unauthorized to delete term sheet scenario.' },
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
    return NextResponse.json({ error: 'Scenario id is required.' }, { status: 400 });
  }

  const deleted = await deleteDomainRecord(principal, TERM_SHEET_RECORD_TYPE, id);
  if (!deleted) {
    return NextResponse.json(
      { error: 'Term sheet scenario not found or access denied.' },
      { status: 404 }
    );
  }

  return NextResponse.json({ deleted: true, id }, { status: 200 });
}
