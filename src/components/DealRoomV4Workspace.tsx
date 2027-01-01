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
  GitCompareArrows,
  KeyRound,
} from 'lucide-react';
import {
  computeCapTableIntelligence,
  runBusinessModelFinancials,
  type BusinessModelFinancialInputs,
  type BusinessModelTemplateId,
  type CapTableIntelligenceResult,
  type FinancialStudioModelResult,
} from '@/lib/vc/financialStudio';
import { FounderPortalManagerView } from './FounderPortalManagerView';
import { findChanges } from '@/lib/vc/changes';
import type { IncomingStartup } from '@/lib/vc/incoming';
import { plainGap, plainValue } from '@/lib/vc/plainValue';
import type { Figure } from '@/lib/vc/selfCheck';
import { FinancialForensicsV4View } from './FinancialForensicsV4View';

export type DealRoomTabId =
  | 'overview'
  | 'documents'
  | 'financials'
  | 'forensics'
  | 'diligence'
  | 'founder'
  | 'changes'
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

interface ExtractedFactView extends Figure {
  id: string;
  documentId: string;
  documentName: string;
  documentVersion: number;
  docCategory: string;
  documentOrigin?: string;
  metricLabel: string;
  sourceLocation: string;
  rawQuote: string;
  normalizedValue: number;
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
    inrCrores: number | null;
    period: string;
    accountingBasis: string;
  };
  claimB: {
    documentName: string;
    sourceLocation: string;
    rawValueFormatted: string;
    inrCrores: number | null;
    period: string;
    accountingBasis: string;
  };
  quantitativeDelta: { summary: string; absDelta: number; unit: string };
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
  { id: 'documents', label: 'Files', icon: FileText },
  { id: 'financials', label: 'Model', icon: Calculator },
  { id: 'forensics', label: 'Mismatches', icon: FileSearch },
  { id: 'changes', label: 'What changed', icon: GitCompareArrows },
  { id: 'diligence', label: 'Full review', icon: ClipboardList },
  { id: 'founder', label: 'Ask the founder', icon: KeyRound },
  { id: 'risks', label: 'Risks', icon: ShieldAlert },
  { id: 'memo', label: 'Memo', icon: FileSpreadsheet },
  { id: 'ic', label: 'Vote', icon: Gavel },
  { id: 'activity', label: 'History', icon: Activity },
];

