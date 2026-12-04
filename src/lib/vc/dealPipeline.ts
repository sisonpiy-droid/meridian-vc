// MeridianVC — Project Ascension V5
// Monday Partner Meeting Deal Pipeline & Conviction Velocity Engine
//
// Persists strictly org-scoped deals into Neon PostgreSQL / SQLite (`recordType = 'vc_pipeline_deal'`).
// Strict Empty-Workspace: ZERO fake/seeded deals by default.
// Zero hardcoded FX rates: active capital requested is strictly aggregated by native currency!

import crypto from 'node:crypto';
import {
  canPrincipalAccessRecord,
  deleteDomainRecord,
  getDomainRecord,
  listDomainRecords,
  upsertDomainRecord,
} from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import type { SupportedCurrency } from './currencyPolicy';

export const PIPELINE_RECORD_TYPE = 'vc_pipeline_deal';

export const PIPELINE_STAGES = [
  'sourced',
  'first_meeting',
  'deep_diligence',
  'ic_prep',
  'term_sheet',
  'closed',
  'passed',
] as const;

export type PipelineStage = (typeof PIPELINE_STAGES)[number];

export const PIPELINE_ACTIVE_STAGES: ReadonlyArray<PipelineStage> = [
  'sourced',
  'first_meeting',
  'deep_diligence',
  'ic_prep',
  'term_sheet',
];

export const PIPELINE_SLA_MONITORED_STAGES: ReadonlyArray<PipelineStage> = [
  'first_meeting',
  'deep_diligence',
];

export const PIPELINE_SLA_THRESHOLD_DAYS = 14;

export const PIPELINE_SOURCE_CHANNELS = [
  'inbound',
  'founder_referral',
  'co_investor',
  'thesis_radar',
  'outbound',
] as const;

export type PipelineSourceChannel = (typeof PIPELINE_SOURCE_CHANNELS)[number];

export const PASS_REASON_CATEGORIES = [
  'valuation',
  'market_size',
  'unit_economics',
  'moat',
  'team_fit',
  'timing',
  'regulatory',
  'negative_thesis',
] as const;

export type PassReasonCategory = (typeof PASS_REASON_CATEGORIES)[number];

const VALID_CURRENCIES: ReadonlyArray<SupportedCurrency> = [
  'INR',
  'USD',
  'EUR',
  'GBP',
  'SGD',
  'AED',
  'JPY',
];

export interface PipelineDealRecord {
  id: string;
  orgId: string;
  fundName: string;
  companyName: string;
  sector: string;
  stage: PipelineStage;
  currency: SupportedCurrency;
  askingCheck: number;
  proposedValuation: number;
  partnerOwner: string;
  sourceChannel: PipelineSourceChannel;
  convictionScore: number; // 1..5
  keyThesis: string;
  openRisks: string[];
  passReasonCategory: PassReasonCategory | null;
  passRationale: string | null;
  dealRoomId: string | null;
  restrictedRoomId?: string;
  stageEnteredAt: string;
  updatedAt: string;
  createdAt: string;
  createdBy: string;
}

export interface CreatePipelineDealInput {
  id?: string;
  fundName?: string;
  companyName: string;
  sector?: string;
  stage?: PipelineStage;
  currency?: SupportedCurrency;
  askingCheck?: number;
  proposedValuation?: number;
  partnerOwner?: string;
  sourceChannel?: PipelineSourceChannel;
  convictionScore?: number;
  keyThesis?: string;
  openRisks?: string[];
  passReasonCategory?: PassReasonCategory | null;
  passRationale?: string | null;
  dealRoomId?: string | null;
  restrictedRoomId?: string;
  stageEnteredAt?: string;
}

export interface UpdatePipelineDealInput {
  fundName?: string;
  companyName?: string;
  sector?: string;
  stage?: PipelineStage;
  currency?: SupportedCurrency;
  askingCheck?: number;
  proposedValuation?: number;
  partnerOwner?: string;
  sourceChannel?: PipelineSourceChannel;
  convictionScore?: number;
  keyThesis?: string;
  openRisks?: string[];
  passReasonCategory?: PassReasonCategory | null;
  passRationale?: string | null;
  dealRoomId?: string | null;
  stageEnteredAt?: string;
}

