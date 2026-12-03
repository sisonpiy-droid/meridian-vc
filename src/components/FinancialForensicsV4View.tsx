'use client';

// MeridianVC — Project Ascension V4
// 20-Check Institutional Financial Forensics & 8-Dimension Quality Assessment View
// Client-safe (zero node:* imports). Enforces explicit dated/user-approved FX policy
// via client-safe currencyPolicy.ts (ZERO hardcoded silent FX rates).

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  FileSearch,
  Loader2,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  createExplicitFxRate,
  createFxPolicy,
  type ExplicitFxRate,
  type FxRateBasis,
  type MonetaryUnit,
  type SupportedCurrency,
} from '@/lib/vc/currencyPolicy';
import { copyToClipboard } from './formatters';

interface DealRoomLite {
  id: string;
  companyName: string;
  sector: string;
  currency: 'USD' | 'INR';
  documentsCount: number;
  factsCount: number;
}

interface ForensicCitationView {
  documentRef: string;
  location: string;
  currency: SupportedCurrency;
  originalFormatted: string;
  period: string;
  epistemicClass: string;
  extractionAccuracy: string;
  verificationStatus: string;
}

interface ForensicCheckView {
  checkNumber: number;
  checkId: string;
  checkName: string;
  classification:
    | 'cleared'
    | 'accounting_difference'
    | 'reporting_inconsistency'
    | 'risk_flag'
    | 'unresolved_contradiction'
    | 'fx_reconciliation_required'
    | 'insufficient_documents';
  materiality: 'none' | 'low' | 'medium' | 'high' | 'critical';
  summary: string;
  quantitativeDetail: string;
  citations: ForensicCitationView[];
  benignExplanations: string[];
  founderClarificationQuestion: string | null;
  requiredMissingDocuments: string[];
  linkedDimensions: string[];
}

interface FinancialQualityDimensionView {
  dimensionId: string;
  label: string;
  score: number | null;
  rating: 'strong' | 'acceptable' | 'caution' | 'weak' | 'insufficient_data';
  checksEvaluated: number;
  checksTotal: number;
  drivers: string[];
  gaps: string[];
}

interface FinancialForensicsReportView {
  forensicsId: string;
  evaluatedAt: string;
  dealRoomId: string;
  companyName: string;
  reportingCurrency: SupportedCurrency;
  fxPolicyApplied: { rates: ExplicitFxRate[] } | null;
  epistemicSummary: {
    documentOrigin: string;
    epistemicClass: string;
    extractionAccuracy: string;
    verificationStatus: string;
    note: string;
  };
  checks: ForensicCheckView[];
  qualityAssessment: {
    overallScore: number | null;
    overallRating: 'strong' | 'acceptable' | 'caution' | 'weak' | 'insufficient_data';
    dimensions: FinancialQualityDimensionView[];
  };
  summary: {
    totalChecks: 20;
    evaluatedCount: number;
    clearedCount: number;
    accountingDifferencesCount: number;
    reportingInconsistenciesCount: number;
    riskFlagsCount: number;
    unresolvedContradictionsCount: number;
    fxReconciliationRequiredCount: number;
    insufficientDocumentsCount: number;
    criticalOrHighCount: number;
  };
  missingStatementsChecklist: string[];
  founderClarificationPacket: Array<{
    checkId: string;
    classification: string;
    materiality: string;
    question: string;
  }>;
}

