'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Clock,
  FolderKanban,
  Kanban,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CreatePipelineDealInput,
  PassReasonCategory,
  PipelineAnalyticsSummary,
  PipelineDealRecord,
  PipelineSourceChannel,
  PipelineStage,
} from '@/lib/vc/dealPipeline';
import type { SupportedCurrency } from '@/lib/vc/currencyPolicy';
import type { DealInput, TeamMember } from '@/lib/vc/types';
import { openOrgAuthDrawer } from './platform/AscensionPlatformDock';

const GUEST_PIPELINE_STORAGE_KEY = 'meridian_vc_guest_pipeline_v1';

function loadGuestPipelineDeals(): PipelineDealRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(GUEST_PIPELINE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PipelineDealRecord[]) : [];
  } catch {
    return [];
  }
}

function saveGuestPipelineDeals(deals: PipelineDealRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(GUEST_PIPELINE_STORAGE_KEY, JSON.stringify(deals));
  } catch {
    // Non-blocking
  }
}

/** Three made-up startups, so a first visitor can see the page working. */
function examplePipelineDeals(fundName: string): PipelineDealRecord[] {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const make = (n: number, d: Pick<PipelineDealRecord, 'companyName' | 'sector' | 'stage' | 'askingCheck' | 'proposedValuation' | 'convictionScore' | 'keyThesis' | 'openRisks' | 'sourceChannel'>, since: number): PipelineDealRecord => ({
    id: `pipe_local_example_${n}`, orgId: 'org_guest_meridian-vc', fundName, currency: 'INR', partnerOwner: 'You',
    passReasonCategory: null, passRationale: null, dealRoomId: null,
    stageEnteredAt: daysAgo(since), updatedAt: daysAgo(since), createdAt: daysAgo(since + 7), createdBy: 'example', ...d,
  });
  return [
    make(1, { companyName: 'Kesar Foods (example)', sector: 'Snacks', stage: 'deep_diligence', askingCheck: 3, proposedValuation: 60, convictionScore: 3, keyThesis: 'Healthy snacks with strong repeat orders.', openRisks: ['Revenue in the deck is really GMV'], sourceChannel: 'founder_referral' }, 18),
    make(2, { companyName: 'Rasta Logistics (example)', sector: 'Logistics', stage: 'first_meeting', askingCheck: 2, proposedValuation: 35, convictionScore: 4, keyThesis: 'Fills empty return trucks between small cities.', openRisks: ['Two customers bring most of the revenue'], sourceChannel: 'inbound' }, 4),
    make(3, { companyName: 'Neem Health (example)', sector: 'Health', stage: 'sourced', askingCheck: 1.5, proposedValuation: 20, convictionScore: 2, keyThesis: 'Low-cost clinics run by nurses.', openRisks: ['Not licensed in every state'], sourceChannel: 'outbound' }, 1),
  ];
}

function computeLocalPipelineAnalytics(deals: PipelineDealRecord[]): PipelineAnalyticsSummary {
  const activeStages: PipelineStage[] = ['sourced', 'first_meeting', 'deep_diligence', 'ic_prep', 'term_sheet'];
  const stageCounts: Record<PipelineStage, number> = {
    sourced: 0,
    first_meeting: 0,
    deep_diligence: 0,
    ic_prep: 0,
    term_sheet: 0,
    closed: 0,
    passed: 0,
  };
  const stageDaySums: Record<PipelineStage, number> = {
    sourced: 0,
    first_meeting: 0,
    deep_diligence: 0,
    ic_prep: 0,
    term_sheet: 0,
    closed: 0,
    passed: 0,
  };
  const activeCapitalRequestedByCurrency: PipelineAnalyticsSummary['activeCapitalRequestedByCurrency'] = {};
  const byCategory: PipelineAnalyticsSummary['antiPortfolioBreakdown']['byCategory'] = {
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
  const sourceChannelBreakdown: PipelineAnalyticsSummary['sourceChannelBreakdown'] = {
    inbound: { total: 0, active: 0, closed: 0, passed: 0 },
    founder_referral: { total: 0, active: 0, closed: 0, passed: 0 },
    co_investor: { total: 0, active: 0, closed: 0, passed: 0 },
    thesis_radar: { total: 0, active: 0, closed: 0, passed: 0 },
    outbound: { total: 0, active: 0, closed: 0, passed: 0 },
  };
  const slaAgingAlerts: PipelineAnalyticsSummary['slaAgingAlerts'] = [];

  let activeDealsCount = 0;
  let closedDealsCount = 0;
  let passedDealsCount = 0;
  let totalConv = 0;
  let activeConv = 0;
  const nowMs = Date.now();

  for (const d of deals) {
    stageCounts[d.stage] = (stageCounts[d.stage] || 0) + 1;
    const days = Math.max(0, Math.floor((nowMs - new Date(d.stageEnteredAt).getTime()) / (1000 * 60 * 60 * 24)));
    stageDaySums[d.stage] = (stageDaySums[d.stage] || 0) + days;
    totalConv += d.convictionScore;

    const src = sourceChannelBreakdown[d.sourceChannel];
    if (src) src.total += 1;

    if (activeStages.includes(d.stage)) {
      activeDealsCount += 1;
      activeConv += d.convictionScore;
      if (src) src.active += 1;
      const cur = d.currency;
      if (!activeCapitalRequestedByCurrency[cur]) {
        activeCapitalRequestedByCurrency[cur] = {
          currency: cur,
          dealCount: 0,
          totalAskingCheck: 0,
          totalProposedValuation: 0,
        };
      }
      activeCapitalRequestedByCurrency[cur].dealCount += 1;
      activeCapitalRequestedByCurrency[cur].totalAskingCheck =
        Math.round((activeCapitalRequestedByCurrency[cur].totalAskingCheck + d.askingCheck) * 100) / 100;
      activeCapitalRequestedByCurrency[cur].totalProposedValuation =
        Math.round((activeCapitalRequestedByCurrency[cur].totalProposedValuation + d.proposedValuation) * 100) / 100;

      if ((d.stage === 'first_meeting' || d.stage === 'deep_diligence') && days > 14) {
        slaAgingAlerts.push({
          dealId: d.id,
          companyName: d.companyName,
          fundName: d.fundName,
          stage: d.stage,
          partnerOwner: d.partnerOwner,
          daysInStage: days,
          slaThresholdDays: 14,
          severity: days > 28 ? 'critical' : 'warning',
          message: `${d.companyName} has been in ${d.stage.replace(/_/g, ' ')} for ${days} days (SLA: 14d).`,
        });
      }
    } else if (d.stage === 'closed') {
      closedDealsCount += 1;
      if (src) src.closed += 1;
    } else if (d.stage === 'passed') {
      passedDealsCount += 1;
      if (src) src.passed += 1;
      const cat = d.passReasonCategory ?? 'unspecified';
      byCategory[cat].count += 1;
      byCategory[cat].companies.push(d.companyName);
    }
  }

  let topPassReason: PassReasonCategory | null = null;
  let topPassCount = 0;
  for (const key of Object.keys(byCategory) as Array<PassReasonCategory | 'unspecified'>) {
    byCategory[key].pctOfPassed =
      passedDealsCount > 0 ? Math.round((byCategory[key].count / passedDealsCount) * 1000) / 10 : 0;
    if (key !== 'unspecified' && byCategory[key].count > topPassCount) {
      topPassCount = byCategory[key].count;
      topPassReason = key;
    }
  }

  const averageDaysInStage: Record<PipelineStage, number | null> = {
    sourced: stageCounts.sourced > 0 ? Math.round((stageDaySums.sourced / stageCounts.sourced) * 10) / 10 : null,
    first_meeting: stageCounts.first_meeting > 0 ? Math.round((stageDaySums.first_meeting / stageCounts.first_meeting) * 10) / 10 : null,
    deep_diligence: stageCounts.deep_diligence > 0 ? Math.round((stageDaySums.deep_diligence / stageCounts.deep_diligence) * 10) / 10 : null,
    ic_prep: stageCounts.ic_prep > 0 ? Math.round((stageDaySums.ic_prep / stageCounts.ic_prep) * 10) / 10 : null,
    term_sheet: stageCounts.term_sheet > 0 ? Math.round((stageDaySums.term_sheet / stageCounts.term_sheet) * 10) / 10 : null,
    closed: stageCounts.closed > 0 ? Math.round((stageDaySums.closed / stageCounts.closed) * 10) / 10 : null,
    passed: stageCounts.passed > 0 ? Math.round((stageDaySums.passed / stageCounts.passed) * 10) / 10 : null,
  };

  return {
    totalDeals: deals.length,
    activeDealsCount,
    closedDealsCount,
    passedDealsCount,
    stageCounts,
    activeCapitalRequestedByCurrency,
    averageConvictionScore: deals.length > 0 ? Math.round((totalConv / deals.length) * 10) / 10 : null,
    activeAverageConvictionScore: activeDealsCount > 0 ? Math.round((activeConv / activeDealsCount) * 10) / 10 : null,
    slaAgingAlerts,
    antiPortfolioBreakdown: {
      totalPassed: passedDealsCount,
      byCategory,
      topPassReason,
    },
    sourceChannelBreakdown,
    averageDaysInStage,
  };
}

interface DealPipelineViewProps {
  activeFundName: string;
  activeCurrency: 'USD' | 'INR';
  teamRoster: TeamMember[];
  openAddDealToken?: number;
  onScreenInQuickIc: (deal: DealInput) => void;
  onOpenDealRooms: () => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'warn') => void;
}