export interface PipelineListFilters {
  stage?: PipelineStage;
  partnerOwner?: string;
  fundName?: string;
  currency?: SupportedCurrency;
  sourceChannel?: PipelineSourceChannel;
}

export interface PipelineSlaAgingAlert {
  dealId: string;
  companyName: string;
  fundName: string;
  stage: 'first_meeting' | 'deep_diligence';
  partnerOwner: string;
  daysInStage: number;
  slaThresholdDays: number;
  severity: 'warning' | 'critical';
  message: string;
}

export interface NativeCurrencyCapitalBucket {
  currency: SupportedCurrency;
  dealCount: number;
  totalAskingCheck: number;
  totalProposedValuation: number;
}

export interface PipelineAnalyticsSummary {
  totalDeals: number;
  activeDealsCount: number;
  closedDealsCount: number;
  passedDealsCount: number;
  stageCounts: Record<PipelineStage, number>;
  /** Strictly grouped by native currency — ZERO silent cross-currency FX conversion */
  activeCapitalRequestedByCurrency: Record<string, NativeCurrencyCapitalBucket>;
  averageConvictionScore: number | null;
  activeAverageConvictionScore: number | null;
  slaAgingAlerts: PipelineSlaAgingAlert[];
  antiPortfolioBreakdown: {
    totalPassed: number;
    byCategory: Record<
      PassReasonCategory | 'unspecified',
      { count: number; pctOfPassed: number; companies: string[] }
    >;
    topPassReason: PassReasonCategory | null;
  };
  sourceChannelBreakdown: Record<
    PipelineSourceChannel,
    { total: number; active: number; closed: number; passed: number }
  >;
  averageDaysInStage: Record<PipelineStage, number | null>;
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function isValidPipelineStage(val: unknown): val is PipelineStage {
  return typeof val === 'string' && (PIPELINE_STAGES as readonly string[]).includes(val);
}

export function isValidSourceChannel(val: unknown): val is PipelineSourceChannel {
  return typeof val === 'string' && (PIPELINE_SOURCE_CHANNELS as readonly string[]).includes(val);
}

export function isValidPassReasonCategory(val: unknown): val is PassReasonCategory {
  return typeof val === 'string' && (PASS_REASON_CATEGORIES as readonly string[]).includes(val);
}

export function isValidCurrency(val: unknown): val is SupportedCurrency {
  return typeof val === 'string' && (VALID_CURRENCIES as readonly string[]).includes(val);
}

function normalizeConvictionScore(raw: unknown, fallback = 3): number {
  if (raw === undefined || raw === null) return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 1 || num > 5) {
    throw new Error('convictionScore must be a number between 1 and 5.');
  }
  return r1(num);
}

function normalizeNonNegativeNumber(raw: unknown, fieldName: string, fallback = 0): number {
  if (raw === undefined || raw === null) return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`${fieldName} must be a non-negative number.`);
  }
  return r2(num);
}

function normalizeIsoTimestamp(raw: unknown, fallback: string, fieldName: string): string {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw !== 'string') {
    throw new Error(`${fieldName} must be an ISO-8601 date string.`);
  }
  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) {
    throw new Error(`${fieldName} is not a valid ISO-8601 timestamp.`);
  }
  return new Date(parsed).toISOString();
}

