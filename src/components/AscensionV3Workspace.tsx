'use client';

// MeridianVC — Project Ascension V3 Institutional Operating System Workspace
// Integrates:
//   1. Deal Rooms + Real Binary Document Upload (PDF/XLSX/PPTX/DOCX/CSV/TXT) + Deck-vs-P&L Contradiction Inspector + Editable Memo Studio + DOCX/PPTX/PDF/XLSX Exports
//   2. Business-Model Financial Lab (Consumer D2C, B2B SaaS, Marketplace/Fintech) + Cap-Table Intelligence & Exit Waterfall
//   3. Human IC Governance (Roster, Quorum, Recusal, Comments, Binding Votes) + Non-Binding AI-Simulated IC Perspectives
//   4. Portfolio Monitoring (Missing Reports != Poor Performance) + LP Reporting Engine (TVPI/DPI/RVPI/XIRR + PDF/XLSX Exports)
//   5. Permission-Aware Institutional Investment Memory (Verbatim Historical Decisions + Precedent Search)
//   6. Honest Data-Room Integrations Readiness (DocSend, Google Drive, Box, Carta, CRM, ThesisRadar Handoff 1.0)

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookMarked,
  Briefcase,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Gavel,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
  Webhook,
} from 'lucide-react';
import type { DealRoomRecord, PortfolioMonitoringRecordV3 } from '@/lib/vc/dealRoomStore';
import {
  computeCapTableIntelligence,
  runBusinessModelFinancials,
  type BusinessModelFinancialInputs,
  type BusinessModelTemplateId,
  type CapTableIntelligenceResult,
  type FinancialStudioModelResult,
  type LpReportResult,
} from '@/lib/vc/financialStudio';
import type { FundIcPolicy, HumanIcVoteValue } from '@/lib/vc/icWorkflow';
import type { InstitutionalMemoryEntry, PrecedentRetrievalResult } from '@/lib/vc/institutionalMemory';

function buildDefaultFinancialInputs(
  templateId: BusinessModelTemplateId,
  currency: 'USD' | 'INR',
  companyName = 'Target Company'
): BusinessModelFinancialInputs {
  if (templateId === 'b2b_saas') {
    return {
      templateId,
      companyName,
      currency,
      annualRevenueM: currency === 'INR' ? 18 : 2.5,
      priorYearRevenueM: currency === 'INR' ? 9.5 : 1.3,
      annualCogsM: currency === 'INR' ? 3.2 : 0.45,
      fulfillmentAndVariableM: currency === 'INR' ? 1.4 : 0.2,
      marketingSpendM: currency === 'INR' ? 4.8 : 0.7,
      fixedOpexM: currency === 'INR' ? 6.5 : 0.9,
      cashOnHandM: currency === 'INR' ? 14 : 2.2,
      monthlyNetBurnM: currency === 'INR' ? 0.55 : 0.09,
      arrM: currency === 'INR' ? 20 : 2.8,
      mrrM: currency === 'INR' ? 1.67 : 0.23,
      revenueCagrPct: 65,
      targetExitMultiple: 8,
      horizonYears: 5,
      entryCheckM: currency === 'INR' ? 5 : 1.5,
      entryOwnershipPct: 10,
      assumedFutureDilutionPct: 35,
    };
  }
  if (templateId === 'marketplace_fintech') {
    return {
      templateId,
      companyName,
      currency,
      annualRevenueM: currency === 'INR' ? 16 : 2.0,
      priorYearRevenueM: currency === 'INR' ? 8.5 : 1.1,
      annualGmvOrTpvM: currency === 'INR' ? 180 : 22,
      annualCogsM: currency === 'INR' ? 4.8 : 0.6,
      fulfillmentAndVariableM: currency === 'INR' ? 2.4 : 0.3,
      subsidiesAndIncentivesM: currency === 'INR' ? 1.2 : 0.15,
      creditOrFraudLossM: currency === 'INR' ? 0.5 : 0.06,
      marketingSpendM: currency === 'INR' ? 3.8 : 0.5,
      fixedOpexM: currency === 'INR' ? 5.2 : 0.65,
      cashOnHandM: currency === 'INR' ? 12 : 1.8,
      monthlyNetBurnM: currency === 'INR' ? 0.45 : 0.07,
      revenueCagrPct: 55,
      targetExitMultiple: 6,
      horizonYears: 5,
      entryCheckM: currency === 'INR' ? 5 : 1.5,
      entryOwnershipPct: 10,
      assumedFutureDilutionPct: 35,
    };
  }
  return {
    templateId: 'consumer_d2c',
    companyName,
    currency,
    annualRevenueM: currency === 'INR' ? 24 : 3.0,
    priorYearRevenueM: currency === 'INR' ? 14 : 1.8,
    annualCogsM: currency === 'INR' ? 10.8 : 1.35,
    fulfillmentAndVariableM: currency === 'INR' ? 3.6 : 0.45,
    marketingSpendM: currency === 'INR' ? 5.4 : 0.65,
    fixedOpexM: currency === 'INR' ? 4.2 : 0.55,
    cashOnHandM: currency === 'INR' ? 10 : 1.4,
    monthlyNetBurnM: currency === 'INR' ? 0.35 : 0.05,
    dsoDays: 18,
    dioDays: 52,
    dpoDays: 28,
    aovUnit: currency === 'INR' ? 1250 : 48,
    annualOrders: 192_000,
    repeatPurchase90dPct: 32,
    rtoReturnRatePct: 9,
    revenueCagrPct: 50,
    targetExitMultiple: 4.5,
    horizonYears: 5,
    entryCheckM: currency === 'INR' ? 5 : 1.5,
    entryOwnershipPct: 8.3,
    assumedFutureDilutionPct: 40,
  };
}

type V3SubTab = 'rooms' | 'financials' | 'ic' | 'lp' | 'memory' | 'dataroom';