const STAGES: Array<{ id: PipelineStage; label: string; shortLabel: string; dotCls: string }> = [
  { id: 'sourced', label: 'Sourced', shortLabel: 'Sourced', dotCls: 'bg-[#5F6B65]' },
  { id: 'first_meeting', label: 'First Meeting', shortLabel: '1st Mtg', dotCls: 'bg-[#4E5A54]' },
  { id: 'deep_diligence', label: 'Detailed checks', shortLabel: 'Diligence', dotCls: 'bg-[#9A7B3E]' },
  { id: 'ic_prep', label: 'Ready to vote', shortLabel: 'Ready to vote', dotCls: 'bg-[#0B3B2E]' },
  { id: 'term_sheet', label: 'Term Sheet', shortLabel: 'Term Sheet', dotCls: 'bg-[#0B3B2E]' },
  { id: 'closed', label: 'Closed', shortLabel: 'Closed', dotCls: 'bg-[#15803D]' },
  { id: 'passed', label: 'Passed', shortLabel: 'Passed', dotCls: 'bg-[#B91C1C]' },
];

const SOURCE_LABELS: Record<PipelineSourceChannel, string> = {
  inbound: 'Inbound',
  founder_referral: 'Founder Referral',
  co_investor: 'Co-Investor',
  thesis_radar: 'ThesisRadar',
  outbound: 'Outbound',
};

const PASS_REASON_LABELS: Record<PassReasonCategory, string> = {
  valuation: 'Valuation',
  market_size: 'Market Size',
  unit_economics: 'Unit Economics',
  moat: 'Moat / Defensibility',
  team_fit: 'Team Fit',
  timing: 'Timing',
  regulatory: 'Regulatory',
  negative_thesis: 'Not something we invest in',
};

const CURRENCIES: SupportedCurrency[] = ['USD', 'INR', 'EUR', 'GBP', 'SGD', 'AED', 'JPY'];

function formatNativeDealMoney(amount: number, currency: SupportedCurrency): string {
  if (!Number.isFinite(amount) || amount === 0) return '—';
  switch (currency) {
    case 'INR':
      return `₹${amount.toFixed(amount >= 100 ? 0 : 1)} Cr`;
    case 'USD':
      return `$${amount.toFixed(1)}M`;
    case 'EUR':
      return `€${amount.toFixed(1)}M`;
    case 'GBP':
      return `£${amount.toFixed(1)}M`;
    case 'SGD':
      return `S$${amount.toFixed(1)}M`;
    case 'AED':
      return `AED ${amount.toFixed(1)}M`;
    case 'JPY':
      return `¥${amount.toFixed(0)}M`;
    default:
      return `${currency} ${amount.toFixed(1)}M`;
  }
}

function unitSuffixForCurrency(currency: SupportedCurrency): string {
  return currency === 'INR' ? '₹ Cr' : `${currency} M`;
}

function calcDaysInStage(stageEnteredAt: string): number {
  const ms = Date.parse(stageEnteredAt);
  if (Number.isNaN(ms)) return 0;
  return Math.max(0, Math.round((Date.now() - ms) / 86_400_000));
}