function normalizeOpenRisks(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

/**
 * Computes deterministic Monday Partner Meeting pipeline analytics:
 * stage funnel counts, native-currency capital buckets (zero hardcoded FX),
 * average conviction scores, 14-day SLA aging alerts for first_meeting / deep_diligence,
 * and anti-portfolio pass-reason breakdown.
 */
export function computePipelineAnalytics(
  deals: PipelineDealRecord[],
  nowMs = Date.now()
): PipelineAnalyticsSummary {
  const stageCounts: Record<PipelineStage, number> = {
    sourced: 0,
    first_meeting: 0,
    deep_diligence: 0,
    ic_prep: 0,
    term_sheet: 0,
    closed: 0,
    passed: 0,
  };

  const activeCapitalRequestedByCurrency: Record<string, NativeCurrencyCapitalBucket> = {};
  const slaAgingAlerts: PipelineSlaAgingAlert[] = [];

  const sourceChannelBreakdown: Record<
    PipelineSourceChannel,
    { total: number; active: number; closed: number; passed: number }
  > = {
    inbound: { total: 0, active: 0, closed: 0, passed: 0 },
    founder_referral: { total: 0, active: 0, closed: 0, passed: 0 },
    co_investor: { total: 0, active: 0, closed: 0, passed: 0 },
    thesis_radar: { total: 0, active: 0, closed: 0, passed: 0 },
    outbound: { total: 0, active: 0, closed: 0, passed: 0 },
  };

  const passByCategory: Record<
    PassReasonCategory | 'unspecified',
    { count: number; pctOfPassed: number; companies: string[] }
  > = {
    valuation: { count: 0, pctOfPassed: 0, companies: [] },
    market_size: { count: 0, pctOfPassed: 0, companies: [] },
    unit_economics: { count: 0, pctOfPassed: 0, companies: [] },
    moat: { count: 0, pctOfPassed: 0, companies: [] },
    team_fit: { count: 0, pctOfPassed: 0, companies: [] },
    timing: { count: 0, pctOfPassed: 0, companies: [] },
    regulatory: { count: 0, pctOfPassed: 0, companies: [] },
    negative_thesis: { count: 0, pctOfPassed: 0, companies: [] },
    unspecified: { count: 0, pctOfPassed: 0, companies: [] },
  };

  const stageDaySums: Record<PipelineStage, { sum: number; count: number }> = {
    sourced: { sum: 0, count: 0 },
    first_meeting: { sum: 0, count: 0 },
    deep_diligence: { sum: 0, count: 0 },
    ic_prep: { sum: 0, count: 0 },
    term_sheet: { sum: 0, count: 0 },
    closed: { sum: 0, count: 0 },
    passed: { sum: 0, count: 0 },
  };

  let activeDealsCount = 0;
  let closedDealsCount = 0;
  let passedDealsCount = 0;
  let totalConvictionSum = 0;
  let activeConvictionSum = 0;

  for (const deal of deals) {
    stageCounts[deal.stage] = (stageCounts[deal.stage] ?? 0) + 1;
    totalConvictionSum += deal.convictionScore;

    const isClosed = deal.stage === 'closed';
    const isPassed = deal.stage === 'passed';
    const isActive = !isClosed && !isPassed;

    const chanBucket = sourceChannelBreakdown[deal.sourceChannel];
    if (chanBucket) {
      chanBucket.total += 1;
      if (isActive) chanBucket.active += 1;
      else if (isClosed) chanBucket.closed += 1;
      else if (isPassed) chanBucket.passed += 1;
    }

    const enteredMs = Date.parse(deal.stageEnteredAt);
    const daysInStage = Number.isNaN(enteredMs)
      ? 0
      : Math.max(0, (nowMs - enteredMs) / 86_400_000);
    stageDaySums[deal.stage].sum += daysInStage;
    stageDaySums[deal.stage].count += 1;

    if (isActive) {
      activeDealsCount += 1;
      activeConvictionSum += deal.convictionScore;

      const cur = deal.currency;
      if (!activeCapitalRequestedByCurrency[cur]) {
        activeCapitalRequestedByCurrency[cur] = {
          currency: cur,
          dealCount: 0,
          totalAskingCheck: 0,
          totalProposedValuation: 0,
        };
      }
      activeCapitalRequestedByCurrency[cur].dealCount += 1;
      activeCapitalRequestedByCurrency[cur].totalAskingCheck = r2(
        activeCapitalRequestedByCurrency[cur].totalAskingCheck + deal.askingCheck
      );
      activeCapitalRequestedByCurrency[cur].totalProposedValuation = r2(
        activeCapitalRequestedByCurrency[cur].totalProposedValuation + deal.proposedValuation
      );

      // SLA Aging Alert: active deals sitting > 14 days in first_meeting or deep_diligence
      if (
        (deal.stage === 'first_meeting' || deal.stage === 'deep_diligence') &&
        daysInStage > PIPELINE_SLA_THRESHOLD_DAYS
      ) {
        const roundedDays = r1(daysInStage);
        const severity: 'warning' | 'critical' =
          daysInStage > PIPELINE_SLA_THRESHOLD_DAYS * 2 ? 'critical' : 'warning';
        slaAgingAlerts.push({
          dealId: deal.id,
          companyName: deal.companyName,
          fundName: deal.fundName,
          stage: deal.stage,
          partnerOwner: deal.partnerOwner,
          daysInStage: roundedDays,
          slaThresholdDays: PIPELINE_SLA_THRESHOLD_DAYS,
          severity,
          message: `${deal.companyName} has sat in "${deal.stage}" for ${roundedDays} days (SLA threshold: ${PIPELINE_SLA_THRESHOLD_DAYS}d; owner: ${deal.partnerOwner}).`,
        });
      }
    } else if (isClosed) {
      closedDealsCount += 1;
    } else if (isPassed) {
      passedDealsCount += 1;
      const reasonKey: PassReasonCategory | 'unspecified' =
        deal.passReasonCategory && isValidPassReasonCategory(deal.passReasonCategory)
          ? deal.passReasonCategory
          : 'unspecified';
      passByCategory[reasonKey].count += 1;
      passByCategory[reasonKey].companies.push(deal.companyName);
    }
  }

  // Sort SLA aging alerts oldest-first
  slaAgingAlerts.sort((a, b) => b.daysInStage - a.daysInStage);

  // Compute Anti-Portfolio percentages and top pass reason
  let topPassReason: PassReasonCategory | null = null;
  let topCount = 0;
  for (const key of [...PASS_REASON_CATEGORIES, 'unspecified'] as const) {
    const entry = passByCategory[key];
    entry.pctOfPassed = passedDealsCount > 0 ? r1((entry.count / passedDealsCount) * 100) : 0;
    if (key !== 'unspecified' && entry.count > topCount) {
      topCount = entry.count;
      topPassReason = key;
    }
  }

  const averageDaysInStage: Record<PipelineStage, number | null> = {
    sourced: null,
    first_meeting: null,
    deep_diligence: null,
    ic_prep: null,
    term_sheet: null,
    closed: null,
    passed: null,
  };
  for (const st of PIPELINE_STAGES) {
    const d = stageDaySums[st];
    averageDaysInStage[st] = d.count > 0 ? r1(d.sum / d.count) : null;
  }

  return {
    totalDeals: deals.length,
    activeDealsCount,
    closedDealsCount,
    passedDealsCount,
    stageCounts,
    activeCapitalRequestedByCurrency,
    averageConvictionScore: deals.length > 0 ? r2(totalConvictionSum / deals.length) : null,
    activeAverageConvictionScore:
      activeDealsCount > 0 ? r2(activeConvictionSum / activeDealsCount) : null,
    slaAgingAlerts,
    antiPortfolioBreakdown: {
      totalPassed: passedDealsCount,
      byCategory: passByCategory,
      topPassReason,
    },
    sourceChannelBreakdown,
    averageDaysInStage,
  };
}

export async function listPipelineDeals(
  principal: RequestPrincipal,
  filters?: PipelineListFilters
): Promise<PipelineDealRecord[]> {
  const rows = await listDomainRecords<PipelineDealRecord>(principal, PIPELINE_RECORD_TYPE);
  let deals = rows.map((r) => r.payload);

  if (filters?.stage) {
    deals = deals.filter((d) => d.stage === filters.stage);
  }
  if (filters?.partnerOwner) {
    const target = filters.partnerOwner.toLowerCase();
    deals = deals.filter((d) => d.partnerOwner.toLowerCase().includes(target));
  }
  if (filters?.fundName) {
    const target = filters.fundName.toLowerCase();
    deals = deals.filter((d) => d.fundName.toLowerCase().includes(target));
  }
  if (filters?.currency) {
    deals = deals.filter((d) => d.currency === filters.currency);
  }
  if (filters?.sourceChannel) {
    deals = deals.filter((d) => d.sourceChannel === filters.sourceChannel);
  }

  return deals;
}

export async function getPipelineDeal(
  principal: RequestPrincipal,
  dealId: string
): Promise<PipelineDealRecord | null> {
  const row = await getDomainRecord<PipelineDealRecord>(
    principal,
    PIPELINE_RECORD_TYPE,
    dealId
  );
  return row ? row.payload : null;
}

export async function createPipelineDeal(
  principal: RequestPrincipal,
  input: CreatePipelineDealInput
): Promise<PipelineDealRecord> {
  const companyName = (input.companyName || '').trim();
  if (!companyName) {
    throw new Error('companyName is required to create a pipeline deal.');
  }

  const stage: PipelineStage = input.stage ?? 'sourced';
  if (!isValidPipelineStage(stage)) {
    throw new Error(`Invalid pipeline stage "${String(input.stage)}".`);
  }

  const sourceChannel: PipelineSourceChannel = input.sourceChannel ?? 'inbound';
  if (!isValidSourceChannel(sourceChannel)) {
    throw new Error(`Invalid sourceChannel "${String(input.sourceChannel)}".`);
  }

  const currency: SupportedCurrency = input.currency ?? 'USD';
  if (!isValidCurrency(currency)) {
    throw new Error(`Unsupported currency "${String(input.currency)}".`);
  }

  let passReasonCategory: PassReasonCategory | null = null;
  if (input.passReasonCategory !== undefined && input.passReasonCategory !== null) {
    if (!isValidPassReasonCategory(input.passReasonCategory)) {
      throw new Error(`Invalid passReasonCategory "${String(input.passReasonCategory)}".`);
    }
    passReasonCategory = input.passReasonCategory;
  }

  if (
    input.restrictedRoomId &&
    !canPrincipalAccessRecord(principal, {
      orgId: principal.orgId,
      restrictedRoomId: input.restrictedRoomId,
    })
  ) {
    throw new Error(`FORBIDDEN: Access denied to restricted room "${input.restrictedRoomId}".`);
  }

  const now = new Date().toISOString();
  const id = input.id?.trim() || `pipe_${crypto.randomBytes(5).toString('hex')}`;
  const stageEnteredAt = normalizeIsoTimestamp(input.stageEnteredAt, now, 'stageEnteredAt');

  const record: PipelineDealRecord = {
    id,
    orgId: principal.orgId,
    fundName: input.fundName?.trim() || principal.orgName || 'Primary Fund',
    companyName,
    sector: input.sector?.trim() || 'General',
    stage,
    currency,
    askingCheck: normalizeNonNegativeNumber(input.askingCheck, 'askingCheck', 0),
    proposedValuation: normalizeNonNegativeNumber(input.proposedValuation, 'proposedValuation', 0),
    partnerOwner: input.partnerOwner?.trim() || principal.displayName || principal.email,
    sourceChannel,
    convictionScore: normalizeConvictionScore(input.convictionScore, 3),
    keyThesis: (input.keyThesis || '').trim(),
    openRisks: normalizeOpenRisks(input.openRisks),
    passReasonCategory,
    passRationale:
      typeof input.passRationale === 'string' && input.passRationale.trim()
        ? input.passRationale.trim()
        : null,
    dealRoomId:
      typeof input.dealRoomId === 'string' && input.dealRoomId.trim()
        ? input.dealRoomId.trim()
        : null,
    restrictedRoomId: input.restrictedRoomId,
    stageEnteredAt,
    createdAt: now,
    updatedAt: now,
    createdBy: principal.email,
  };

  await upsertDomainRecord(
    principal,
    PIPELINE_RECORD_TYPE,
    record.id,
    record,
    record.restrictedRoomId
  );

  return record;
}

export async function updatePipelineDeal(
  principal: RequestPrincipal,
  dealId: string,
  patch: UpdatePipelineDealInput
): Promise<PipelineDealRecord | null> {
  const existing = await getPipelineDeal(principal, dealId);
  if (!existing) return null;

  const now = new Date().toISOString();

  let nextStage = existing.stage;
  if (patch.stage !== undefined) {
    if (!isValidPipelineStage(patch.stage)) {
      throw new Error(`Invalid pipeline stage "${String(patch.stage)}".`);
    }
    nextStage = patch.stage;
  }

  let nextSourceChannel = existing.sourceChannel;
  if (patch.sourceChannel !== undefined) {
    if (!isValidSourceChannel(patch.sourceChannel)) {
      throw new Error(`Invalid sourceChannel "${String(patch.sourceChannel)}".`);
    }
    nextSourceChannel = patch.sourceChannel;
  }

  let nextCurrency = existing.currency;
  if (patch.currency !== undefined) {
    if (!isValidCurrency(patch.currency)) {
      throw new Error(`Unsupported currency "${String(patch.currency)}".`);
    }
    nextCurrency = patch.currency;
  }

  let nextPassReasonCategory = existing.passReasonCategory;
  if (patch.passReasonCategory !== undefined) {
    if (patch.passReasonCategory === null) {
      nextPassReasonCategory = null;
    } else if (!isValidPassReasonCategory(patch.passReasonCategory)) {
      throw new Error(`Invalid passReasonCategory "${String(patch.passReasonCategory)}".`);
    } else {
      nextPassReasonCategory = patch.passReasonCategory;
    }
  }

  // Refresh stageEnteredAt automatically when stage transitions, unless caller supplied an explicit timestamp
  const stageChanged = nextStage !== existing.stage;
  const nextStageEnteredAt =
    patch.stageEnteredAt !== undefined
      ? normalizeIsoTimestamp(patch.stageEnteredAt, now, 'stageEnteredAt')
      : stageChanged
        ? now
        : existing.stageEnteredAt;

  const updated: PipelineDealRecord = {
    ...existing,
    orgId: principal.orgId,
    fundName: patch.fundName !== undefined ? patch.fundName.trim() || existing.fundName : existing.fundName,
    companyName:
      patch.companyName !== undefined ? patch.companyName.trim() || existing.companyName : existing.companyName,
    sector: patch.sector !== undefined ? patch.sector.trim() || existing.sector : existing.sector,
    stage: nextStage,
    currency: nextCurrency,
    askingCheck:
      patch.askingCheck !== undefined
        ? normalizeNonNegativeNumber(patch.askingCheck, 'askingCheck', existing.askingCheck)
        : existing.askingCheck,
    proposedValuation:
      patch.proposedValuation !== undefined
        ? normalizeNonNegativeNumber(patch.proposedValuation, 'proposedValuation', existing.proposedValuation)
        : existing.proposedValuation,
    partnerOwner:
      patch.partnerOwner !== undefined ? patch.partnerOwner.trim() || existing.partnerOwner : existing.partnerOwner,
    sourceChannel: nextSourceChannel,
    convictionScore:
      patch.convictionScore !== undefined
        ? normalizeConvictionScore(patch.convictionScore, existing.convictionScore)
        : existing.convictionScore,
    keyThesis: patch.keyThesis !== undefined ? patch.keyThesis.trim() : existing.keyThesis,
    openRisks: patch.openRisks !== undefined ? normalizeOpenRisks(patch.openRisks) : existing.openRisks,
    passReasonCategory: nextPassReasonCategory,
    passRationale:
      patch.passRationale !== undefined
        ? patch.passRationale === null
          ? null
          : patch.passRationale.trim() || null
        : existing.passRationale,
    dealRoomId:
      patch.dealRoomId !== undefined
        ? patch.dealRoomId === null
          ? null
          : patch.dealRoomId.trim() || null
        : existing.dealRoomId,
    stageEnteredAt: nextStageEnteredAt,
    updatedAt: now,
  };

  await upsertDomainRecord(
    principal,
    PIPELINE_RECORD_TYPE,
    updated.id,
    updated,
    updated.restrictedRoomId
  );

  return updated;
}

export async function deletePipelineDeal(
  principal: RequestPrincipal,
  dealId: string
): Promise<boolean> {
  return deleteDomainRecord(principal, PIPELINE_RECORD_TYPE, dealId);
}
