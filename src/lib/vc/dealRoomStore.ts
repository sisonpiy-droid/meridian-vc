// MeridianVC — Project Ascension V3
// Normalized Relational Deal-Room, Fund IC Policy, Portfolio & LP Store
// Persists strictly into normalized `domain_records` (tenant-scoped + restrictedRoomId ACL).
// ZERO fake defaults: every newly registered fund organisation starts genuinely empty.

import crypto from 'node:crypto';
import {
  canPrincipalAccessRecord,
  getDomainRecord,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import type {
  ContradictionEngineResult,
  ContradictionItem,
} from './contradictionEngine';
import type {
  ExtractedDocumentFact,
  StoredDealDocument,
} from './documentIngestor';
import type {
  BusinessModelFinancialInputs,
  BusinessModelTemplateId,
  CapTableIntelligenceResult,
  FinancialStudioModelResult,
  FundCashFlowEvent,
  LpPortfolioHoldingInput,
  LpReportResult,
} from './financialStudio';
import {
  createDefaultFundIcPolicy,
  createInitialIcWorkflowState,
  type DealIcWorkflowState,
  type FundIcPolicy,
} from './icWorkflow';

export interface DealRoomRecord {
  id: string;
  orgId: string;
  restrictedRoomId?: string;
  companyName: string;
  sector: string;
  businessModel: BusinessModelTemplateId;
  stage: string;
  geography: string;
  currency: 'USD' | 'INR';
  websiteUrl?: string;
  sourceHandoffPacketId?: string;
  /** Document versions stored separately from extracted facts */
  documents: StoredDealDocument[];
  /** Extracted structured facts with page/slide/cell provenance */
  extractedFacts: ExtractedDocumentFact[];
  contradictionReport: ContradictionEngineResult | null;
  contradictions: ContradictionItem[];
  financialInputs: BusinessModelFinancialInputs | null;
  financialModel: FinancialStudioModelResult | null;
  capTable: CapTableIntelligenceResult | null;
  icWorkflow: DealIcWorkflowState;
  diligenceGaps: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface PortfolioMonitoringRecordV3 {
  id: string;
  orgId: string;
  companyName: string;
  sector: string;
  stage: string;
  currency: 'USD' | 'INR';
  initialInvestedM: number;
  followOnInvestedM: number;
  realisedProceedsM: number;
  reportedUnrealisedNavM: number;
  independentlyVerifiedNavM?: number | null;
  valuationBasis: 'independently_verified' | 'company_reported' | 'cost_basis' | 'written_down';
  ownershipPct: number;
  // Underwriting targets
  targetGrossMarginPct: number | null;
  targetMonthlyGrowthPct: number | null;
  targetBurnMultiple: number | null;
  targetMinRunwayMonths: number | null;
  // Latest ACTUAL submitted report (null when founder has not submitted yet!)
  latestReportSubmittedAt: string | null;
  latestSubmittedPeriod: string | null;
  latestSubmittedMetrics: {
    revenueM?: number | null;
    grossMarginPct?: number | null;
    monthlyGrowthPct?: number | null;
    monthlyBurnM?: number | null;
    cashOnHandM?: number | null;
    runwayMonths?: number | null;
    nrrPct?: number | null;
    burnMultiple?: number | null;
  } | null;
  latestUpdateNotes?: string;
  // Strictly distinguishes reporting_missing from thesis_drift!
  reportingStatus: 'up_to_date' | 'reporting_missing' | 'stale_report';
  performanceStatus: 'on_track' | 'operating_variance' | 'thesis_drift' | 'unassessed_missing_report';
  driftAlerts: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const RECORD_TYPES = {
  DEAL_ROOM: 'vc_deal_room',
  IC_POLICY: 'vc_fund_ic_policy',
  CAP_TABLE: 'vc_cap_table',
  LP_REPORT: 'vc_lp_report',
  PORTFOLIO_HOLDING: 'vc_portfolio_holding',
  FUND_CASHFLOWS: 'vc_fund_cashflows',
} as const;

export async function getOrCreateFundIcPolicy(principal: RequestPrincipal): Promise<FundIcPolicy> {
  const existing = await getDomainRecord<FundIcPolicy>(
    principal,
    RECORD_TYPES.IC_POLICY,
    'default_policy'
  );
  if (existing) return existing.payload;
  const fresh = createDefaultFundIcPolicy(principal.orgId, principal.orgName, {
    userId: principal.userId,
    email: principal.email,
    displayName: principal.displayName,
  });
  if (principal.authenticated) {
    await upsertDomainRecord(principal, RECORD_TYPES.IC_POLICY, 'default_policy', fresh);
  }
  return fresh;
}

export async function saveFundIcPolicy(
  principal: RequestPrincipal,
  policy: FundIcPolicy
): Promise<FundIcPolicy> {
  const safe: FundIcPolicy = {
    ...policy,
    orgId: principal.orgId,
    aiAutonomousApprovalPermitted: false,
    updatedBy: principal.email,
    updatedAt: new Date().toISOString(),
  };
  await upsertDomainRecord(principal, RECORD_TYPES.IC_POLICY, 'default_policy', safe);
  return safe;
}

export async function listDealRooms(principal: RequestPrincipal): Promise<DealRoomRecord[]> {
  const rows = await listDomainRecords<DealRoomRecord>(principal, RECORD_TYPES.DEAL_ROOM);
  return rows.map((r) => r.payload);
}

export async function getDealRoom(
  principal: RequestPrincipal,
  dealRoomId: string
): Promise<DealRoomRecord | null> {
  const row = await getDomainRecord<DealRoomRecord>(principal, RECORD_TYPES.DEAL_ROOM, dealRoomId);
  return row ? row.payload : null;
}

export async function saveDealRoom(
  principal: RequestPrincipal,
  room: DealRoomRecord
): Promise<DealRoomRecord> {
  if (
    room.restrictedRoomId &&
    !canPrincipalAccessRecord(principal, {
      orgId: principal.orgId,
      restrictedRoomId: room.restrictedRoomId,
    })
  ) {
    throw new Error(`FORBIDDEN: Access denied to restricted room "${room.restrictedRoomId}".`);
  }
  const updated: DealRoomRecord = {
    ...room,
    orgId: principal.orgId,
    updatedAt: new Date().toISOString(),
  };
  await upsertDomainRecord(
    principal,
    RECORD_TYPES.DEAL_ROOM,
    updated.id,
    updated,
    updated.restrictedRoomId
  );
  return updated;
}

export async function createDealRoom(
  principal: RequestPrincipal,
  input: {
    companyName: string;
    sector?: string;
    businessModel?: BusinessModelTemplateId;
    stage?: string;
    geography?: string;
    currency?: 'USD' | 'INR';
    websiteUrl?: string;
    restrictedRoomId?: string;
    sourceHandoffPacketId?: string;
  }
): Promise<DealRoomRecord> {
  const name = input.companyName.trim();
  if (!name) throw new Error('companyName is required to create a deal room.');

  if (
    input.restrictedRoomId &&
    !canPrincipalAccessRecord(principal, {
      orgId: principal.orgId,
      restrictedRoomId: input.restrictedRoomId,
    })
  ) {
    throw new Error(`FORBIDDEN: Access denied to restricted room "${input.restrictedRoomId}".`);
  }

  const policy = await getOrCreateFundIcPolicy(principal);
  const id = `deal_${crypto.randomBytes(5).toString('hex')}`;
  const now = new Date().toISOString();
  const sector = input.sector?.trim() || 'Consumer / D2C';
  const businessModel: BusinessModelTemplateId =
    input.businessModel ||
    (/saas|software|ai/i.test(sector)
      ? 'b2b_saas'
      : /market|fintech|payment/i.test(sector)
        ? 'marketplace_fintech'
        : 'consumer_d2c');
  const stage = input.stage?.trim() || 'Seed';
  const currency = input.currency || (/india/i.test(input.geography || '') ? 'INR' : 'USD');

  const icWorkflow = createInitialIcWorkflowState({
    dealRoomId: id,
    companyName: name,
    sector,
    stage,
    currency,
    policy,
    facts: [],
    contradictions: [],
    authorEmail: principal.email,
  });

  const room: DealRoomRecord = {
    id,
    orgId: principal.orgId,
    restrictedRoomId: input.restrictedRoomId,
    companyName: name,
    sector,
    businessModel,
    stage,
    geography: input.geography?.trim() || 'India / Global',
    currency,
    websiteUrl: input.websiteUrl?.trim() || undefined,
    sourceHandoffPacketId: input.sourceHandoffPacketId,
    documents: [],
    extractedFacts: [],
    contradictionReport: null,
    contradictions: [],
    financialInputs: null,
    financialModel: null,
    capTable: null,
    icWorkflow,
    diligenceGaps: [
      'Upload primary pitch deck (PDF or PPTX)',
      'Upload financial model / P&L workbook (XLSX or CSV)',
    ],
    createdBy: principal.email,
    createdAt: now,
    updatedAt: now,
  };

  return saveDealRoom(principal, room);
}

export async function listPortfolioHoldingsV3(
  principal: RequestPrincipal
): Promise<PortfolioMonitoringRecordV3[]> {
  const rows = await listDomainRecords<PortfolioMonitoringRecordV3>(
    principal,
    RECORD_TYPES.PORTFOLIO_HOLDING
  );
  return rows.map((r) => r.payload);
}

export async function savePortfolioHoldingV3(
  principal: RequestPrincipal,
  holding: PortfolioMonitoringRecordV3
): Promise<PortfolioMonitoringRecordV3> {
  const rec: PortfolioMonitoringRecordV3 = {
    ...holding,
    orgId: principal.orgId,
    updatedAt: new Date().toISOString(),
  };
  await upsertDomainRecord(principal, RECORD_TYPES.PORTFOLIO_HOLDING, rec.id, rec);
  return rec;
}

export async function listFundCashFlows(
  principal: RequestPrincipal
): Promise<FundCashFlowEvent[]> {
  const row = await getDomainRecord<{ cashFlows: FundCashFlowEvent[] }>(
    principal,
    RECORD_TYPES.FUND_CASHFLOWS,
    'ledger'
  );
  return row?.payload.cashFlows ?? [];
}

export async function saveFundCashFlows(
  principal: RequestPrincipal,
  cashFlows: FundCashFlowEvent[]
): Promise<FundCashFlowEvent[]> {
  await upsertDomainRecord(principal, RECORD_TYPES.FUND_CASHFLOWS, 'ledger', { cashFlows });
  return cashFlows;
}

export async function listSavedLpReports(principal: RequestPrincipal): Promise<LpReportResult[]> {
  const rows = await listDomainRecords<LpReportResult>(principal, RECORD_TYPES.LP_REPORT);
  return rows.map((r) => r.payload);
}

export async function saveLpReport(
  principal: RequestPrincipal,
  report: LpReportResult
): Promise<LpReportResult> {
  await upsertDomainRecord(principal, RECORD_TYPES.LP_REPORT, report.id, report);
  return report;
}

export async function listSavedCapTables(
  principal: RequestPrincipal
): Promise<Array<{ id: string; result: CapTableIntelligenceResult; savedAt: string }>> {
  const rows = await listDomainRecords<{ id: string; result: CapTableIntelligenceResult; savedAt: string }>(
    principal,
    RECORD_TYPES.CAP_TABLE
  );
  return rows.map((r) => r.payload);
}

export async function saveCapTableRecord(
  principal: RequestPrincipal,
  id: string,
  result: CapTableIntelligenceResult
): Promise<{ id: string; result: CapTableIntelligenceResult; savedAt: string }> {
  const rec = { id, result, savedAt: new Date().toISOString() };
  await upsertDomainRecord(principal, RECORD_TYPES.CAP_TABLE, id, rec);
  return rec;
}

export function holdingsToLpInputs(
  holdings: PortfolioMonitoringRecordV3[]
): LpPortfolioHoldingInput[] {
  return holdings.map((h) => ({
    id: h.id,
    companyName: h.companyName,
    sector: h.sector,
    initialInvestedM: h.initialInvestedM,
    followOnInvestedM: h.followOnInvestedM,
    realisedProceedsM: h.realisedProceedsM,
    reportedUnrealisedNavM: h.reportedUnrealisedNavM,
    independentlyVerifiedNavM: h.independentlyVerifiedNavM,
    valuationBasis: h.valuationBasis,
    valuationDate: h.updatedAt.slice(0, 10),
    ownershipPct: h.ownershipPct,
    notes: h.latestUpdateNotes,
  }));
}