export interface DealRoomV4WorkspaceProps {
  /** A startup sent here from ThesisRadar, waiting for a yes. */
  incoming?: IncomingStartup | null;
  onIncomingDone?: () => void;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

/** Start the model from the company's own accounts. Anything not in them is named as a placeholder. */
function modelInputFromFiles(room: {
  businessModel: BusinessModelTemplateId;
  currency: 'INR' | 'USD';
  companyName: string;
  extractedFacts: ExtractedFactView[];
}): { input: BusinessModelFinancialInputs; found: string[] } {
  const input = buildDefaultFinancialInputs(room.businessModel, room.currency, room.companyName);
  const found: string[] = [];
  // Facts are listed newest year first.
  const fact = (category: string) =>
    room.extractedFacts.find((f) => f.docCategory !== 'pitch_deck' && f.metricCategory === category && f.currency === room.currency);
  const revenue = fact('revenue');
  const margin = fact('gross_margin');
  const burn = fact('cash_burn');
  const runway = room.extractedFacts.find((f) => f.docCategory !== 'pitch_deck' && f.metricCategory === 'runway' && /month/i.test(f.metricLabel));
  const round = (n: number) => Math.round(n * 100) / 100;
  if (revenue) { input.annualRevenueM = round(revenue.normalizedValue); found.push('revenue'); }
  if (revenue && margin) { input.annualCogsM = round(revenue.normalizedValue * (1 - margin.normalizedValue / 100)); found.push('cost of goods'); }
  if (burn) { input.monthlyNetBurnM = round(burn.normalizedValue); found.push('monthly burn'); }
  if (burn && runway) { input.cashOnHandM = round(burn.normalizedValue * runway.normalizedValue); found.push('cash'); }
  return { input, found };
}

export function DealRoomV4Workspace({
  incoming,
  onIncomingDone,
  onNotify,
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
        setModelInput(modelInputFromFiles(selectedRoom).input);
      }
    }
  }, [selectedRoom?.id, selectedRoom?.extractedFacts.length, loadDealRoomExtras]); // eslint-disable-line react-hooks/exhaustive-deps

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
    try {
      await importStartup(JSON.parse(handoffJson));
    } catch {
      notify('That does not look like a ThesisRadar file.', 'error');
    }
  };

  const importStartup = async (parsed: unknown) => {
    setImportingHandoff(true);
    try {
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
        onIncomingDone?.();
        notify(
          data.deduplicated
            ? 'Already imported.'
            : 'Imported from ThesisRadar.',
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
        notify(data.error || 'The review could not start.', 'error');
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
          data.error || 'The review could not run. Please try again.',
          'error'
        );
      } else {
        setDiligencePlan(data.plan);
        const ranCount = (data.newlyExecuted ?? data.executedCapabilities ?? []).length;
        notify(
          `${action === 'resume' ? 'Continue' : 'Review plan'}: ${data.plan.completedCount}/17 completed, ${data.plan.pausedCount} paused awaiting docs (ran ${ranCount} capability step${ranCount === 1 ? '' : 's'}).`,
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
      notify(data.error || 'Could not save your answer.', 'error');
    } else {
      await loadRooms();
      notify('Saved.', 'success');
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
        notify(d.error || 'Could not save the model.', 'error');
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
        notify(data.error || 'That could not be saved.', 'error');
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

  const changes = selectedRoom ? findChanges(selectedRoom.documents, selectedRoom.extractedFacts) : [];
  const openContradictionsCount = selectedRoom
    ? selectedRoom.contradictions.filter((c) => c.resolution.status === 'open').length
    : 0;

  return (
    <div className="space-y-5">
      {/* Top Deal Room Command Header */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          {selectedRoom && (
            <div className="min-w-0">
              <h2 className="truncate font-serif text-[28px] text-[#111715]">{selectedRoom.companyName}</h2>
              <p className="text-xs text-[#4E5A54]">
                {selectedRoom.sector}, {selectedRoom.stage}, {selectedRoom.currency}. {selectedRoom.documents.length} files, {selectedRoom.extractedFacts.length} figures found, {openContradictionsCount} open mismatches.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {rooms.length > 0 && (
              <select
                aria-label="Switch Deal Room"
                value={selectedRoom?.id || ''}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="rounded-lg border border-[#CFD3C8] bg-white px-3 py-2 text-xs text-[#111715] max-w-[220px]"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-white px-3.5 py-2 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> New deal room
            </button>
            <button
              type="button"
              onClick={() => setShowHandoffModal((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white hover:border-[#0B3B2E] border border-[#CFD3C8] px-3 py-2 text-xs font-semibold text-[#111715]"
            >
              <Import className="w-3.5 h-3.5" /> Import from ThesisRadar
            </button>
            <button
              type="button"
              onClick={() => setAssistantOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                assistantOpen
                  ? 'bg-[#0B3B2E] text-[#F7F7F3] border-[#0B3B2E]'
                  : 'bg-white text-[#111715] border-[#CFD3C8] hover:border-[#0B3B2E]'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              Ask about this deal
            </button>
          </div>
        </div>

        {/* 10-Tab Unified Deal Room Ribbon */}
        {selectedRoom && (
          <div className="flex flex-wrap gap-1.5 pt-3 border-t border-[#E2E4DD]">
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
                      ? 'bg-[#0B3B2E] text-[#F7F7F3]'
                      : 'text-[#4E5A54] hover:bg-[#F0F1EC] hover:text-[#111715]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                  {t.id === 'documents' && (
                    <span className="font-mono text-xs opacity-80">
                      ({selectedRoom.documents.length})
                    </span>
                  )}
                  {t.id === 'changes' && changes.length > 0 && (
                    <span className="rounded-full bg-[#B91C1C] text-white px-1.5 text-xs font-mono">{changes.length}</span>
                  )}
                  {t.id === 'forensics' && openContradictionsCount > 0 && (
                    <span className="rounded-full bg-[#B91C1C] text-white px-1.5 text-xs font-mono">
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
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]'
              : statusBanner.tone === 'success'
                ? 'border-[#B9CFC6] bg-[#ECF3F0] text-[#15803D]'
                : 'border-[#E2E4DD] bg-[#F7F7F3] text-[#111715]'
          }`}
        >
          <span>{statusBanner.text}</span>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="font-mono text-xs underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Create Deal Room Collapsible Form */}
      {showCreateModal && (
        <form onSubmit={handleCreateRoom} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className=" text-xs text-[#0B3B2E] font-semibold">
              New deal room
            </span>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="text-[#5F6B65] hover:text-[#111715]"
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
              className="lg:col-span-2 rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={newRoomSector}
              onChange={(e) => setNewRoomSector(e.target.value)}
              placeholder="Sector"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={newRoomStage}
              onChange={(e) => setNewRoomStage(e.target.value)}
              placeholder="Stage"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
            />
            <select
              value={newRoomCurrency}
              onChange={(e) => setNewRoomCurrency(e.target.value as 'INR' | 'USD')}
              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 font-mono"
            >
              <option value="INR">INR (₹ Cr)</option>
              <option value="USD">USD ($M)</option>
            </select>
            <input
              type="text"
              value={newRoomGeo}
              onChange={(e) => setNewRoomGeo(e.target.value)}
              placeholder="Geography"
              className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              type="url"
              value={newRoomUrl}
              onChange={(e) => setNewRoomUrl(e.target.value)}
              placeholder="Company Website URL (optional)"
              className="flex-1 min-w-[220px] rounded-lg border border-[#E2E4DD] bg-white px-3 py-1.5 text-xs"
            />
            <button
              type="submit"
              disabled={creatingRoom}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {creatingRoom && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create Deal Room
            </button>
          </div>
        </form>
      )}

      {incoming ? (
        <section aria-labelledby="incoming-title" className="rounded-2xl border border-[#0B3B2E] bg-[#ECF3F0] px-5 py-6 sm:px-7">
          <h2 id="incoming-title" className="font-serif text-[24px] leading-tight text-[#111715]">Add {incoming.companyName} from ThesisRadar?</h2>
          <p className="mt-1.5 max-w-[70ch] text-[15px] leading-[1.6] text-[#111715]">
            {[incoming.sector, incoming.stage, incoming.geography].filter(Boolean).join(', ')}. {incoming.signals.length} {incoming.signals.length === 1 ? 'finding' : 'findings'} from your research will come with it.
          </p>
          {incoming.pitchSummary ? <p className="mt-2 line-clamp-3 max-w-[70ch] text-[15px] leading-[1.6] text-[#4E5A54]">{incoming.pitchSummary}</p> : null}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" disabled={importingHandoff} onClick={() => void importStartup(incoming)} className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-[#0B3B2E] px-5 text-[15px] font-medium text-[#F7F7F3] transition-colors hover:bg-[#082B21] disabled:opacity-60">
              {importingHandoff ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Create its deal room
            </button>
            <button type="button" onClick={onIncomingDone} className="inline-flex min-h-[44px] items-center rounded-lg border border-[#CFD3C8] bg-white px-5 text-[15px] font-medium text-[#111715] transition-colors hover:border-[#0B3B2E]">Not now</button>
          </div>
        </section>
      ) : null}

      {/* ThesisRadar Handoff Import Panel */}
      {showHandoffModal && (
        <form onSubmit={handleImportHandoff} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <span className=" text-xs text-[#0B3B2E] font-semibold">
              Bring in a startup from ThesisRadar
            </span>
            <button
              type="button"
              onClick={() => setShowHandoffModal(false)}
              className="text-[#5F6B65] hover:text-[#111715]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <textarea
            rows={4}
            required
            value={handoffJson}
            onChange={(e) => setHandoffJson(e.target.value)}
            placeholder="Paste the file you exported from ThesisRadar"
            className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 font-mono text-xs"
          />
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={importingHandoff}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {importingHandoff && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Create its deal room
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
              <FolderKanban className="w-8 h-8 text-[#0B3B2E] mx-auto" />
              <h2 className="font-serif text-xl font-semibold text-[#0B3B2E]">
                No deal rooms yet
              </h2>
              <p className="text-xs text-[#4E5A54] max-w-lg mx-auto">
                Create one for a startup you are serious about, then upload its deck and accounts.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-2 text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5 text-[#D6C39A]" /> Create a deal room
                </button>
                <button
                  type="button"
                  onClick={() => setShowHandoffModal(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] text-[#111715] px-4 py-2 text-xs font-semibold"
                >
                  <Import className="w-3.5 h-3.5 text-[#0B3B2E]" /> Import from ThesisRadar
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
                      <div className="text-xs text-[#5F6B65]">Documents</div>
                      <div className="text-2xl font-bold text-[#0B3B2E] mt-1 tabular-nums">
                        {selectedRoom.documents.length}
                      </div>
                      <div className="text-xs text-[#4E5A54]">Files uploaded</div>
                    </div>
                    <div className="dossier-sheet rounded-xl p-4">
                      <div className="text-xs text-[#5F6B65]">Figures found</div>
                      <div className="text-2xl font-bold text-[#15803D] mt-1 tabular-nums">
                        {selectedRoom.extractedFacts.length}
                      </div>
                      <div className="text-xs text-[#4E5A54]">Each with its page or cell</div>
                    </div>
                    <div className="dossier-sheet rounded-xl p-4">
                      <div className="text-xs text-[#5F6B65]">Open mismatches</div>
                      <div className="text-2xl font-bold text-[#B91C1C] mt-1 tabular-nums">
                        {openContradictionsCount}
                      </div>
                      <div className="text-xs text-[#4E5A54]">
                        {selectedRoom.contradictions.length} total detected
                      </div>
                    </div>
                    <div className="dossier-sheet rounded-xl p-4">
                      <div className="text-xs text-[#5F6B65]">Votes cast</div>
                      <div className="text-2xl font-bold text-[#0B3B2E] mt-1 tabular-nums">
                        {selectedRoom.icWorkflow.quorumStatus.votesCastCount}/
                        {selectedRoom.icWorkflow.quorumStatus.quorumRequiredCount}
                      </div>
                      <div className="text-xs text-[#4E5A54]">
                        Stage: {selectedRoom.icWorkflow.stage.replace(/_/g, ' ')}
                      </div>
                    </div>
                  </div>

                  {/* Single-Snapshot Binary Exports */}
                  <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className=" text-xs text-[#0B3B2E] font-semibold">
                          Download everything (the same figures in each format)
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
                          Download the memo and slides for {selectedRoom.companyName}
                        </h3>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(['docx', 'pptx', 'pdf', 'xlsx'] as const).map((fmt) => (
                          <a
                            key={fmt}
                            href={`/api/deals/${encodeURIComponent(selectedRoom.id)}/export?format=${fmt}`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3 py-1.5 text-xs font-semibold"
                          >
                            <Download className="w-3.5 h-3.5 text-[#D6C39A]" />.{fmt}
                          </a>
                        ))}
                      </div>
                    </div>
                  </section>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                      <h3 className="font-serif text-base font-semibold text-[#0B3B2E] flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-[#0B3B2E]" />
                        Still missing ({selectedRoom.diligenceGaps.length})
                      </h3>
                      {selectedRoom.diligenceGaps.length === 0 ? (
                        <div className="text-xs text-[#15803D] flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" /> Nothing. The deck and accounts are both here.
                        </div>
                      ) : (
                        <ul className="space-y-1.5 text-xs text-[#4E5A54]">
                          {selectedRoom.diligenceGaps.map((g, i) => (
                            <li key={i} className="flex items-start gap-2">
                              <span className="font-mono text-[#0B3B2E]">•</span>
                              <span>{g}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>

                    <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                      <h3 className="font-serif text-base font-semibold text-[#0B3B2E]">
                        What next?
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => setActiveTab('documents')}
                          className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white px-3 py-2 text-xs font-semibold text-[#0B3B2E]"
                        >
                          Upload files
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('diligence');
                            void handleRunDiligencePlan('plan_and_run');
                          }}
                          className="rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3 py-2 text-xs font-semibold"
                        >
                          Run the full review
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('founder')}
                          className="rounded-lg border border-[#0B3B2E] bg-[#F7F7F3] px-3 py-2 text-xs font-semibold text-[#0B3B2E]"
                        >
                          Ask the founder
                        </button>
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
                        <div className=" text-xs text-[#0B3B2E] font-semibold">
                          Upload files: PDF, Excel, PowerPoint, Word, CSV or text
                        </div>
                        <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
                          Add files
                        </h3>
                        <p className="text-xs text-[#4E5A54]">
                          Each figure is listed with the page, slide or cell it came from. Figures from the founder are marked{' '}
                          <strong>extraction accuracy</strong> from{' '}
                          <strong>independent verification</strong>.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <select
                          value={uploadCategory}
                          onChange={(e) => setUploadCategory(e.target.value)}
                          className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 text-xs"
                        >
                          <option value="pitch_deck">Pitch Deck</option>
                          <option value="management_accounts">Management Accounts / P&amp;L</option>
                          <option value="financial_model">Financial Model (XLSX)</option>
                          <option value="cap_table">Share ownership table</option>
                          <option value="founder_update">Founder Update</option>
                          <option value="reference_note">Customer / Reference Note</option>
                          <option value="diligence_report">Review report</option>
                        </select>
                        <select
                          value={uploadCurrencyHint}
                          onChange={(e) =>
                            setUploadCurrencyHint(e.target.value as '' | 'INR' | 'USD')
                          }
                          className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 font-mono text-xs"
                        >
                          <option value="">Auto-detect currency</option>
                          <option value="INR">Hint: INR</option>
                          <option value="USD">Hint: USD</option>
                        </select>
                        <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3.5 py-2 text-xs font-semibold cursor-pointer">
                          {uploadingDocs ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D6C39A]" />
                          ) : (
                            <Upload className="w-3.5 h-3.5 text-[#D6C39A]" />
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
                      <div className="rounded-xl border border-dashed border-[#E2E4DD] bg-[#F7F7F3] p-6 text-center text-xs text-[#4E5A54]">
                        No files yet. Upload the pitch deck and the accounts, and any mismatches will be listed for you.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#F0F1EC] text-xs text-[#5F6B65]">
                              <th className="py-2 pr-3">File</th>
                              <th className="py-2 pr-3">Type</th>
                              <th className="py-2 pr-3">Read?</th>
                              <th className="py-2 pr-3">Currency</th>
                              <th className="py-2">File check</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0F1EC]">
                            {selectedRoom.documents.map((doc) => (
                              <tr key={doc.id} className="align-top">
                                <td className="py-2.5 pr-3">
                                  <div className="font-semibold text-[#0B3B2E]">
                                    {doc.fileName}{' '}
                                    <span className="font-mono text-xs text-[#0B3B2E]">
                                      v{doc.version}
                                    </span>
                                  </div>
                                  <div className="font-mono text-xs text-[#5F6B65]">
                                    {doc.pageOrSlideCount} page/slide(s) ·{' '}
                                    {(doc.byteSize / 1024).toFixed(1)} KB
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-xs text-[#4E5A54]">
                                  <div>{doc.docCategory}</div>
                                  <div className="text-[#0B3B2E]">
                                    {doc.documentOrigin || 'management_accounts_pnl'}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span
                                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                      doc.extractionStatus === 'extracted'
                                        ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
                                        : 'bg-[#ECF3F0] text-[#92400E] border-[#FDE68A]'
                                    }`}
                                  >
                                    {doc.extractionStatus}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-xs">
                                  <div>
                                    Native: <strong>{doc.detectedCurrency}</strong> ({doc.detectedPeriod})
                                  </div>
                                  <div className="text-[#5F6B65]">
                                    FX:{' '}
                                    {doc.fxInrPerUsd
                                      ? `Explicit ${doc.fxInrPerUsd}`
                                      : 'None'}
                                  </div>
                                </td>
                                <td className="py-2.5 font-mono text-xs text-[#5F6B65]">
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
                      <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
                        Figures found in the files (
                        {selectedRoom.extractedFacts.length})
                      </h3>
                      <p className="text-xs text-[#4E5A54]">
                        Management accounts and founder spreadsheets remain{' '}
                        <code className="font-mono">from the company</code> /{' '}
                        <code className="font-mono">and not checked</code> regardless of
                        high extraction accuracy.
                      </p>
                    </div>

                    {selectedRoom.extractedFacts.length === 0 ? (
                      <p className="text-xs text-[#5F6B65] py-4 text-center">
                        No extracted financial facts yet.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-[#F0F1EC] text-xs text-[#5F6B65]">
                              <th className="py-2 pr-3">Figure</th>
                              <th className="py-2 pr-3">Where and when</th>
                              <th className="py-2 pr-3">How sure we are</th>
                              <th className="py-2 pr-3">Read accuracy</th>
                              <th className="py-2">Verification Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#F0F1EC]">
                            {selectedRoom.extractedFacts.slice(0, 60).map((f) => (
                              <tr key={f.id} className="align-top">
                                <td className="py-2.5 pr-3">
                                  <div className="font-semibold text-[#0B3B2E]">{f.metricLabel}</div>
                                  <div className="font-mono text-xs text-[#4E5A54]">
                                    {f.nativeAmount?.formattedNative || f.rawQuote}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-xs text-[#4E5A54]">
                                  <div>{f.sourceLocation}</div>
                                  <div>
                                    {f.period} · {f.accountingBasis}
                                  </div>
                                </td>
                                <td className="py-2.5 pr-3">
                                  <span className="rounded bg-[#F7F7F3] border border-[#E2E4DD] px-2 py-0.5 font-mono text-xs text-[#0B3B2E]">
                                    {(f.epistemicClass || 'company_reported_information').replace(
                                      /_/g,
                                      ' '
                                    )}
                                  </span>
                                </td>
                                <td className="py-2.5 pr-3 font-mono text-xs text-[#15803D]">
                                  {f.extractionAccuracy || 'high'} ({Math.round(f.confidence)}%)
                                </td>
                                <td className="py-2.5">
                                  <span
                                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                                      f.verificationStatus === 'independently_verified'
                                        ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
                                        : 'bg-[#ECF3F0] text-[#92400E] border-[#FDE68A]'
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
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F1EC] pb-3">
                      <div>
                        <div className=" text-xs text-[#0B3B2E] font-semibold">
                          Financial model
                        </div>
                        <h3 className="font-serif text-xl font-semibold text-[#0B3B2E]">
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
                          className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-1.5 text-xs"
                        >
                          <option value="consumer_d2c">Consumer / D2C Omnichannel</option>
                          <option value="b2b_saas">B2B SaaS / AI</option>
                          <option value="marketplace_fintech">Marketplace / FinTech</option>
                        </select>
                        <button
                          type="button"
                          disabled={savingModel}
                          onClick={() => void handleSaveModelToRoom()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          {savingModel && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Save model
                        </button>
                      </div>
                    </div>

                    {!selectedRoom.financialInputs && (
                      <p className="rounded-lg bg-[#FFFBEB] px-4 py-3 text-xs text-[#92400E]">
                        {modelInputFromFiles(selectedRoom).found.length > 0
                          ? `Taken from the uploaded accounts: ${modelInputFromFiles(selectedRoom).found.join(', ')}. The rest are placeholders, so change them before you rely on the results.`
                          : 'These are placeholders. Upload the accounts or type real figures before you rely on the results.'}
                      </p>
                    )}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
                      {[
                        { k: 'annualRevenueM' as const, label: `Annual Rev (${modelInput.currency})` },
                        { k: 'annualCogsM' as const, label: 'Cost of goods' },
                        { k: 'marketingSpendM' as const, label: 'Marketing' },
                        { k: 'fixedOpexM' as const, label: 'Fixed costs' },
                        { k: 'cashOnHandM' as const, label: 'Cash in the bank' },
                        { k: 'monthlyNetBurnM' as const, label: 'Cash used a month' },
                      ].map((f) => (
                        <div key={f.k}>
                          <label className="block text-xs text-[#5F6B65] mb-1">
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
                            className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                          />
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono">
                      <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3">
                        <div className="text-xs text-[#5F6B65]">Months of cash</div>
                        <div className="text-lg font-bold text-[#0B3B2E]">
                          {modelResult.metrics.runwayMonths?.formatted ?? 'No limit'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3">
                        <div className="text-xs text-[#5F6B65]">Gross Margin</div>
                        <div className="text-lg font-bold text-[#15803D]">
                          {modelResult.metrics.grossMarginPct?.formatted ?? 'n/a'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3">
                        <div className="text-xs text-[#5F6B65]">Contribution Margin</div>
                        <div className="text-lg font-bold text-[#0B3B2E]">
                          {modelResult.metrics.contributionMarginPct?.formatted ?? 'n/a'}
                        </div>
                      </div>
                      <div className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3">
                        <div className="text-xs text-[#5F6B65]">Times money back / yearly return</div>
                        <div className="text-lg font-bold text-[#0B3B2E]">
                          {modelResult.exitSummary.moic ?? 'n/a'}x ·{' '}
                          {modelResult.exitSummary.irrPct ?? 'n/a'}%
                        </div>
                      </div>
                    </div>

                    <div className="overflow-x-auto border border-[#E2E4DD] rounded-xl">
                      <table className="w-full text-left text-xs font-mono tabular-nums">
                        <thead className="bg-[#F7F7F3] border-b border-[#E2E4DD] text-xs text-[#5F6B65]">
                          <tr>
                            <th className="px-3 py-2">Year</th>
                            <th className="px-3 py-2">Revenue</th>
                            <th className="px-3 py-2">Gross Profit (GM%)</th>
                            <th className="px-3 py-2">Contribution (CM%)</th>
                            <th className="px-3 py-2">EBITDA</th>
                            <th className="px-3 py-2">Ending Cash</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F1EC]">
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
                      <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
                        Who owns what
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-mono text-[10px] font-semibold border ${
                          capResult.ownershipSumsTo100
                            ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
                            : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
                        }`}
                      >
                        Ownership Sum: {capResult.postRoundOwnershipSumPct}% (
                        {capResult.ownershipSumsTo100 ? 'Adds up to 100% ✓' : 'Does not add up to 100%'})
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                      <div>
                        <label className="block text-xs text-[#5F6B65] mb-1">
                          Value before the round
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capPreMoney}
                          onChange={(e) => setCapPreMoney(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5F6B65] mb-1">
                          New money
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capNewRaise}
                          onChange={(e) => setCapNewRaise(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5F6B65] mb-1">
                          Staff shares %
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capEsopPct}
                          onChange={(e) => setCapEsopPct(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5F6B65] mb-1">
                          SAFE amount
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capSafePrincipal}
                          onChange={(e) => setCapSafePrincipal(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#5F6B65] mb-1">
                          SAFE valuation cap
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={capSafeCap}
                          onChange={(e) => setCapSafeCap(Number(e.target.value))}
                          className="w-full rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 font-mono"
                        />
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse font-mono tabular-nums">
                        <thead>
                          <tr className="border-b border-[#F0F1EC] text-xs text-[#5F6B65]">
                            <th className="py-2 pr-3 font-sans">Shareholder</th>
                            <th className="py-2 pr-3 font-sans">Class</th>
                            <th className="py-2 pr-3 text-right">Pre-Round %</th>
                            <th className="py-2 pr-3 text-right">Post-Round %</th>
                            <th className="py-2 text-right">Liq Pref</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F1EC]">
                          {capResult.stakeholders.map((s) => (
                            <tr key={`${s.stakeholderName}-${s.shareClassName}`}>
                              <td className="py-2 pr-3 font-sans font-medium text-[#111715]">
                                {s.stakeholderName}
                              </td>
                              <td className="py-2 pr-3 font-sans text-[#4E5A54]">
                                {s.shareClassName}
                              </td>
                              <td className="py-2 pr-3 text-right">
                                {s.preRoundOwnershipPct.toFixed(2)}%
                              </td>
                              <td className="py-2 pr-3 text-right font-bold text-[#0B3B2E]">
                                {s.postRoundOwnershipPct.toFixed(2)}%
                              </td>
                              <td className="py-2 text-right">{s.liquidationPrefAmountM}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <p className="text-xs text-[#5F6B65]">{capResult.legalDisclaimer}</p>
                  </section>
                </div>
              )}

              {/* TAB 4: CONTRADICTIONS & 20-CHECK FINANCIAL FORENSICS */}
              {activeTab === 'forensics' && (
                <div className="space-y-6">
                  <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                    <div className="border-b border-[#F0F1EC] pb-3">
                      <h3 className="font-serif text-xl font-semibold text-[#0B3B2E]">
                        Mismatches between files (
                        {selectedRoom.contradictions.length})
                      </h3>
                      <p className="text-xs text-[#4E5A54]">
                        Units, currencies and dates are matched up first.
                      </p>
                    </div>

                    {selectedRoom.contradictions.length === 0 ? (
                      <p className="text-xs text-[#4E5A54] py-3">
                        No mismatches found in these files.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {selectedRoom.contradictions.map((c) => (
                          <div
                            key={c.id}
                            className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-4 space-y-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-[#B91C1C] text-white px-2 py-0.5 text-xs ">
                                  {c.materiality === 'critical' ? 'Ask first' : c.materiality === 'high' ? 'Important' : 'Minor'}
                                </span>
                                <strong className="text-sm text-[#0B3B2E]">{c.metricLabel}</strong>
                                <span className="font-mono text-xs text-[#B91C1C]">
                                  {plainGap(c.quantitativeDelta)} apart
                                </span>
                              </div>
                              <span className="rounded-full bg-white border border-[#E2E4DD] px-2.5 py-0.5 font-mono text-xs text-[#4E5A54]">
                                {c.resolution.status.replace(/_/g, ' ')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div className="rounded-lg bg-white border border-[#F0F1EC] p-3">
                                <div className=" text-xs text-[#0B3B2E]">
                                  Deck or first file · {c.claimA.sourceLocation}
                                </div>
                                <div className="font-mono font-bold text-[#0B3B2E] mt-0.5">
                                  {plainValue(c.claimA)} ({c.claimA.period})
                                </div>
                              </div>
                              <div className="rounded-lg bg-white border border-[#F0F1EC] p-3">
                                <div className=" text-xs text-[#15803D]">
                                  Accounts or second file · {c.claimB.sourceLocation}
                                </div>
                                <div className="font-mono font-bold text-[#0B3B2E] mt-0.5">
                                  {plainValue(c.claimB)} ({c.claimB.period})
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
                                placeholder="What explains it?"
                                className="flex-1 min-w-[200px] rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() =>
                                  void handleResolveContradiction(c.id, 'resolved_benign', 'claim_b')
                                }
                                className="rounded-lg bg-[#15803D] text-white px-3 py-1.5 text-xs font-semibold"
                              >
                                It’s explained
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleResolveContradiction(c.id, 'founder_queried')
                                }
                                className="rounded-lg bg-[#0B3B2E] text-white px-3 py-1.5 text-xs font-bold"
                              >
                                Ask the founder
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
                                className="rounded-lg bg-[#B91C1C] text-white px-3 py-1.5 text-xs font-semibold"
                              >
                                The deck is wrong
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
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0F1EC] pb-3">
                    <div>
                      <div className=" text-xs text-[#0B3B2E] font-semibold">
                        Full review
                      </div>
                      <h3 className="font-serif text-xl font-semibold text-[#0B3B2E]">
                        Progress
                      </h3>
                      <p className="text-xs text-[#4E5A54]">
                        It stops where a document is missing and carries on from there once you upload it.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={diligenceBusy}
                        onClick={() => void handleRunDiligencePlan('plan_and_run')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-[#F7F7F3] px-3.5 py-2 text-xs font-semibold disabled:opacity-50"
                      >
                        {diligenceBusy ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D6C39A]" />
                        ) : (
                          <Play className="w-3.5 h-3.5 text-[#D6C39A]" />
                        )}
                        Run the full review
                      </button>
                      <button
                        type="button"
                        disabled={diligenceBusy}
                        onClick={() => void handleRunDiligencePlan('resume')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] hover:bg-[#082B21] text-white px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Continue
                      </button>
                      <button
                        type="button"
                        disabled={runningControlPlane}
                        onClick={() => void handleRunControlPlaneDiligence()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white px-3 py-2 text-xs font-semibold text-[#111715] disabled:opacity-50"
                      >
                        {runningControlPlane && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Run in the background
                      </button>
                    </div>
                  </div>

                  {!diligencePlan ? (
                    <div className="rounded-xl border border-dashed border-[#E2E4DD] bg-[#F7F7F3] p-8 text-center text-xs text-[#4E5A54]">
                      No review has been run for {selectedRoom.companyName} yet. Press &ldquo;Run the full review&rdquo; to start.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center gap-3 font-mono text-xs">
                        <span className="rounded-full bg-[#0B3B2E] text-[#D6C39A] px-3 py-1">
                          Status: {diligencePlan.status.replace(/_/g, ' ')}
                        </span>
                        <span className="rounded-full bg-[#ECF3F0] border border-[#B9CFC6] text-[#15803D] px-3 py-1">
                          Completed: {diligencePlan.completedCount}/17
                        </span>
                        <span className="rounded-full bg-[#ECF3F0] border border-[#FDE68A] text-[#92400E] px-3 py-1">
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
                              className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3.5 space-y-2 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="font-semibold text-[#0B3B2E]">{cap.name}</div>
                                  <div className="font-mono text-xs text-[#5F6B65]">
                                    {cap.specialistRole}
                                  </div>
                                </div>
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase font-semibold shrink-0 ${
                                    isDone
                                      ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
                                      : isPaused
                                        ? 'bg-[#ECF3F0] text-[#92400E] border-[#FDE68A]'
                                        : 'bg-white text-[#4E5A54] border-[#E2E4DD]'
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
                              <div className="font-mono text-xs text-[#0B3B2E]">
                                Executions: {cap.executionCount}
                                {cap.lastRunAt ? ` · Last: ${cap.lastRunAt.slice(11, 19)}` : ''}
                              </div>
                              {cap.missingDocuments.length > 0 && (
                                <div className="text-xs text-[#92400E]">
                                  Missing: {cap.missingDocuments.join(', ')}
                                </div>
                              )}
                              {cap.findings.length > 0 && (
                                <p className="text-xs text-[#4E5A54] line-clamp-2">
                                  {cap.findings[0]}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {diligencePlan.recommendedFounderRequests.length > 0 && (
                        <div className="rounded-xl border border-[#E2E4DD] bg-white p-4 space-y-2.5">
                          <div className=" text-xs text-[#0B3B2E] font-semibold">
                            Documents to ask the founder for (
                            {diligencePlan.recommendedFounderRequests.length})
                          </div>
                          <div className="space-y-2">
                            {diligencePlan.recommendedFounderRequests.map((req) => (
                              <div
                                key={req.capabilityId}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#F0F1EC] bg-[#F7F7F3] px-3 py-2 text-xs"
                              >
                                <div>
                                  <strong className="text-[#0B3B2E]">{req.title}</strong>
                                  <span className="text-[#4E5A54] ml-2">
                                    ({req.missingDocuments.join(', ')})
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => void handleDispatchCapabilityRequest(req)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-2.5 py-1 text-xs font-semibold"
                                >
                                  <Send className="w-3 h-3 text-[#D6C39A]" /> Create Portal Request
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

              {activeTab === 'changes' && (
                <section className="dossier-sheet rounded-2xl p-5 sm:p-6">
                  <h3 className="font-serif text-xl font-semibold text-[#0B3B2E]">What changed between files</h3>
                  <p className="mt-1 max-w-[70ch] text-[15px] leading-[1.6] text-[#4E5A54]">
                    Each new file is compared with the older ones of the same kind: a deck with the last deck, accounts with the last accounts.
                  </p>
                  {changes.length === 0 ? (
                    <p className="mt-5 text-[15px] text-[#111715]">
                      {selectedRoom.documents.length < 2 ? 'Nothing to compare yet. When the founder sends a newer deck or update, add it under Files.' : 'No figure has changed between the files here.'}
                    </p>
                  ) : (
                    <ul className="mt-5 divide-y divide-[#E2E4DD] border-y border-[#E2E4DD]">
                      {changes.map((c, i) => (
                        <li key={i} className="grid gap-x-10 gap-y-3 py-5 lg:grid-cols-2">
                          <div>
                            <div className="text-[15px] font-semibold text-[#111715]">{c.metric}{c.period && !/unspecified/i.test(c.period) ? `, ${c.period}` : ''}</div>
                            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 font-serif text-[24px] tabular-nums">
                              <span className="text-[#4E5A54]">{c.before.value}</span>
                              <span aria-hidden className="text-[#4E5A54]">→</span>
                              <span className={c.after ? 'text-[#0B3B2E]' : 'text-[#B91C1C]'}>{c.after ? c.after.value : 'left out'}</span>
                            </div>
                            <div className="mt-1 text-sm text-[#4E5A54]">{c.before.file}, {c.before.where}{c.after ? ` → ${c.after.file}, ${c.after.where}` : ''}</div>
                          </div>
                          <div>
                            <div className="text-sm text-[#4E5A54]">{c.kind === 'restated' ? 'A past figure was changed. Ask the founder' : 'Ask the founder'}</div>
                            <p className="mt-0.5 max-w-[60ch] text-[15px] leading-[1.6] text-[#111715]">{c.question}</p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {activeTab === 'founder' && (
                <FounderPortalManagerView key={selectedRoom.id} dealRoomId={selectedRoom.id} onNotify={onNotify} />
              )}

              {/* TAB 7: RISKS */}
              {activeTab === 'risks' && (
                <div className="space-y-5">
                  <form onSubmit={handleAddRisk} className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <div className=" text-xs text-[#0B3B2E] font-semibold">
                      Add a risk
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                      <input
                        type="text"
                        required
                        value={newRiskTitle}
                        onChange={(e) => setNewRiskTitle(e.target.value)}
                        placeholder="Risk Title (e.g., Marketplace ad-spend dependence)"
                        className="rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
                      />
                      <input
                        type="text"
                        required
                        value={newRiskDesc}
                        onChange={(e) => setNewRiskDesc(e.target.value)}
                        placeholder="Quantified downside & falsification threshold…"
                        className="md:col-span-2 rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={addingRisk}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-4 py-1.5 text-xs font-semibold disabled:opacity-50"
                      >
                        {addingRisk && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        Add risk
                      </button>
                    </div>
                  </form>

                  <section className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
                      Risks and open questions ({riskNodes.length})
                    </h3>
                    {riskNodes.length === 0 ? (
                      <p className="text-xs text-[#4E5A54]">
                        No risks noted yet. Add one above.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {riskNodes.map((r) => (
                          <div
                            key={r.id}
                            className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED]/70 p-3.5 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <strong className="text-[#B91C1C]">{r.label}</strong>
                              <span className=" text-xs text-[#C2410C]">
                                {r.decisionRole.replace(/_/g, ' ')}
                              </span>
                            </div>
                            <p className="text-[#4E5A54]">{r.content}</p>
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
                      <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
                        Investment memo ({selectedRoom.icWorkflow.memoSections.length}{' '}
                        Sections)
                      </h3>
                      <p className="text-xs text-[#4E5A54]">
                        Every edit is kept, and downloads use the latest version.
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(['docx', 'pptx', 'pdf', 'xlsx'] as const).map((fmt) => (
                        <a
                          key={fmt}
                          href={`/api/deals/${encodeURIComponent(selectedRoom.id)}/export?format=${fmt}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-2.5 py-1.5 text-xs "
                        >
                          <Download className="w-3 h-3 text-[#D6C39A]" />.{fmt}
                        </a>
                      ))}
                    </div>
                  </div>

                  {selectedRoom.icWorkflow.memoSections.map((sec) => {
                    const isEditing = editingSectionId === sec.id;
                    return (
                      <article key={sec.id} className="dossier-sheet rounded-2xl p-5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F0F1EC] pb-2">
                          <div>
                            <h4 className="font-serif text-base font-semibold text-[#0B3B2E]">
                              {sec.title}
                            </h4>
                            <div className="font-mono text-xs text-[#5F6B65]">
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
                              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white px-3 py-1 text-xs font-semibold text-[#0B3B2E]"
                            >
                              Edit
                            </button>
                          )}
                        </div>
                        {isEditing ? (
                          <div className="space-y-2">
                            <textarea
                              rows={6}
                              value={editingSectionDraft}
                              onChange={(e) => setEditingSectionDraft(e.target.value)}
                              className="w-full rounded-lg border border-[#0B3B2E] bg-white p-3 text-xs font-sans"
                            />
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingSectionId(null)}
                                className="rounded-lg border border-[#E2E4DD] px-3 py-1.5 text-xs"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleSaveMemoSection(sec.id)}
                                className="rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3.5 py-1.5 text-xs font-semibold"
                              >
                                Save v{sec.version + 1}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="text-xs text-[#4E5A54] whitespace-pre-wrap leading-relaxed">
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
                  <div className="rounded-xl border border-[#B9CFC6] bg-[#ECF3F0] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#0B3B2E]">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                      <span>
                        <strong>People decide:</strong>{' '}
                        AI never votes. Only partners on the voting list can vote.
                      </span>
                    </div>
                    <span className="font-mono text-xs text-[#15803D]">
                      Votes needed: {selectedRoom.icWorkflow.quorumStatus.votesCastCount}/
                      {selectedRoom.icWorkflow.quorumStatus.quorumRequiredCount} (
                      {selectedRoom.icWorkflow.quorumStatus.quorumMet ? 'MET ✓' : 'PENDING'})
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    <section className="dossier-sheet rounded-2xl p-5 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-serif text-lg font-semibold text-[#0B3B2E]">
                          Your vote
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
                          className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-1 text-xs font-semibold text-[#0B3B2E]"
                        >
                          Send to partners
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
                            className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-2 font-semibold"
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
                            className="rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3 py-2 font-semibold disabled:opacity-50"
                          >
                            Cast vote
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={voteRationale}
                          onChange={(e) => setVoteRationale(e.target.value)}
                          placeholder="Partner vote rationale & closing conditions…"
                          className="w-full rounded-lg border border-[#E2E4DD] bg-white px-3 py-2"
                        />

                        <div className="pt-2 border-t border-[#F0F1EC] space-y-2">
                          <div className=" text-xs text-[#0B3B2E] font-semibold">
                            Record the decision
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <select
                              value={decisionChoice}
                              onChange={(e) =>
                                setDecisionChoice(
                                  e.target.value as 'APPROVE' | 'CONDITIONAL' | 'REJECT' | 'DEFER'
                                )
                              }
                              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-1.5 font-mono"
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
                              placeholder="Why was this decided?"
                              className="flex-1 min-w-[140px] rounded-lg border border-[#E2E4DD] bg-white px-2.5 py-1.5"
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
                              className="rounded-lg bg-[#0B3B2E] text-white px-3 py-1.5 font-bold disabled:opacity-50"
                            >
                              Save decision
                            </button>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-[#F0F1EC] grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={recusalReason}
                              onChange={(e) => setRecusalReason(e.target.value)}
                              placeholder="Why are you stepping aside?"
                              className="flex-1 min-w-0 rounded-lg border border-[#E2E4DD] bg-white px-2 py-1"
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
                                  'You have stepped aside from this vote.'
                                )
                              }
                              className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C] px-2.5 py-1 font-semibold disabled:opacity-50 shrink-0"
                            >
                              Step aside
                            </button>
                          </div>
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={commentText}
                              onChange={(e) => setCommentText(e.target.value)}
                              placeholder="Partner comment…"
                              className="flex-1 min-w-0 rounded-lg border border-[#E2E4DD] bg-white px-2 py-1"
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
                                  'Comment added.'
                                )
                              }
                              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-1 font-semibold disabled:opacity-50 shrink-0"
                            >
                              Comment
                            </button>
                          </div>
                        </div>
                      </div>

                      {selectedRoom.icWorkflow.humanVotes.length > 0 && (
                        <div className="space-y-2 pt-2 border-t border-[#F0F1EC]">
                          <div className=" text-xs text-[#5F6B65]">
                            Recorded Human Votes ({selectedRoom.icWorkflow.humanVotes.length})
                          </div>
                          {selectedRoom.icWorkflow.humanVotes.map((v) => (
                            <div
                              key={v.id}
                              className="rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] p-2.5 text-xs"
                            >
                              <div className="flex justify-between font-semibold">
                                <span>{v.memberName}</span>
                                <span className=" text-[#15803D]">{v.vote}</span>
                              </div>
                              <p className="text-[#4E5A54] mt-0.5">{v.rationale}</p>
                            </div>
                          ))}
                        </div>
                      )}

                      {selectedRoom.icWorkflow.finalDecision && (
                        <div className="rounded-xl border-2 border-[#0B3B2E] bg-[#0B3B2E] text-[#F7F7F3] p-3.5 text-xs">
                          <div className=" text-xs text-[#D6C39A]">
                            Final decision
                          </div>
                          <div className="font-serif text-lg font-bold mt-0.5">
                            {selectedRoom.icWorkflow.finalDecision.decision}
                          </div>
                          <p className="text-[#DDE3DC] mt-0.5">
                            {selectedRoom.icWorkflow.finalDecision.rationale}
                          </p>
                        </div>
                      )}
                    </section>

                    <section className="dossier-sheet rounded-2xl p-5 space-y-4 ">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <span className="rounded bg-[#ECF3F0] border border-[#FDE68A] px-2 py-0.5 text-xs text-[#92400E] font-bold">
                            Does not count as a vote
                          </span>
                          <h3 className="font-serif text-lg font-semibold text-[#0B3B2E] mt-1">
                            AI arguments for and against
                          </h3>
                        </div>
                        <button
                          type="button"
                          disabled={icBusy}
                          onClick={() =>
                            void handleIcAction(
                              { action: 'generate_ai_perspectives', dealRoomId: selectedRoom.id },
                              'Arguments ready.'
                            )
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          {icBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-[#D6C39A]" />
                          )}
                          Get arguments
                        </button>
                      </div>

                      {selectedRoom.icWorkflow.aiSimulatedPerspectives.length === 0 ? (
                        <p className="text-xs text-[#4E5A54]">
                          Get arguments for and against, based on the uploaded files. They never count as votes.
                        </p>
                      ) : (
                        <div className="space-y-3">
                          {selectedRoom.icWorkflow.aiSimulatedPerspectives.map((p) => (
                            <div
                              key={p.id}
                              className="rounded-xl border border-[#E2E4DD] bg-[#F7F7F3] p-3.5 space-y-1.5 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <strong className="text-[#0B3B2E]">{p.lensName}</strong>
                                <span className=" text-xs text-[#92400E]">
                                  AI-Simulated · Non-Binding
                                </span>
                              </div>
                              <p className="text-[#4E5A54]">{p.stanceSummary}</p>
                              {p.openQuestions.length > 0 && (
                                <div className="text-xs text-[#0B3B2E]">
                                  <strong>Key Question:</strong> {p.openQuestions[0]}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {icPolicy && (
                        <div className="pt-3 border-t border-[#F0F1EC] space-y-2 text-xs">
                          <div className=" text-xs text-[#5F6B65]">
                            Voting partners ({icPolicy.icRoster.length} partners · votes needed{' '}
                            {icPolicy.quorumRequiredCount})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {icPolicy.icRoster.map((m) => (
                              <span
                                key={m.email}
                                className="rounded-full bg-[#F7F7F3] border border-[#E2E4DD] px-2.5 py-0.5 font-mono text-xs"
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
                              className="flex-1 min-w-[110px] rounded border border-[#E2E4DD] px-2 py-1"
                            />
                            <input
                              type="email"
                              value={newRosterEmail}
                              onChange={(e) => setNewRosterEmail(e.target.value)}
                              placeholder="partner@fund.com"
                              className="flex-1 min-w-[140px] rounded border border-[#E2E4DD] px-2 py-1"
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
                                  'Voting list updated.'
                                );
                              }}
                              className="rounded bg-[#0B3B2E] text-[#F7F7F3] px-2.5 py-1 font-semibold disabled:opacity-50"
                            >
                              Add partner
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
                  <div className="flex items-center justify-between gap-2 border-b border-[#F0F1EC] pb-3">
                    <h3 className="font-serif text-xl font-semibold text-[#0B3B2E]">
                      Everything that has happened in this room
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        void loadRooms();
                        void loadDealRoomExtras(selectedRoom.id);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#E2E4DD] bg-[#F7F7F3] px-2.5 py-1 text-xs font-mono"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${roomsLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {selectedRoom.documents.map((d) => (
                      <div
                        key={`doc-${d.id}`}
                        className="rounded-xl border border-[#F0F1EC] bg-[#F7F7F3] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className=" text-xs text-[#15803D] font-bold mr-2">
                            DOCUMENT
                          </span>
                          <strong>{d.fileName}</strong> (v{d.version}, {d.extractionStatus}) uploaded
                          by {d.uploadedBy}
                        </div>
                        <span className="font-mono text-xs text-[#5F6B65]">
                          {d.uploadedAt.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                    {roomSubmissions.map((s) => (
                      <div
                        key={`sub-${s.id}`}
                        className="rounded-xl border border-[#B9CFC6] bg-[#ECF3F0]/60 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className=" text-xs text-[#0B3B2E] font-bold mr-2">
                            FOUNDER PORTAL
                          </span>
                          {s.submittedByEmail} submitted{' '}
                          <strong>{s.filename || 'written response'}</strong>
                        </div>
                        <span className="font-mono text-xs text-[#5F6B65]">
                          {s.submittedAt.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                    {(selectedRoom.icWorkflow.auditLog ?? []).map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-[#F0F1EC] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <span className=" text-xs text-[#0B3B2E] font-bold mr-2">
                            IC AUDIT
                          </span>
                          <strong>{a.actorName}</strong>: {a.action} — {a.details}
                        </div>
                        <span className="font-mono text-xs text-[#5F6B65]">
                          {a.timestamp.slice(0, 19).replace('T', ' ')}
                        </span>
                      </div>
                    ))}
                    {selectedRoom.documents.length === 0 &&
                      roomSubmissions.length === 0 &&
                      (selectedRoom.icWorkflow.auditLog ?? []).length === 0 && (
                        <p className="text-center text-[#5F6B65] py-4">
                          Deal Room provisioned on{' '}
                          {selectedRoom.createdAt.slice(0, 19).replace('T', ' ')} by{' '}
                          {selectedRoom.createdBy}. Upload a file to get started.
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
            <div className="flex items-center justify-between border-b border-[#F0F1EC] pb-2.5">
              <div className="flex items-center gap-2">
                <Bot className="w-4 h-4 text-[#15803D]" />
                <div>
                  <div className="font-serif text-sm font-semibold text-[#0B3B2E]">
                    Deal-Grounded AI Assistant
                  </div>
                  <div className="font-mono text-xs text-[#5F6B65]">
                    Scoped to {selectedRoom?.companyName || 'Workspace'} 
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setAssistantOpen(false)}
                className="p-1 text-[#5F6B65] hover:text-[#111715]"
                aria-label="Close assistant"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                'What does not match?',
                'What should I ask the founder first?',
                'What is missing before we can vote?',
              ].map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={assistantBusy}
                  onClick={(e) => void handleAskAssistant(e, prompt)}
                  className="rounded-full border border-[#E2E4DD] bg-[#F7F7F3] hover:bg-white px-2.5 py-1 text-xs text-[#4E5A54] text-left"
                >
                  {prompt}
                </button>
              ))}
            </div>

            <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1">
              {assistantTurns.length === 0 ? (
                <p className="text-xs text-[#5F6B65] py-4 text-center">
                  Ask anything about the files in this room.
                </p>
              ) : (
                assistantTurns.map((t) => (
                  <div
                    key={t.id}
                    className={`rounded-xl p-3 text-xs space-y-1.5 ${
                      t.role === 'user'
                        ? 'bg-[#0B3B2E] text-[#F7F7F3] ml-6'
                        : 'bg-[#F7F7F3] border border-[#E2E4DD] text-[#111715] mr-4'
                    }`}
                  >
                    <p className="whitespace-pre-wrap leading-relaxed">{t.text}</p>
                    {t.citations && t.citations.length > 0 && (
                      <div className="pt-1 border-t border-[#E2E4DD] font-mono text-xs text-[#0B3B2E] space-y-0.5">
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
                className="flex-1 rounded-lg border border-[#E2E4DD] bg-white px-3 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={assistantBusy || !assistantQuery.trim()}
                className="rounded-lg bg-[#0B3B2E] text-[#F7F7F3] px-3 py-2 text-xs font-semibold disabled:opacity-50"
              >
                {assistantBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5 text-[#D6C39A]" />
                )}
              </button>
            </form>
          </aside>
        )}
      </div>
    </div>
  );
}