function buildQuickIcDealFromPipeline(deal: PipelineDealRecord): DealInput {
  const askM = deal.askingCheck > 0 ? deal.askingCheck : 2.0;
  const preM = deal.proposedValuation > 0 ? deal.proposedValuation : askM * 6;
  return {
    id: `pipe-ic-${deal.id}`,
    companyName: deal.companyName,
    companyUrl: '',
    sector: deal.sector || 'Enterprise Software',
    stage: 'Seed',
    geography: deal.currency === 'INR' ? 'India' : 'US & Global',
    askAmountM: askM,
    preMoneyValuationM: preM,
    arrM: Number(Math.max(0.4, preM * 0.08).toFixed(2)),
    grossMarginPct: 74,
    netContributionMarginPct: 52,
    cacUsd: 4200,
    ltvUsd: 26000,
    monthlyBurnK: 115,
    cashOnHandM: 1.6,
    claimedTamB: 10,
    targetBuyersCount: 25000,
    acvUsd: 22000,
    retentionModel: 'saas-recurring',
    claimedMoat: deal.keyThesis || 'Workflow integration and switching costs under diligence.',
    pitchSummary:
      deal.keyThesis ||
      `${deal.companyName} (${deal.sector}) moved from Partner Pipeline for Quick IC screening.`,
    skipWebFetch: true,
  };
}

