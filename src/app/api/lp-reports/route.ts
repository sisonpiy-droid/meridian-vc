// MeridianVC — Project Ascension V3
// LP Reporting API: Committed, Deployed, Follow-On, Realised vs Unrealised (Reported vs Verified),
// TVPI, DPI, RVPI, and Cash-Flow XIRR.

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  holdingsToLpInputs,
  listFundCashFlows,
  listPortfolioHoldingsV3,
  listSavedLpReports,
  saveFundCashFlows,
  saveLpReport,
} from '@/lib/vc/dealRoomStore';
import {
  computeLpReport,
  type FundCashFlowEvent,
  type LpPortfolioHoldingInput,
} from '@/lib/vc/financialStudio';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const [savedReports, holdings, cashFlows] = await Promise.all([
    listSavedLpReports(principal),
    listPortfolioHoldingsV3(principal),
    listFundCashFlows(principal),
  ]);

  const currency = holdings[0]?.currency || 'USD';
  const committedParam = Number(req.nextUrl.searchParams.get('committedCapitalM') || '0');
  const deployedSum = holdings.reduce((s, h) => s + h.initialInvestedM + h.followOnInvestedM, 0);
  const committedCapitalM = committedParam > 0 ? committedParam : Math.max(deployedSum, 0);

  const liveReport = computeLpReport({
    fundName: principal.orgName || 'Fund Workspace',
    currency,
    committedCapitalM,
    holdings: holdingsToLpInputs(holdings),
    cashFlows,
  });

  return NextResponse.json({
    orgId: principal.orgId,
    liveReport,
    savedReports,
    cashFlows,
  });
}

export async function POST(req: NextRequest) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(req);
  if (principal.authenticated) {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Forbidden' },
        { status: 403 }
      );
    }
  }

  let body: {
    fundName?: string;
    currency?: 'USD' | 'INR';
    committedCapitalM?: number;
    asOfDate?: string;
    holdings?: LpPortfolioHoldingInput[];
    cashFlows?: FundCashFlowEvent[];
    save?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const storedHoldings = await listPortfolioHoldingsV3(principal);
  const storedFlows = await listFundCashFlows(principal);

  const holdings = Array.isArray(body.holdings)
    ? body.holdings
    : holdingsToLpInputs(storedHoldings);
  const cashFlows = Array.isArray(body.cashFlows) ? body.cashFlows : storedFlows;

  if (Array.isArray(body.cashFlows)) {
    await saveFundCashFlows(principal, body.cashFlows);
  }

  const report = computeLpReport({
    fundName: body.fundName?.trim() || principal.orgName || 'Fund Workspace',
    currency: body.currency || storedHoldings[0]?.currency || 'USD',
    committedCapitalM: Number(body.committedCapitalM ?? 0),
    asOfDate: body.asOfDate,
    holdings,
    cashFlows,
  });

  if (body.save !== false) {
    await saveLpReport(principal, report);
  }

  return NextResponse.json({ report }, { status: 201 });
}
