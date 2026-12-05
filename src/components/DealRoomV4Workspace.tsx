'use client';

// MeridianVC — Project Ascension V4 Unified 10-Tab Deal Room Workspace
// Delivers the complete institutional Deal Room experience:
//   1. Overview (Executive metadata, gaps, binary DOCX/PPTX/PDF/XLSX exports, Handoff import)
//   2. Documents (Multi-format .pdf/.xlsx/.pptx/.docx/.csv/.txt upload, 9-tier epistemic class,
//                 extraction accuracy vs verification status, native currency & FX policy status)
//   3. Financials (Consumer D2C / B2B SaaS / Marketplace-Fintech studio + Cap-Table Waterfall)
//   4. Contradictions & Forensics (Deck-vs-P&L Conflict Resolver + 20-Check V4 Financial Forensics)
//   5. Diligence (17-Capability Dynamic Autonomous Diligence Plan with Pause/Resume via /api/diligence/plan)
//   6. Hypotheses & Decision Graph (11-Role Interactive Decision Graph & Revision Proposals)
//   7. Risks (Consolidated Risk Register + Unanswered Questions + Quick Decision Graph / Portal Dispatch)
//   8. Memo (8-Section Editable Versioned Investment Memo Studio + Single-Snapshot Binary Exports)
//   9. IC (Human IC Quorum Governance strictly separated from Non-Binding AI-Simulated Perspectives)
//  10. Activity (Chronological Audit Trail, Document Versions, Diligence Loop Traces & Submissions)
// PLUS Contextual Deal-Grounded AI Assistant drawer wired to POST /api/assistant.
//
// 100% client-safe: zero node:* imports.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Calculator,
  CheckCircle2,
  ClipboardList,
  Download,
  FileSearch,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Gavel,
  Import,
  LayoutDashboard,
  Loader2,
  Network,
  PauseCircle,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import {
  computeCapTableIntelligence,
  runBusinessModelFinancials,
  type BusinessModelFinancialInputs,
  type BusinessModelTemplateId,
  type CapTableIntelligenceResult,
  type FinancialStudioModelResult,
} from '@/lib/vc/financialStudio';
import { DecisionGraphV4View } from './DecisionGraphV4View';
import { FinancialForensicsV4View } from './FinancialForensicsV4View';

export type DealRoomTabId =
  | 'overview'
  | 'documents'
  | 'financials'
  | 'forensics'
  | 'diligence'
  | 'decision-graph'
  | 'risks'
  | 'memo'
  | 'ic'
  | 'activity';

interface StoredDealDocumentView {
  id: string;
  fileName: string;
  format: string;
  docCategory: string;
  documentOrigin?: string;
  version: number;
  sha256: string;
  byteSize: number;
  uploadedBy: string;
  uploadedAt: string;
  extractionStatus: string;
  pageOrSlideCount: number;
  sheetNames: string[];
  warnings: string[];
  detectedCurrency: string;
  detectedPeriod: string;
  fxInrPerUsd?: number | null;
}

interface ExtractedFactView {
  id: string;
  documentId: string;
  documentName: string;
  documentVersion: number;
  docCategory: string;
  documentOrigin?: string;
  metricCategory: string;
  metricLabel: string;
  sourceLocation: string;
  rawQuote: string;
  currency: string;
  nativeAmount?: { formattedNative: string } | null;
  period: string;
  accountingBasis: string;
  confidence: number;
  epistemicClass?: string;
  extractionAccuracy?: string;
  verificationStatus?: string;
  verificationExplanation?: string;
  fxStatus?: string;
}

interface ContradictionItemView {
  id: string;
  metricLabel: string;
  materiality: string;
  investigationPrompt: string;
  claimA: {
    documentName: string;
    sourceLocation: string;
    rawValueFormatted: string;
    period: string;
    accountingBasis: string;
  };
  claimB: {
    documentName: string;
    sourceLocation: string;
    rawValueFormatted: string;
    period: string;
    accountingBasis: string;
  };
  quantitativeDelta: { summary: string };
  plausibleBenignExplanations: string[];
  resolution: {
    status: string;
    resolvedBy?: string;
    resolutionNote?: string;
    acceptedBasis?: string;
  };
}

interface MemoSectionView {
  id: string;
  title: string;
  content: string;
  citedLocations: string[];
  version: number;
  lastEditedBy: string;
  lastEditedAt: string;
}

interface IcWorkflowView {
  stage: string;
  memoSections: MemoSectionView[];
  comments: Array<{
    id: string;
    sectionId?: string;
    authorName: string;
    comment: string;
    kind: string;
    createdAt: string;
  }>;
  recusals: Array<{ memberEmail: string; memberName: string; reason: string; recordedAt: string }>;
  humanVotes: Array<{
    id: string;
    memberName: string;
    memberEmail: string;
    memberRole: string;
    vote: string;
    rationale: string;
    castAt: string;
  }>;
  aiSimulatedPerspectives: Array<{
    id: string;
    badge: string;
    isSimulated: true;
    canCastBindingVote: false;
    lensName: string;
    stanceSummary: string;
    keyArguments: string[];
    openQuestions: string[];
    generatedByModel: string;
  }>;
  quorumStatus: {
    eligibleVotersCount: number;
    recusedCount: number;
    votesCastCount: number;
    quorumRequiredCount: number;
    quorumMet: boolean;
    approveWeightedPct: number;
    vetoTriggered: boolean;
  };
  finalDecision?: {
    decision: string;
    decidedBy: string;
    decidedAt: string;
    rationale: string;
  };
  auditLog?: Array<{
    id: string;
    timestamp: string;
    actorName: string;
    action: string;
    details: string;
  }>;
}

interface DealRoomView {
  id: string;
  companyName: string;
  sector: string;
  businessModel: BusinessModelTemplateId;
  stage: string;
  geography: string;
  currency: 'USD' | 'INR';
  websiteUrl?: string;
  sourceHandoffPacketId?: string;
  documents: StoredDealDocumentView[];
  extractedFacts: ExtractedFactView[];
  contradictions: ContradictionItemView[];
  financialInputs: BusinessModelFinancialInputs | null;
  financialModel: FinancialStudioModelResult | null;
  icWorkflow: IcWorkflowView;
  diligenceGaps: string[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

interface FundIcPolicyView {
  fundName: string;
  quorumRequiredCount: number;
  approvalThresholdPct: number;
  aiAutonomousApprovalPermitted: false;
  icRoster: Array<{
    id: string;
    email: string;
    name: string;
    role: string;
    votingWeight: number;
    canVeto: boolean;
  }>;
}

interface DiligenceCapabilityRecordView {
  capabilityId: string;
  name: string;
  specialistRole: string;
  status:
    | 'pending'
    | 'completed'
    | 'paused_missing_docs'
    | 'paused_waiting_dependency'
    | 'needs_incremental_rerun';
  executionCount: number;
  lastRunAt: string | null;
  missingDocuments: string[];
  blockedByCapabilities: string[];
  findings: string[];
  openQuestions: string[];
  evidenceRefs: string[];
  invalidationReason?: string;
}

interface AutonomousDiligencePlanView {
  planId: string;
  dealRoomId: string;
  status: 'completed' | 'paused_awaiting_documents' | 'in_progress';
  totalCapabilities: 17;
  completedCount: number;
  pausedCount: number;
  capabilities: DiligenceCapabilityRecordView[];
  recommendedFounderRequests: Array<{
    capabilityId: string;
    title: string;
    category: string;
    missingDocuments: string[];
  }>;
  loopTraces: Array<{
    iteration?: number;
    summary?: string;
    stopReason?: string;
  }>;
  updatedAt: string;
}

interface AssistantTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: string[];
  timestamp: string;
}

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

const TEN_TABS: Array<{
  id: DealRoomTabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'financials', label: 'Financials', icon: Calculator },
  { id: 'forensics', label: 'Contradictions & Forensics', icon: FileSearch },
  { id: 'diligence', label: 'Diligence (17-Cap)', icon: ClipboardList },
  { id: 'decision-graph', label: 'Hypotheses & Graph', icon: Network },
  { id: 'risks', label: 'Risks', icon: ShieldAlert },
  { id: 'memo', label: 'Memo', icon: FileSpreadsheet },
  { id: 'ic', label: 'IC Governance', icon: Gavel },
  { id: 'activity', label: 'Activity', icon: Activity },
];

export interface DealRoomV4WorkspaceProps {
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
  onOpenFounderPortal?: () => void;
}

