import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { appendAuditLog, loadPlatformState, mutatePlatformState } from '@/lib/platform/store';
import {
  runFinancialLab,
  type CapTableInput,
  type FinancialLabInputs,
  type FinancialLabResult,
  type MarketSizingInput,
} from '@/lib/vc/financials';
import {
  evaluateSectorFramework,
  listSectorFrameworks,
  type SectorMetricSnapshot,
} from '@/lib/vc/frameworks';

export const runtime = 'nodejs';

interface SavedFinancialModelRecord {
  id: string;
  orgId: string;
  entityId?: string;
  companyName: string;
  sector: string;
  model: FinancialLabResult;
  createdBy: string;
  createdAt: string;
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();
  const domain = state.domainData[principal.orgId] ?? {};
  const models = Array.isArray(domain.financialModels)
    ? (domain.financialModels as SavedFinancialModelRecord[])
    : [];

  return NextResponse.json({
    models: models.filter((m) => m.orgId === principal.orgId),
    frameworks: listSectorFrameworks().map((f) => ({
      id: f.id,
      name: f.name,
      tagline: f.tagline,
      primaryRevenueModel: f.primaryRevenueModel,
      valuationBasis: f.valuationBasis,
      kpiBenchmarks: f.kpiBenchmarks,
    })),
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);

  let body: {
    companyName?: string;
    sector?: string;
    entityId?: string;
    contextText?: string;
    inputs?: FinancialLabInputs;
    capTable?: CapTableInput;
    horizonYears?: number;
    baseArrCagrPct?: number;
    baseExitMultiple?: number;
    carryPct?: number;
    feeDragPct?: number;
    exitMultiples?: number[];
    arrGrowthRatesPct?: number[];
    marketSizing?: MarketSizingInput;
    extraSectorMetrics?: Partial<SectorMetricSnapshot>;
    saveToOrg?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const companyName = (body.companyName || body.inputs?.companyName || 'Target Company').trim();
  const sector = (body.sector || body.inputs?.sector || 'B2B SaaS').trim();
  const inputs: FinancialLabInputs = {
    ...(body.inputs ?? {}),
    companyName,
    sector,
  };
  const capTable: CapTableInput = body.capTable ?? {
    entryCheckM: 0,
    preMoneyValuationM: 0,
    followOnRounds: [],
  };

  const model = runFinancialLab({
    inputs,
    capTable,
    horizonYears: body.horizonYears,
    baseArrCagrPct: body.baseArrCagrPct,
    baseExitMultiple: body.baseExitMultiple,
    carryPct: body.carryPct,
    feeDragPct: body.feeDragPct,
    exitMultiples: body.exitMultiples,
    arrGrowthRatesPct: body.arrGrowthRatesPct,
    marketSizing: body.marketSizing,
  });

  // Compute GMV/take-rate if annualGmvM & revenue provided
  const gmvM = typeof inputs.annualGmvM === 'number' && inputs.annualGmvM > 0 ? inputs.annualGmvM : null;
  const revM =
    typeof inputs.annualRevenueM === 'number' && inputs.annualRevenueM > 0
      ? inputs.annualRevenueM
      : typeof inputs.currentArrM === 'number' && inputs.currentArrM > 0
        ? inputs.currentArrM
        : null;

  const sectorMetrics: SectorMetricSnapshot = {
    grossMarginPct: model.metrics.grossMarginPct?.value ?? null,
    contributionMarginPct: model.metrics.contributionMarginPct?.value ?? null,
    nrrPct: model.metrics.nrrPct?.value ?? null,
    grrPct: model.metrics.grrPct?.value ?? null,
    burnMultiple: model.metrics.burnMultiple?.value ?? null,
    cacPaybackMonths: model.metrics.cacPaybackMonths?.value ?? null,
    ltvCacRatio: model.metrics.ltvCacRatio?.value ?? null,
    runwayMonths: model.metrics.runwayMonths?.value ?? null,
    revenueGrowthPct: model.metrics.revenueGrowthPct?.value ?? null,
    workingCapitalDays: model.metrics.workingCapitalDays?.value ?? null,
    takeRatePct: gmvM !== null && revM !== null ? Math.round((revM / gmvM) * 1000) / 10 : null,
    gmvToNetRevRatio: gmvM !== null && revM !== null ? Math.round((gmvM / revM) * 10) / 10 : null,
    ...(body.extraSectorMetrics ?? {}),
  };

  const sectorAudit = evaluateSectorFramework(sector, sectorMetrics, body.contextText || '');

  let savedId: string | undefined;
  if (body.saveToOrg && (!principal.authenticated || principal.role !== 'viewer')) {
    savedId = await mutatePlatformState((state) => {
      if (!state.domainData[principal.orgId]) {
        state.domainData[principal.orgId] = {};
      }
      const domain = state.domainData[principal.orgId];
      const existing = Array.isArray(domain.financialModels)
        ? (domain.financialModels as SavedFinancialModelRecord[])
        : [];
      const rec: SavedFinancialModelRecord = {
        id: `fin_${crypto.randomBytes(4).toString('hex')}`,
        orgId: principal.orgId,
        entityId: body.entityId,
        companyName,
        sector: sectorAudit.frameworkName,
        model,
        createdBy: principal.email,
        createdAt: new Date().toISOString(),
      };
      domain.financialModels = [rec, ...existing].slice(0, 40);
      appendAuditLog(state, {
        orgId: principal.orgId,
        actorId: principal.userId,
        actorRole: principal.role,
        action: 'financials.model_saved',
        resourceType: 'financial_model',
        resourceId: rec.id,
        details: {
          companyName,
          sector: sectorAudit.frameworkName,
          variancesCount: model.variances.length,
          unknownCount: model.unknownMetricKeys.length,
        },
      });
      return rec.id;
    });
  }

  return NextResponse.json({
    savedId,
    model,
    sectorAudit,
    frameworks: listSectorFrameworks().map((f) => ({
      id: f.id,
      name: f.name,
      tagline: f.tagline,
      valuationBasis: f.valuationBasis,
    })),
  });
}