export function DealPipelineView({
  activeFundName,
  activeCurrency,
  teamRoster,
  openAddDealToken = 0,
  onScreenInQuickIc,
  onOpenDealRooms,
  onNotify,
}: DealPipelineViewProps) {
  const [deals, setDeals] = useState<PipelineDealRecord[]>([]);
  const [analytics, setAnalytics] = useState<PipelineAnalyticsSummary | null>(null);
  const [authenticated, setAuthenticated] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'board' | 'table'>('board');
  const [searchQuery, setSearchQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<PipelineStage | 'all'>('all');
  const [currencyFilter, setCurrencyFilter] = useState<SupportedCurrency | 'all'>('all');

  // Add Deal Drawer State
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formCompany, setFormCompany] = useState('');
  const [formSector, setFormSector] = useState('Vertical AI SaaS');
  const [formStage, setFormStage] = useState<PipelineStage>('sourced');
  const [formCurrency, setFormCurrency] = useState<SupportedCurrency>(activeCurrency);
  const [formAskingCheck, setFormAskingCheck] = useState('2.5');
  const [formValuation, setFormValuation] = useState('16');
  const [formPartnerOwner, setFormPartnerOwner] = useState(teamRoster[0]?.name || 'Managing Partner');
  const [formSource, setFormSource] = useState<PipelineSourceChannel>('founder_referral');
  const [formConviction, setFormConviction] = useState<number>(4);
  const [formThesis, setFormThesis] = useState('');
  const [formOpenRisks, setFormOpenRisks] = useState('');
  const [formPassCategory, setFormPassCategory] = useState<PassReasonCategory>('valuation');
  const [formPassRationale, setFormPassRationale] = useState('');

  // Inline Pass-Reason Modal when moving a deal to 'passed'
  const [passingDeal, setPassingDeal] = useState<PipelineDealRecord | null>(null);
  const [passModalCategory, setPassModalCategory] = useState<PassReasonCategory>('valuation');
  const [passModalRationale, setPassModalRationale] = useState('');

  const fetchPipeline = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/pipeline');
      if (res.ok) {
        const data = (await res.json()) as {
          authenticated: boolean;
          deals: PipelineDealRecord[];
          analytics: PipelineAnalyticsSummary;
        };
        const isAuth = Boolean(data.authenticated);
        setAuthenticated(isAuth);
        if (isAuth) {
          setDeals(data.deals || []);
          setAnalytics(data.analytics || null);
        } else {
          const guestDeals = loadGuestPipelineDeals();
          setDeals(guestDeals);
          setAnalytics(computeLocalPipelineAnalytics(guestDeals));
        }
      }
    } catch {
      onNotify('Could not fetch partner pipeline.', 'warn');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void fetchPipeline();
    const onAuthChanged = () => {
      void fetchPipeline();
    };
    window.addEventListener('ascension:auth-changed', onAuthChanged);
    return () => window.removeEventListener('ascension:auth-changed', onAuthChanged);
  }, [fetchPipeline]);

  useEffect(() => {
    if (openAddDealToken > 0) {
      setFormCurrency(activeCurrency);
      setDrawerOpen(true);
    }
  }, [openAddDealToken, activeCurrency]);

  const filteredDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deals.filter((d) => {
      if (stageFilter !== 'all' && d.stage !== stageFilter) return false;
      if (currencyFilter !== 'all' && d.currency !== currencyFilter) return false;
      if (q) {
        const match =
          d.companyName.toLowerCase().includes(q) ||
          d.sector.toLowerCase().includes(q) ||
          d.partnerOwner.toLowerCase().includes(q) ||
          d.keyThesis.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [deals, searchQuery, stageFilter, currencyFilter]);

  const handleCreateDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCompany.trim()) {
      onNotify('Company name is required.', 'warn');
      return;
    }
    setSubmitting(true);
    try {
      const payload: CreatePipelineDealInput = {
        fundName: activeFundName,
        companyName: formCompany.trim(),
        sector: formSector.trim() || 'General',
        stage: formStage,
        currency: formCurrency,
        askingCheck: Math.max(0, Number(formAskingCheck) || 0),
        proposedValuation: Math.max(0, Number(formValuation) || 0),
        partnerOwner: formPartnerOwner.trim() || teamRoster[0]?.name || 'Partner',
        sourceChannel: formSource,
        convictionScore: formConviction,
        keyThesis: formThesis.trim(),
        openRisks: formOpenRisks
          .split(/[\n,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        ...(formStage === 'passed'
          ? {
              passReasonCategory: formPassCategory,
              passRationale: formPassRationale.trim() || null,
            }
          : {}),
      };

      if (!authenticated) {
        const now = new Date().toISOString();
        const localDeal: PipelineDealRecord = {
          id: `pipe_local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          orgId: 'org_guest_meridian-vc',
          fundName: payload.fundName || activeFundName,
          companyName: payload.companyName,
          sector: payload.sector || 'General',
          stage: payload.stage || 'sourced',
          currency: payload.currency || activeCurrency,
          askingCheck: payload.askingCheck ?? 0,
          proposedValuation: payload.proposedValuation ?? 0,
          partnerOwner: payload.partnerOwner || 'Partner',
          sourceChannel: payload.sourceChannel || 'founder_referral',
          convictionScore: payload.convictionScore ?? 4,
          keyThesis: payload.keyThesis || '',
          openRisks: payload.openRisks || [],
          passReasonCategory: payload.passReasonCategory ?? null,
          passRationale: payload.passRationale ?? null,
          dealRoomId: null,
          stageEnteredAt: now,
          updatedAt: now,
          createdAt: now,
          createdBy: 'guest-sandbox',
        };
        const nextDeals = [localDeal, ...deals];
        saveGuestPipelineDeals(nextDeals);
        setDeals(nextDeals);
        setAnalytics(computeLocalPipelineAnalytics(nextDeals));
        setDrawerOpen(false);
        setFormCompany('');
        setFormThesis('');
        setFormOpenRisks('');
        setFormPassRationale('');
        onNotify(
          `Logged ${payload.companyName} in browser sandbox (${STAGES.find((s) => s.id === formStage)?.label}). Sign in to sync to Neon.`,
          'success'
        );
        return;
      }

      const res = await fetch('/api/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        deal?: PipelineDealRecord;
        analytics?: PipelineAnalyticsSummary;
      };
      if (!res.ok) {
        if (res.status === 401) {
          onNotify(
            'Sign in to add deals.',
            'warn'
          );
        } else {
          onNotify(data.error || `Failed to create deal (HTTP ${res.status}).`, 'warn');
        }
        return;
      }

      if (data.deal) {
        setDeals((prev) => [data.deal!, ...prev]);
      }
      if (data.analytics) {
        setAnalytics(data.analytics);
      }
      setDrawerOpen(false);
      setFormCompany('');
      setFormThesis('');
      setFormOpenRisks('');
      setFormPassRationale('');
      onNotify(`Logged ${payload.companyName} into ${STAGES.find((s) => s.id === formStage)?.label}.`, 'success');
    } catch {
      onNotify('Network error creating pipeline deal.', 'warn');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePatchDeal = async (
    id: string,
    patch: Record<string, unknown>,
    successMsg?: string
  ) => {
    if (!authenticated) {
      const now = new Date().toISOString();
      const nextDeals = deals.map((d) => {
        if (d.id !== id) return d;
        const stageChanged = typeof patch.stage === 'string' && patch.stage !== d.stage;
        return {
          ...d,
          ...(patch as Partial<PipelineDealRecord>),
          stageEnteredAt: stageChanged ? now : d.stageEnteredAt,
          updatedAt: now,
        };
      });
      saveGuestPipelineDeals(nextDeals);
      setDeals(nextDeals);
      setAnalytics(computeLocalPipelineAnalytics(nextDeals));
      if (successMsg) onNotify(successMsg, 'success');
      return;
    }

    try {
      const res = await fetch('/api/pipeline', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, ...patch }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        deal?: PipelineDealRecord;
        analytics?: PipelineAnalyticsSummary;
      };
      if (!res.ok) {
        onNotify(
          res.status === 401
            ? 'Sign in to change deals.'
            : data.error || 'Failed to update deal.',
          'warn'
        );
        return;
      }
      if (data.deal) {
        setDeals((prev) => prev.map((d) => (d.id === id ? data.deal! : d)));
      }
      if (data.analytics) {
        setAnalytics(data.analytics);
      }
      if (successMsg) onNotify(successMsg, 'success');
    } catch {
      onNotify('Network error updating deal.', 'warn');
    }
  };

  const handleStageSelect = (deal: PipelineDealRecord, nextStage: PipelineStage) => {
    if (nextStage === deal.stage) return;
    if (nextStage === 'passed') {
      setPassingDeal(deal);
      setPassModalCategory(deal.passReasonCategory || 'valuation');
      setPassModalRationale(deal.passRationale || '');
      return;
    }
    const label = STAGES.find((s) => s.id === nextStage)?.label || nextStage;
    void handlePatchDeal(deal.id, { stage: nextStage }, `Moved ${deal.companyName} to ${label}.`);
  };

  const handleConfirmPass = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passingDeal) return;
    await handlePatchDeal(
      passingDeal.id,
      {
        stage: 'passed',
        passReasonCategory: passModalCategory,
        passRationale: passModalRationale.trim() || null,
      },
      `Recorded anti-portfolio pass on ${passingDeal.companyName} (${PASS_REASON_LABELS[passModalCategory]}).`
    );
    setPassingDeal(null);
  };

  const handleDeleteDeal = async (deal: PipelineDealRecord) => {
    if (!authenticated) {
      const nextDeals = deals.filter((d) => d.id !== deal.id);
      saveGuestPipelineDeals(nextDeals);
      setDeals(nextDeals);
      setAnalytics(computeLocalPipelineAnalytics(nextDeals));
      onNotify(`Removed ${deal.companyName} from browser sandbox.`, 'info');
      return;
    }

    try {
      const res = await fetch(`/api/pipeline?id=${encodeURIComponent(deal.id)}`, {
        method: 'DELETE',
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        analytics?: PipelineAnalyticsSummary;
      };
      if (!res.ok) {
        onNotify(data.error || 'Could not remove deal.', 'warn');
        return;
      }
      setDeals((prev) => prev.filter((d) => d.id !== deal.id));
      if (data.analytics) setAnalytics(data.analytics);
      onNotify(`Removed ${deal.companyName} from pipeline.`, 'info');
    } catch {
      onNotify('Network error deleting deal.', 'warn');
    }
  };

  const currencyBuckets = analytics
    ? Object.values(analytics.activeCapitalRequestedByCurrency)
    : [];

  const inputCls =
    'w-full rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111715] placeholder:text-[#5F6B65] focus:border-[#0B3B2E] focus:outline-none';
  const labelCls = 'block text-xs text-[#4E5A54] mb-1';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-lg bg-[#F0F1EC] border border-[#E2E4DD] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'board'
                  ? 'bg-[#FFFFFF] text-[#0B3B2E] shadow-sm'
                  : 'text-[#4E5A54] hover:text-[#111715]'
              }`}
            >
              <Kanban className="w-3.5 h-3.5" />
              <span>Board</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#FFFFFF] text-[#0B3B2E] shadow-sm'
                  : 'text-[#4E5A54] hover:text-[#111715]'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Table</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void fetchPipeline()}
            className="p-2 rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] text-[#4E5A54] hover:text-[#111715]"
            aria-label="Refresh pipeline"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => {
              setFormCurrency(activeCurrency);
              setDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-4 py-2 text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add a startup</span>
          </button>
        </div>
      </div>

      {/* Unauthenticated Guest Notice */}
      {!authenticated && !loading && (
        <div className="rounded-xl border border-[#E2E4DD] bg-[#FFFFFF] px-4 py-3 text-xs text-[#4E5A54] flex flex-wrap items-center justify-between gap-2">
          <span>
            You are not signed in, so deals you add stay in this browser only. Sign in to keep them and share them with your team.
          </span>
          <button
            type="button"
            onClick={() => openOrgAuthDrawer('register')}
            className="shrink-0 rounded-lg border border-[#0B3B2E] bg-[#0B3B2E]/5 hover:bg-[#0B3B2E] hover:text-[#F7F7F3] px-3 py-1.5 text-xs font-medium text-[#0B3B2E] transition-colors"
          >
            Sign in
          </button>
        </div>
      )}

      {/* Top Live Ledger Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
          <div className=" text-xs text-[#5F6B65]">
            Active deals
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold text-[#111715] tabular-nums">
            {analytics?.activeDealsCount ?? 0}
          </div>
          <div className="mt-1 font-mono text-xs text-[#4E5A54] tabular-nums">
            {analytics?.closedDealsCount ?? 0} closed · {analytics?.passedDealsCount ?? 0} passed
          </div>
        </div>

        <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
          <div className=" text-xs text-[#5F6B65]">
            Money founders are asking for
          </div>
          {currencyBuckets.length === 0 ? (
            <div className="mt-1 font-mono text-2xl font-semibold text-[#5F6B65]">—</div>
          ) : (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {currencyBuckets.map((b) => (
                <span
                  key={b.currency}
                  className="inline-flex items-center gap-1 rounded-md bg-[#ECF3F0] border border-[#0B3B2E]/15 px-2 py-0.5 font-mono text-xs font-semibold text-[#0B3B2E] tabular-nums"
                >
                  {formatNativeDealMoney(b.totalAskingCheck, b.currency)}
                  <span className="text-xs font-normal text-[#4E5A54]">({b.dealCount})</span>
                </span>
              ))}
            </div>
          )}
          <div className="mt-1 font-mono text-xs text-[#5F6B65]">
            Listed by currency
          </div>
        </div>

        <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
          <div className=" text-xs text-[#5F6B65]">
            Average score
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-semibold text-[#111715] tabular-nums">
              {analytics?.activeAverageConvictionScore !== null &&
              analytics?.activeAverageConvictionScore !== undefined
                ? analytics.activeAverageConvictionScore.toFixed(1)
                : '—'}
            </span>
            <span className="font-mono text-xs text-[#5F6B65]">/ 5.0</span>
          </div>
          <div className="mt-1 font-mono text-xs text-[#4E5A54]">
            How keen you are, out of 5
          </div>
        </div>

        <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-4">
          <div className=" text-xs text-[#5F6B65]">
            Waiting too long
          </div>
          <div
            className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
              (analytics?.slaAgingAlerts.length ?? 0) > 0 ? 'text-[#B45309]' : 'text-[#15803D]'
            }`}
          >
            {analytics?.slaAgingAlerts.length ?? 0}
          </div>
          <div className="mt-1 font-mono text-xs text-[#4E5A54]">
            {(analytics?.slaAgingAlerts.length ?? 0) === 0
              ? 'No deal has waited over 14 days'
              : 'No progress in over 14 days'}
          </div>
        </div>
      </div>

      {/* SLA Aging Alerts Banner (>14d stale deals) */}
      {analytics && analytics.slaAgingAlerts.length > 0 && (
        <div className="rounded-xl border border-[#B45309]/35 bg-[#FFFBEB] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#B45309]">
              <Clock className="w-4 h-4 shrink-0" />
              <span>
                Waiting over 14 days: {analytics.slaAgingAlerts.length} deal(s) exceeding 14 days
                without stage progression
              </span>
            </div>
            <span className=" text-xs text-[#92400E]">Sorted oldest first</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {analytics.slaAgingAlerts.map((al) => (
              <div
                key={al.dealId}
                className="rounded-lg bg-[#FFFFFF] border border-[#B45309]/25 px-3 py-2 flex items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-[#111715] flex items-center gap-2">
                    <span className="truncate">{al.companyName}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                        al.severity === 'critical'
                          ? 'bg-[#FEF2F2] text-[#B91C1C]'
                          : 'bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      {al.daysInStage}d
                    </span>
                  </div>
                  <div className="text-xs text-[#4E5A54] truncate">
                    {al.stage.replace('_', ' ')} · Owner: {al.partnerOwner}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const nextSt: PipelineStage =
                      al.stage === 'first_meeting' ? 'deep_diligence' : 'ic_prep';
                    void handlePatchDeal(
                      al.dealId,
                      { stage: nextSt },
                      `Advanced ${al.companyName} to ${nextSt.replace('_', ' ')}.`
                    );
                  }}
                  className="shrink-0 rounded-md border border-[#0B3B2E]/30 bg-[#ECF3F0] hover:bg-[#0B3B2E] hover:text-[#F7F7F3] text-[#0B3B2E] px-2.5 py-1 text-xs font-medium transition-colors"
                >
                  Advance
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Search & Filter Bar (shown when deals exist) */}
      {deals.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 w-3.5 h-3.5 text-[#5F6B65]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search deals"
              className="w-full rounded-lg border border-[#E2E4DD] bg-[#FFFFFF] pl-8 pr-3 py-2 text-xs text-[#111715] placeholder:text-[#5F6B65] focus:border-[#0B3B2E] focus:outline-none"
            />
          </div>

          <select
            value={stageFilter}
            onChange={(e) => setStageFilter(e.target.value as PipelineStage | 'all')}
            className="rounded-lg border border-[#E2E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111715]"
          >
            <option value="all">All Stages ({deals.length})</option>
            {STAGES.map((st) => (
              <option key={st.id} value={st.id}>
                {st.label} ({analytics?.stageCounts[st.id] ?? 0})
              </option>
            ))}
          </select>

          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as SupportedCurrency | 'all')}
            className="rounded-lg border border-[#E2E4DD] bg-[#FFFFFF] px-3 py-2 text-xs text-[#111715]"
          >
            <option value="all">All Currencies</option>
            {CURRENCIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* ================================================================= */}
      {/* CALM INVITING EMPTY STATE (STRICT EMPTY WORKSPACE — ZERO FAKE)    */}
      {/* ================================================================= */}
      {!loading && deals.length === 0 ? (
        <div className="rounded-2xl bg-[#FFFFFF] border border-[#E2E4DD] p-10 sm:p-14 text-center space-y-4">
          <div className="mx-auto h-11 w-11 rounded-xl bg-[#ECF3F0] border border-[#0B3B2E]/15 flex items-center justify-center text-[#0B3B2E]">
            <Kanban className="w-5 h-5" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-serif text-2xl font-normal text-[#111715]">
              No deals yet
            </h2>
            <p className="text-sm text-[#4E5A54] leading-relaxed">
              {authenticated ? 'Add a startup you are looking at.' : 'Add a startup you are looking at, or load three made-up ones to see how this page works.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setFormCurrency(activeCurrency);
                setDrawerOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-5 py-2.5 text-xs font-medium transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Add a startup</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (authenticated) return onOpenDealRooms();
                const examples = examplePipelineDeals(activeFundName);
                saveGuestPipelineDeals(examples);
                setDeals(examples);
                setAnalytics(computeLocalPipelineAnalytics(examples));
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] hover:border-[#0B3B2E] px-4 py-2.5 text-xs font-medium text-[#111715] transition-colors"
            >
              <span>{authenticated ? 'Open deal rooms' : 'Show me an example'}</span>
            </button>
          </div>
        </div>
      ) : viewMode === 'board' ? (
        /* =============================================================== */
        /* KANBAN BOARD VIEW (7 STAGES)                                    */
        /* =============================================================== */
        <div className="overflow-x-auto pb-3 -mx-1 px-1">
          <div className="grid grid-flow-col auto-cols-[276px] gap-3.5">
            {STAGES.map((stage) => {
              const stageDeals = filteredDeals.filter((d) => d.stage === stage.id);
              const avgDays = analytics?.averageDaysInStage[stage.id];
              return (
                <div
                  key={stage.id}
                  className="rounded-xl bg-[#F0F1EC]/85 border border-[#E2E4DD] p-3 flex flex-col gap-2.5 min-h-[340px]"
                >
                  <div className="flex items-center justify-between px-1 pb-1 border-b border-[#E2E4DD]">
                    <div className="flex items-center gap-2">
                      <span className={`h-2 w-2 rounded-full ${stage.dotCls}`} />
                      <span className="text-xs font-semibold text-[#111715]">{stage.label}</span>
                    </div>
                    <div className="flex items-center gap-1.5 font-mono text-xs text-[#5F6B65]">
                      {avgDays !== null && avgDays !== undefined && <span>{avgDays}d avg</span>}
                      <span className="rounded-full bg-[#FFFFFF] border border-[#E2E4DD] px-1.5 py-0.5 text-[#111715] font-semibold">
                        {stageDeals.length}
                      </span>
                    </div>
                  </div>

                  {stageDeals.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center text-xs text-[#5F6B65] italic py-8">
                      No deals
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {stageDeals.map((deal) => {
                        const days = calcDaysInStage(deal.stageEnteredAt);
                        const stale =
                          (deal.stage === 'first_meeting' || deal.stage === 'deep_diligence') &&
                          days > 14;
                        return (
                          <div
                            key={deal.id}
                            className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] hover:border-[#C4CBC2] p-3.5 space-y-3 transition-colors shadow-sm"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-[#111715] truncate">
                                  {deal.companyName}
                                </div>
                                <div className="text-xs text-[#5F6B65] truncate">
                                  {deal.sector} · {SOURCE_LABELS[deal.sourceChannel]}
                                </div>
                              </div>
                              <span
                                className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                                  stale
                                    ? 'bg-[#FFFBEB] text-[#B45309] border border-[#B45309]/30 font-semibold'
                                    : 'bg-[#F0F1EC] text-[#4E5A54]'
                                }`}
                              >
                                {days}d
                              </span>
                            </div>

                            {/* Native Money Ask & Val */}
                            <div className="flex items-center justify-between rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] px-2.5 py-1.5 font-mono text-xs tabular-nums">
                              <div>
                                <span className="text-[#5F6B65] mr-1">Ask</span>
                                <span className="font-semibold text-[#0B3B2E]">
                                  {formatNativeDealMoney(deal.askingCheck, deal.currency)}
                                </span>
                              </div>
                              <div>
                                <span className="text-[#5F6B65] mr-1">Val</span>
                                <span className="text-[#111715]">
                                  {formatNativeDealMoney(deal.proposedValuation, deal.currency)}
                                </span>
                              </div>
                            </div>

                            {/* Conviction Score Dots (Interactive) */}
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#4E5A54] truncate max-w-[130px]">
                                {deal.partnerOwner}
                              </span>
                              <div
                                className="inline-flex items-center gap-1"
                                title={`Conviction ${deal.convictionScore}/5 — click to adjust`}
                              >
                                {[1, 2, 3, 4, 5].map((dot) => (
                                  <button
                                    key={dot}
                                    type="button"
                                    onClick={() =>
                                      void handlePatchDeal(
                                        deal.id,
                                        { convictionScore: dot },
                                        `Updated ${deal.companyName} conviction to ${dot}/5.`
                                      )
                                    }
                                    className={`h-2.5 w-2.5 rounded-full transition-colors ${
                                      dot <= Math.round(deal.convictionScore)
                                        ? 'bg-[#0B3B2E]'
                                        : 'bg-[#E2E4DD] hover:bg-[#9A7B3E]'
                                    }`}
                                    aria-label={`Set conviction ${dot}`}
                                  />
                                ))}
                              </div>
                            </div>

                            {deal.keyThesis && (
                              <p className="text-xs leading-relaxed text-[#4E5A54] line-clamp-2">
                                {deal.keyThesis}
                              </p>
                            )}

                            {deal.stage === 'passed' && deal.passReasonCategory && (
                              <div className="rounded-md bg-[#FEF2F2] border border-[#B91C1C]/20 px-2 py-1 text-xs font-mono text-[#B91C1C]">
                                Pass: {PASS_REASON_LABELS[deal.passReasonCategory]}
                              </div>
                            )}

                            {/* Inline Stage Mover */}
                            <select
                              value={deal.stage}
                              onChange={(e) =>
                                handleStageSelect(deal, e.target.value as PipelineStage)
                              }
                              aria-label={`Change stage for ${deal.companyName}`}
                              className="w-full rounded-md border border-[#E2E4DD] bg-[#F7F7F3] px-2 py-1 text-xs text-[#111715] focus:border-[#0B3B2E] focus:outline-none"
                            >
                              {STAGES.map((st) => (
                                <option key={st.id} value={st.id}>
                                  Stage: {st.label}
                                </option>
                              ))}
                            </select>

                            {/* Handoff & Delete Row */}
                            <div className="flex items-center justify-between pt-1 border-t border-[#F0F1EC]">
                              <button
                                type="button"
                                onClick={() => onScreenInQuickIc(buildQuickIcDealFromPipeline(deal))}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-0.5 py-1 text-xs font-medium text-[#0B3B2E] hover:bg-[#ECF3F0] transition-colors"
                              >
                                <ShieldCheck className="w-3 h-3" />
                                <span>Quick screen</span>
                              </button>
                              <button
                                type="button"
                                onClick={onOpenDealRooms}
                                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-0.5 py-1 text-xs font-medium text-[#4E5A54] hover:bg-[#F0F1EC] hover:text-[#111715] transition-colors"
                              >
                                <span>Deal room</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteDeal(deal)}
                                className="px-0.5 py-1 rounded-md text-[#5F6B65] hover:text-[#B91C1C] hover:bg-[#FEF2F2]"
                                aria-label={`Delete ${deal.companyName}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* =============================================================== */
        /* LEDGER TABLE VIEW                                               */
        /* =============================================================== */
        <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="bg-[#F0F1EC] text-[#4E5A54] text-xs border-b border-[#E2E4DD]">
                  <th className="text-left py-2.5 px-4">Company &amp; Sector</th>
                  <th className="text-left py-2.5 px-3">Stage</th>
                  <th className="text-right py-2.5 px-3">Asking Check</th>
                  <th className="text-right py-2.5 px-3">Valuation</th>
                  <th className="text-left py-2.5 px-3">Owner</th>
                  <th className="text-center py-2.5 px-3">Score</th>
                  <th className="text-right py-2.5 px-3">Age</th>
                  <th className="text-right py-2.5 px-4">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0F1EC]">
                {filteredDeals.map((deal) => {
                  const days = calcDaysInStage(deal.stageEnteredAt);
                  const stale =
                    (deal.stage === 'first_meeting' || deal.stage === 'deep_diligence') && days > 14;
                  return (
                    <tr key={deal.id} className="hover:bg-[#F7F7F3]/70">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#111715]">{deal.companyName}</div>
                        <div className="text-xs text-[#5F6B65]">
                          {deal.sector} · {SOURCE_LABELS[deal.sourceChannel]}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <select
                          value={deal.stage}
                          onChange={(e) => handleStageSelect(deal, e.target.value as PipelineStage)}
                          className="rounded-md border border-[#E2E4DD] bg-[#FFFFFF] px-2 py-1 text-xs text-[#111715]"
                        >
                          {STAGES.map((st) => (
                            <option key={st.id} value={st.id}>
                              {st.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 px-3 text-right font-mono font-semibold text-[#0B3B2E] tabular-nums">
                        {formatNativeDealMoney(deal.askingCheck, deal.currency)}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-[#4E5A54] tabular-nums">
                        {formatNativeDealMoney(deal.proposedValuation, deal.currency)}
                      </td>
                      <td className="py-3 px-3 text-[#4E5A54]">{deal.partnerOwner}</td>
                      <td className="py-3 px-3 text-center font-mono font-semibold text-[#111715] tabular-nums">
                        {deal.convictionScore.toFixed(1)} / 5
                      </td>
                      <td className="py-3 px-3 text-right font-mono tabular-nums">
                        <span className={stale ? 'text-[#B45309] font-semibold' : 'text-[#4E5A54]'}>
                          {days}d
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onScreenInQuickIc(buildQuickIcDealFromPipeline(deal))}
                            className="rounded-md border border-[#0B3B2E]/25 bg-[#ECF3F0] px-2 py-1 text-xs font-medium text-[#0B3B2E] hover:bg-[#0B3B2E] hover:text-[#F7F7F3] transition-colors"
                          >
                            Screen
                          </button>
                          <button
                            type="button"
                            onClick={onOpenDealRooms}
                            className="rounded-md border border-[#E2E4DD] bg-[#FFFFFF] px-2 py-1 text-xs text-[#4E5A54] hover:text-[#111715]"
                          >
                            Room
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteDeal(deal)}
                            className="p-1 rounded-md text-[#5F6B65] hover:text-[#B91C1C]"
                            aria-label={`Delete ${deal.companyName}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Anti-Portfolio Pass-Reason Breakdown */}
      {analytics && analytics.antiPortfolioBreakdown.totalPassed > 0 && (
        <div className="rounded-xl bg-[#FFFFFF] border border-[#E2E4DD] p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#111715]">
                Deals you passed on ({analytics.antiPortfolioBreakdown.totalPassed}{' '}
                passed)
              </h2>
              <p className="text-xs text-[#5F6B65]">
                Why each one was turned down.
              </p>
            </div>
            {analytics.antiPortfolioBreakdown.topPassReason && (
              <span className="rounded-full bg-[#F0F1EC] border border-[#E2E4DD] px-2.5 py-0.5 font-mono text-xs text-[#111715]">
                Top driver: {PASS_REASON_LABELS[analytics.antiPortfolioBreakdown.topPassReason]}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(Object.entries(analytics.antiPortfolioBreakdown.byCategory) as Array<
              [PassReasonCategory | 'unspecified', { count: number; pctOfPassed: number; companies: string[] }]
            >)
              .filter(([, entry]) => entry.count > 0)
              .sort((a, b) => b[1].count - a[1].count)
              .map(([key, entry]) => (
                <div
                  key={key}
                  className="rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#111715]">
                      {key === 'unspecified' ? 'Unspecified' : PASS_REASON_LABELS[key]}
                    </span>
                    <span className="font-mono font-semibold text-[#0B3B2E] tabular-nums">
                      {entry.pctOfPassed}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#E2E4DD] overflow-hidden">
                    <div
                      className="h-full bg-[#0B3B2E] rounded-full"
                      style={{ width: `${entry.pctOfPassed}%` }}
                    />
                  </div>
                  <div className="text-xs text-[#5F6B65] truncate">
                    {entry.companies.join(', ')}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ADD DEAL SLIDE-OVER DRAWER                                        */}
      {/* ================================================================= */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-[#111715]/35 backdrop-blur-[2px]"
          onClick={() => setDrawerOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Add pipeline deal"
        >
          <div
            className="w-full max-w-lg h-full bg-[#FFFFFF] border-l border-[#E2E4DD] shadow-2xl flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-[#E2E4DD] flex items-center justify-between bg-[#F7F7F3]">
              <div>
                <h2 className="font-serif text-xl font-normal text-[#111715]">Log Pipeline Deal</h2>
                <p className="text-xs text-[#4E5A54]">Fund: {activeFundName}</p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="p-1.5 rounded-lg text-[#4E5A54] hover:bg-[#E2E4DD]/60 hover:text-[#111715]"
                aria-label="Close drawer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateDeal} className="flex-1 overflow-y-auto p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Company Name *</label>
                  <input
                    type="text"
                    required
                    value={formCompany}
                    onChange={(e) => setFormCompany(e.target.value)}
                    placeholder="e.g. VeriMesh Systems"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Sector</label>
                  <input
                    type="text"
                    value={formSector}
                    onChange={(e) => setFormSector(e.target.value)}
                    placeholder="e.g. AI Infrastructure"
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Initial Stage</label>
                  <select
                    value={formStage}
                    onChange={(e) => setFormStage(e.target.value as PipelineStage)}
                    className={inputCls}
                  >
                    {STAGES.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className={labelCls}>Currency</label>
                  <select
                    value={formCurrency}
                    onChange={(e) => setFormCurrency(e.target.value as SupportedCurrency)}
                    className={inputCls}
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c} ({unitSuffixForCurrency(c)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>
                    Asking Check ({unitSuffixForCurrency(formCurrency)})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formAskingCheck}
                    onChange={(e) => setFormAskingCheck(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>
                    Proposed Valuation ({unitSuffixForCurrency(formCurrency)})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={formValuation}
                    onChange={(e) => setFormValuation(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className={labelCls}>Partner Owner</label>
                  <input
                    type="text"
                    list="meridian-partner-owners"
                    value={formPartnerOwner}
                    onChange={(e) => setFormPartnerOwner(e.target.value)}
                    className={inputCls}
                  />
                  <datalist id="meridian-partner-owners">
                    {teamRoster.map((m) => (
                      <option key={m.id} value={m.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className={labelCls}>Source Channel</label>
                  <select
                    value={formSource}
                    onChange={(e) => setFormSource(e.target.value as PipelineSourceChannel)}
                    className={inputCls}
                  >
                    {(Object.keys(SOURCE_LABELS) as PipelineSourceChannel[]).map((ch) => (
                      <option key={ch} value={ch}>
                        {SOURCE_LABELS[ch]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Conviction Dots Picker */}
              <div>
                <label className={labelCls}>How keen are you? ({formConviction}/5)</label>
                <div className="flex items-center gap-2 pt-1">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <button
                      key={score}
                      type="button"
                      onClick={() => setFormConviction(score)}
                      className={`h-8 w-8 rounded-lg border font-mono text-xs font-semibold transition-colors ${
                        score <= formConviction
                          ? 'bg-[#0B3B2E] border-[#0B3B2E] text-[#F7F7F3]'
                          : 'bg-[#F7F7F3] border-[#E2E4DD] text-[#4E5A54]'
                      }`}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className={labelCls}>Why it could work</label>
                <textarea
                  rows={3}
                  value={formThesis}
                  onChange={(e) => setFormThesis(e.target.value)}
                  placeholder="Why now, why this team, and what makes the unit economics work..."
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Worries (one per line)</label>
                <input
                  type="text"
                  value={formOpenRisks}
                  onChange={(e) => setFormOpenRisks(e.target.value)}
                  placeholder="e.g. Enterprise sales cycle length, channel margin bridge"
                  className={inputCls}
                />
              </div>

              {formStage === 'passed' && (
                <div className="rounded-xl bg-[#FEF2F2]/70 border border-[#B91C1C]/25 p-3.5 space-y-3">
                  <div>
                    <label className={labelCls}>Reason for passing</label>
                    <select
                      value={formPassCategory}
                      onChange={(e) => setFormPassCategory(e.target.value as PassReasonCategory)}
                      className={inputCls}
                    >
                      {(Object.keys(PASS_REASON_LABELS) as PassReasonCategory[]).map((cat) => (
                        <option key={cat} value={cat}>
                          {PASS_REASON_LABELS[cat]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className={labelCls}>Pass Rationale</label>
                    <textarea
                      rows={2}
                      value={formPassRationale}
                      onChange={(e) => setFormPassRationale(e.target.value)}
                      placeholder="A line or two you will understand a year from now"
                      className={inputCls}
                    />
                  </div>
                </div>
              )}

              <div className="pt-4 border-t border-[#E2E4DD] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] px-4 py-2 text-xs font-medium text-[#4E5A54] hover:text-[#111715]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] disabled:opacity-50 text-[#F7F7F3] px-5 py-2 text-xs font-medium transition-colors"
                >
                  {submitting ? 'Saving...' : 'Add to Pipeline'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* PASS REASON MODAL (WHEN MOVING EXISTING DEAL TO PASSED)           */}
      {/* ================================================================= */}
      {passingDeal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111715]/40 backdrop-blur-[2px]"
          onClick={() => setPassingDeal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Record pass reason"
        >
          <form
            onSubmit={handleConfirmPass}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[#FFFFFF] border border-[#E2E4DD] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
                <h3 className="font-serif text-xl font-normal text-[#111715]">
                  Log Pass Reason — {passingDeal.companyName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPassingDeal(null)}
                className="p-1 text-[#5F6B65] hover:text-[#111715]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className={labelCls}>Primary Pass Category</label>
              <select
                value={passModalCategory}
                onChange={(e) => setPassModalCategory(e.target.value as PassReasonCategory)}
                className={inputCls}
              >
                {(Object.keys(PASS_REASON_LABELS) as PassReasonCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {PASS_REASON_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Why you passed</label>
              <textarea
                rows={3}
                value={passModalRationale}
                onChange={(e) => setPassModalRationale(e.target.value)}
                placeholder="Document what would need to change to revisit this company in 12–18 months..."
                className={inputCls}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPassingDeal(null)}
                className="rounded-lg border border-[#D7DBD2] bg-[#FFFFFF] px-3.5 py-2 text-xs text-[#4E5A54]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#B91C1C] hover:bg-[#B91C1C] text-white px-4 py-2 text-xs font-medium"
              >
                Confirm Pass
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