export function DealRoomV4Workspace({
  onNotify,
  onOpenFounderPortal,
}: DealRoomV4WorkspaceProps) {
  const [rooms, setRooms] = useState<DealRoomView[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [activeTab, setActiveTab] = useState<DealRoomTabId>('overview');
  const [roomsLoading, setRoomsLoading] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{
    tone: 'info' | 'success' | 'error';
    text: string;
  } | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomSector, setNewRoomSector] = useState('Consumer / D2C');
  const [newRoomStage, setNewRoomStage] = useState('Seed');
  const [newRoomGeo, setNewRoomGeo] = useState('India');
  const [newRoomCurrency, setNewRoomCurrency] = useState<'INR' | 'USD'>('INR');
  const [newRoomUrl, setNewRoomUrl] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);

  const [showHandoffModal, setShowHandoffModal] = useState(false);
  const [handoffJson, setHandoffJson] = useState('');
  const [importingHandoff, setImportingHandoff] = useState(false);

  const [uploadCategory, setUploadCategory] = useState('pitch_deck');
  const [uploadCurrencyHint, setUploadCurrencyHint] = useState<'' | 'INR' | 'USD'>('');
  const [uploadingDocs, setUploadingDocs] = useState(false);

  const [resolutionNotes, setResolutionNotes] = useState<Record<string, string>>({});

  const [modelTemplate, setModelTemplate] = useState<BusinessModelTemplateId>('consumer_d2c');
  const [modelInput, setModelInput] = useState<BusinessModelFinancialInputs>(() =>
    buildDefaultFinancialInputs('consumer_d2c', 'INR')
  );
  const [capPreMoney, setCapPreMoney] = useState(12);
  const [capNewRaise, setCapNewRaise] = useState(2.5);
  const [capEsopPct, setCapEsopPct] = useState(10);
  const [capSafePrincipal, setCapSafePrincipal] = useState(0.75);
  const [capSafeCap, setCapSafeCap] = useState(8);
  const [savingModel, setSavingModel] = useState(false);

  const [diligencePlan, setDiligencePlan] = useState<AutonomousDiligencePlanView | null>(null);
  const [diligenceBusy, setDiligenceBusy] = useState(false);
  const [runningControlPlane, setRunningControlPlane] = useState(false);

  const [riskNodes, setRiskNodes] = useState<
    Array<{ id: string; label: string; content: string; decisionRole: string; createdAt: string }>
  >([]);
  const [newRiskTitle, setNewRiskTitle] = useState('');
  const [newRiskDesc, setNewRiskDesc] = useState('');
  const [addingRisk, setAddingRisk] = useState(false);

  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [editingSectionDraft, setEditingSectionDraft] = useState('');
  const [icPolicy, setIcPolicy] = useState<FundIcPolicyView | null>(null);
  const [voteChoice, setVoteChoice] = useState<'approve' | 'conditional' | 'reject' | 'abstain'>(
    'approve'
  );
  const [voteRationale, setVoteRationale] = useState('');
  const [decisionChoice, setDecisionChoice] = useState<
    'APPROVE' | 'CONDITIONAL' | 'REJECT' | 'DEFER'
  >('CONDITIONAL');
  const [decisionRationale, setDecisionRationale] = useState('');
  const [commentText, setCommentText] = useState('');
  const [recusalReason, setRecusalReason] = useState('');
  const [newRosterEmail, setNewRosterEmail] = useState('');
  const [newRosterName, setNewRosterName] = useState('');
  const [icBusy, setIcBusy] = useState(false);

  const [roomSubmissions, setRoomSubmissions] = useState<
    Array<{ id: string; filename?: string; answerText?: string; submittedByEmail: string; submittedAt: string }>
  >([]);

  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuery, setAssistantQuery] = useState('');
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantTurns, setAssistantTurns] = useState<AssistantTurn[]>([]);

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
      const data = (await res.json().catch(() => ({}))) as { rooms?: DealRoomView[] };
      const list = Array.isArray(data.rooms) ? data.rooms : [];
      setRooms(list);
      if (list.length > 0) {
        setSelectedRoomId((prev) => (prev && list.some((r) => r.id === prev) ? prev : list[0].id));
      }
    } finally {
      setRoomsLoading(false);
    }
  }, []);

  const loadIcPolicy = useCallback(async () => {
    try {
      const res = await fetch('/api/ic-workflow', { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as { policy?: FundIcPolicyView };
      if (data.policy) setIcPolicy(data.policy);
    } catch {
      // ignore
    }
  }, []);

  const loadDealRoomExtras = useCallback(async (roomId: string) => {
    if (!roomId) return;
    try {
      const [planRes, dgRes, fpRes] = await Promise.all([
        fetch(`/api/diligence/plan?dealRoomId=${encodeURIComponent(roomId)}`, { cache: 'no-store' }),
        fetch(`/api/decision-graph?dealRoomId=${encodeURIComponent(roomId)}`, { cache: 'no-store' }),
        fetch(`/api/founder-portal?dealRoomId=${encodeURIComponent(roomId)}`, { cache: 'no-store' }),
      ]);
      if (planRes.ok) {
        const pd = (await planRes.json()) as { plan?: AutonomousDiligencePlanView | null };
        setDiligencePlan(pd.plan ?? null);
      }
      if (dgRes.ok) {
        const dd = (await dgRes.json()) as {
          nodes?: Array<{
            id: string;
            label: string;
            content: string;
            decisionRole: string;
            createdAt: string;
          }>;
        };
        setRiskNodes(
          (dd.nodes || []).filter(
            (n) => n.decisionRole === 'risk' || n.decisionRole === 'unanswered_question'
          )
        );
      }
      if (fpRes.ok) {
        const fd = (await fpRes.json()) as {
          submissions?: Array<{
            id: string;
            filename?: string;
            answerText?: string;
            submittedByEmail: string;
            submittedAt: string;
          }>;
        };
        setRoomSubmissions(fd.submissions || []);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadRooms();
    void loadIcPolicy();
    const onAuthChanged = () => {
      void loadRooms();
      void loadIcPolicy();
    };
    window.addEventListener('ascension:auth-changed', onAuthChanged);
    return () => window.removeEventListener('ascension:auth-changed', onAuthChanged);
  }, [loadRooms, loadIcPolicy]);

  useEffect(() => {
    if (selectedRoom) {
      void loadDealRoomExtras(selectedRoom.id);
      if (selectedRoom.financialInputs) {
        setModelTemplate(selectedRoom.financialInputs.templateId);
        setModelInput(selectedRoom.financialInputs);
      } else {
        setModelTemplate(selectedRoom.businessModel);
        setModelInput(
          buildDefaultFinancialInputs(
            selectedRoom.businessModel,
            selectedRoom.currency,
            selectedRoom.companyName
          )
        );
      }
    }
  }, [selectedRoom?.id, loadDealRoomExtras]); // eslint-disable-line react-hooks/exhaustive-deps

  const modelResult: FinancialStudioModelResult = useMemo(
    () => runBusinessModelFinancials(modelInput),
    [modelInput]
  );

  const capResult: CapTableIntelligenceResult = useMemo(
    () =>
      computeCapTableIntelligence({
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
      }),
    [selectedRoom?.companyName, modelInput.currency, capPreMoney, capNewRaise, capEsopPct, capSafePrincipal, capSafeCap]
  );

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
          currency: newRoomCurrency,
          websiteUrl: newRoomUrl.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { room?: DealRoomView; error?: string };
      if (!res.ok || !data.room) {
        notify(
          data.error || 'Sign in as Analyst/Partner via the Platform Auth bar to create a deal room.',
          'error'
        );
      } else {
        setNewRoomName('');
        setNewRoomUrl('');
        setShowCreateModal(false);
        await loadRooms();
        setSelectedRoomId(data.room.id);
        notify(`Created isolated Deal Room for ${data.room.companyName}.`, 'success');
      }
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleImportHandoff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!handoffJson.trim()) return;
    setImportingHandoff(true);
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(handoffJson);
      } catch {
        notify('Invalid JSON format for ThesisRadar handoff packet.', 'error');
        return;
      }
      const res = await fetch('/api/handoff/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed),
      });
      const data = (await res.json().catch(() => ({}))) as {
        dealRoomId?: string;
        error?: string;
        deduplicated?: boolean;
      };
      if (!res.ok) {
        notify(data.error || 'Handoff import rejected.', 'error');
      } else {
        setHandoffJson('');
        setShowHandoffModal(false);
        await loadRooms();
        if (data.dealRoomId) setSelectedRoomId(data.dealRoomId);
        notify(
          data.deduplicated
            ? 'ThesisRadar handoff packet already imported (deduplicated).'
            : 'Imported ThesisRadar handoff packet into active Deal Room.',
          'success'
        );
      }
    } finally {
      setImportingHandoff(false);
    }
  };

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedRoom || !e.target.files?.length) return;
    setUploadingDocs(true);
    try {
      const formData = new FormData();
      formData.append('docCategory', uploadCategory);
      if (uploadCurrencyHint) formData.append('currencyHint', uploadCurrencyHint);
      Array.from(e.target.files).forEach((f) => formData.append('files', f));
      const res = await fetch(`/api/deals/${encodeURIComponent(selectedRoom.id)}/documents`, {
        method: 'POST',
        body: formData,
      });
      const data = (await res.json().catch(() => ({}))) as {
        ingestedDocuments?: StoredDealDocumentView[];
        extractedFacts?: ExtractedFactView[];
        contradictionReport?: { contradictions?: ContradictionItemView[] };
        error?: string;
      };
      if (!res.ok) {
        notify(data.error || 'Document upload requires Analyst/Partner authentication.', 'error');
      } else {
        await loadRooms();
        await loadDealRoomExtras(selectedRoom.id);
        notify(
          `Ingested ${data.ingestedDocuments?.length ?? 0} doc(s), extracted ${data.extractedFacts?.length ?? 0} cited fact(s), detected ${data.contradictionReport?.contradictions?.length ?? 0} contradiction(s).`,
          'success'
        );
      }
    } finally {
      setUploadingDocs(false);
      e.target.value = '';
    }
  };

  const handleRunControlPlaneDiligence = async () => {
    if (!selectedRoom) return;
    setRunningControlPlane(true);
    try {
      const res = await fetch('/api/deals/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'run_autonomous_diligence',
          dealRoomId: selectedRoom.id,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        run?: { id: string; state?: string; status?: string };
        error?: string;
      };
      if (!res.ok) {
        notify(data.error || 'Unable to launch autonomous diligence run.', 'error');
      } else {
        await loadRooms();
        notify(
          `Control-plane diligence run ${data.run?.id} finished (${data.run?.state || data.run?.status || 'completed'}).`,
          'success'
        );
      }
    } finally {
      setRunningControlPlane(false);
    }
  };

  const handleRunDiligencePlan = async (action: 'plan_and_run' | 'resume') => {
    if (!selectedRoom) return;
    setDiligenceBusy(true);
    try {
      const res = await fetch('/api/diligence/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          dealRoomId: selectedRoom.id,
          reason:
            action === 'resume'
              ? 'Incremental resume after new document ingestion or founder clarification'
              : undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        plan?: AutonomousDiligencePlanView;
        newlyExecuted?: string[];
        executedCapabilities?: string[];
        error?: string;
      };
      if (!res.ok || !data.plan) {
        notify(
          data.error || 'Unable to execute the 17-capability diligence plan.',
          'error'
        );
      } else {
        setDiligencePlan(data.plan);
        const ranCount = (data.newlyExecuted ?? data.executedCapabilities ?? []).length;
        notify(
          `${action === 'resume' ? 'Incremental Resume' : '17-Capability Plan'}: ${data.plan.completedCount}/17 completed, ${data.plan.pausedCount} paused awaiting docs (ran ${ranCount} capability step${ranCount === 1 ? '' : 's'}).`,
          'success'
        );
      }
    } finally {
      setDiligenceBusy(false);
    }
  };

  const handleDispatchCapabilityRequest = async (reqSpec: {
    capabilityId: string;
    title: string;
    category: string;
    missingDocuments: string[];
  }) => {
    if (!selectedRoom) return;
    const res = await fetch('/api/founder-portal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'create_request',
        dealRoomId: selectedRoom.id,
        title: reqSpec.title,
        category: reqSpec.category || 'general',
        description: `Required to unblock ${reqSpec.capabilityId} diligence: ${reqSpec.missingDocuments.join(', ')}`,
      }),
    });
    if (res.ok) {
      notify(`Created Founder Portal request: "${reqSpec.title}".`, 'success');
    } else {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      notify(d.error || 'Failed to create founder request.', 'error');
    }
  };

  const handleResolveContradiction = async (
    contradictionId: string,
    resolutionStatus: 'founder_queried' | 'resolved_benign' | 'confirmed_misstatement' | 'analyst_override',
    acceptedBasis?: 'claim_a' | 'claim_b' | 'custom_reconciled'
  ) => {
    if (!selectedRoom) return;
    const note =
      resolutionNotes[contradictionId]?.trim() ||
      `Analyst disposition: ${resolutionStatus.replace(/_/g, ' ')}`;
    const res = await fetch('/api/deals/rooms', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dealRoomId: selectedRoom.id,
        action: 'resolve_contradiction',
        contradictionId,
        resolutionStatus,
        acceptedBasis,
        resolutionNote: note,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) {
      notify(data.error || 'Failed to update contradiction resolution.', 'error');
    } else {
      await loadRooms();
      notify('Contradiction resolution persisted with audit trail.', 'success');
    }
  };

  const handleSaveModelToRoom = async () => {
    if (!selectedRoom) return;
    setSavingModel(true);
    try {
      const res = await fetch('/api/deals/rooms', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dealRoomId: selectedRoom.id,
          action: 'compute_financials',
          financialInputs: modelInput,
        }),
      });
      if (res.ok) {
        await loadRooms();
        notify(`Saved deterministic ${modelTemplate} financial model to ${selectedRoom.companyName}.`, 'success');
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        notify(d.error || 'Failed to persist financial model.', 'error');
      }
    } finally {
      setSavingModel(false);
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
      notify('Memo section updated and synced across DOCX/PPTX/PDF/XLSX exports.', 'success');
    } else {
      const d = (await res.json().catch(() => ({}))) as { error?: string };
      notify(d.error || 'Failed to save memo section.', 'error');
    }
  };

  const handleAddRisk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom || !newRiskTitle.trim() || !newRiskDesc.trim()) return;
    setAddingRisk(true);
    try {
      const res = await fetch('/api/decision-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_node',
          dealRoomId: selectedRoom.id,
          role: 'risk',
          label: newRiskTitle.trim(),
          content: newRiskDesc.trim(),
        }),
      });
      if (res.ok) {
        setNewRiskTitle('');
        setNewRiskDesc('');
        await loadDealRoomExtras(selectedRoom.id);
        notify('Added risk node to Deal Decision Graph.', 'success');
      } else {
        const d = (await res.json().catch(() => ({}))) as { error?: string };
        notify(d.error || 'Failed to add risk node.', 'error');
      }
    } finally {
      setAddingRisk(false);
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
      const data = (await res.json().catch(() => ({}))) as { error?: string };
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

  const handleAskAssistant = async (e: React.FormEvent, overridePrompt?: string) => {
    e.preventDefault();
    const q = (overridePrompt ?? assistantQuery).trim();
    if (!q) return;
    setAssistantQuery('');
    const userTurn: AssistantTurn = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: q,
      timestamp: new Date().toISOString(),
    };
    setAssistantTurns((prev) => [...prev, userTurn]);
    setAssistantBusy(true);
    try {
      const contextSummary = selectedRoom
        ? `Deal Room: ${selectedRoom.companyName} (${selectedRoom.sector}, ${selectedRoom.stage}, ${selectedRoom.currency}). Docs: ${selectedRoom.documents.length}, Extracted Facts: ${selectedRoom.extractedFacts.length}, Open Contradictions: ${selectedRoom.contradictions.filter((c) => c.resolution.status === 'open').length}, IC Stage: ${selectedRoom.icWorkflow.stage}.`
        : 'MeridianVC Deal Room workspace (no active room selected).';
      const res = await fetch('/api/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: q,
          activeEntityId: selectedRoom?.id,
          activeEntityName: selectedRoom?.companyName,
          activeView: `deal_room:${activeTab}`,
          contextSummary,
          launchWorkflowIfRequested: false,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        answer?: string;
        citations?: Array<{ id?: string; claim?: string; documentRef?: string }>;
        error?: string;
      };
      setAssistantTurns((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer || data.error || 'Assistant returned no response.',
          citations: (data.citations || []).map(
            (c) => `${c.documentRef || c.id || 'Evidence'}: ${c.claim || ''}`
          ),
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setAssistantBusy(false);
    }
  };

  const openContradictionsCount = selectedRoom
    ? selectedRoom.contradictions.filter((c) => c.resolution.status === 'open').length
    : 0;

  return (
    <div className="space-y-5">
      {/* Top Deal Room Command Header */}
      <section className="rounded-2xl bg-[#0E1A36] border border-[#1C233D] p-5 sm:p-6 text-[#FBFBFC] space-y-4 shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2A3A66] border border-[#4A67E8]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B8C4F5]">
                MeridianVC Ascension V4 · Unified 10-Tab Deal Room
              </span>
              {selectedRoom && (
                <span className="rounded-full bg-[#13192B] border border-[#273257] px-2.5 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                  {selectedRoom.currency} Native · Stage: {selectedRoom.icWorkflow.stage.replace(/_/g, ' ')}
                </span>
              )}
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold truncate">
              {selectedRoom ? selectedRoom.companyName : 'Institutional Deal Rooms'}
            </h1>
            <p className="text-xs text-[#C2C6D3] max-w-3xl">
              {selectedRoom
                ? `${selectedRoom.sector} · ${selectedRoom.stage} · ${selectedRoom.geography} · ${selectedRoom.documents.length} versioned docs · ${selectedRoom.extractedFacts.length} cited facts · ${openContradictionsCount} open contradiction(s)`
                : 'Create a secure tenant-isolated Deal Room or import a signed ThesisRadar handoff packet to run multi-format ingestion, 20-check forensics, 17-capability diligence, and Partner IC voting.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {rooms.length > 0 && (
              <select
                aria-label="Switch Deal Room"
                value={selectedRoom?.id || ''}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="rounded-lg border border-[#263154] bg-[#0B0F1A] px-3 py-2 text-xs text-[#FBFBFC] max-w-[220px]"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.companyName} ({r.currency})
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => setShowCreateModal((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2447E0] hover:bg-[#8EA2F7] text-white px-3.5 py-2 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> New Deal Room
            </button>
            <button
              type="button"
              onClick={() => setShowHandoffModal((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C2A52] hover:bg-[#1E2642] border border-[#273257] px-3 py-2 text-xs font-semibold text-[#B8C4F5]"
            >
              <Import className="w-3.5 h-3.5" /> ThesisRadar Handoff
            </button>
            <button
              type="button"
              onClick={() => setAssistantOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                assistantOpen
                  ? 'bg-[#5EEAD4] text-[#0E1A36] border-[#5EEAD4]'
                  : 'bg-[#0B0F1A] text-[#5EEAD4] border-[#273257] hover:border-[#5EEAD4]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              Deal AI Assistant
            </button>
          </div>
        </div>

        {/* 10-Tab Unified Deal Room Ribbon */}
        {selectedRoom && (
          <div className="flex flex-wrap gap-1.5 pt-3 border-t border-[#1C233D]">
            {TEN_TABS.map((t) => {
              const Icon = t.icon;
              const isActive = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-[#2447E0] text-white'
                      : 'bg-[#141A2E] text-[#C2C6D3] hover:bg-[#2A3A66] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  {t.id === 'documents' && (
                    <span className="font-mono text-[10px] opacity-80">
                      ({selectedRoom.documents.length})
                    </span>
                  )}
                  {t.id === 'forensics' && openContradictionsCount > 0 && (
                    <span className="rounded-full bg-[#991B1B] text-white px-1.5 text-[9px] font-mono">
                      {openContradictionsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {statusBanner && (
        <div
          className={`rounded-xl border px-4 py-2.5 text-xs flex items-center justify-between gap-2 ${
            statusBanner.tone === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
              : statusBanner.tone === 'success'
                ? 'border-[#9CA8D2] bg-[#EBF7F5] text-[#0E7A55]'
                : 'border-[#D9DCE5] bg-[#FBFBFC] text-[#121A2E]'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="font-mono text-[10px] underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create Deal Room Collapsible Form */}
      {showCreateModal && (
        <form onSubmit={handleCreateRoom} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
              Provision New Tenant-Isolated Deal Room
            </span>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="text-[#5E6680] hover:text-[#121A2E]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs">
            <input
              type="text"
              required
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
              placeholder="Company Name *"
              className="lg:col-span-2 rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={newRoomSector}
              onChange={(e) => setNewRoomSector(e.target.value)}
              placeholder="Sector"
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={newRoomStage}
              onChange={(e) => setNewRoomStage(e.target.value)}
              placeholder="Stage"
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
            />
            <select
              value={newRoomCurrency}
              onChange={(e) => setNewRoomCurrency(e.target.value as 'INR' | 'USD')}
              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 font-mono"
            >
              <option value="INR">INR (₹ Cr)</option>
              <option value="USD">USD ($M)</option>
            </select>
            <input
              type="text"
              value={newRoomGeo}
              onChange={(e) => setNewRoomGeo(e.target.value)}
              placeholder="Geography"
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="url"
              value={newRoomUrl}
              onChange={(e) => setNewRoomUrl(e.target.value)}
              placeholder="Company Website URL (optional)"
              className="flex-1 min-w-[220px] rounded-lg border border-[#D9DCE5] bg-white px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={creatingRoom}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {creatingRoom && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Deal Room
            </button>
          </div>
        </form>
      )}

      {/* ThesisRadar Handoff Import Panel */}
      {showHandoffModal && (
        <form onSubmit={handleImportHandoff} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
              Import ThesisRadar Handoff Packet (POST /api/handoff/import)
            </span>
            <button
              type="button"
              onClick={() => setShowHandoffModal(false)}
              className="text-[#5E6680] hover:text-[#121A2E]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            rows={4}
            required
            value={handoffJson}
            onChange={(e) => setHandoffJson(e.target.value)}
            placeholder="Paste exported ThesisRadar ascension-handoff-1.0 JSON packet here…"
            className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 font-mono text-xs"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={importingHandoff}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {importingHandoff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Import &amp; Provision Deal Room
            </button>
          </div>
        </form>
      )}

      {/* Main Content + Contextual Deal-Grounded AI Assistant Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div
          className={
            assistantOpen ? 'lg:col-span-8 space-y-5 min-w-0' : 'lg:col-span-12 space-y-5 min-w-0'
          }
        >
          {!selectedRoom ? (
            <section className="dossier-sheet rounded-2xl p-10 text-center space-y-3">
              <FolderKanban className="w-8 h-8 text-[#1E3FBF] mx-auto" />
              <h2 className="font-serif text-xl font-semibold text-[#0E1A36]">
                Empty Deal Room Ledger (0 Active Deals)
              </h2>
              <p className="text-xs text-[#4D5670] max-w-lg mx-auto">
                MeridianVC starts genuinely empty with zero fictional companies. Create your first
                Deal Room or import a ThesisRadar handoff packet above to unlock the 10-tab
                institutional diligence workspace.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-4 py-2 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5 text-[#8EA2F7]" /> Create First Deal Room
                </button>
                <button
                  type="button"
                  onClick={() => setShowHandoffModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] text-[#121A2E] px-4 py-2 text-xs font-semibold"
                >
                  <Import className="w-3.5 h-3.5 text-[#1E3FBF]" /> Import from ThesisRadar
                </button>
              </div>
            </section>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                    <div className="dossier-sheet rounded-xl p-4">
                      <div className="text-[10px] uppercase text-[#5E6680]">Documents</div>
                      <div className="text-2xl font-bold text-[#0E1A36] mt-1 tabular-nums">
                        {selectedRoom.documents.length}
                      </div>
                      <div className="text-[10px] text-[#4D5670]">Versioned binary files</div>
                    </div>
                    <div className="dossier-sheet rounded-xl p-4">
                      <div className="text-[10px] uppercase text-[#5E6680]">Extracted Facts</div>
                      <div className="text-2xl font-bold text-[#0E7A55] mt-1 tabular-nums">
                        {selectedRoom.extractedFacts.length}
                      </div>
                      <div className="text-[10px] text-[#4D5670]">Page / slide / cell cited</div>
                    </div>
                    <div className="dossier-sheet rounded-xl p-4">
                      <div className="text-[10px] uppercase text-[#5E6680]">Open Contradictions</div>
                      <div className="text-2xl font-bold text-[#991B1B] mt-1 tabular-nums">
                        {openContradictionsCount}
                      </div>
                      <div className="text-[10px] text-[#4D5670]">
                        {selectedRoom.contradictions.length} total detected
                      </div>
                    </div>
                    <div className="dossier-sheet rounded-xl p-4">
                      <div className="text-[10px] uppercase text-[#5E6680]">IC Quorum Votes</div>
                      <div className="text-2xl font-bold text-[#1E3FBF] mt-1 tabular-nums">
                        {selectedRoom.icWorkflow.quorumStatus.votesCastCount}/
                        {selectedRoom.icWorkflow.quorumStatus.quorumRequiredCount}
                      </div>
                      <div className="text-[10px] text-[#4D5670]">
                        Stage: {selectedRoom.icWorkflow.stage.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>

                  {/* Single-Snapshot Binary Exports */}
                  <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                          Single-Snapshot Institutional Exports (Identical Figures Across All 4 Formats)
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                          Download IC Deliverables for {selectedRoom.companyName}
                        </h3>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(['docx', 'pptx', 'pdf', 'xlsx'] as const).map((fmt) => (
                          <a
                            key={fmt}
                            href={`/api/deals/${encodeURIComponent(selectedRoom.id)}/export?format=${fmt}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-3 py-1.5 text-xs font-mono uppercase font-semibold"
                          >
                            <Download className="w-3.5 h-3.5 text-[#8EA2F7]" />.{fmt}
                          </a>
                        ))}
                      </div>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                      <h3 className="font-serif text-base font-semibold text-[#0E1A36] flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#4A67E8]" />
                        Active Diligence Gaps ({selectedRoom.diligenceGaps.length})
                      </h3>
                      {selectedRoom.diligenceGaps.length === 0 ? (
                        <div className="text-xs text-[#0E7A55] flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" /> Core primary deck and financial
                          schedules uploaded.
                        </div>
                      ) : (
                        <ul className="space-y-1.5 text-xs text-[#343A4E]">
                          {selectedRoom.diligenceGaps.map((g, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="font-mono text-[#1E3FBF]">•</span>
                              <span>{g}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                      <h3 className="font-serif text-base font-semibold text-[#0E1A36]">
                        Orchestration Shortcuts
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab('documents')}
                          className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white px-3 py-2 text-xs font-semibold text-[#0E1A36]"
                        >
                          Upload Deal Documents
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('diligence');
                            void handleRunDiligencePlan('plan_and_run');
                          }}
                          className="rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3 py-2 text-xs font-semibold"
                        >
                          Run 17-Capability Diligence
                        </button>
                        {onOpenFounderPortal && (
                          <button
                            type="button"
                            onClick={onOpenFounderPortal}
                            className="rounded-lg border border-[#4A67E8] bg-[#FBFBFC] px-3 py-2 text-xs font-semibold text-[#1E3FBF]"
                          >
                            Open Founder Data Portal
                          </button>
                        )}
                      </div>
                    </section>
                  </div>
                </div>
              )}

              {/* TAB 2: DOCUMENTS (9-Tier Epistemic + Extraction vs Verification + FX Policy) */}
              {activeTab === 'documents' && (
                <div className="space-y-5">
                  <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                          Native Multi-Format Binary Ingestion · PDF / XLSX / PPTX / DOCX / CSV / TXT
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                          Upload Deal Room Documents
                        </h3>
                        <p className="text-xs text-[#4D5670]">
                          Separates versioned raw files from extracted facts, preserves native
                          currency &amp; exact page/slide/cell citations, and strictly separates{' '}
                          <strong>extraction accuracy</strong> from{' '}
                          <strong>independent verification</strong>.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                          value={uploadCategory}
                          onChange={(e) => setUploadCategory(e.target.value)}
                          className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 text-xs"
                        >
                          <option value="pitch_deck">Pitch Deck</option>
                          <option value="management_accounts">Management Accounts / P&amp;L</option>
                          <option value="financial_model">Financial Model (XLSX)</option>
                          <option value="cap_table">Cap Table / SAFE Schedule</option>
                          <option value="founder_update">Founder Update</option>
                          <option value="reference_note">Customer / Reference Note</option>
                          <option value="diligence_report">Diligence Report</option>
                        </select>
                        <select
                          value={uploadCurrencyHint}
                          onChange={(e) =>
                            setUploadCurrencyHint(e.target.value as '' | 'INR' | 'USD')
                          }
                          className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 font-mono text-xs"
                        >
                          <option value="">Auto-detect currency</option>
                          <option value="INR">Hint: INR</option>
                          <option value="USD">Hint: USD</option>
                        </select>
                        <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-3.5 py-2 text-xs font-semibold cursor-pointer">
                          {uploadingDocs ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8EA2F7]" />
                          ) : (
                            <Upload className="w-3.5 h-3.5 text-[#8EA2F7]" />
                          )}
                          <span>{uploadingDocs ? 'Ingesting…' : 'Upload File(s)'}</span>
                          <input
                            type="file"
                            multiple
                            accept=".pdf,.xlsx,.xls,.pptx,.docx,.csv,.txt"
                            onChange={(e) => void handleUploadFiles(e)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    {selectedRoom.documents.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[#D5CEBE] bg-[#FBFBFC] p-6 text-center text-xs text-[#4D5670]">
                        No documents uploaded yet. Upload a real `.pdf`, `.xlsx`, `.pptx`, `.docx`,
                        or `.csv` schedule to extract cited metrics and detect cross-document
                        contradictions automatically.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#EEF0F5] font-mono text-[10px] uppercase text-[#5E6680]">
                              <th className="py-2 pr-3">File / Version</th>
                              <th className="py-2 pr-3">Category / Origin</th>
                              <th className="py-2 pr-3">Extraction Status</th>
                              <th className="py-2 pr-3">Currency / FX Policy</th>
                              <th className="py-2">SHA-256</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF0F5]">
                            {selectedRoom.documents.map((doc) => (
                              <tr key={doc.id} className="align-top">
                                <td className="py-2.5 pr-3">
                                  <div className="font-semibold text-[#0E1A36]">
                                    {doc.fileName}{' '}
                                    <span className="font-mono text-[10px] text-[#1E3FBF]">
                                      v{doc.version}
                                    </span>
                                  </div>
                                  <div className="font-mono text-[10px] text-[#5E6680]">
                                    {doc.pageOrSlideCount} page/slide(s) ·{' '}
                                    {(doc.byteSize / 1024).toFixed(1)} KB
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-[10px] text-[#4D5670]">
                                  <div>{doc.docCategory}</div>
                                  <div className="text-[#1E3FBF]">
                                    {doc.documentOrigin || 'management_accounts_pnl'}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span
                                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                      doc.extractionStatus === 'extracted'
                                        ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                                        : 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]'
                                    }`}
                                  >
                                    {doc.extractionStatus}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-[10px]">
                                  <div>
                                    Native: <strong>{doc.detectedCurrency}</strong> ({doc.detectedPeriod})
                                  </div>
                                  <div className="text-[#5E6680]">
                                    FX:{' '}
                                    {doc.fxInrPerUsd
                                      ? `Explicit ${doc.fxInrPerUsd}`
                                      : 'None (native preserved)'}
                                  </div>
                                </td>
                                <td className="py-2.5 font-mono text-[10px] text-[#5E6680]">
                                  {doc.sha256.slice(0, 14)}…
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                        Extracted Facts &amp; 9-Tier Epistemic Provenance (
                        {selectedRoom.extractedFacts.length})
                      </h3>
                      <p className="text-xs text-[#4D5670]">
                        Management accounts and founder spreadsheets remain{' '}
                        <code className="font-mono">company_reported_information</code> /{' '}
                        <code className="font-mono">self_reported_unverified</code> regardless of
                        high extraction accuracy.
                      </p>
                    </div>

                    {selectedRoom.extractedFacts.length === 0 ? (
                      <p className="text-xs text-[#5E6680] py-4 text-center">
                        No extracted financial facts yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#EEF0F5] font-mono text-[10px] uppercase text-[#5E6680]">
                              <th className="py-2 pr-3">Metric &amp; Native Value</th>
                              <th className="py-2 pr-3">Exact Location / Period</th>
                              <th className="py-2 pr-3">9-Tier Epistemic Class</th>
                              <th className="py-2 pr-3">Extraction Accuracy</th>
                              <th className="py-2">Verification Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF0F5]">
                            {selectedRoom.extractedFacts.slice(0, 60).map((f) => (
                              <tr key={f.id} className="align-top">
                                <td className="py-2.5 pr-3">
                                  <div className="font-semibold text-[#0E1A36]">{f.metricLabel}</div>
                                  <div className="font-mono text-[11px] text-[#343A4E]">
                                    {f.nativeAmount?.formattedNative || f.rawQuote}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-[10px] text-[#4D5670]">
                                  <div>{f.sourceLocation}</div>
                                  <div>
                                    {f.period} · {f.accountingBasis}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span className="rounded bg-[#FBFBFC] border border-[#D9DCE5] px-2 py-0.5 font-mono text-[10px] text-[#0E1A36]">
                                    {(f.epistemicClass || 'company_reported_information').replace(
                                      /_/g,
                                      ' '
                                    )}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-[10px] text-[#0E7A55]">
                                  {f.extractionAccuracy || 'high'} ({Math.round(f.confidence * 100)}%)
                                </td>
                                <td className="py-2.5">
                                  <span
                                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                      f.verificationStatus === 'independently_verified'
                                        ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                                        : 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]'
                                    }`}
                                  >
                                    {(f.verificationStatus || 'self_reported_unverified').replace(
                                      /_/g,
                                      ' '
                                    )}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 3: FINANCIALS (Business Model Lab + Cap Table) */}
              {activeTab === 'financials' && (
                <div className="space-y-5">
                  <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF0F5] pb-3">
                      <div>
                        <div className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                          Deterministic Business-Model Financial Studio
                        </div>
                        <h3 className="font-serif text-xl font-semibold text-[#0E1A36]">
                          {selectedRoom.companyName} · P&amp;L, Runway &amp; Return Projections
                        </h3>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={modelTemplate}
                          onChange={(e) => {
                            const next = e.target.value as BusinessModelTemplateId;
                            setModelTemplate(next);
                            setModelInput(
                              buildDefaultFinancialInputs(
                                next,
                                modelInput.currency,
                                selectedRoom.companyName
                              )
                            );
                          }}
                          className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs"
                        >
                          <option value="consumer_d2c">Consumer / D2C Omnichannel</option>
                          <option value="b2b_saas">B2B SaaS / AI</option>
                          <option value="marketplace_fintech">Marketplace / FinTech</option>
                        </select>
                        <button
                          type="button"
                          disabled={savingModel}
                          onClick={() => void handleSaveModelToRoom()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          {savingModel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Save Model to Deal Room
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                      {[
                        { k: 'annualRevenueM' as const, label: `Annual Rev (${modelInput.currency})` },
                        { k: 'annualCogsM' as const, label: 'Annual COGS' },
                        { k: 'marketingSpendM' as const, label: 'Marketing Spend' },
                        { k: 'fixedOpexM' as const, label: 'Fixed OpEx' },
                        { k: 'cashOnHandM' as const, label: 'Cash on Hand' },
                        { k: 'monthlyNetBurnM' as const, label: 'Monthly Burn' },
                      ].map((f) => (
                        <div key={f.k}>
                          <label className="block font-mono text-[10px] uppercase text-[#5E6680] mb-1">
                            {f.label}
                          </label>
                          <input
                            type="number"
                            step="any"
                            value={modelInput[f.k] ?? 0}
                            onChange={(e) =>
                              setModelInput((prev) => ({
                                ...prev,
                                [f.k]: Number(e.target.value),
                              }))
                            }
                            className="w-full rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5 font-mono"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                      <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3">
                        <div className="text-[10px] uppercase text-[#5E6680]">Runway (Y1)</div>
                        <div className="text-lg font-bold text-[#0E1A36]">
                          {modelResult.metrics.runwayMonths?.formatted ?? 'Self-Sustaining'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3">
                        <div className="text-[10px] uppercase text-[#5E6680]">Gross Margin</div>
                        <div className="text-lg font-bold text-[#0E7A55]">
                          {modelResult.metrics.grossMarginPct?.formatted ?? 'n/a'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3">
                        <div className="text-[10px] uppercase text-[#5E6680]">Contribution Margin</div>
                        <div className="text-lg font-bold text-[#1E3FBF]">
                          {modelResult.metrics.contributionMarginPct?.formatted ?? 'n/a'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3">
                        <div className="text-[10px] uppercase text-[#5E6680]">Exit MOIC / IRR</div>
                        <div className="text-lg font-bold text-[#0E1A36]">
                          {modelResult.exitSummary.moic ?? 'n/a'}x ·{' '}
                          {modelResult.exitSummary.irrPct ?? 'n/a'}%
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-[#E3E6EE] rounded-xl">
                      <table className="w-full text-left text-xs font-mono tabular-nums">
                        <thead className="bg-[#FBFBFC] border-b border-[#E3E6EE] text-[10px] uppercase text-[#5E6680]">
                          <tr>
                            <th className="px-3 py-2">Year</th>
                            <th className="px-3 py-2">Revenue</th>
                            <th className="px-3 py-2">Gross Profit (GM%)</th>
                            <th className="px-3 py-2">Contribution (CM%)</th>
                            <th className="px-3 py-2">EBITDA</th>
                            <th className="px-3 py-2">Ending Cash</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF0F5]">
                          {modelResult.projections.map((yr) => (
                            <tr key={yr.year} className="bg-white">
                              <td className="px-3 py-2 font-bold">{yr.year}</td>
                              <td className="px-3 py-2">{yr.revenueM}</td>
                              <td className="px-3 py-2">
                                {yr.grossProfitM} ({yr.grossMarginPct}%)
                              </td>
                              <td className="px-3 py-2">
                                {yr.contributionProfitM} ({yr.contributionMarginPct}%)
                              </td>
                              <td className="px-3 py-2">
                                {yr.ebitdaM} ({yr.ebitdaMarginPct}%)
                              </td>
                              <td className="px-3 py-2">{yr.endingCashM}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                        Cap-Table Intelligence &amp; 100% Ownership Reconciliation
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold border ${
                          capResult.ownershipSumsTo100
                            ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                            : 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]'
                        }`}
                      >
                        Ownership Sum: {capResult.postRoundOwnershipSumPct}% (
                        {capResult.ownershipSumsTo100 ? 'Reconciled 100% ✓' : 'Check Variance'})
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-[#5E6680] mb-1">
                          Pre-Money
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capPreMoney}
                          onChange={(e) => setCapPreMoney(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-[#5E6680] mb-1">
                          New Raise
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capNewRaise}
                          onChange={(e) => setCapNewRaise(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-[#5E6680] mb-1">
                          Post ESOP %
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capEsopPct}
                          onChange={(e) => setCapEsopPct(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-[#5E6680] mb-1">
                          SAFE Principal
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capSafePrincipal}
                          onChange={(e) => setCapSafePrincipal(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block font-mono text-[10px] uppercase text-[#5E6680] mb-1">
                          SAFE Val Cap
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capSafeCap}
                          onChange={(e) => setCapSafeCap(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-[#EEF0F5] text-[10px] uppercase text-[#5E6680]">
                            <th className="py-2 pr-3 font-sans">Stakeholder</th>
                            <th className="py-2 pr-3 font-sans">Class</th>
                            <th className="py-2 pr-3 text-right">Pre-Round %</th>
                            <th className="py-2 pr-3 text-right">Post-Round %</th>
                            <th className="py-2 text-right">Liq Pref</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF0F5]">
                          {capResult.stakeholders.map((s) => (
                            <tr key={`${s.stakeholderName}-${s.shareClassName}`}>
                              <td className="py-2 pr-3 font-sans font-medium text-[#121A2E]">
                                {s.stakeholderName}
                              </td>
                              <td className="py-2 pr-3 font-sans text-[#4D5670]">
                                {s.shareClassName}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {s.preRoundOwnershipPct.toFixed(2)}%
                              </td>
                              <td className="py-2 pr-3 text-right font-bold text-[#0E1A36]">
                                {s.postRoundOwnershipPct.toFixed(2)}%
                              </td>
                              <td className="py-2 text-right">{s.liquidationPrefAmountM}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-[11px] text-[#5E6680]">{capResult.legalDisclaimer}</p>
                  </section>
                </div>
              )}

              {/* TAB 4: CONTRADICTIONS & 20-CHECK FINANCIAL FORENSICS */}
              {activeTab === 'forensics' && (
                <div className="space-y-6">
                  <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                    <div className="border-b border-[#EEF0F5] pb-3">
                      <h3 className="font-serif text-xl font-semibold text-[#0E1A36]">
                        Cross-Document Deck-vs-P&amp;L Contradictions (
                        {selectedRoom.contradictions.length})
                      </h3>
                      <p className="text-xs text-[#4D5670]">
                        Reconciles units, currencies, periods, and accounting definitions before
                        raising materiality flags.
                      </p>
                    </div>

                    {selectedRoom.contradictions.length === 0 ? (
                      <p className="text-xs text-[#4D5670] py-3">
                        No cross-document contradictions detected across current uploads.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {selectedRoom.contradictions.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-4 space-y-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-[#991B1B] text-white px-2 py-0.5 font-mono text-[10px] uppercase">
                                  {c.materiality}
                                </span>
                                <strong className="text-sm text-[#0E1A36]">{c.metricLabel}</strong>
                                <span className="font-mono text-[11px] text-[#991B1B]">
                                  {c.quantitativeDelta.summary}
                                </span>
                              </div>
                              <span className="rounded-full bg-white border border-[#D9DCE5] px-2.5 py-0.5 font-mono text-[10px] text-[#4D5670]">
                                {c.resolution.status.replace(/_/g, ' ')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="rounded-lg bg-white border border-[#EEF0F5] p-3">
                                <div className="font-mono text-[10px] uppercase text-[#1E3FBF]">
                                  Claim A · {c.claimA.sourceLocation}
                                </div>
                                <div className="font-mono font-bold text-[#0E1A36] mt-0.5">
                                  {c.claimA.rawValueFormatted} ({c.claimA.period})
                                </div>
                              </div>
                              <div className="rounded-lg bg-white border border-[#EEF0F5] p-3">
                                <div className="font-mono text-[10px] uppercase text-[#0E7A55]">
                                  Claim B · {c.claimB.sourceLocation}
                                </div>
                                <div className="font-mono font-bold text-[#0E1A36] mt-0.5">
                                  {c.claimB.rawValueFormatted} ({c.claimB.period})
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                value={resolutionNotes[c.id] ?? ''}
                                onChange={(e) =>
                                  setResolutionNotes((prev) => ({
                                    ...prev,
                                    [c.id]: e.target.value,
                                  }))
                                }
                                placeholder="Resolution note / accounting basis reconciliation…"
                                className="flex-1 min-w-[200px] rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void handleResolveContradiction(c.id, 'resolved_benign', 'claim_b')
                                }
                                className="rounded-lg bg-[#0E7A55] text-white px-3 py-1.5 text-[11px] font-semibold"
                              >
                                Resolve Benign
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleResolveContradiction(c.id, 'founder_queried')
                                }
                                className="rounded-lg bg-[#4A67E8] text-white px-3 py-1.5 text-[11px] font-bold"
                              >
                                Query Founder
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleResolveContradiction(
                                    c.id,
                                    'confirmed_misstatement',
                                    'claim_b'
                                  )
                                }
                                className="rounded-lg bg-[#991B1B] text-white px-3 py-1.5 text-[11px] font-semibold"
                              >
                                Confirm Misstatement
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <FinancialForensicsV4View
                    dealRoomId={selectedRoom.id}
                    companyName={selectedRoom.companyName}
                    defaultCurrency={selectedRoom.currency}
                    onNotify={onNotify}
                  />
                </div>
              )}

              {/* TAB 5: DILIGENCE (17-Capability Dynamic Pause/Resume Plan) */}
              {activeTab === 'diligence' && (
                <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF0F5] pb-3">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                        Ascension V4 · 17-Capability Autonomous Diligence Plan (/api/diligence/plan)
                      </div>
                      <h3 className="font-serif text-xl font-semibold text-[#0E1A36]">
                        Dynamic Diligence Orchestration &amp; Incremental Pause/Resume
                      </h3>
                      <p className="text-xs text-[#4D5670]">
                        Pauses cleanly on missing documents and resumes ONLY newly unblocked or
                        affected capabilities without re-running completed investigations.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={diligenceBusy}
                        onClick={() => void handleRunDiligencePlan('plan_and_run')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        {diligenceBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#8EA2F7]" />
                        ) : (
                          <Play className="w-3.5 h-3.5 text-[#8EA2F7]" />
                        )}
                        Plan &amp; Run 17 Capabilities
                      </button>
                      <button
                        type="button"
                        disabled={diligenceBusy}
                        onClick={() => void handleRunDiligencePlan('resume')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#2447E0] hover:bg-[#8EA2F7] text-white px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Incremental Resume
                      </button>
                      <button
                        type="button"
                        disabled={runningControlPlane}
                        onClick={() => void handleRunControlPlaneDiligence()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white px-3 py-2 text-xs font-semibold text-[#121A2E] disabled:opacity-50"
                      >
                        {runningControlPlane && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Control-Plane Run
                      </button>
                    </div>
                  </div>

                  {!diligencePlan ? (
                    <div className="rounded-xl border border-dashed border-[#D5CEBE] bg-[#FBFBFC] p-8 text-center text-xs text-[#4D5670]">
                      No 17-capability diligence plan generated for {selectedRoom.companyName} yet.
                      Click &ldquo;Plan &amp; Run 17 Capabilities&rdquo; to evaluate available
                      documents and pause cleanly where required schedules are missing.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                        <span className="rounded-full bg-[#0E1A36] text-[#B8C4F5] px-3 py-1">
                          Status: {diligencePlan.status.replace(/_/g, ' ')}
                        </span>
                        <span className="rounded-full bg-[#EBF7F5] border border-[#9CA8D2] text-[#0E7A55] px-3 py-1">
                          Completed: {diligencePlan.completedCount}/17
                        </span>
                        <span className="rounded-full bg-[#EEF1FD] border border-[#FDE68A] text-[#92400E] px-3 py-1">
                          Paused Awaiting Docs/Deps: {diligencePlan.pausedCount}/17
                        </span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {diligencePlan.capabilities.map((cap) => {
                          const isDone = cap.status === 'completed';
                          const isPaused =
                            cap.status === 'paused_missing_docs' ||
                            cap.status === 'paused_waiting_dependency';
                          return (
                            <div
                              key={cap.capabilityId}
                              className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3.5 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-semibold text-[#0E1A36]">{cap.name}</div>
                                  <div className="font-mono text-[10px] text-[#5E6680]">
                                    {cap.specialistRole}
                                  </div>
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase font-semibold shrink-0 ${
                                    isDone
                                      ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                                      : isPaused
                                        ? 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]'
                                        : 'bg-white text-[#4D5670] border-[#D9DCE5]'
                                  }`}
                                >
                                  {isDone ? (
                                    <CheckCircle2 className="w-3 h-3" />
                                  ) : isPaused ? (
                                    <PauseCircle className="w-3 h-3" />
                                  ) : null}
                                  {cap.status.replace(/_/g, ' ')}
                                </span>
                              </div>
                              <div className="font-mono text-[10px] text-[#1E3FBF]">
                                Executions: {cap.executionCount}
                                {cap.lastRunAt ? ` · Last: ${cap.lastRunAt.slice(11, 19)}` : ''}
                              </div>
                              {cap.missingDocuments.length > 0 && (
                                <div className="text-[11px] text-[#92400E]">
                                  Missing: {cap.missingDocuments.join(', ')}
                                </div>
                              )}
                              {cap.findings.length > 0 && (
                                <p className="text-[11px] text-[#343A4E] line-clamp-2">
                                  {cap.findings[0]}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {diligencePlan.recommendedFounderRequests.length > 0 && (
                        <div className="rounded-xl border border-[#D9DCE5] bg-white p-4 space-y-2.5">
                          <div className="font-mono text-[10px] uppercase text-[#1E3FBF] font-semibold">
                            Recommended Founder Requests to Unblock Paused Capabilities (
                            {diligencePlan.recommendedFounderRequests.length})
                          </div>
                          <div className="space-y-2">
                            {diligencePlan.recommendedFounderRequests.map((req) => (
                              <div
                                key={req.capabilityId}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#EEF0F5] bg-[#FBFBFC] px-3 py-2 text-xs"
                              >
                                <div>
                                  <strong className="text-[#0E1A36]">{req.title}</strong>
                                  <span className="text-[#4D5670] ml-2">
                                    ({req.missingDocuments.join(', ')})
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDispatchCapabilityRequest(req)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-2.5 py-1 text-[11px] font-semibold"
                                >
                                  <Send className="w-3 h-3 text-[#8EA2F7]" /> Create Portal Request
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </section>
              )}

              {/* TAB 6: HYPOTHESES & DECISION GRAPH */}
              {activeTab === 'decision-graph' && (
                <DecisionGraphV4View dealRoomId={selectedRoom.id} onNotify={onNotify} />
              )}

              {/* TAB 7: RISKS */}
              {activeTab === 'risks' && (
                <div className="space-y-5">
                  <form onSubmit={handleAddRisk} className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                      Log Structural Risk or Falsification Trigger into Decision Graph
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                      <input
                        type="text"
                        required
                        value={newRiskTitle}
                        onChange={(e) => setNewRiskTitle(e.target.value)}
                        placeholder="Risk Title (e.g., Marketplace ad-spend dependence)"
                        className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
                      />
                      <input
                        type="text"
                        required
                        value={newRiskDesc}
                        onChange={(e) => setNewRiskDesc(e.target.value)}
                        placeholder="Quantified downside & falsification threshold…"
                        className="md:col-span-2 rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={addingRisk}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                      >
                        {addingRisk && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Record Risk Node
                      </button>
                    </div>
                  </form>

                  <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                      Consolidated Risk &amp; Unanswered Question Register ({riskNodes.length})
                    </h3>
                    {riskNodes.length === 0 ? (
                      <p className="text-xs text-[#4D5670]">
                        No explicit risk or unanswered-question nodes logged yet. Add one above or
                        run Financial Forensics.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {riskNodes.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED]/70 p-3.5 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-[#991B1B]">{r.label}</strong>
                              <span className="font-mono text-[10px] uppercase text-[#C2410C]">
                                {r.decisionRole.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <p className="text-[#343A4E]">{r.content}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>
                </div>
              )}

              {/* TAB 8: MEMO */}
              {activeTab === 'memo' && (
                <div className="space-y-4">
                  <div className="dossier-sheet rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                        Editable Investment Memo Studio ({selectedRoom.icWorkflow.memoSections.length}{' '}
                        Sections)
                      </h3>
                      <p className="text-xs text-[#4D5670]">
                        All edits are versioned and automatically reflected in single-snapshot
                        binary exports.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['docx', 'pptx', 'pdf', 'xlsx'] as const).map((fmt) => (
                        <a
                          key={fmt}
                          href={`/api/deals/${encodeURIComponent(selectedRoom.id)}/export?format=${fmt}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-2.5 py-1.5 font-mono text-[11px] uppercase"
                        >
                          <Download className="w-3 h-3 text-[#8EA2F7]" />.{fmt}
                        </a>
                      ))}
                    </div>
                  </div>

                  {selectedRoom.icWorkflow.memoSections.map((sec) => {
                    const isEditing = editingSectionId === sec.id;
                    return (
                      <article key={sec.id} className="dossier-sheet rounded-2xl p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF0F5] pb-2">
                          <div>
                            <h4 className="font-serif text-base font-semibold text-[#0E1A36]">
                              {sec.title}
                            </h4>
                            <div className="font-mono text-[10px] text-[#5E6680]">
                              v{sec.version} · Last edited by {sec.lastEditedBy} ·{' '}
                              {sec.lastEditedAt.slice(0, 16).replace('T', ' ')}
                            </div>
                          </div>
                          {!isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSectionId(sec.id);
                                setEditingSectionDraft(sec.content);
                              }}
                              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white px-3 py-1 text-xs font-semibold text-[#0E1A36]"
                            >
                              Edit Section
                            </button>
                          )}
                        </div>
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              rows={6}
                              value={editingSectionDraft}
                              onChange={(e) => setEditingSectionDraft(e.target.value)}
                              className="w-full rounded-lg border border-[#0E1A36] bg-white p-3 text-xs font-sans"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingSectionId(null)}
                                className="rounded-lg border border-[#D9DCE5] px-3 py-1.5 text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveMemoSection(sec.id)}
                                className="rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3.5 py-1.5 text-xs font-semibold"
                              >
                                Save v{sec.version + 1}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-[#343A4E] whitespace-pre-wrap leading-relaxed">
                            {sec.content}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )}

              {/* TAB 9: IC GOVERNANCE */}
              {activeTab === 'ic' && (
                <div className="space-y-5">
                  <div className="rounded-xl border border-[#9CA8D2] bg-[#EBF7F5] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0E1A36]">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#0E7A55]" />
                      <span>
                        <strong>Human IC Governance Invariant:</strong>{' '}
                        <code className="font-mono">aiAutonomousApprovalPermitted: false</code>.
                        Only authorised, non-recused Human IC Roster partners may cast binding votes
                        and record investment decisions.
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[#0E7A55]">
                      Quorum: {selectedRoom.icWorkflow.quorumStatus.votesCastCount}/
                      {selectedRoom.icWorkflow.quorumStatus.quorumRequiredCount} (
                      {selectedRoom.icWorkflow.quorumStatus.quorumMet ? 'MET ✓' : 'PENDING'})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                          Binding Human Partner Voting
                        </h3>
                        <button
                          type="button"
                          disabled={icBusy}
                          onClick={() =>
                            void handleIcAction(
                              { action: 'submit_for_review', dealRoomId: selectedRoom.id },
                              'Submitted memo to Partner Review.'
                            )
                          }
                          className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1 text-[11px] font-semibold text-[#0E1A36]"
                        >
                          Submit for Review
                        </button>
                      </div>

                      <div className="space-y-2.5 text-xs">
                        <div className="grid grid-cols-2 gap-2">
                          <select
                            value={voteChoice}
                            onChange={(e) =>
                              setVoteChoice(
                                e.target.value as 'approve' | 'conditional' | 'reject' | 'abstain'
                              )
                            }
                            className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 font-semibold"
                          >
                            <option value="approve">APPROVE</option>
                            <option value="conditional">CONDITIONAL</option>
                            <option value="reject">REJECT</option>
                            <option value="abstain">ABSTAIN</option>
                          </select>
                          <button
                            type="button"
                            disabled={icBusy || !voteRationale.trim()}
                            onClick={() =>
                              void handleIcAction(
                                {
                                  action: 'cast_human_vote',
                                  dealRoomId: selectedRoom.id,
                                  vote: voteChoice,
                                  rationale: voteRationale.trim(),
                                },
                                `Recorded binding human vote (${voteChoice.toUpperCase()}).`
                              )
                            }
                            className="rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3 py-2 font-semibold disabled:opacity-50"
                          >
                            Cast Binding Vote (Partner+)
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={voteRationale}
                          onChange={(e) => setVoteRationale(e.target.value)}
                          placeholder="Partner vote rationale & closing conditions…"
                          className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
                        />

                        <div className="pt-2 border-t border-[#EEF0F5] space-y-2">
                          <div className="font-mono text-[10px] uppercase text-[#1E3FBF] font-semibold">
                            Record Final Quorum Decision
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={decisionChoice}
                              onChange={(e) =>
                                setDecisionChoice(
                                  e.target.value as 'APPROVE' | 'CONDITIONAL' | 'REJECT' | 'DEFER'
                                )
                              }
                              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 font-mono"
                            >
                              <option value="APPROVE">APPROVE</option>
                              <option value="CONDITIONAL">CONDITIONAL</option>
                              <option value="REJECT">REJECT</option>
                              <option value="DEFER">DEFER</option>
                            </select>
                            <input
                              type="text"
                              value={decisionRationale}
                              onChange={(e) => setDecisionRationale(e.target.value)}
                              placeholder="Final IC resolution rationale…"
                              className="flex-1 min-w-[140px] rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1.5"
                            />
                            <button
                              type="button"
                              disabled={icBusy || !decisionRationale.trim()}
                              onClick={() =>
                                void handleIcAction(
                                  {
                                    action: 'record_decision',
                                    dealRoomId: selectedRoom.id,
                                    decision: decisionChoice,
                                    rationale: decisionRationale.trim(),
                                  },
                                  `Recorded final binding IC decision: ${decisionChoice}.`
                                )
                              }
                              className="rounded-lg bg-[#2447E0] text-white px-3 py-1.5 font-bold disabled:opacity-50"
                            >
                              Commit Decision
                            </button>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#EEF0F5] grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={recusalReason}
                              onChange={(e) => setRecusalReason(e.target.value)}
                              placeholder="Conflict recusal reason…"
                              className="flex-1 min-w-0 rounded-lg border border-[#D9DCE5] bg-white px-2 py-1"
                            />
                            <button
                              type="button"
                              disabled={icBusy || !recusalReason.trim()}
                              onClick={() =>
                                void handleIcAction(
                                  {
                                    action: 'declare_recusal',
                                    dealRoomId: selectedRoom.id,
                                    reason: recusalReason.trim(),
                                  },
                                  'Declared conflict-of-interest recusal.'
                                )
                              }
                              className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] px-2.5 py-1 font-semibold disabled:opacity-50 shrink-0"
                            >
                              Recuse
                            </button>
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={commentText}
                              onChange={(e) => setCommentText(e.target.value)}
                              placeholder="Partner comment…"
                              className="flex-1 min-w-0 rounded-lg border border-[#D9DCE5] bg-white px-2 py-1"
                            />
                            <button
                              type="button"
                              disabled={icBusy || !commentText.trim()}
                              onClick={() =>
                                void handleIcAction(
                                  {
                                    action: 'partner_comment',
                                    dealRoomId: selectedRoom.id,
                                    comment: commentText.trim(),
                                  },
                                  'Posted partner IC comment.'
                                )
                              }
                              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1 font-semibold disabled:opacity-50 shrink-0"
                            >
                              Comment
                            </button>
                          </div>
                        </div>
                      </div>

                      {selectedRoom.icWorkflow.humanVotes.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[#EEF0F5]">
                          <div className="font-mono text-[10px] uppercase text-[#5E6680]">
                            Recorded Human Votes ({selectedRoom.icWorkflow.humanVotes.length})
                          </div>
                          {selectedRoom.icWorkflow.humanVotes.map((v) => (
                            <div
                              key={v.id}
                              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] p-2.5 text-xs"
                            >
                              <div className="flex justify-between font-semibold">
                                <span>{v.memberName}</span>
                                <span className="font-mono uppercase text-[#0E7A55]">{v.vote}</span>
                              </div>
                              <p className="text-[#4F5361] mt-0.5">{v.rationale}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {selectedRoom.icWorkflow.finalDecision && (
                        <div className="rounded-xl border-2 border-[#0E1A36] bg-[#0E1A36] text-[#FBFBFC] p-3.5 text-xs">
                          <div className="font-mono text-[10px] uppercase text-[#B8C4F5]">
                            Binding Final Human IC Decision
                          </div>
                          <div className="font-serif text-lg font-bold mt-0.5">
                            {selectedRoom.icWorkflow.finalDecision.decision}
                          </div>
                          <p className="text-[#D3D6DE] mt-0.5">
                            {selectedRoom.icWorkflow.finalDecision.rationale}
                          </p>
                        </div>
                      )}
                    </section>

                    <section className="dossier-sheet rounded-2xl p-5 space-y-4 border-l-4 border-l-[#4A67E8]">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="rounded bg-[#EEF1FD] border border-[#FDE68A] px-2 py-0.5 font-mono text-[10px] uppercase text-[#92400E] font-bold">
                            NON-BINDING · CANNOT VOTE OR APPROVE
                          </span>
                          <h3 className="font-serif text-lg font-semibold text-[#0E1A36] mt-1">
                            AI-Simulated IC Perspectives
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
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          {icBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-[#8EA2F7]" />
                          )}
                          Generate Perspectives
                        </button>
                      </div>

                      {selectedRoom.icWorkflow.aiSimulatedPerspectives.length === 0 ? (
                        <p className="text-xs text-[#4D5670]">
                          Generate multi-lens adversarial perspectives grounded in uploaded
                          documents. Strictly advisory and isolated from human quorum math.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {selectedRoom.icWorkflow.aiSimulatedPerspectives.map((p) => (
                            <div
                              key={p.id}
                              className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3.5 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <strong className="text-[#0E1A36]">{p.lensName}</strong>
                                <span className="font-mono text-[9px] uppercase text-[#92400E]">
                                  AI-Simulated · Non-Binding
                                </span>
                              </div>
                              <p className="text-[#343A4E]">{p.stanceSummary}</p>
                              {p.openQuestions.length > 0 && (
                                <div className="text-[11px] text-[#1E3FBF]">
                                  <strong>Key Question:</strong> {p.openQuestions[0]}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {icPolicy && (
                        <div className="pt-3 border-t border-[#EEF0F5] space-y-2 text-xs">
                          <div className="font-mono text-[10px] uppercase text-[#5E6680]">
                            IC Roster ({icPolicy.icRoster.length} Members · Quorum{' '}
                            {icPolicy.quorumRequiredCount})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {icPolicy.icRoster.map((m) => (
                              <span
                                key={m.email}
                                className="rounded-full bg-[#FBFBFC] border border-[#D9DCE5] px-2.5 py-0.5 font-mono text-[10px]"
                              >
                                {m.name} ({m.role})
                              </span>
                            ))}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <input
                              type="text"
                              value={newRosterName}
                              onChange={(e) => setNewRosterName(e.target.value)}
                              placeholder="Partner Name"
                              className="flex-1 min-w-[110px] rounded border border-[#D9DCE5] px-2 py-1"
                            />
                            <input
                              type="email"
                              value={newRosterEmail}
                              onChange={(e) => setNewRosterEmail(e.target.value)}
                              placeholder="partner@fund.com"
                              className="flex-1 min-w-[140px] rounded border border-[#D9DCE5] px-2 py-1"
                            />
                            <button
                              type="button"
                              disabled={icBusy || !newRosterEmail.trim() || !newRosterName.trim()}
                              onClick={() => {
                                const nextRoster = [
                                  ...icPolicy.icRoster,
                                  {
                                    id: `ic-${Date.now()}`,
                                    email: newRosterEmail.trim().toLowerCase(),
                                    name: newRosterName.trim(),
                                    role: 'Partner',
                                    votingWeight: 1,
                                    canVeto: false,
                                  },
                                ];
                                setNewRosterEmail('');
                                setNewRosterName('');
                                void handleIcAction(
                                  { action: 'update_policy', policy: { icRoster: nextRoster } },
                                  'Updated Fund IC Roster.'
                                );
                              }}
                              className="rounded bg-[#0E1A36] text-[#FBFBFC] px-2.5 py-1 font-semibold disabled:opacity-50"
                            >
                              + Roster
                            </button>
                          </div>
                        </div>
                      )}
                    </section>
                  </div>
                </div>
              )}

              {/* TAB 10: ACTIVITY */}
              {activeTab === 'activity' && (
                <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2 border-b border-[#EEF0F5] pb-3">
                    <h3 className="font-serif text-xl font-semibold text-[#0E1A36]">
                      Chronological Deal Room Activity &amp; Audit Ledger
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        void loadRooms();
                        void loadDealRoomExtras(selectedRoom.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1 text-xs font-mono"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${roomsLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {selectedRoom.documents.map((d) => (
                      <div
                        key={`doc-${d.id}`}
                        className="rounded-xl border border-[#EEF0F5] bg-[#FBFBFC] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono text-[10px] uppercase text-[#0E7A55] font-bold mr-2">
                            DOCUMENT
                          </span>
                          <strong>{d.fileName}</strong> (v{d.version}, {d.extractionStatus}) uploaded
                          by {d.uploadedBy}
                        </div>
                        <span className="font-mono text-[10px] text-[#5E6680]">
                          {d.uploadedAt.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                    {roomSubmissions.map((s) => (
                      <div
                        key={`sub-${s.id}`}
                        className="rounded-xl border border-[#9CA8D2] bg-[#EBF7F5]/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono text-[10px] uppercase text-[#1E3FBF] font-bold mr-2">
                            FOUNDER PORTAL
                          </span>
                          {s.submittedByEmail} submitted{' '}
                          <strong>{s.filename || 'written response'}</strong>
                        </div>
                        <span className="font-mono text-[10px] text-[#5E6680]">
                          {s.submittedAt.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                    {(selectedRoom.icWorkflow.auditLog ?? []).map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-[#EEF0F5] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono text-[10px] uppercase text-[#0E1A36] font-bold mr-2">
                            IC AUDIT
                          </span>
                          <strong>{a.actorName}</strong>: {a.action} — {a.details}
                        </div>
                        <span className="font-mono text-[10px] text-[#5E6680]">
                          {a.timestamp.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                    {selectedRoom.documents.length === 0 &&
                      roomSubmissions.length === 0 &&
                      (selectedRoom.icWorkflow.auditLog ?? []).length === 0 && (
                        <p className="text-center text-[#5E6680] py-4">
                          Deal Room provisioned on{' '}
                          {selectedRoom.createdAt.slice(0, 19).replace('T', ' ')} by{' '}
                          {selectedRoom.createdBy}. Upload documents or run diligence to populate
                          activity traces.
                        </p>
                      )}
                  </div>
                </section>
              )}
            </>
          )}
        </div>

        {/* Contextual Deal-Grounded AI Assistant Panel */}
        {assistantOpen && (
          <aside className="lg:col-span-4 dossier-sheet rounded-2xl p-4 space-y-3 sticky top-24">
            <div className="flex items-center justify-between border-b border-[#EEF0F5] pb-2.5">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#0E7A55]" />
                <div>
                  <div className="font-serif text-sm font-semibold text-[#0E1A36]">
                    Deal-Grounded AI Assistant
                  </div>
                  <div className="font-mono text-[10px] text-[#5E6680]">
                    Scoped to {selectedRoom?.companyName || 'Workspace'} · /api/assistant
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="p-1 text-[#5E6680] hover:text-[#121A2E]"
                aria-label="Close assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'Summarize open contradictions & verification gaps',
                'List highest-priority founder diligence questions',
                'What documents are needed to unblock IC voting?',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={assistantBusy}
                  onClick={(e) => void handleAskAssistant(e, prompt)}
                  className="rounded-full border border-[#D9DCE5] bg-[#FBFBFC] hover:bg-white px-2.5 py-1 text-[10px] text-[#343A4E] text-left"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
              {assistantTurns.length === 0 ? (
                <p className="text-xs text-[#5E6680] py-4 text-center">
                  Ask questions grounded strictly in uploaded Deal Room facts, contradictions, and
                  evidence citations.
                </p>
              ) : (
                assistantTurns.map((t) => (
                  <div
                    key={t.id}
                    className={`rounded-xl p-3 text-xs space-y-1.5 ${
                      t.role === 'user'
                        ? 'bg-[#0E1A36] text-[#FBFBFC] ml-6'
                        : 'bg-[#FBFBFC] border border-[#D9DCE5] text-[#121A2E] mr-4'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{t.text}</p>
                    {t.citations && t.citations.length > 0 && (
                      <div className="pt-1 border-t border-[#D9DCE5] font-mono text-[10px] text-[#1E3FBF] space-y-0.5">
                        {t.citations.slice(0, 4).map((c, idx) => (
                          <div key={idx} className="truncate">
                            • {c}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            <form onSubmit={(e) => void handleAskAssistant(e)} className="flex gap-1.5">
              <input
                type="text"
                value={assistantQuery}
                onChange={(e) => setAssistantQuery(e.target.value)}
                placeholder="Ask about this deal room…"
                className="flex-1 rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={assistantBusy || !assistantQuery.trim()}
                className="rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {assistantBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[#8EA2F7]" />
                )}
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