interface AscensionV3WorkspaceProps {
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

export function AscensionV3Workspace({ onNotify }: AscensionV3WorkspaceProps) {
  const [subTab, setSubTab] = useState<V3SubTab>('rooms');
  const [statusBanner, setStatusBanner] = useState<{ tone: 'info' | 'success' | 'error'; text: string } | null>(null);

  // ── Deal Rooms state ──
  const [rooms, setRooms] = useState<DealRoomRecord[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string>('');
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomSector, setNewRoomSector] = useState('Consumer / D2C');
  const [newRoomStage, setNewRoomStage] = useState('Seed');
  const [newRoomGeo, setNewRoomGeo] = useState('India');
  const [newRoomUrl, setNewRoomUrl] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [uploadingDocs, setUploadingDocs] = useState(false);
  const [runningDiligence, setRunningDiligence] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [editingSectionDraft, setEditingSectionDraft] = useState('');
  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  // ── Financial Lab & Cap-Table state ──
  const [modelTemplate, setModelTemplate] = useState<BusinessModelTemplateId>('consumer_d2c');
  const [modelInput, setModelInput] = useState<BusinessModelFinancialInputs>(() =>
    buildDefaultFinancialInputs('consumer_d2c', 'INR')
  );
  const [modelResult, setModelResult] = useState<FinancialStudioModelResult>(() =>
    runBusinessModelFinancials(buildDefaultFinancialInputs('consumer_d2c', 'INR'))
  );
  const [capPreMoney, setCapPreMoney] = useState(12);
  const [capNewRaise, setCapNewRaise] = useState(2.5);
  const [capEsopPct, setCapEsopPct] = useState(10);
  const [capSafePrincipal, setCapSafePrincipal] = useState(0.75);
  const [capSafeCap, setCapSafeCap] = useState(8);
  const [capResult, setCapResult] = useState<CapTableIntelligenceResult | null>(null);

  // ── Human IC Governance state ──
  const [icPolicy, setIcPolicy] = useState<FundIcPolicy | null>(null);
  const [newRosterEmail, setNewRosterEmail] = useState('');
  const [newRosterName, setNewRosterName] = useState('');
  const [voteChoice, setVoteChoice] = useState<HumanIcVoteValue>('approve');
  const [voteRationale, setVoteRationale] = useState('');
  const [commentText, setCommentText] = useState('');
  const [icBusy, setIcBusy] = useState(false);

  // ── Portfolio & LP Reporting state ──
  const [holdings, setHoldings] = useState<PortfolioMonitoringRecordV3[]>([]);
  const [lpReport, setLpReport] = useState<LpReportResult | null>(null);
  const [newHoldName, setNewHoldName] = useState('');
  const [newHoldSector, setNewHoldSector] = useState('Consumer / D2C');
  const [newHoldInvested, setNewHoldInvested] = useState('1.5');
  const [newHoldNav, setNewHoldNav] = useState('2.2');
  const [newHoldTargetGm, setNewHoldTargetGm] = useState('60');
  const [committedCapInput, setCommittedCapInput] = useState('36');
  const [metricHoldingId, setMetricHoldingId] = useState('');
  const [metricGm, setMetricGm] = useState('58');
  const [metricRunway, setMetricRunway] = useState('14');
  const [lpBusy, setLpBusy] = useState(false);

  // ── Institutional Memory state ──
  const [memoryEntries, setMemoryEntries] = useState<InstitutionalMemoryEntry[]>([]);
  const [memorySearchQuery, setMemorySearchQuery] = useState('');
  const [memoryPrecedents, setMemoryPrecedents] = useState<PrecedentRetrievalResult | null>(null);
  const [memCompany, setMemCompany] = useState('');
  const [memSector, setMemSector] = useState('Consumer / D2C');
  const [memDecisionVerbatim, setMemDecisionVerbatim] = useState('');
  const [memFullText, setMemFullText] = useState('');
  const [memBusy, setMemBusy] = useState(false);

  const selectedRoom = rooms.find((r) => r.id === selectedRoomId) ?? rooms[0] ?? null;

  const notify = useCallback(
    (text: string, tone: 'info' | 'success' | 'error' = 'info') => {
      setStatusBanner({ tone, text });
      onNotify?.(text, tone === 'error' ? 'warn' : tone);
    },
    [onNotify]
  );

  const loadRooms = useCallback(async () => {
    setRoomsLoading(true);
    try {
      const res = await fetch('/api/deals/rooms', { cache: 'no-store' });
      const data = (await res.json()) as { rooms?: DealRoomRecord[] };
      const list = Array.isArray(data.rooms) ? data.rooms : [];
      setRooms(list);
      if (list.length > 0) {
        setSelectedRoomId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0].id));
      }
    } catch {
      // Ignore silent init error
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  const loadIcPolicy = useCallback(async () => {
    try {
      const res = await fetch('/api/ic-workflow', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { policy?: FundIcPolicy };
      if (data.policy) setIcPolicy(data.policy);
    } catch {
      // Ignore
    }
  }, []);

  const loadPortfolioAndLp = useCallback(async () => {
    try {
      const [pRes, lpRes] = await Promise.all([
        fetch('/api/portfolio', { cache: 'no-store' }),
        fetch(`/api/lp-reports?committedCapitalM=${encodeURIComponent(committedCapInput || '0')}`, {
          cache: 'no-store',
        }),
      ]);
      if (pRes.ok) {
        const pData = (await pRes.json()) as { holdings?: PortfolioMonitoringRecordV3[] };
        const list = Array.isArray(pData.holdings) ? pData.holdings : [];
        setHoldings(list);
        if (list.length > 0) {
          setMetricHoldingId((prev) => prev || list[0].id);
        }
      }
      if (lpRes.ok) {
        const lData = (await lpRes.json()) as { liveReport?: LpReportResult };
        if (lData.liveReport) setLpReport(lData.liveReport);
      }
    } catch {
      // Ignore
    }
  }, [committedCapInput]);

  const loadMemory = useCallback(async () => {
    try {
      const res = await fetch('/api/institutional-memory', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { entries?: InstitutionalMemoryEntry[] };
      setMemoryEntries(Array.isArray(data.entries) ? data.entries : []);
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    void loadRooms();
    void loadIcPolicy();
    void loadPortfolioAndLp();
    void loadMemory();
  }, [loadRooms, loadIcPolicy, loadPortfolioAndLp, loadMemory]);

  // Recompute financial model deterministically on input edit
  useEffect(() => {
    setModelResult(runBusinessModelFinancials(modelInput));
  }, [modelInput]);

  // Recompute cap-table preview deterministically
  useEffect(() => {
    const res = computeCapTableIntelligence({
      companyName: selectedRoom?.companyName || 'Target Company',
      currency: modelInput.currency,
      shareClasses: [
        {
          id: 'sc-founders',
          stakeholderName: 'Founders',
          shareClassName: 'Common',
          kind: 'common_founder',
          shares: 7_500_000,
          investedM: 0,
          liquidationPrefMultiple: 0,
          participatingPreferred: false,
        },
        {
          id: 'sc-seed',
          stakeholderName: 'Seed Investors',
          shareClassName: 'Seed Preferred',
          kind: 'preferred',
          shares: 1_500_000,
          investedM: 1.5,
          liquidationPrefMultiple: 1,
          participatingPreferred: false,
        },
        {
          id: 'sc-esop',
          stakeholderName: 'Existing ESOP',
          shareClassName: 'ESOP',
          kind: 'esop_pool',
          shares: 1_000_000,
          investedM: 0,
          liquidationPrefMultiple: 0,
          participatingPreferred: false,
        },
      ],
      safes:
        capSafePrincipal > 0
          ? [
              {
                id: 'safe-1',
                holderName: 'Bridge SAFE Holders',
                instrumentType: 'post_money_safe',
                principalM: capSafePrincipal,
                valuationCapM: capSafeCap,
                discountPct: 20,
              },
            ]
          : [],
      newRound: {
        roundName: 'Proposed Round',
        preMoneyValuationM: capPreMoney,
        newMoneyRaiseM: capNewRaise,
        fundCheckM: Math.min(capNewRaise, Math.max(0.5, capNewRaise * 0.5)),
        optionPoolTopUpPostPct: capEsopPct,
        liquidationPrefMultiple: 1,
        participatingPreferred: false,
      },
    });
    setCapResult(res);
  }, [selectedRoom?.companyName, modelInput.currency, capPreMoney, capNewRaise, capEsopPct, capSafePrincipal, capSafeCap]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    setCreatingRoom(true);
    try {
      const res = await fetch('/api/deals/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'create',
          companyName: newRoomName.trim(),
          sector: newRoomSector,
          stage: newRoomStage,
          geography: newRoomGeo,
          websiteUrl: newRoomUrl.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { room?: DealRoomRecord; error?: string };
      if (!res.ok || !data.room) {
        notify(data.error || 'Sign in as an Analyst/Partner (via Auth bar above) to create a deal room.', 'error');
      } else {
        setNewRoomName('');
        setNewRoomUrl('');
        await loadRooms();
        setSelectedRoomId(data.room.id);
        notify(`Created Deal Room for ${data.room.companyName}.`, 'success');
      }
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedRoom || !e.target.files?.length) return;
    setUploadingDocs(true);
    try {
      const formData = new FormData();
      Array.from(e.target.files).forEach((f) => formData.append('files', f));
      const res = await fetch(`/api/deals/${encodeURIComponent(selectedRoom.id)}/documents`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json()) as {
        ingestedCount?: number;
        extractedFactCount?: number;
        contradictionsDetected?: number;
        error?: string;
      };
      if (!res.ok) {
        notify(data.error || 'Document ingestion failed — ensure you are signed in.', 'error');
      } else {
        await loadRooms();
        notify(
          `Ingested ${data.ingestedCount ?? 0} document(s), extracted ${data.extractedFactCount ?? 0} cited facts, detected ${data.contradictionsDetected ?? 0} contradiction(s).`,
          'success'
        );
      }
    } finally {
      setUploadingDocs(false);
      e.target.value = '';
    }
  };

  const handleRunAutonomousDiligence = async () => {
    if (!selectedRoom) return;
    setRunningDiligence(true);
    try {
      const res = await fetch('/api/deals/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'run_diligence',
          dealRoomId: selectedRoom.id,
        }),
      });
      const data = (await res.json()) as { run?: { id: string; status: string }; error?: string };
      if (!res.ok) {
        notify(data.error || 'Unable to launch autonomous diligence run.', 'error');
      } else {
        await loadRooms();
        notify(`Autonomous Diligence Run ${data.run?.id} finished with status: ${data.run?.status}.`, 'success');
      }
    } finally {
      setRunningDiligence(false);
    }
  };

  const handleResolveContradiction = async (
    contradictionId: string,
    resolutionStatus: 'resolved_claim_a' | 'resolved_claim_b' | 'resolved_custom'
  ) => {
    if (!selectedRoom) return;
    const note =
      resolutionNotes[contradictionId]?.trim() ||
      `Verified via source documents (${resolutionStatus.replace(/_/g, ' ')})`;
    const res = await fetch('/api/deals/rooms', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dealRoomId: selectedRoom.id,
        action: 'resolve_contradiction',
        contradictionId,
        resolutionStatus,
        resolutionNote: note,
      }),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) {
      notify(data.error || 'Failed to resolve contradiction.', 'error');
    } else {
      await loadRooms();
      notify('Contradiction resolution persisted with audit trail.', 'success');
    }
  };