interface FinancialForensicsV4ViewProps {
  dealRoomId?: string;
  companyName?: string;
  defaultCurrency?: SupportedCurrency;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

const CURRENCIES: SupportedCurrency[] = ['INR', 'USD', 'EUR', 'GBP', 'SGD', 'AED', 'JPY'];
const UNITS: MonetaryUnit[] = ['crores', 'lakhs', 'millions', 'thousands', 'raw'];

const CLASSIFICATION_STYLES: Record<
  ForensicCheckView['classification'],
  { label: string; badge: string }
> = {
  cleared: {
    label: 'Cleared',
    badge: 'bg-[#EBF7F5] text-[#0F766E] border-[#99D5CE]',
  },
  accounting_difference: {
    label: 'Accounting Difference',
    badge: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  reporting_inconsistency: {
    label: 'Reporting Inconsistency',
    badge: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  },
  risk_flag: {
    label: 'Risk Flag',
    badge: 'bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]',
  },
  unresolved_contradiction: {
    label: 'Unresolved Contradiction',
    badge: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
  fx_reconciliation_required: {
    label: 'FX Reconciliation Required',
    badge: 'bg-[#FAF5FF] text-[#6B21A8] border-[#E9D5FF]',
  },
  insufficient_documents: {
    label: 'Insufficient Documents',
    badge: 'bg-[#FAF8F3] text-[#6B7A74] border-[#DFD9CC]',
  },
};

const RATING_STYLES: Record<string, string> = {
  strong: 'bg-[#EBF7F5] text-[#0F766E] border-[#99D5CE]',
  acceptable: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  caution: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]',
  weak: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  insufficient_data: 'bg-[#FAF8F3] text-[#6B7A74] border-[#DFD9CC]',
};

export function FinancialForensicsV4View({
  dealRoomId: fixedDealRoomId,
  companyName: fixedCompanyName,
  defaultCurrency = 'INR',
  onNotify,
}: FinancialForensicsV4ViewProps) {
  const [rooms, setRooms] = useState<DealRoomLite[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>(fixedDealRoomId || '');
  const [reportingCurrency, setReportingCurrency] = useState<SupportedCurrency>(defaultCurrency);
  const [reportingUnit, setReportingUnit] = useState<MonetaryUnit>(
    defaultCurrency === 'INR' ? 'crores' : 'millions'
  );
  const [documentOrigin, setDocumentOrigin] = useState<
    'management_accounts_pnl' | 'founder_spreadsheet' | 'pitch_deck' | 'audited_statutory_filing'
  >('management_accounts_pnl');
  const [periodLabel, setPeriodLabel] = useState('FY26');

  // Explicit FX policy (EMPTY by default — zero hardcoded FX!)
  const [fxRates, setFxRates] = useState<ExplicitFxRate[]>([]);
  const [fxBase, setFxBase] = useState<SupportedCurrency>('USD');
  const [fxQuote, setFxQuote] = useState<SupportedCurrency>('INR');
  const [fxRateInput, setFxRateInput] = useState('');
  const [fxBasis, setFxBasis] = useState<FxRateBasis>('dated_sourced_fx');
  const [fxDate, setFxDate] = useState(new Date().toISOString().slice(0, 10));
  const [fxSource, setFxSource] = useState('');
  const [fxApprovedBy, setFxApprovedBy] = useState('');
  const [fxError, setFxError] = useState<string | null>(null);

  // Optional structured forensic overrides / schedule entries (blank by default — never fictional)
  const [showScheduleEditor, setShowScheduleEditor] = useState(false);
  const [sched, setSched] = useState({
    gmv: '',
    gmvCur: defaultCurrency as SupportedCurrency,
    netRevenue: '',
    netRevenueCur: defaultCurrency as SupportedCurrency,
    deckHeadlineRevenue: '',
    deckHeadlineCur: defaultCurrency as SupportedCurrency,
    cashCollected: '',
    arCurrent: '',
    arPrior: '',
    priorYearRevenue: '',
    dsoDays: '',
    deckGmPct: '',
    pnlGmPct: '',
    reportedEbitda: '',
    operatingCashFlow: '',
    netIncomePat: '',
    freeCashFlow: '',
    forecastRevenue: '',
    actualRevenue: '',
    top1CustomerPct: '',
    top3CustomersPct: '',
    oneTimeRevenue: '',
    recurringRevenue: '',
    cac: '',
    ltv: '',
    paybackMonths: '',
    repeatOrderPct: '',
    nrrPct: '',
    latestMonthRevenue: '',
    trailingAnnualRevenue: '',
    claimedRunwayMonths: '',
    unrestrictedCash: '',
    actualMonthlyOutflow: '',
    reportedMonthlyBurn: '',
  });

  const [report, setReport] = useState<FinancialForensicsReportView | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [filterClass, setFilterClass] = useState<string>('all');
  const [expandedChecks, setExpandedChecks] = useState<Record<string, boolean>>({});
  const [sendingQuestionId, setSendingQuestionId] = useState<string | null>(null);

  useEffect(() => {
    if (fixedDealRoomId) {
      setSelectedRoomId(fixedDealRoomId);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/deals/rooms', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as {
          rooms?: Array<{
            id: string;
            companyName: string;
            sector: string;
            currency: 'USD' | 'INR';
            documents?: unknown[];
            extractedFacts?: unknown[];
          }>;
        };
        if (cancelled) return;
        const mapped: DealRoomLite[] = (data.rooms || []).map((r) => ({
          id: r.id,
          companyName: r.companyName,
          sector: r.sector,
          currency: r.currency,
          documentsCount: r.documents?.length ?? 0,
          factsCount: r.extractedFacts?.length ?? 0,
        }));
        setRooms(mapped);
        if (mapped.length > 0 && !selectedRoomId) {
          setSelectedRoomId(mapped[0].id);
          setReportingCurrency(mapped[0].currency);
          setReportingUnit(mapped[0].currency === 'INR' ? 'crores' : 'millions');
        }
      } catch {
        // Ignore silent load failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fixedDealRoomId, selectedRoomId]);

  const activeRoom = rooms.find((r) => r.id === selectedRoomId);
  const activeCompanyName = fixedCompanyName || activeRoom?.companyName || 'Active Deal Room';

  const runReadOnlyRoomForensics = useCallback(
    async (roomId: string) => {
      if (!roomId) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await fetch(`/api/forensics?dealRoomId=${encodeURIComponent(roomId)}`, {
          cache: 'no-store',
        });
        const data = (await res.json().catch(() => ({}))) as {
          report?: FinancialForensicsReportView;
          error?: string;
        };
        if (!res.ok || !data.report) {
          setErrorMsg(data.error || `Failed to load forensics (HTTP ${res.status}).`);
          return;
        }
        setReport(data.report);
      } catch {
        setErrorMsg('Network error loading /api/forensics.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (selectedRoomId) {
      void runReadOnlyRoomForensics(selectedRoomId);
    }
  }, [selectedRoomId, runReadOnlyRoomForensics]);

  const handleAddFxRate = (e: React.FormEvent) => {
    e.preventDefault();
    setFxError(null);
    const parsedRate = Number(fxRateInput);
    if (!Number.isFinite(parsedRate) || parsedRate <= 0) {
      setFxError('Enter a strictly positive FX conversion rate.');
      return;
    }
    if (fxBase === fxQuote) {
      setFxError('Base and quote currencies must differ.');
      return;
    }
    try {
      const rateObj = createExplicitFxRate({
        baseCurrency: fxBase,
        quoteCurrency: fxQuote,
        rate: parsedRate,
        basis: fxBasis,
        asOfDate: fxDate,
        source:
          fxSource.trim() ||
          (fxBasis === 'dated_sourced_fx'
            ? 'Dated Reference Rate'
            : 'Explicit IC Partner FX Assumption'),
        approvedBy:
          fxBasis === 'user_approved_assumption'
            ? fxApprovedBy.trim() || 'IC Analyst'
            : fxApprovedBy.trim() || undefined,
      });
      setFxRates((prev) => [
        ...prev.filter((r) => !(r.baseCurrency === fxBase && r.quoteCurrency === fxQuote)),
        rateObj,
      ]);
      setFxRateInput('');
      setFxSource('');
      onNotify?.(
        `Added explicit FX rate: 1 ${fxBase} = ${parsedRate} ${fxQuote} (${fxBasis.replace(/_/g, ' ')}).`,
        'info'
      );
    } catch (err) {
      setFxError(err instanceof Error ? err.message : 'Invalid FX rate parameters.');
    }
  };

  const handleRunFullForensics = async (persistToEvidenceGraph = true) => {
    const targetRoomId = selectedRoomId.trim();
    if (!targetRoomId) {
      setErrorMsg('Select or create a Deal Room first to run 20-check institutional forensics.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);

    const makeFig = (
      raw: string,
      cur: SupportedCurrency,
      sourceDoc: string,
      location: string
    ) => {
      const num = Number(raw);
      if (!raw.trim() || !Number.isFinite(num)) return undefined;
      return {
        value: num,
        unit: cur === 'INR' ? 'crores' : reportingUnit === 'crores' ? 'millions' : reportingUnit,
        currency: cur,
        period: periodLabel,
        sourceDoc,
        location,
        documentOrigin,
      };
    };

    const optNum = (raw: string) => {
      if (!raw.trim()) return undefined;
      const n = Number(raw);
      return Number.isFinite(n) ? n : undefined;
    };

    try {
      const payload: Record<string, unknown> = {
        dealRoomId: targetRoomId,
        companyName: activeCompanyName,
        reportingCurrency,
        reportingUnit,
        periodLabel,
        documentOrigin,
        fxPolicy: fxRates.length > 0 ? createFxPolicy(fxRates) : null,
        persistToEvidenceGraph,
        gmv: makeFig(sched.gmv, sched.gmvCur, 'Management Schedule', 'GMV Line'),
        netRevenue: makeFig(sched.netRevenue, sched.netRevenueCur, 'Management P&L', 'Net Revenue'),
        deckHeadlineRevenue: makeFig(
          sched.deckHeadlineRevenue,
          sched.deckHeadlineCur,
          'Pitch Deck',
          'Headline Revenue'
        ),
        cashCollectedFromCustomers: makeFig(
          sched.cashCollected,
          reportingCurrency,
          'Cash Flow Statement',
          'Customer Collections'
        ),
        priorYearRevenue: makeFig(
          sched.priorYearRevenue,
          reportingCurrency,
          'Management P&L',
          'Prior Period Revenue'
        ),
        accountsReceivableCurrent: makeFig(
          sched.arCurrent,
          reportingCurrency,
          'Balance Sheet',
          'AR Current'
        ),
        accountsReceivablePrior: makeFig(
          sched.arPrior,
          reportingCurrency,
          'Balance Sheet',
          'AR Prior'
        ),
        dsoDays: optNum(sched.dsoDays),
        deckGrossMarginPct: optNum(sched.deckGmPct),
        pnlGrossMarginPct: optNum(sched.pnlGmPct),
        reportedEbitda: makeFig(sched.reportedEbitda, reportingCurrency, 'Management P&L', 'EBITDA'),
        operatingCashFlow: makeFig(
          sched.operatingCashFlow,
          reportingCurrency,
          'Cash Flow Statement',
          'Operating Cash Flow'
        ),
        netIncomePat: makeFig(sched.netIncomePat, reportingCurrency, 'Management P&L', 'PAT'),
        freeCashFlow: makeFig(
          sched.freeCashFlow,
          reportingCurrency,
          'Cash Flow Statement',
          'Free Cash Flow'
        ),
        forecastedRevenue: makeFig(
          sched.forecastRevenue,
          reportingCurrency,
          'Prior Forecast',
          'Budgeted Revenue'
        ),
        actualRevenue: makeFig(
          sched.actualRevenue,
          reportingCurrency,
          'Management P&L',
          'Actual Revenue'
        ),
        top1CustomerRevenuePct: optNum(sched.top1CustomerPct),
        top3CustomersRevenuePct: optNum(sched.top3CustomersPct),
        oneTimeServicesOrGrants: makeFig(
          sched.oneTimeRevenue,
          reportingCurrency,
          'Revenue Schedule',
          'One-Time Revenue'
        ),
        reportedArrOrRecurring: makeFig(
          sched.recurringRevenue,
          reportingCurrency,
          'Revenue Schedule',
          'Recurring Revenue'
        ),
        fullyLoadedCac: makeFig(sched.cac, reportingCurrency, 'Unit Economics', 'Fully Loaded CAC'),
        contributionLtv: makeFig(
          sched.ltv,
          reportingCurrency,
          'Unit Economics',
          'Contribution LTV'
        ),
        cacPaybackMonths: optNum(sched.paybackMonths),
        reportedRepeatOrderPct: optNum(sched.repeatOrderPct),
        cohortDollarRetentionNrrPct: optNum(sched.nrrPct),
        latestMonthRevenueOrMrr: makeFig(
          sched.latestMonthRevenue,
          reportingCurrency,
          'Monthly MIS',
          'Latest Month Revenue'
        ),
        trailingAnnualRevenue: makeFig(
          sched.trailingAnnualRevenue,
          reportingCurrency,
          'Management P&L',
          'Trailing Annual Revenue'
        ),
        claimedRunwayMonths: optNum(sched.claimedRunwayMonths),
        unrestrictedCashOnHand: makeFig(
          sched.unrestrictedCash,
          reportingCurrency,
          'Bank / Cash Schedule',
          'Unrestricted Cash'
        ),
        actualMonthlyTotalCashOutflow: makeFig(
          sched.actualMonthlyOutflow,
          reportingCurrency,
          'Cash Flow Statement',
          'Actual Total Outflow'
        ),
        reportedMonthlyOperatingBurn: makeFig(
          sched.reportedMonthlyBurn,
          reportingCurrency,
          'Pitch Deck',
          'Reported Monthly Burn'
        ),
      };

      const res = await fetch('/api/forensics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        report?: FinancialForensicsReportView;
        persistence?: { persistedNodeIds: string[]; persistedObservationCount: number } | null;
        error?: string;
      };
      if (!res.ok || !data.report) {
        setErrorMsg(
          data.error ||
            'Forensics POST requires Analyst/Partner authentication (sign in via Platform Auth dock).'
        );
        return;
      }
      setReport(data.report);
      onNotify?.(
        `20-Check Forensics complete: ${data.report.summary.evaluatedCount}/20 evaluated, ${data.report.summary.criticalOrHighCount} high/critical finding(s)${data.persistence ? ` · persisted ${data.persistence.persistedNodeIds.length} Evidence Graph node(s)` : ''}.`,
        data.report.summary.criticalOrHighCount > 0 ? 'warn' : 'success'
      );
    } catch {
      setErrorMsg('Network error executing POST /api/forensics.');
    } finally {
      setLoading(false);
    }
  };

  const handleDispatchFounderClarification = async (check: ForensicCheckView) => {
    if (!selectedRoomId || !check.founderClarificationQuestion) return;
    setSendingQuestionId(check.checkId);
    try {
      const res = await fetch('/api/founder-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create_request',
          dealRoomId: selectedRoomId,
          title: `Forensic Clarification: ${check.checkName}`,
          category:
            check.classification === 'unresolved_contradiction'
              ? 'contradiction_explanation'
              : 'financial_statements',
          description: `${check.founderClarificationQuestion}\n\nContext: ${check.summary}`,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        onNotify?.(data.error || 'Sign in as Analyst/Partner to create founder requests.', 'warn');
      } else {
        onNotify?.(`Created Founder Portal request for "${check.checkName}".`, 'success');
      }
    } finally {
      setSendingQuestionId(null);
    }
  };

  const filteredChecks = useMemo(() => {
    if (!report) return [];
    if (filterClass === 'all') return report.checks;
    if (filterClass === 'critical_high') {
      return report.checks.filter((c) => c.materiality === 'critical' || c.materiality === 'high');
    }
    return report.checks.filter((c) => c.classification === filterClass);
  }, [report, filterClass]);

  return (
    <div className="space-y-6">
      {/* Forest Institutional Header */}
      <section className="rounded-2xl bg-[#0B251F] border border-[#194036] p-6 text-[#FAF8F3] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#173F35] border border-[#B68D40]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#E5D2A3]">
                Ascension V4 · 20-Check Institutional Forensics
              </span>
              <span className="rounded-full bg-[#0F2F28] border border-[#25594B] px-2.5 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                Zero Hardcoded FX · Non-Accusatory Taxonomy · 8 Quality Dimensions
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
              Institutional Financial Forensics &amp; Quality Assessment
            </h2>
            <p className="text-xs text-[#C2D3CD] max-w-3xl">
              Evaluates 20 deterministic forensic checks across revenue recognition, cash conversion,
              margins, concentration, cap table, and runway. Preserves native currency and enforces
              explicit dated or partner-approved FX policies before cross-currency comparisons.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!fixedDealRoomId && (
              <select
                value={selectedRoomId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedRoomId(id);
                  const found = rooms.find((r) => r.id === id);
                  if (found) {
                    setReportingCurrency(found.currency);
                    setReportingUnit(found.currency === 'INR' ? 'crores' : 'millions');
                  }
                }}
                className="rounded-lg border border-[#245648] bg-[#081D18] px-3 py-2 text-xs text-[#FAF8F3]"
              >
                <option value="">Select Deal Room…</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.companyName} ({r.currency} · {r.documentsCount} docs)
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              disabled={loading || !selectedRoomId}
              onClick={() => void handleRunFullForensics(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] hover:bg-[#DFBC49] text-[#0B251F] px-3.5 py-2 text-xs font-bold transition-colors disabled:opacity-50"
            >
              {loading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileSearch className="w-3.5 h-3.5" />
              )}
              Run &amp; Persist 20-Check Audit
            </button>
          </div>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B] flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg(null)}
            className="font-mono text-[10px] underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Explicit FX Reconciliation Policy Selector (Zero Hardcoded FX) */}
      <section className="dossier-sheet rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE3] pb-3">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#8E6923] font-semibold">
              <ArrowRightLeft className="w-3.5 h-3.5" />
              Explicit FX Reconciliation Policy (Zero Hardcoded Default Rates)
            </div>
            <p className="text-xs text-[#52655E] mt-0.5">
              Native currencies are always preserved. Leave empty to require explicit FX
              reconciliation on cross-currency figures, or attach a dated sourced FX rate /
              partner-approved assumption below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              aria-label="Reporting Currency"
              value={reportingCurrency}
              onChange={(e) => {
                const cur = e.target.value as SupportedCurrency;
                setReportingCurrency(cur);
                if (cur === 'INR') setReportingUnit('crores');
                else if (reportingUnit === 'crores' || reportingUnit === 'lakhs') {
                  setReportingUnit('millions');
                }
              }}
              className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono text-xs"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>
                  Native: {c}
                </option>
              ))}
            </select>
            <select
              aria-label="Document Origin"
              value={documentOrigin}
              onChange={(e) =>
                setDocumentOrigin(
                  e.target.value as
                    | 'management_accounts_pnl'
                    | 'founder_spreadsheet'
                    | 'pitch_deck'
                    | 'audited_statutory_filing'
                )
              }
              className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 text-xs"
            >
              <option value="management_accounts_pnl">Origin: Management Accounts / P&amp;L</option>
              <option value="founder_spreadsheet">Origin: Founder Spreadsheet</option>
              <option value="pitch_deck">Origin: Pitch Deck</option>
              <option value="audited_statutory_filing">Origin: Audited Statutory Filing</option>
            </select>
          </div>
        </div>

        <form onSubmit={handleAddFxRate} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5 items-end">
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">Base</label>
            <select
              value={fxBase}
              onChange={(e) => setFxBase(e.target.value as SupportedCurrency)}
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono text-xs"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">Quote</label>
            <select
              value={fxQuote}
              onChange={(e) => setFxQuote(e.target.value as SupportedCurrency)}
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono text-xs"
            >
              {CURRENCIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Explicit Rate (1 {fxBase} = ?)
            </label>
            <input
              type="number"
              step="any"
              min="0.0001"
              value={fxRateInput}
              onChange={(e) => setFxRateInput(e.target.value)}
              placeholder="Enter sourced rate"
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">Basis</label>
            <select
              value={fxBasis}
              onChange={(e) => setFxBasis(e.target.value as FxRateBasis)}
              className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2 py-1.5 text-xs"
            >
              <option value="dated_sourced_fx">Dated Sourced FX</option>
              <option value="user_approved_assumption">User-Approved Assumption</option>
            </select>
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">As-Of Date</label>
            <input
              type="date"
              value={fxDate}
              onChange={(e) => setFxDate(e.target.value)}
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
              Source / Approver
            </label>
            <input
              type="text"
              value={fxBasis === 'user_approved_assumption' ? fxApprovedBy : fxSource}
              onChange={(e) =>
                fxBasis === 'user_approved_assumption'
                  ? setFxApprovedBy(e.target.value)
                  : setFxSource(e.target.value)
              }
              placeholder={
                fxBasis === 'user_approved_assumption' ? 'Approving Partner' : 'e.g. RBI FBIL'
              }
              className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 text-xs"
            />
          </div>
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-3 py-1.5 text-xs font-semibold"
          >
            <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
            Add FX Rate
          </button>
        </form>

        {fxError && <p className="text-xs text-[#991B1B]">{fxError}</p>}

        {fxRates.length === 0 ? (
          <div className="rounded-lg border border-dashed border-[#D5CEBE] bg-[#FAF8F3] px-3.5 py-2 text-xs text-[#52655E]">
            <strong>Active FX Policy: None applied.</strong> Same-currency checks scale exactly
            (e.g., INR Lakhs ↔ INR Crores); cross-currency checks honestly flag{' '}
            <code className="font-mono text-[#6B21A8]">fx_reconciliation_required</code>.
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            {fxRates.map((r) => (
              <span
                key={`${r.baseCurrency}-${r.quoteCurrency}`}
                className="inline-flex items-center gap-2 rounded-lg border border-[#99D5CE] bg-[#EBF7F5] px-3 py-1 text-xs font-mono text-[#0B251F]"
              >
                <span>
                  1 {r.baseCurrency} = {r.rate} {r.quoteCurrency} · {r.asOfDate} ({r.basis.replace(/_/g, ' ')})
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setFxRates((prev) =>
                      prev.filter(
                        (x) =>
                          !(x.baseCurrency === r.baseCurrency && x.quoteCurrency === r.quoteCurrency)
                      )
                    )
                  }
                  aria-label="Remove FX rate"
                  className="text-[#991B1B] hover:opacity-80"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Expandable Structured Forensic Statement Inputs */}
        <div className="pt-2 border-t border-[#EFECE3]">
          <button
            type="button"
            onClick={() => setShowScheduleEditor((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B251F] hover:text-[#8E6923]"
          >
            {showScheduleEditor ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
            {showScheduleEditor
              ? 'Hide Structured Financial Schedule Inputs'
              : 'Enter Structured P&L / Cash Flow / Concentration Schedule Inputs (Optional Override)'}
          </button>

          {showScheduleEditor && (
            <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                { key: 'periodLabel', label: 'Period Label', val: periodLabel, set: setPeriodLabel, text: true },
                { key: 'gmv', label: `GMV (${reportingCurrency} ${reportingUnit})`, val: sched.gmv },
                { key: 'netRevenue', label: `Net Revenue (${reportingCurrency} ${reportingUnit})`, val: sched.netRevenue },
                { key: 'deckHeadlineRevenue', label: `Deck Headline Rev (${sched.deckHeadlineCur})`, val: sched.deckHeadlineRevenue },
                { key: 'cashCollected', label: 'Cash Collected from Customers', val: sched.cashCollected },
                { key: 'arCurrent', label: 'Accounts Receivable (Current)', val: sched.arCurrent },
                { key: 'dsoDays', label: 'DSO (Days)', val: sched.dsoDays },
                { key: 'deckGmPct', label: 'Deck Gross Margin %', val: sched.deckGmPct },
                { key: 'pnlGmPct', label: 'P&L Gross Margin %', val: sched.pnlGmPct },
                { key: 'reportedEbitda', label: 'Reported EBITDA', val: sched.reportedEbitda },
                { key: 'operatingCashFlow', label: 'Operating Cash Flow (OCF)', val: sched.operatingCashFlow },
                { key: 'netIncomePat', label: 'Net Income (PAT)', val: sched.netIncomePat },
                { key: 'freeCashFlow', label: 'Free Cash Flow (FCF)', val: sched.freeCashFlow },
                { key: 'forecastRevenue', label: 'Prior Forecast Revenue', val: sched.forecastRevenue },
                { key: 'actualRevenue', label: 'Actual Revenue', val: sched.actualRevenue },
                { key: 'top1CustomerPct', label: 'Top-1 Customer Rev %', val: sched.top1CustomerPct },
                { key: 'top3CustomersPct', label: 'Top-3 Customers Rev %', val: sched.top3CustomersPct },
                { key: 'recurringRevenue', label: 'Recurring / ARR Revenue', val: sched.recurringRevenue },
                { key: 'oneTimeRevenue', label: 'One-Time / Grants Revenue', val: sched.oneTimeRevenue },
                { key: 'cac', label: 'Fully Loaded CAC', val: sched.cac },
                { key: 'ltv', label: 'Contribution LTV', val: sched.ltv },
                { key: 'paybackMonths', label: 'CAC Payback (Months)', val: sched.paybackMonths },
                { key: 'repeatOrderPct', label: 'Reported Repeat %', val: sched.repeatOrderPct },
                { key: 'nrrPct', label: 'Cohort NRR %', val: sched.nrrPct },
                { key: 'latestMonthRevenue', label: 'Latest Month Revenue', val: sched.latestMonthRevenue },
                { key: 'trailingAnnualRevenue', label: 'Trailing Annual Revenue', val: sched.trailingAnnualRevenue },
                { key: 'claimedRunwayMonths', label: 'Claimed Runway (Months)', val: sched.claimedRunwayMonths },
                { key: 'unrestrictedCash', label: 'Unrestricted Cash on Hand', val: sched.unrestrictedCash },
                { key: 'actualMonthlyOutflow', label: 'Actual Monthly Cash Outflow', val: sched.actualMonthlyOutflow },
                { key: 'reportedMonthlyBurn', label: 'Reported Monthly Burn', val: sched.reportedMonthlyBurn },
              ].map((field) => (
                <div key={field.key}>
                  <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
                    {field.label}
                  </label>
                  <input
                    type={field.text ? 'text' : 'number'}
                    step="any"
                    value={field.val}
                    onChange={(e) => {
                      if (field.set) field.set(e.target.value);
                      else setSched((prev) => ({ ...prev, [field.key]: e.target.value }));
                    }}
                    placeholder="Optional"
                    className="w-full rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1.5 font-mono text-xs"
                  />
                </div>
              ))}
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
                  Deck Headline Currency
                </label>
                <select
                  value={sched.deckHeadlineCur}
                  onChange={(e) =>
                    setSched((prev) => ({
                      ...prev,
                      deckHeadlineCur: e.target.value as SupportedCurrency,
                    }))
                  }
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono text-xs"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-mono text-[10px] uppercase text-[#6B7A74] mb-1">
                  Native Scale Unit
                </label>
                <select
                  value={reportingUnit}
                  onChange={(e) => setReportingUnit(e.target.value as MonetaryUnit)}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono text-xs"
                >
                  {UNITS.map((u) => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>
      </section>

      {!selectedRoomId ? (
        <div className="dossier-sheet rounded-2xl p-10 text-center space-y-2">
          <FileSearch className="w-7 h-7 text-[#8E6923] mx-auto" />
          <div className="font-serif text-lg font-semibold text-[#10211B]">
            No Deal Room Selected
          </div>
          <p className="text-xs text-[#52655E] max-w-md mx-auto">
            Create a Deal Room and upload pitch decks / management P&amp;L schedules to run all 20
            institutional forensic checks and score the 8 financial quality dimensions.
          </p>
        </div>
      ) : !report ? (
        <div className="dossier-sheet rounded-2xl p-8 text-center text-xs font-mono text-[#6B7A74]">
          {loading ? 'Executing 20-check financial forensics engine…' : 'Click "Run & Persist 20-Check Audit" to evaluate this deal room.'}
        </div>
      ) : (
        <>
          {/* Epistemic Provenance Disclosure */}
          <section className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#8E6923] shrink-0" />
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-white border border-[#DFD9CC] text-[#10211B]">
                Epistemic: {report.epistemicSummary.epistemicClass.replace(/_/g, ' ')}
              </span>
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-white border border-[#DFD9CC] text-[#0F766E]">
                Extraction Accuracy: {report.epistemicSummary.extractionAccuracy}
              </span>
              <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E]">
                Verification: {report.epistemicSummary.verificationStatus.replace(/_/g, ' ')}
              </span>
            </div>
            <span className="text-[11px] text-[#52655E]">{report.epistemicSummary.note}</span>
          </section>

          {/* 8-Dimension Financial Quality Assessment */}
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE3] pb-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#8E6923] font-semibold">
                  8-Dimension Institutional Financial Quality Assessment
                </div>
                <h3 className="font-serif text-xl font-semibold text-[#0B251F]">
                  {report.companyName} · Quality Scorecard ({report.reportingCurrency})
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-[#0B251F] tabular-nums">
                  Overall:{' '}
                  {report.qualityAssessment.overallScore !== null
                    ? `${report.qualityAssessment.overallScore}/100`
                    : 'Insufficient Data'}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] uppercase font-semibold ${
                    RATING_STYLES[report.qualityAssessment.overallRating] || RATING_STYLES.insufficient_data
                  }`}
                >
                  {report.qualityAssessment.overallRating.replace(/_/g, ' ')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {report.qualityAssessment.dimensions.map((dim) => (
                <div
                  key={dim.dimensionId}
                  className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-xs font-semibold text-[#10211B]">{dim.label}</div>
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase font-semibold shrink-0 ${
                        RATING_STYLES[dim.rating] || RATING_STYLES.insufficient_data
                      }`}
                    >
                      {dim.rating.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between font-mono">
                    <span className="text-xl font-bold text-[#0B251F] tabular-nums">
                      {dim.score !== null ? `${dim.score}` : '—'}
                    </span>
                    <span className="text-[10px] text-[#6B7A74]">
                      {dim.checksEvaluated}/{dim.checksTotal} checks
                    </span>
                  </div>
                  {dim.drivers.length > 0 && (
                    <div className="text-[11px] text-[#344E47] line-clamp-2">
                      {dim.drivers[0]}
                    </div>
                  )}
                  {dim.gaps.length > 0 && (
                    <div className="text-[10px] font-mono text-[#8E6923] line-clamp-2">
                      Gap: {dim.gaps[0]}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          {/* 20-Check Forensic Matrix */}
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE3] pb-3">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0B251F]">
                  20-Check Forensic Ledger ({report.summary.evaluatedCount}/20 Evaluated)
                </h3>
                <p className="text-xs text-[#52655E]">
                  Cleared: {report.summary.clearedCount} · Accounting Diff:{' '}
                  {report.summary.accountingDifferencesCount} · Reporting Inconsistency:{' '}
                  {report.summary.reportingInconsistenciesCount} · Risk Flags:{' '}
                  {report.summary.riskFlagsCount} · Contradictions:{' '}
                  {report.summary.unresolvedContradictionsCount} · FX Required:{' '}
                  {report.summary.fxReconciliationRequiredCount} · Insufficient Docs:{' '}
                  {report.summary.insufficientDocumentsCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void runReadOnlyRoomForensics(selectedRoomId)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white px-3 py-1.5 text-xs font-semibold text-[#10211B]"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {/* Filter Pills */}
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: `All (${report.checks.length})` },
                { id: 'critical_high', label: `Critical/High (${report.summary.criticalOrHighCount})` },
                { id: 'unresolved_contradiction', label: `Contradictions (${report.summary.unresolvedContradictionsCount})` },
                { id: 'fx_reconciliation_required', label: `FX Required (${report.summary.fxReconciliationRequiredCount})` },
                { id: 'risk_flag', label: `Risk Flags (${report.summary.riskFlagsCount})` },
                { id: 'accounting_difference', label: `Accounting Diff (${report.summary.accountingDifferencesCount})` },
                { id: 'reporting_inconsistency', label: `Reporting (${report.summary.reportingInconsistenciesCount})` },
                { id: 'cleared', label: `Cleared (${report.summary.clearedCount})` },
                { id: 'insufficient_documents', label: `Insufficient Docs (${report.summary.insufficientDocumentsCount})` },
              ].map((pill) => (
                <button
                  key={pill.id}
                  type="button"
                  onClick={() => setFilterClass(pill.id)}
                  className={`rounded-full px-3 py-1 font-mono text-[11px] border transition-colors ${
                    filterClass === pill.id
                      ? 'bg-[#0B251F] text-[#FAF8F3] border-[#0B251F]'
                      : 'bg-[#FAF8F3] text-[#52655E] border-[#DFD9CC] hover:text-[#0B251F]'
                  }`}
                >
                  {pill.label}
                </button>
              ))}
            </div>

            <div className="space-y-2.5">
              {filteredChecks.map((chk) => {
                const style = CLASSIFICATION_STYLES[chk.classification];
                const isOpen = Boolean(expandedChecks[chk.checkId]);
                return (
                  <div
                    key={chk.checkId}
                    className="rounded-xl border border-[#DFD9CC] bg-white overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedChecks((prev) => ({ ...prev, [chk.checkId]: !prev[chk.checkId] }))
                      }
                      className="w-full px-4 py-3 text-left flex flex-wrap items-center justify-between gap-2 hover:bg-[#FAF8F3]/70 transition-colors"
                    >
                      <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                        <span className="font-mono text-[11px] font-bold text-[#8E6923] w-6">
                          #{String(chk.checkNumber).padStart(2, '0')}
                        </span>
                        <span className="text-sm font-semibold text-[#10211B]">{chk.checkName}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${style.badge}`}
                        >
                          {style.label}
                        </span>
                        {chk.materiality !== 'none' && (
                          <span
                            className={`font-mono text-[10px] uppercase font-bold ${
                              chk.materiality === 'critical' || chk.materiality === 'high'
                                ? 'text-[#991B1B]'
                                : 'text-[#92400E]'
                            }`}
                          >
                            {chk.materiality}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-xs text-[#6B7A74]">
                        <span className="hidden md:inline font-mono text-[11px] truncate max-w-xs">
                          {chk.quantitativeDetail}
                        </span>
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 shrink-0" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="px-4 pb-4 pt-2 border-t border-[#EFECE3] bg-[#FAF8F3]/50 space-y-3 text-xs">
                        <p className="text-[#10211B] leading-relaxed">{chk.summary}</p>
                        <div className="font-mono text-[11px] text-[#344E47] bg-white rounded-lg border border-[#EFECE3] px-3 py-2">
                          {chk.quantitativeDetail}
                        </div>

                        {chk.citations.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                              Cited Figures (Native Currency &amp; Epistemic Provenance)
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                              {chk.citations.map((cit, idx) => (
                                <div
                                  key={idx}
                                  className="rounded-lg border border-[#DFD9CC] bg-white p-2.5 text-[11px] space-y-0.5"
                                >
                                  <div className="font-mono font-bold text-[#0B251F]">
                                    {cit.originalFormatted}{' '}
                                    <span className="font-normal text-[#6B7A74]">
                                      ({cit.period})
                                    </span>
                                  </div>
                                  <div className="text-[#52655E]">
                                    {cit.documentRef} · {cit.location}
                                  </div>
                                  <div className="font-mono text-[10px] text-[#8E6923]">
                                    {cit.epistemicClass} · accuracy: {cit.extractionAccuracy} ·{' '}
                                    {cit.verificationStatus}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {chk.benignExplanations.length > 0 && (
                          <div className="space-y-1">
                            <div className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                              Plausible Non-Accusatory / Benign Explanations
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5 text-[#344E47]">
                              {chk.benignExplanations.map((b, idx) => (
                                <li key={idx}>{b}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {chk.requiredMissingDocuments.length > 0 && (
                          <div className="text-[11px] font-mono text-[#92400E]">
                            Missing schedules: {chk.requiredMissingDocuments.join(' · ')}
                          </div>
                        )}

                        {chk.founderClarificationQuestion && (
                          <div className="rounded-lg border border-[#DFD9CC] bg-white p-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="space-y-0.5 flex-1 min-w-[200px]">
                              <div className="font-mono text-[10px] uppercase text-[#8E6923] font-semibold">
                                Founder Clarification Question
                              </div>
                              <p className="text-[#10211B]">{chk.founderClarificationQuestion}</p>
                            </div>
                            <button
                              type="button"
                              disabled={sendingQuestionId === chk.checkId}
                              onClick={() => void handleDispatchFounderClarification(chk)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-3 py-1.5 text-[11px] font-semibold shrink-0 disabled:opacity-50"
                            >
                              {sendingQuestionId === chk.checkId ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                              )}
                              Send to Founder Portal
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Missing Statements + Founder Clarification Packet */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 font-serif text-base font-semibold text-[#0B251F]">
                <AlertTriangle className="w-4 h-4 text-[#B68D40]" />
                Missing Financial Statements Checklist ({report.missingStatementsChecklist.length})
              </div>
              {report.missingStatementsChecklist.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-[#0F766E]">
                  <CheckCircle2 className="w-4 h-4" /> All forensic schedules supplied.
                </div>
              ) : (
                <ul className="space-y-1.5 text-xs text-[#344E47]">
                  {report.missingStatementsChecklist.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="font-mono text-[10px] text-[#8E6923] mt-0.5">•</span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-serif text-base font-semibold text-[#0B251F]">
                  <ShieldAlert className="w-4 h-4 text-[#991B1B]" />
                  Founder Clarification Packet ({report.founderClarificationPacket.length})
                </div>
                {report.founderClarificationPacket.length > 0 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const text = report.founderClarificationPacket
                        .map((q, i) => `${i + 1}. [${q.materiality.toUpperCase()}] ${q.question}`)
                        .join('\n');
                      const ok = await copyToClipboard(text);
                      onNotify?.(
                        ok ? 'Copied Founder Clarification Packet.' : 'Clipboard unavailable.',
                        ok ? 'success' : 'warn'
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1 text-[11px] font-mono text-[#10211B] hover:bg-white"
                  >
                    <Copy className="w-3 h-3" /> Copy Packet
                  </button>
                )}
              </div>
              {report.founderClarificationPacket.length === 0 ? (
                <p className="text-xs text-[#52655E]">
                  No open forensic clarification questions generated yet.
                </p>
              ) : (
                <ul className="space-y-2 text-xs text-[#344E47]">
                  {report.founderClarificationPacket.map((q) => (
                    <li
                      key={q.checkId}
                      className="rounded-lg border border-[#EFECE3] bg-[#FAF8F3] p-2.5"
                    >
                      <span className="font-mono text-[10px] uppercase text-[#8E6923] font-semibold mr-1.5">
                        [{q.materiality}]
                      </span>
                      {q.question}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
