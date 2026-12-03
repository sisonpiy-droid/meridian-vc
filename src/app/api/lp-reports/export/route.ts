// MeridianVC — Project Ascension V3
// LP Report Binary Export API (.pdf LP Letter & .xlsx LP Workbook)
// Uses identical validated figures from the saved/live LpReportResult.

import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  holdingsToLpInputs,
  listFundCashFlows,
  listPortfolioHoldingsV3,
  listSavedLpReports,
} from '@/lib/vc/dealRoomStore';
import { exportLpReportPdf, exportLpReportXlsx } from '@/lib/vc/documentExports';
import { computeLpReport, type LpReportResult } from '@/lib/vc/financialStudio';

export const runtime = 'nodejs';

async function resolveTargetReport(req: NextRequest, reportId?: string): Promise<LpReportResult> {
  const principal = await resolvePrincipal(req);
  const saved = await listSavedLpReports(principal);
  if (reportId) {
    const found = saved.find((r) => r.id === reportId);
    if (found) return found;
  }
  if (saved.length > 0 && !req.nextUrl.searchParams.get('live')) {
    return saved[0];
  }
  const [holdings, cashFlows] = await Promise.all([
    listPortfolioHoldingsV3(principal),
    listFundCashFlows(principal),
  ]);
  const deployed = holdings.reduce((s, h) => s + h.initialInvestedM + h.followOnInvestedM, 0);
  return computeLpReport({
    fundName: principal.orgName || 'Fund Workspace',
    currency: holdings[0]?.currency || 'USD',
    committedCapitalM: deployed,
    holdings: holdingsToLpInputs(holdings),
    cashFlows,
  });
}

async function renderLpExport(report: LpReportResult, format: 'pdf' | 'xlsx') {
  const slug = report.fundName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 36) || 'fund';
  if (format === 'xlsx') {
    const buf = await exportLpReportXlsx(report);
    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${slug}-lp-report.xlsx"`,
        'Content-Length': String(buf.byteLength),
      },
    });
  }
  const buf = await exportLpReportPdf(report);
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${slug}-lp-letter.pdf"`,
      'Content-Length': String(buf.byteLength),
    },
  });
}

export async function GET(req: NextRequest) {
  const fmt = (req.nextUrl.searchParams.get('format') || 'pdf').toLowerCase();
  if (fmt !== 'pdf' && fmt !== 'xlsx') {
    return NextResponse.json({ error: 'format must be pdf or xlsx' }, { status: 400 });
  }
  const reportId = req.nextUrl.searchParams.get('reportId')?.trim() || undefined;
  const report = await resolveTargetReport(req, reportId);
  return renderLpExport(report, fmt);
}

export async function POST(req: NextRequest) {
  let body: { format?: string; report?: LpReportResult; reportId?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = {};
  }
  const fmt = (body.format || 'pdf').toLowerCase();
  if (fmt !== 'pdf' && fmt !== 'xlsx') {
    return NextResponse.json({ error: 'format must be pdf or xlsx' }, { status: 400 });
  }
  const report = body.report ?? (await resolveTargetReport(req, body.reportId));
  return renderLpExport(report, fmt);
}
