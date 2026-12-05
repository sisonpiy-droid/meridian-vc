import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { createControlPlaneRun } from '@/lib/platform/controlPlane';
import {
  listPortfolioHoldingsV3,
  savePortfolioHoldingV3,
  type PortfolioMonitoringRecordV3,
} from '@/lib/vc/dealRoomStore';
import {
  applyExtractedUpdateToCompany,
  parseFounderUpdateEmail,
  runPortfolioAnalysis,
} from '@/lib/vc/portfolio';
import { DEFAULT_FUND_PROFILE } from '@/lib/vc/presets';
import type { FundProfile, LlmConfig, PortfolioCompany } from '@/lib/vc/types';
import { registerMeridianV3Handlers } from '@/lib/vc/v3Handlers';

registerMeridianV3Handlers();

export const runtime = 'nodejs';

interface PortfolioRequestBody {
  action?: 'add_holding' | 'submit_report' | 'check_drift' | 'analyze';
  holding?: Partial<PortfolioMonitoringRecordV3>;
  holdingId?: string;
  submittedPeriod?: string;
  submittedMetrics?: PortfolioMonitoringRecordV3['latestSubmittedMetrics'];
  updateNotes?: string;
  fundProfile?: Partial<FundProfile>;
  companies?: PortfolioCompany[];
  winnerWeightPct?: number;
  rawUpdateEmail?: string;
  targetCompanyId?: string;
  llmConfig?: LlmConfig;
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const holdings = await listPortfolioHoldingsV3(principal);
  return NextResponse.json({
    orgId: principal.orgId,
    holdings,
    summary: {
      totalHoldings: holdings.length,
      reportingMissingCount: holdings.filter((h) => h.reportingStatus === 'reporting_missing').length,
      thesisDriftCount: holdings.filter((h) => h.performanceStatus === 'thesis_drift').length,
      operatingVarianceCount: holdings.filter((h) => h.performanceStatus === 'operating_variance').length,
      onTrackCount: holdings.filter((h) => h.performanceStatus === 'on_track').length,
    },
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PortfolioRequestBody;

    if (body.action === 'add_holding') {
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
      const h = body.holding;
      if (!h?.companyName?.trim()) {
        return NextResponse.json({ error: 'holding.companyName is required.' }, { status: 400 });
      }
      const now = new Date().toISOString();
      const hasSubmitted = Boolean(
        h.latestSubmittedMetrics &&
          Object.values(h.latestSubmittedMetrics).some((v) => typeof v === 'number')
      );
      const record: PortfolioMonitoringRecordV3 = {
        id: h.id || `hold_${crypto.randomBytes(5).toString('hex')}`,
        orgId: principal.orgId,
        companyName: h.companyName.trim(),
        sector: h.sector?.trim() || 'Consumer / D2C',
        stage: h.stage?.trim() || 'Seed',
        currency: h.currency || 'USD',
        initialInvestedM: Number(h.initialInvestedM ?? 0),
        followOnInvestedM: Number(h.followOnInvestedM ?? 0),
        realisedProceedsM: Number(h.realisedProceedsM ?? 0),
        reportedUnrealisedNavM: Number(h.reportedUnrealisedNavM ?? h.initialInvestedM ?? 0),
        independentlyVerifiedNavM:
          typeof h.independentlyVerifiedNavM === 'number' ? h.independentlyVerifiedNavM : null,
        valuationBasis: h.valuationBasis || 'cost_basis',
        ownershipPct: Number(h.ownershipPct ?? 0),
        targetGrossMarginPct: typeof h.targetGrossMarginPct === 'number' ? h.targetGrossMarginPct : null,
        targetMonthlyGrowthPct: typeof h.targetMonthlyGrowthPct === 'number' ? h.targetMonthlyGrowthPct : null,
        targetBurnMultiple: typeof h.targetBurnMultiple === 'number' ? h.targetBurnMultiple : null,
        targetMinRunwayMonths: typeof h.targetMinRunwayMonths === 'number' ? h.targetMinRunwayMonths : 12,
        latestReportSubmittedAt: hasSubmitted ? (h.latestReportSubmittedAt || now) : null,
        latestSubmittedPeriod: hasSubmitted ? (h.latestSubmittedPeriod || now.slice(0, 7)) : null,
        latestSubmittedMetrics: hasSubmitted ? (h.latestSubmittedMetrics ?? null) : null,
        latestUpdateNotes: h.latestUpdateNotes,
        reportingStatus: hasSubmitted ? 'up_to_date' : 'reporting_missing',
        performanceStatus: hasSubmitted ? 'on_track' : 'unassessed_missing_report',
        driftAlerts: hasSubmitted
          ? []
          : ['No founder report submitted yet — reporting_missing (not penalized as poor performance).'],
        createdBy: principal.email,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await savePortfolioHoldingV3(principal, record);
      return NextResponse.json({ holding: saved }, { status: 201 });
    }

    if (body.action === 'submit_report') {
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
      if (!body.holdingId) {
        return NextResponse.json({ error: 'holdingId is required.' }, { status: 400 });
      }
      const all = await listPortfolioHoldingsV3(principal);
      const target = all.find((x) => x.id === body.holdingId);
      if (!target) {
        return NextResponse.json({ error: 'Portfolio holding not found.' }, { status: 404 });
      }
      const now = new Date().toISOString();
      target.latestReportSubmittedAt = now;
      target.latestSubmittedPeriod = body.submittedPeriod || now.slice(0, 7);
      target.latestSubmittedMetrics = {
        ...(target.latestSubmittedMetrics ?? {}),
        ...(body.submittedMetrics ?? {}),
      };
      if (typeof body.updateNotes === 'string') {
        target.latestUpdateNotes = body.updateNotes;
      }
      target.reportingStatus = 'up_to_date';
      const saved = await savePortfolioHoldingV3(principal, target);
      return NextResponse.json({ holding: saved }, { status: 200 });
    }

    if (body.action === 'check_drift') {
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
      const { run } = await createControlPlaneRun(principal, {
        workflowType: 'vc_portfolio_drift_check',
        loopType: 'F_monitoring',
        objective: `Audit portfolio thesis drift across submitted reports for ${principal.orgName}`,
        approvalRequired: false,
        customSteps: [
          {
            stepId: 'drift_1',
            handlerKey: 'vc.check_portfolio_drift',
            agentId: 'vc_portfolio_monitor',
            name: 'Evaluate Portfolio Thesis Drift vs Reporting Status',
            dependsOn: [],
          },
        ],
      });
      const holdings = await listPortfolioHoldingsV3(principal);
      return NextResponse.json({ run, holdings }, { status: 200 });
    }

    const fundProfile: FundProfile = {
      ...DEFAULT_FUND_PROFILE,
      ...(body.fundProfile ?? {}),
      targetSectors: Array.isArray(body.fundProfile?.targetSectors)
        ? body.fundProfile.targetSectors
        : DEFAULT_FUND_PROFILE.targetSectors,
      negativeThesis: Array.isArray(body.fundProfile?.negativeThesis)
        ? body.fundProfile.negativeThesis
        : DEFAULT_FUND_PROFILE.negativeThesis,
    };

    const companies: PortfolioCompany[] = Array.isArray(body.companies) ? body.companies : [];

    let updatedCompany: PortfolioCompany | undefined;
    if (body.rawUpdateEmail && body.rawUpdateEmail.trim().length > 0) {
      let target = body.targetCompanyId
        ? companies.find((c) => c.id === body.targetCompanyId)
        : undefined;
      if (!target) {
        const lower = body.rawUpdateEmail.toLowerCase();
        target = companies.find((c) =>
          lower.includes(c.companyName.toLowerCase().split(' ')[0])
        );
      }
      if (target) {
        const extracted = parseFounderUpdateEmail(body.rawUpdateEmail, target.companyName);
        updatedCompany = applyExtractedUpdateToCompany(target, extracted, body.rawUpdateEmail);
      }
    }

    const result = await runPortfolioAnalysis({
      fundProfile,
      companies,
      winnerWeightPct: body.winnerWeightPct,
      rawUpdateEmail: body.rawUpdateEmail,
      targetCompanyId: body.targetCompanyId,
      llmConfig: body.llmConfig,
    });

    return NextResponse.json(
      updatedCompany ? { ...result, updatedCompany } : result,
      { status: 200 }
    );
  } catch (err) {
    console.error('[api/portfolio] error:', err);
    return NextResponse.json(
      { error: 'Failed to execute portfolio analysis pipeline.' },
      { status: 500 }
    );
  }
}