  const handleSaveMemoSection = async (sectionId: string) => {
    if (!selectedRoom) return;
    const res = await fetch('/api/deals/rooms', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dealRoomId: selectedRoom.id,
        action: 'edit_memo_section',
        sectionId,
        content: editingSectionDraft,
      }),
    });
    if (res.ok) {
      setEditingSectionId(null);
      await loadRooms();
      notify('Memo section updated and synced for DOCX/PPTX/PDF/XLSX exports.', 'success');
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      notify(data.error || 'Failed to save memo section.', 'error');
    }
  };

  const handleSaveModelToRoom = async () => {
    if (!selectedRoom) {
      notify('Create or select a Deal Room first to bind this model.', 'info');
      return;
    }
    const res = await fetch('/api/deals/rooms', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dealRoomId: selectedRoom.id,
        action: 'save_financial_model',
        financialModelInput: modelInput,
      }),
    });
    if (res.ok) {
      await loadRooms();
      notify(`Saved deterministic ${modelTemplate} model to ${selectedRoom.companyName}.`, 'success');
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      notify(data.error || 'Failed to save model.', 'error');
    }
  };

  const handleIcAction = async (payload: Record<string, unknown>, successMsg: string) => {
    setIcBusy(true);
    try {
      const res = await fetch('/api/ic-workflow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(data.error || 'IC governance action failed.', 'error');
      } else {
        await Promise.all([loadRooms(), loadIcPolicy()]);
        notify(successMsg, 'success');
      }
    } finally {
      setIcBusy(false);
    }
  };

  const handleAddHolding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHoldName.trim()) return;
    setLpBusy(true);
    try {
      const res = await fetch('/api/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_holding',
          holding: {
            companyName: newHoldName.trim(),
            sector: newHoldSector,
            initialInvestedM: Number(newHoldInvested) || 1,
            reportedUnrealisedNavM: Number(newHoldNav) || 1,
            targetGrossMarginPct: Number(newHoldTargetGm) || 60,
          },
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(data.error || 'Failed to add portfolio holding.', 'error');
      } else {
        setNewHoldName('');
        await loadPortfolioAndLp();
        notify('Added portfolio holding (status: reporting_missing until founder report submitted).', 'success');
      }
    } finally {
      setLpBusy(false);
    }
  };

  const handleSubmitFounderMetrics = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!metricHoldingId) return;
    setLpBusy(true);
    try {
      const res = await fetch('/api/portfolio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'submit_report',
          holdingId: metricHoldingId,
          submittedMetrics: {
            grossMarginPct: Number(metricGm),
            runwayMonths: Number(metricRunway),
          },
        }),
      });
      if (res.ok) {
        await fetch('/api/portfolio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'check_drift' }),
        });
        await loadPortfolioAndLp();
        notify('Submitted founder metrics & executed vc.check_portfolio_drift audit.', 'success');
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        notify(d.error || 'Failed to submit founder report.', 'error');
      }
    } finally {
      setLpBusy(false);
    }
  };

  const handleImportMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memCompany.trim() || !memDecisionVerbatim.trim()) return;
    setMemBusy(true);
    try {
      const res = await fetch('/api/institutional-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artifactType: 'historical_memo',
          companyName: memCompany.trim(),
          sector: memSector,
          originalDecisionVerbatim: memDecisionVerbatim.trim(),
          title: `${memCompany.trim()} — Historical IC Decision`,
          fullText: memFullText.trim() || memDecisionVerbatim.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        notify(data.error || 'Failed to import institutional memory.', 'error');
      } else {
        setMemCompany('');
        setMemDecisionVerbatim('');
        setMemFullText('');
        await loadMemory();
        notify('Imported historical artifact preserving original decision verbatim.', 'success');
      }
    } finally {
      setMemBusy(false);
    }
  };

  const handleSearchMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch(
      `/api/institutional-memory?query=${encodeURIComponent(memorySearchQuery)}`,
      { cache: 'no-store' }
    );
    if (res.ok) {
      const data = (await res.json()) as { precedents?: PrecedentRetrievalResult };
      setMemoryPrecedents(data.precedents ?? null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Institutional V3 Masthead */}
      <section className="rounded-2xl bg-[#0B251F] border border-[#194036] p-6 text-[#FAF8F3] shadow-lg space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#173F35] border border-[#B68D40]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#E5D2A3]">
                Project Ascension V3 · Institutional VC OS
              </span>
              <span className="rounded-full bg-[#0F2F28] border border-[#25594B] px-2.5 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                Google-Only OpenRouter · Native Binary Parsers · Human IC Gate
              </span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold">
              Deal Rooms, Contradiction Audit, Financial Lab, Human IC &amp; LP Studio
            </h1>
            <p className="text-xs text-[#C2D3CD] max-w-3xl">
              Upload real PDF, XLSX, PPTX, and DOCX deal documents with page/cell citations, reconcile Deck-vs-P&amp;L conflicts across units/currencies/periods, model D2C/SaaS/Marketplace financials and cap tables, govern human IC votes, and export real `.docx`, `.pptx`, `.pdf`, and `.xlsx` artifacts from a single validated data snapshot.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              void loadRooms();
              void loadIcPolicy();
              void loadPortfolioAndLp();
              void loadMemory();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#13382F] hover:bg-[#19473B] border border-[#25594B] px-3 py-1.5 text-xs font-mono text-[#E5D2A3]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${roomsLoading ? 'animate-spin' : ''}`} />
            Sync Workspace
          </button>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#194036]">
          {[
            { id: 'rooms' as const, label: `Deal Rooms & Docs (${rooms.length})`, icon: FolderKanban },
            { id: 'financials' as const, label: 'Financial Lab & Cap Table', icon: Calculator },
            { id: 'ic' as const, label: 'Human IC Governance', icon: Gavel },
            { id: 'lp' as const, label: `Portfolio & LP Reports (${holdings.length})`, icon: Briefcase },
            { id: 'memory' as const, label: `Institutional Memory (${memoryEntries.length})`, icon: BookMarked },
            { id: 'dataroom' as const, label: 'Data-Room Connectors', icon: Webhook },
          ].map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#D4AF37] text-[#0B251F]'
                    : 'bg-[#113129] text-[#C2D3CD] hover:bg-[#173F35] hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
      </section>

      {statusBanner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${
            statusBanner.tone === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              : statusBanner.tone === 'success'
                ? 'border-[#99D5CE] bg-[#EBF7F5] text-[#0F766E]'
                : 'border-[#DFD9CC] bg-[#FAF8F3] text-[#10211B]'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button type="button" onClick={() => setStatusBanner(null)} className="font-mono text-[10px] underline">
            Dismiss
          </button>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 1: DEAL ROOMS, NATIVE DOCUMENT INGESTION, CONTRADICTIONS, MEMO */}
      {/* ================================================================= */}
      {subTab === 'rooms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left rail: Create Deal Room + Room List */}
          <div className="lg:col-span-4 space-y-4">
            <form onSubmit={handleCreateRoom} className="dossier-sheet rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-mono uppercase text-[#8E6923] font-semibold">
                <Plus className="w-3.5 h-3.5" /> New Deal Room
              </div>
              <input
                type="text"
                required
                value={newRoomName}
                onChange={(e) => setNewRoomName(e.target.value)}
                placeholder="Company Name *"
                className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-2 text-xs text-[#10211B]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newRoomSector}
                  onChange={(e) => setNewRoomSector(e.target.value)}
                  placeholder="Sector"
                  className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#10211B]"
                />
                <input
                  type="text"
                  value={newRoomStage}
                  onChange={(e) => setNewRoomStage(e.target.value)}
                  placeholder="Stage"
                  className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#10211B]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newRoomGeo}
                  onChange={(e) => setNewRoomGeo(e.target.value)}
                  placeholder="Geography"
                  className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 text-xs text-[#10211B]"
                />
                <input
                  type="text"
                  value={newRoomUrl}
                  onChange={(e) => setNewRoomUrl(e.target.value)}
                  placeholder="https://company.com"
                  className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 text-xs font-mono text-[#10211B]"
                />
              </div>
              <button
                type="submit"
                disabled={creatingRoom}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] py-2 text-xs font-semibold disabled:opacity-60"
              >
                {creatingRoom ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />}
                Create Deal Room
              </button>
            </form>

            <div className="dossier-sheet rounded-2xl p-4 space-y-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-[#6B7A74] font-semibold">
                Active Deal Pipeline ({rooms.length})
              </div>
              {rooms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D5CEBE] bg-[#FAF8F3] p-5 text-center space-y-1.5">
                  <Archive className="w-5 h-5 text-[#8E6923] mx-auto" />
                  <p className="text-xs font-semibold text-[#10211B]">No Deal Rooms Yet</p>
                  <p className="text-[11px] text-[#475852]">
                    Create a real company deal room above or import a dossier from ThesisRadar to start uploading decks &amp; financials.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {rooms.map((r) => {
                    const active = selectedRoom?.id === r.id;
                    const openConflicts = r.contradictions.filter((c) => c.resolution.status === 'open').length;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRoomId(r.id)}
                        className={`w-full text-left rounded-xl border p-3 transition-colors ${
                          active
                            ? 'border-[#0B251F] bg-[#0B251F] text-[#FAF8F3]'
                            : 'border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white text-[#10211B]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-serif text-sm font-semibold truncate">{r.companyName}</span>
                          <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-black/15">
                            {r.stage}
                          </span>
                        </div>
                        <div className={`mt-1 text-[11px] font-mono ${active ? 'text-[#C2D3CD]' : 'text-[#6B7A74]'}`}>
                          {r.documents.length} docs · {r.extractedFacts.length} facts · {openConflicts} open conflicts
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right pane: Selected Deal Room Details */}
          <div className="lg:col-span-8 space-y-5">
            {!selectedRoom ? (
              <div className="dossier-sheet rounded-2xl p-8 text-center space-y-3">
                <Upload className="w-8 h-8 text-[#B68D40] mx-auto" />
                <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                  Select or Create a Deal Room to Ingest Real Documents
                </h2>
                <p className="text-xs text-[#475852] max-w-lg mx-auto">
                  Supports native binary parsing for PDF (page-by-page), XLSX (sheet/cell references like P&amp;L!C12 + formulas), PPTX (slides), DOCX (paragraphs/tables), CSV, and TXT.
                </p>
              </div>
            ) : (
              <>
                {/* Room Header + Upload + Autonomous Run + Real Binary Exports */}
                <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EFECE3] pb-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-[#0B251F] text-[#E5D2A3] px-2 py-0.5 font-mono text-[10px] uppercase">
                          {selectedRoom.sector} · {selectedRoom.stage}
                        </span>
                        <span className="font-mono text-[10px] text-[#6B7A74]">
                          IC Stage: <strong>{selectedRoom.icWorkflow.stage}</strong>
                        </span>
                      </div>
                      <h2 className="font-serif text-2xl font-semibold text-[#10211B] mt-1">
                        {selectedRoom.companyName}
                      </h2>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-[#0B251F] hover:bg-[#13382F] text-[#FAF8F3] px-3.5 py-2 text-xs font-semibold">
                        {uploadingDocs ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-[#D4AF37]" />}
                        Upload PDF/XLSX/PPTX/DOCX
                        <input
                          type="file"
                          multiple
                          accept=".pdf,.xlsx,.xls,.pptx,.docx,.csv,.txt,.md"
                          onChange={handleUploadFiles}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={runningDiligence}
                        onClick={() => void handleRunAutonomousDiligence()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#0B251F] bg-[#FAF8F3] hover:bg-[#0B251F] hover:text-[#FAF8F3] text-[#0B251F] px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                      >
                        {runningDiligence ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                        Run V3 Diligence Workflow
                      </button>
                    </div>
                  </div>

                  {/* Single-Source-of-Truth Real Binary Export Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#FAF8F3] border border-[#EAE4D7] px-3.5 py-2.5">
                    <span className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                      Single-Source Binary Exports (Validated Snapshot):
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(['docx', 'pptx', 'pdf', 'xlsx'] as const).map((fmt) => (
                        <a
                          key={fmt}
                          href={`/api/deals/${encodeURIComponent(selectedRoom.id)}/export?format=${fmt}`}
                          className="inline-flex items-center gap-1 rounded-md border border-[#DFD9CC] bg-white hover:border-[#0B251F] px-2.5 py-1 font-mono text-[11px] font-semibold text-[#0B251F]"
                        >
                          <Download className="w-3 h-3 text-[#B68D40]" />
                          .{fmt.toUpperCase()}
                        </a>
                      ))}
                    </div>
                  </div>

                  {/* Ingested Document Versions */}
                  <div className="space-y-2">
                    <div className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                      Ingested Documents ({selectedRoom.documents.length}) &amp; Cited Facts ({selectedRoom.extractedFacts.length})
                    </div>
                    {selectedRoom.documents.length === 0 ? (
                      <p className="text-xs text-[#6B7A74] italic">
                        No documents uploaded yet. Upload a pitch deck (PDF/PPTX) and financial workbook (XLSX) to run automatic Deck-vs-P&amp;L reconciliation.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        {selectedRoom.documents.map((doc) => (
                          <div
                            key={doc.id}
                            className="rounded-lg border border-[#EAE4D7] bg-white p-3 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#10211B] truncate">{doc.fileName}</span>
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono text-[9px] uppercase ${
                                  doc.extractionStatus === 'extracted'
                                    ? 'bg-[#EBF7F5] text-[#0F766E]'
                                    : 'bg-[#FFFBEB] text-[#9A6B16]'
                                }`}
                              >
                                {doc.extractionStatus} · v{doc.version}
                              </span>
                            </div>
                            <div className="font-mono text-[10px] text-[#6B7A74]">
                              {doc.format.toUpperCase()} · {doc.docCategory} · {doc.segments.length} cited segments
                            </div>
                            {doc.warnings.length > 0 && (
                              <div className="text-[11px] text-[#9A6B16]">{doc.warnings[0]}</div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>

                {/* Deck-vs-P&L Contradiction Inspector */}
                <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#B91C1C]" />
                      <h3 className="font-serif text-lg font-semibold text-[#10211B]">
                        Deck-vs-P&amp;L Contradiction Engine ({selectedRoom.contradictions.length})
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] text-[#6B7A74]">
                      Reconciles Cr/Lakh/$M · INR/USD · FY/CY · GMV vs Net Rev
                    </span>
                  </div>

                  {selectedRoom.contradictions.length === 0 ? (
                    <p className="text-xs text-[#475852]">
                      Zero cross-document contradictions detected across current ingested sources.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedRoom.contradictions.map((c) => (
                        <div
                          key={c.id}
                          className={`rounded-xl border p-4 space-y-2.5 text-xs ${
                            c.resolution.status === 'open'
                              ? 'border-[#FECACA] bg-[#FEF2F2]/60'
                              : 'border-[#99D5CE] bg-[#EBF7F5]/60'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-mono text-[11px] font-bold uppercase text-[#10211B]">
                              {c.metricLabel} · Delta {c.quantitativeDelta.pctDelta}% · {c.materiality} materiality
                            </span>
                            <span className="rounded-full bg-white border border-[#DFD9CC] px-2 py-0.5 font-mono text-[10px]">
                              {c.resolution.status}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <div className="rounded-lg bg-white border border-[#EAE4D7] p-2.5">
                              <div className="font-mono text-[10px] text-[#6B7A74]">
                                Claim A · {c.claimA.documentName} ({c.claimA.sourceLocation})
                              </div>
                              <div className="font-mono font-semibold text-[#10211B] mt-0.5">{c.claimA.rawValueFormatted}</div>
                            </div>
                            <div className="rounded-lg bg-white border border-[#EAE4D7] p-2.5">
                              <div className="font-mono text-[10px] text-[#6B7A74]">
                                Claim B · {c.claimB.documentName} ({c.claimB.sourceLocation})
                              </div>
                              <div className="font-mono font-semibold text-[#10211B] mt-0.5">{c.claimB.rawValueFormatted}</div>
                            </div>
                          </div>
                          <p className="text-[#475852]">
                            <strong>Founder Investigation Prompt:</strong> {c.investigationPrompt}
                          </p>
                          {c.plausibleBenignExplanations.length > 0 && (
                            <p className="text-[11px] text-[#6B7A74]">
                              <strong>Benign Explanations Checked:</strong> {c.plausibleBenignExplanations.join(' · ')}
                            </p>
                          )}
                          {c.resolution.status === 'open' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <input
                                type="text"
                                value={resolutionNotes[c.id] || ''}
                                onChange={(e) => setResolutionNotes({ ...resolutionNotes, [c.id]: e.target.value })}
                                placeholder="Analyst / founder resolution note..."
                                className="flex-1 min-w-[200px] rounded-lg border border-[#DFD9CC] bg-white px-2.5 py-1 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => void handleResolveContradiction(c.id, 'resolved_claim_a')}
                                className="rounded-md bg-[#0B251F] text-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Accept Claim A
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleResolveContradiction(c.id, 'resolved_claim_b')}
                                className="rounded-md bg-[#0F766E] text-white px-2.5 py-1 text-[11px] font-semibold"
                              >
                                Accept Claim B (P&amp;L)
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                {/* Section-by-Section Editable Memo Studio */}
                <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileText className="w-4 h-4 text-[#8E6923]" />
                      <h3 className="font-serif text-lg font-semibold text-[#10211B]">
                        Editable Investment Memo Studio ({selectedRoom.icWorkflow.memoSections.length} Sections)
                      </h3>
                    </div>
                    <span className="font-mono text-[10px] text-[#6B7A74]">
                      Edits flow directly into DOCX / PPTX / PDF exports
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {selectedRoom.icWorkflow.memoSections.map((sec) => {
                      const isEditing = editingSectionId === sec.id;
                      return (
                        <div key={sec.id} className="rounded-xl border border-[#EAE4D7] bg-[#FAF8F3] p-3.5 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-serif text-sm font-semibold text-[#10211B]">{sec.title}</span>
                            {isEditing ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => void handleSaveMemoSection(sec.id)}
                                  className="rounded bg-[#0B251F] text-[#FAF8F3] px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  Save Section
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingSectionId(null)}
                                  className="rounded border border-[#DFD9CC] bg-white px-2 py-1 text-[11px]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingSectionId(sec.id);
                                  setEditingSectionDraft(sec.content);
                                }}
                                className="rounded border border-[#DFD9CC] bg-white hover:border-[#0B251F] px-2.5 py-0.5 text-[11px] font-medium"
                              >
                                Edit
                              </button>
                            )}
                          </div>
                          {isEditing ? (
                            <textarea
                              rows={4}
                              value={editingSectionDraft}
                              onChange={(e) => setEditingSectionDraft(e.target.value)}
                              className="w-full rounded-lg border border-[#DFD9CC] bg-white p-2.5 text-xs text-[#10211B]"
                            />
                          ) : (
                            <p className="text-xs text-[#475852] whitespace-pre-wrap leading-relaxed">{sec.content}</p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: DETERMINISTIC FINANCIAL LAB & CAP-TABLE INTELLIGENCE       */}
      {/* ================================================================= */}
      {subTab === 'financials' && (
        <div className="space-y-5">
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE3] pb-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                  Business-Model Financial Studio (Deterministic Engine)
                </h2>
                <p className="text-xs text-[#475852]">
                  Select Consumer D2C/Omnichannel, B2B SaaS, or Marketplace/Fintech — all metrics recalculate deterministically with clear assumption labeling.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['consumer_d2c', 'b2b_saas', 'marketplace_fintech'] as BusinessModelTemplateId[]).map((tpl) => (
                  <button
                    key={tpl}
                    type="button"
                    onClick={() => {
                      setModelTemplate(tpl);
                      setModelInput(buildDefaultFinancialInputs(tpl, modelInput.currency, selectedRoom?.companyName || 'Target Company'));
                    }}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      modelTemplate === tpl
                        ? 'bg-[#0B251F] text-[#FAF8F3]'
                        : 'border border-[#DFD9CC] bg-[#FAF8F3] text-[#475852]'
                    }`}
                  >
                    {tpl === 'consumer_d2c' ? 'Consumer D2C' : tpl === 'b2b_saas' ? 'B2B SaaS' : 'Marketplace / Fintech'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => void handleSaveModelToRoom()}
                  className="rounded-lg bg-[#B68D40] text-white px-3 py-1.5 text-xs font-semibold"
                >
                  Save to Active Room
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">Currency</span>
                <select
                  value={modelInput.currency}
                  onChange={(e) => setModelInput({ ...modelInput, currency: e.target.value as 'USD' | 'INR' })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono"
                >
                  <option value="INR">INR (Cr / ₹)</option>
                  <option value="USD">USD ($M)</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">Base Annual Rev ({modelInput.currency === 'INR' ? 'Cr' : '$M'})</span>
                <input
                  type="number"
                  step="0.5"
                  value={modelInput.annualRevenueM ?? 0}
                  onChange={(e) => setModelInput({ ...modelInput, annualRevenueM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">Annual COGS ({modelInput.currency === 'INR' ? 'Cr' : '$M'})</span>
                <input
                  type="number"
                  step="0.5"
                  value={modelInput.annualCogsM ?? 0}
                  onChange={(e) => setModelInput({ ...modelInput, annualCogsM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">Cash on Hand</span>
                <input
                  type="number"
                  step="0.2"
                  value={modelInput.cashOnHandM ?? 0}
                  onChange={(e) => setModelInput({ ...modelInput, cashOnHandM: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">Exit Multiple (x)</span>
                <input
                  type="number"
                  step="0.5"
                  value={modelInput.targetExitMultiple ?? 4.5}
                  onChange={(e) => setModelInput({ ...modelInput, targetExitMultiple: Number(e.target.value) })}
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono"
                />
              </label>
            </div>

            {/* Key KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                <div className="font-mono text-[10px] uppercase text-[#6B7A74]">Runway (Y1)</div>
                <div className="font-mono text-xl font-bold text-[#0B251F]">
                  {modelResult.metrics.runwayMonths?.formatted ?? 'Self-Sustaining'}
                </div>
              </div>
              <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                <div className="font-mono text-[10px] uppercase text-[#6B7A74]">Exit MOIC / IRR</div>
                <div className="font-mono text-xl font-bold text-[#0F766E]">
                  {modelResult.exitSummary.moic ?? 'n/a'}x · {modelResult.exitSummary.irrPct ?? 'n/a'}%
                </div>
              </div>
              <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                <div className="font-mono text-[10px] uppercase text-[#6B7A74]">
                  {modelTemplate === 'consumer_d2c' ? 'Cash Conversion Cycle' : 'Gross Margin'}
                </div>
                <div className="font-mono text-xl font-bold text-[#8E6923]">
                  {modelTemplate === 'consumer_d2c'
                    ? modelResult.metrics.cashConversionCycleDays?.formatted ?? 'n/a'
                    : modelResult.metrics.grossMarginPct?.formatted ?? 'n/a'}
                </div>
              </div>
              <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                <div className="font-mono text-[10px] uppercase text-[#6B7A74]">Contribution Margin</div>
                <div className="font-mono text-xl font-bold text-[#10211B]">
                  {modelResult.metrics.contributionMarginPct?.formatted ?? 'n/a'}
                </div>
              </div>
            </div>

            {/* 5-Year Projection Table */}
            <div className="overflow-x-auto border border-[#EAE4D7] rounded-xl">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="bg-[#FAF8F3] border-b border-[#EAE4D7] text-[10px] uppercase text-[#6B7A74]">
                  <tr>
                    <th className="px-3 py-2">Year</th>
                    <th className="px-3 py-2">Revenue</th>
                    <th className="px-3 py-2">Gross Profit (GM%)</th>
                    <th className="px-3 py-2">Contribution (CM%)</th>
                    <th className="px-3 py-2">EBITDA</th>
                    <th className="px-3 py-2">Ending Cash</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE3]">
                  {modelResult.projections.map((yr) => (
                    <tr key={yr.year} className="bg-white">
                      <td className="px-3 py-2 font-bold">{yr.year}</td>
                      <td className="px-3 py-2">{yr.revenueM}</td>
                      <td className="px-3 py-2">{yr.grossProfitM} ({yr.grossMarginPct}%)</td>
                      <td className="px-3 py-2">{yr.contributionProfitM} ({yr.contributionMarginPct}%)</td>
                      <td className="px-3 py-2">{yr.ebitdaM} ({yr.ebitdaMarginPct}%)</td>
                      <td className="px-3 py-2">{yr.endingCashM}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Cap-Table Intelligence & Exit Waterfall */}
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                Cap-Table Intelligence, SAFE Conversion &amp; Exit Waterfall
              </h2>
              {capResult && (
                <span
                  className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                    capResult.ownershipSumsTo100
                      ? 'bg-[#EBF7F5] text-[#0F766E] border border-[#99D5CE]'
                      : 'bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA]'
                  }`}
                >
                  Ownership Total: {capResult.postRoundOwnershipSumPct}% ({capResult.ownershipSumsTo100 ? 'Valid = 100%' : 'Check Variance'})
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-xs">
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">Pre-Money</span>
                <input type="number" step="0.5" value={capPreMoney} onChange={(e) => setCapPreMoney(Number(e.target.value))} className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">New Round</span>
                <input type="number" step="0.25" value={capNewRaise} onChange={(e) => setCapNewRaise(Number(e.target.value))} className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">Target ESOP %</span>
                <input type="number" value={capEsopPct} onChange={(e) => setCapEsopPct(Number(e.target.value))} className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">SAFE Principal</span>
                <input type="number" step="0.25" value={capSafePrincipal} onChange={(e) => setCapSafePrincipal(Number(e.target.value))} className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono" />
              </label>
              <label className="space-y-1">
                <span className="block font-mono text-[10px] uppercase text-[#6B7A74]">SAFE Cap</span>
                <input type="number" step="0.5" value={capSafeCap} onChange={(e) => setCapSafeCap(Number(e.target.value))} className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono" />
              </label>
            </div>

            {capResult && (
              <div className="space-y-3">
                <div className="overflow-x-auto border border-[#EAE4D7] rounded-xl">
                  <table className="w-full text-left text-xs font-mono tabular-nums">
                    <thead className="bg-[#FAF8F3] border-b border-[#EAE4D7] text-[10px] uppercase text-[#6B7A74]">
                      <tr>
                        <th className="px-3 py-2">Holder</th>
                        <th className="px-3 py-2">Class</th>
                        <th className="px-3 py-2">Pre %</th>
                        <th className="px-3 py-2">Post %</th>
                        <th className="px-3 py-2">Liq Pref</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFECE3]">
                      {capResult.stakeholders.map((row) => (
                        <tr key={`${row.stakeholderName}-${row.shareClassName}`} className="bg-white">
                          <td className="px-3 py-2 font-semibold">{row.stakeholderName}</td>
                          <td className="px-3 py-2">{row.shareClassName}</td>
                          <td className="px-3 py-2">{row.preRoundOwnershipPct}%</td>
                          <td className="px-3 py-2 font-bold text-[#0B251F]">{row.postRoundOwnershipPct}%</td>
                          <td className="px-3 py-2">{row.liquidationPrefAmountM}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-[#6B7A74]">{capResult.legalDisclaimer}</p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: HUMAN IC GOVERNANCE + AI-SIMULATED PERSPECTIVES            */}
      {/* ================================================================= */}
      {subTab === 'ic' && (
        <div className="space-y-5">
          {/* Fund IC Roster & Quorum Policy */}
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFECE3] pb-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                  Fund IC Governance Roster &amp; Quorum Rules
                </h2>
                <p className="text-xs text-[#475852]">
                  Only authorised, non-recused human IC roster members can cast binding votes or record final investment decisions.
                </p>
              </div>
              {icPolicy && (
                <span className="rounded-full bg-[#0B251F] text-[#E5D2A3] px-3 py-1 font-mono text-[10px]">
                  Quorum: {icPolicy.quorumRequiredCount} · Approval Threshold: {icPolicy.approvalThresholdPct}% · Roster: {icPolicy.icRoster.length}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <input
                type="email"
                value={newRosterEmail}
                onChange={(e) => setNewRosterEmail(e.target.value)}
                placeholder="Partner email (e.g., partner@fund.com)"
                className="flex-1 min-w-[200px] rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 text-xs"
              />
              <input
                type="text"
                value={newRosterName}
                onChange={(e) => setNewRosterName(e.target.value)}
                placeholder="Full Name"
                className="flex-1 min-w-[160px] rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 text-xs"
              />
              <button
                type="button"
                disabled={icBusy || !newRosterEmail.trim()}
                onClick={() => {
                  const nextRoster = [
                    ...(icPolicy?.icRoster ?? []),
                    {
                      id: `icm_${Date.now().toString(36)}`,
                      email: newRosterEmail.trim().toLowerCase(),
                      name: newRosterName.trim() || newRosterEmail.trim(),
                      role: 'General Partner',
                      votingWeight: 1,
                      canVeto: false,
                    },
                  ];
                  setNewRosterEmail('');
                  setNewRosterName('');
                  void handleIcAction(
                    {
                      action: 'update_policy',
                      policy: {
                        icRoster: nextRoster,
                        quorumRequiredCount: icPolicy?.quorumRequiredCount ?? 2,
                        approvalThresholdPct: icPolicy?.approvalThresholdPct ?? 66,
                      },
                    },
                    'Updated Fund IC Roster & Quorum Policy.'
                  );
                }}
                className="rounded-lg bg-[#0B251F] text-[#FAF8F3] px-3.5 py-1.5 text-xs font-semibold"
              >
                + Add Voting Member
              </button>
            </div>
          </section>

          {/* Active Deal Human Voting & AI-Simulated Perspectives */}
          {selectedRoom ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <section className="lg:col-span-7 dossier-sheet rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-serif text-lg font-semibold text-[#10211B]">
                    Binding Human IC Voting Desk — {selectedRoom.companyName}
                  </h3>
                  <span className="rounded bg-[#EBF7F5] border border-[#99D5CE] px-2 py-0.5 font-mono text-[10px] text-[#0F766E] uppercase">
                    {selectedRoom.icWorkflow.stage}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={icBusy}
                    onClick={() =>
                      void handleIcAction(
                        { action: 'submit_to_ic', dealRoomId: selectedRoom.id },
                        'Submitted deal room packet to IC review.'
                      )
                    }
                    className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] hover:bg-white px-3 py-1.5 text-xs font-semibold"
                  >
                    1. Submit Packet to IC
                  </button>
                  <button
                    type="button"
                    disabled={icBusy}
                    onClick={() =>
                      void handleIcAction(
                        { action: 'record_decision', dealRoomId: selectedRoom.id, rationale: 'Recorded via IC Governance Desk' },
                        'Recorded final Human IC Decision.'
                      )
                    }
                    className="rounded-lg bg-[#0B251F] text-[#FAF8F3] px-3 py-1.5 text-xs font-semibold"
                  >
                    3. Finalize Human IC Decision
                  </button>
                </div>

                <div className="rounded-xl bg-[#FAF8F3] border border-[#EAE4D7] p-3.5 space-y-2.5">
                  <div className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                    2. Cast Binding Human Vote (Signed-In Roster Member Only)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {(['approve', 'conditional', 'reject', 'abstain'] as HumanIcVoteValue[]).map((choice) => (
                      <button
                        key={choice}
                        type="button"
                        onClick={() => setVoteChoice(choice)}
                        className={`rounded-md px-3 py-1 text-xs font-semibold uppercase ${
                          voteChoice === choice
                            ? 'bg-[#0B251F] text-[#FAF8F3]'
                            : 'bg-white border border-[#DFD9CC] text-[#475852]'
                        }`}
                      >
                        {choice}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={2}
                    value={voteRationale}
                    onChange={(e) => setVoteRationale(e.target.value)}
                    placeholder="Binding vote rationale (required)..."
                    className="w-full rounded-lg border border-[#DFD9CC] bg-white p-2 text-xs"
                  />
                  <button
                    type="button"
                    disabled={icBusy || !voteRationale.trim()}
                    onClick={() => {
                      const r = voteRationale.trim();
                      setVoteRationale('');
                      void handleIcAction(
                        { action: 'vote', dealRoomId: selectedRoom.id, vote: voteChoice, rationale: r },
                        `Recorded binding human IC vote: ${voteChoice.toUpperCase()}.`
                      );
                    }}
                    className="rounded-lg bg-[#0F766E] text-white px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    Submit Binding Human Vote
                  </button>
                </div>

                {/* Partner Comments */}
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Add partner diligence comment or change request..."
                    className="flex-1 rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={icBusy || !commentText.trim()}
                    onClick={() => {
                      const c = commentText.trim();
                      setCommentText('');
                      void handleIcAction(
                        { action: 'comment', dealRoomId: selectedRoom.id, body: c },
                        'Added IC partner comment.'
                      );
                    }}
                    className="rounded-lg border border-[#0B251F] px-3 py-1.5 text-xs font-semibold text-[#0B251F]"
                  >
                    Comment
                  </button>
                </div>

                {/* Recorded Human Votes */}
                <div className="space-y-1.5">
                  <div className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                    Recorded Human Votes ({selectedRoom.icWorkflow.humanVotes.length})
                  </div>
                  {selectedRoom.icWorkflow.humanVotes.map((v) => (
                    <div key={v.id} className="rounded-lg border border-[#EAE4D7] bg-white px-3 py-2 text-xs flex justify-between gap-2">
                      <div>
                        <strong>{v.memberName}</strong> ({v.memberEmail}): <span className="uppercase font-mono">{v.vote}</span> — {v.rationale}
                      </div>
                      <span className="font-mono text-[10px] text-[#6B7A74]">{v.castAt.slice(0, 10)}</span>
                    </div>
                  ))}
                  {selectedRoom.icWorkflow.finalDecision && (
                    <div className="rounded-xl border border-[#0F766E] bg-[#EBF7F5] p-3 text-xs text-[#0B251F]">
                      <strong>FINAL HUMAN IC DECISION:</strong> {selectedRoom.icWorkflow.finalDecision.decision} · Recorded by{' '}
                      {selectedRoom.icWorkflow.finalDecision.decidedBy} ({selectedRoom.icWorkflow.finalDecision.humanVotesCount} human votes · quorum{' '}
                      {selectedRoom.icWorkflow.finalDecision.quorumVerified ? 'verified' : 'pending'})
                    </div>
                  )}
                </div>
              </section>

              {/* Non-Binding AI-Simulated IC Perspectives */}
              <section className="lg:col-span-5 dossier-sheet rounded-2xl p-5 space-y-3 border-t-4 border-t-[#B68D40]">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="inline-flex items-center gap-1 rounded bg-[#FFFBEB] border border-[#FDE68A] px-2 py-0.5 font-mono text-[9.5px] font-bold uppercase text-[#9A6B16]">
                      <Sparkles className="w-3 h-3" /> NON-BINDING · AI-SIMULATED PERSPECTIVES
                    </span>
                    <h3 className="font-serif text-lg font-semibold text-[#10211B] mt-1">
                      Simulated IC Perspectives (Advisory Only)
                    </h3>
                  </div>
                  <button
                    type="button"
                    disabled={icBusy}
                    onClick={() =>
                      void handleIcAction(
                        { action: 'generate_ai_perspectives', dealRoomId: selectedRoom.id },
                        'Generated non-binding AI-Simulated IC Perspectives.'
                      )
                    }
                    className="rounded-lg bg-[#0B251F] text-[#FAF8F3] px-3 py-1.5 text-[11px] font-semibold"
                  >
                    Generate
                  </button>
                </div>
                <p className="text-[11px] text-[#6B7A74]">
                  AI-Simulated Perspectives NEVER cast binding votes or autonomously approve investments (`canCastBindingVote: false`).
                </p>
                <div className="space-y-2.5">
                  {selectedRoom.icWorkflow.aiSimulatedPerspectives.map((p) => (
                    <div key={p.id} className="rounded-xl border border-[#E5D2A3] bg-[#FBF6EA]/70 p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-[#10211B]">{p.lensName}</strong>
                        <span className="font-mono text-[9px] uppercase text-[#8E6923]">
                          {p.badge}
                        </span>
                      </div>
                      <p className="text-[#475852] leading-relaxed">{p.stanceSummary}</p>
                    </div>
                  ))}
                </div>
              </section>
            </div>
          ) : (
            <div className="dossier-sheet rounded-2xl p-6 text-xs text-[#475852]">
              Create a Deal Room in Tab 1 first to run Human IC Governance and Voting.
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: PORTFOLIO MONITORING & LP REPORTING                        */}
      {/* ================================================================= */}
      {subTab === 'lp' && (
        <div className="space-y-5">
          {/* LP Reporting Summary & Real Binary Exports */}
          <section className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFECE3] pb-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#10211B]">
                  LP Reporting Engine (TVPI / DPI / RVPI / XIRR)
                </h2>
                <p className="text-xs text-[#475852]">
                  Distinguishes company-reported valuations from independently verified NAVs. Exports real `.pdf` LP Letters and `.xlsx` LP Workbooks from identical figures.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/lp-reports/export?format=pdf&live=1"
                  className="inline-flex items-center gap-1 rounded-lg bg-[#0B251F] text-[#FAF8F3] px-3 py-1.5 text-xs font-semibold"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4AF37]" /> LP Letter .PDF
                </a>
                <a
                  href="/api/lp-reports/export?format=xlsx&live=1"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#0B251F] text-[#0B251F] bg-[#FAF8F3] px-3 py-1.5 text-xs font-semibold"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" /> LP Workbook .XLSX
                </a>
              </div>
            </div>

            {lpReport && (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 font-mono tabular-nums">
                <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                  <div className="text-[10px] uppercase text-[#6B7A74]">Deployed Capital</div>
                  <div className="text-lg font-bold text-[#0B251F]">{lpReport.totalCapitalDeployedM}M</div>
                </div>
                <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                  <div className="text-[10px] uppercase text-[#6B7A74]">TVPI (Reported)</div>
                  <div className="text-lg font-bold text-[#0F766E]">{lpReport.tvpiReported !== null ? `${lpReport.tvpiReported}x` : '—'}</div>
                </div>
                <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                  <div className="text-[10px] uppercase text-[#6B7A74]">TVPI (Verified)</div>
                  <div className="text-lg font-bold text-[#8E6923]">{lpReport.tvpiVerifiedOnly !== null ? `${lpReport.tvpiVerifiedOnly}x` : '—'}</div>
                </div>
                <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                  <div className="text-[10px] uppercase text-[#6B7A74]">DPI / RVPI</div>
                  <div className="text-lg font-bold text-[#10211B]">
                    {lpReport.dpi ?? '—'}x / {lpReport.rvpiReported ?? '—'}x
                  </div>
                </div>
                <div className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-3">
                  <div className="text-[10px] uppercase text-[#6B7A74]">Cash-Flow XIRR</div>
                  <div className="text-lg font-bold text-[#0B251F]">
                    {lpReport.netXirrReportedPct !== null ? `${lpReport.netXirrReportedPct}%` : 'Insufficient Cash Flows'}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Add Holding + Submit Founder Metrics (Missing Reports != Thesis Drift) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <form onSubmit={handleAddHolding} className="dossier-sheet rounded-2xl p-5 space-y-3">
              <h3 className="font-serif text-lg font-semibold text-[#10211B]">Add Real Portfolio Holding</h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <input type="text" required value={newHoldName} onChange={(e) => setNewHoldName(e.target.value)} placeholder="Company Name *" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5" />
                <input type="text" value={newHoldSector} onChange={(e) => setNewHoldSector(e.target.value)} placeholder="Sector" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5" />
                <input type="number" step="0.1" value={newHoldInvested} onChange={(e) => setNewHoldInvested(e.target.value)} placeholder="Invested ($M / Cr)" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 font-mono" />
                <input type="number" step="0.1" value={newHoldNav} onChange={(e) => setNewHoldNav(e.target.value)} placeholder="Reported NAV" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 font-mono" />
                <input type="number" value={newHoldTargetGm} onChange={(e) => setNewHoldTargetGm(e.target.value)} placeholder="Target GM %" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 font-mono" />
                <input type="number" value={committedCapInput} onChange={(e) => setCommittedCapInput(e.target.value)} placeholder="Fund Committed Cap" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 font-mono" />
              </div>
              <button type="submit" disabled={lpBusy} className="rounded-lg bg-[#0B251F] text-[#FAF8F3] px-4 py-2 text-xs font-semibold">
                Add Portfolio Holding
              </button>
            </form>

            <form onSubmit={handleSubmitFounderMetrics} className="dossier-sheet rounded-2xl p-5 space-y-3">
              <h3 className="font-serif text-lg font-semibold text-[#10211B]">Submit Founder Metrics &amp; Run Drift Check</h3>
              <p className="text-[11px] text-[#475852]">
                Holdings without submitted reports remain <code className="font-mono">reporting_missing</code> and are NEVER penalized as poor performance.
              </p>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <select value={metricHoldingId} onChange={(e) => setMetricHoldingId(e.target.value)} className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5">
                  <option value="">Select holding...</option>
                  {holdings.map((h) => (
                    <option key={h.id} value={h.id}>{h.companyName}</option>
                  ))}
                </select>
                <input type="number" value={metricGm} onChange={(e) => setMetricGm(e.target.value)} placeholder="Actual GM %" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono" />
                <input type="number" value={metricRunway} onChange={(e) => setMetricRunway(e.target.value)} placeholder="Runway (mo)" className="rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-2.5 py-1.5 font-mono" />
              </div>
              <button type="submit" disabled={lpBusy || !metricHoldingId} className="rounded-lg bg-[#0F766E] text-white px-4 py-2 text-xs font-semibold disabled:opacity-50">
                Submit Report &amp; Run vc.check_portfolio_drift
              </button>
            </form>
          </div>

          {holdings.length > 0 && (
            <section className="dossier-sheet rounded-2xl p-5 space-y-2.5">
              <div className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                Persisted Portfolio Holdings ({holdings.length})
              </div>
              {holdings.map((h) => (
                <div key={h.id} className="rounded-xl border border-[#EAE4D7] bg-white p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <strong className="text-[#10211B]">{h.companyName}</strong> ({h.sector}) · Invested {h.initialInvestedM}M · Reported NAV {h.reportedUnrealisedNavM}M
                    {h.driftAlerts.length > 0 && <div className="text-[11px] text-[#8E6923] mt-0.5">{h.driftAlerts.join(' · ')}</div>}
                  </div>
                  <div className="flex items-center gap-1.5 font-mono text-[10px]">
                    <span className="rounded bg-[#FAF8F3] border border-[#DFD9CC] px-2 py-0.5">{h.reportingStatus}</span>
                    <span className="rounded bg-[#0B251F] text-[#E5D2A3] px-2 py-0.5">{h.performanceStatus}</span>
                  </div>
                </div>
              ))}
            </section>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 5: INSTITUTIONAL INVESTMENT MEMORY                            */}
      {/* ================================================================= */}
      {subTab === 'memory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <form onSubmit={handleImportMemory} className="lg:col-span-5 dossier-sheet rounded-2xl p-5 space-y-3">
            <h2 className="font-serif text-lg font-semibold text-[#10211B]">
              Import Historical IC Memo / Rejected Deal
            </h2>
            <p className="text-xs text-[#475852]">
              Historical decisions are preserved verbatim — later annotations never overwrite the original IC record.
            </p>
            <input type="text" required value={memCompany} onChange={(e) => setMemCompany(e.target.value)} placeholder="Company Name *" className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 text-xs" />
            <input type="text" value={memSector} onChange={(e) => setMemSector(e.target.value)} placeholder="Sector" className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] px-3 py-1.5 text-xs" />
            <textarea rows={2} required value={memDecisionVerbatim} onChange={(e) => setMemDecisionVerbatim(e.target.value)} placeholder="Original IC Decision Verbatim (e.g., Rejected due to 38% blended gross margin & quick-commerce subsidy risk) *" className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] p-2.5 text-xs" />
            <textarea rows={3} value={memFullText} onChange={(e) => setMemFullText(e.target.value)} placeholder="Full historical memo body / assumptions / underestimated risks..." className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] p-2.5 text-xs" />
            <button type="submit" disabled={memBusy} className="w-full rounded-lg bg-[#0B251F] text-[#FAF8F3] py-2 text-xs font-semibold">
              Import into Tenant Institutional Memory
            </button>
          </form>

          <section className="lg:col-span-7 dossier-sheet rounded-2xl p-5 space-y-4">
            <form onSubmit={handleSearchMemory} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#6B7A74] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={memorySearchQuery}
                  onChange={(e) => setMemorySearchQuery(e.target.value)}
                  placeholder="Search historical precedents, blind spots, sector learnings..."
                  className="w-full rounded-lg border border-[#DFD9CC] bg-[#FAF8F3] pl-8 pr-3 py-2 text-xs"
                />
              </div>
              <button type="submit" className="rounded-lg bg-[#0B251F] text-[#FAF8F3] px-4 py-2 text-xs font-semibold">
                Retrieve Precedents
              </button>
            </form>

            {memoryPrecedents && (
              <div className="rounded-xl border border-[#99D5CE] bg-[#EBF7F5]/60 p-3.5 text-xs space-y-1.5">
                <div className="font-mono text-[10px] uppercase text-[#0F766E] font-bold">
                  Precedent Recall Matches ({memoryPrecedents.similarPastDeals.length})
                </div>
                {memoryPrecedents.similarPastDeals.map((m) => (
                  <div key={m.entry.id} className="rounded bg-white border border-[#EAE4D7] p-2.5">
                    <strong>{m.entry.companyName}</strong> ({m.entry.sector} · score {m.relevanceScore}) —{' '}
                    <em>&ldquo;{m.entry.originalDecisionVerbatim}&rdquo;</em>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-2">
              <div className="font-mono text-[10px] uppercase text-[#6B7A74] font-semibold">
                Stored Institutional Memory ({memoryEntries.length})
              </div>
              {memoryEntries.length === 0 ? (
                <p className="text-xs text-[#6B7A74] italic">
                  No historical memos imported yet. Import past deals or rejected IC memos on the left.
                </p>
              ) : (
                memoryEntries.map((m) => (
                  <div key={m.id} className="rounded-lg border border-[#EAE4D7] bg-white p-3 text-xs space-y-1">
                    <div className="flex justify-between gap-2">
                      <strong>{m.companyName} · {m.title}</strong>
                      <span className="font-mono text-[10px] text-[#6B7A74]">{m.sector} · {m.artifactType}</span>
                    </div>
                    <p className="text-[#475852]">Verbatim Decision: &ldquo;{m.originalDecisionVerbatim}&rdquo;</p>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 6: DATA-ROOM INTEGRATIONS (HONEST READINESS STATUS)           */}
      {/* ================================================================= */}
      {subTab === 'dataroom' && (
        <section className="dossier-sheet rounded-2xl p-5 space-y-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#10211B]">
              Data-Room, Cap-Table &amp; CRM Connector Readiness
            </h2>
            <p className="text-xs text-[#475852]">
              Honest connector status: when an external OAuth/API key is not configured, MeridianVC operates transparently via direct native file upload (PDF/XLSX/PPTX/DOCX/CSV) with zero simulated sync claims.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {[
              {
                name: 'ThesisRadar Handoff 1.0',
                status: 'Active Native Route',
                tone: 'live',
                detail: 'POST /api/handoff/import & /api/handoff/feedback — creates Deal Room & syncs IC outcomes bidirectionally.',
              },
              {
                name: 'Google Drive / Box / DocSend',
                status: 'Not Connected · Direct Upload Fallback Active',
                tone: 'fallback',
                detail: 'Configure OAuth credentials in Integrations settings, or upload PDF/XLSX/PPTX/DOCX directly in Deal Rooms.',
              },
              {
                name: 'Carta Cap-Table Sync',
                status: 'Not Connected · XLSX/Manual Fallback Active',
                tone: 'fallback',
                detail: 'Model share classes, ESOP pools, and SAFE conversions natively in Financial Lab & Cap Table.',
              },
              {
                name: 'Affinity / HubSpot / Attio CRM',
                status: 'Configurable via /api/integrations',
                tone: 'fallback',
                detail: 'Supports real encrypted credential validation and SSRF-hardened Slack/CRM webhooks.',
              },
              {
                name: 'Google Gemini via OpenRouter',
                status: 'Env OPENROUTER_API_KEY (Deterministic Fallback Active)',
                tone: 'fallback',
                detail: 'Strictly routes google/* models to google-vertex / google-ai-studio with allow_fallbacks: false.',
              },
            ].map((item) => (
              <div key={item.name} className="rounded-xl border border-[#DFD9CC] bg-[#FAF8F3] p-4 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-serif text-sm text-[#10211B]">{item.name}</strong>
                  {item.tone === 'live' ? (
                    <ShieldCheck className="w-4 h-4 text-[#0F766E] shrink-0" />
                  ) : (
                    <ShieldAlert className="w-4 h-4 text-[#B68D40] shrink-0" />
                  )}
                </div>
                <div className="font-mono text-[10px] uppercase text-[#8E6923] font-semibold">{item.status}</div>
                <p className="text-xs text-[#475852] leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
