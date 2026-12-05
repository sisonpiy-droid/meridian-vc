'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Calculator,
  CheckCircle2,
  Copy,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  GitBranch,
  History,
  Info,
  Loader2,
  Plus,
  RefreshCw,
  Scale,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { openEvidenceInspector } from '@/components/platform/AscensionPlatformDock';
import { FinancialLabVisualCharts } from '@/components/FinancialLabCharts';
import type { EvidenceRecord, UxLayer } from '@/lib/platform/types';
import type { FinancialLabResult } from '@/lib/vc/financials';
import type { SectorFrameworkAuditResult, SectorId } from '@/lib/vc/frameworks';
import type {
  MeridianFeedbackStatus,
  PersistedFeedbackRecord,
  PersistedHandoffRecord,
  ThesisRadarMeridianHandoffPacket,
} from '@/lib/vc/handoff';

const SAMPLE_THESISRADAR_PACKET: ThesisRadarMeridianHandoffPacket = {
  schemaVersion: 'ascension-handoff-1.0',
  packetId: 'pkt_tr_tensorgrid_2026_01',
  sentAt: '2026-11-28T10:30:00.000Z',
  sourceOrgName: 'ThesisRadar Sourcing Desk',
  companyName: 'TensorGrid Inference Systems',
  websiteUrl: 'https://tensorgrid.dev',
  githubRepo: 'tensorgrid/runtime-kernel',
  sector: 'AI Infra / Applied AI',
  stage: 'Series A',
  geography: 'US & Europe Enterprise',
  founderSummary: 'Ex-NVIDIA TensorRT kernel lead + Ex-Databricks Enterprise VP Sales.',
  pitchSummary:
    'Deterministic GPU inference compiler cutting enterprise LLM serving latency by 58% and inference COGS by 44% on-prem and VPC.',
  thesisMatchScore: 91,
  researchConfidence: 84,
  signals: [
    {
      id: 'sig_gh_01',
      channel: 'github',
      label: '4,820 GitHub stars (+64% 90d) with 19 external enterprise contributors',
      evidence: 'Repository tensorgrid/runtime-kernel grew from 2,940 to 4,820 stars over 90 days with active PRs from 3 Fortune 500 ML teams.',
    },
    {
      id: 'sig_pilot_02',
      channel: 'customer_signal',
      label: '9 paid production VPC deployments across fintech & healthcare AI teams',
      evidence: 'Public engineering blog posts and customer case study confirm $2.1M contracted annual production deployments.',
    },
  ],
  knownUnknowns: [
    'Inference-adjusted gross margin after forward-deployed solutions engineering costs is not yet verified via audited P&L CSV.',
    'Contracted 12-month renewal rate on first enterprise VPC cohort requires customer reference validation.',
  ],
  researchPriorities: [
    'Audit whether NVIDIA native TensorRT-LLM updates narrow compiler speed moat over next 12 months.',
  ],
  recommendedCheckM: 3.5,
};
import type {
  DecisionRetrospective,
  ExportFormatDefinition,
  ExportFormatId,
  HypothesisCategory,
  HypothesisRecord,
  HypothesisStatus,
  InterventionStatus,
  MemoSection,
  MemoSectionId,
  PortfolioIntervention,
  RetrospectiveOutcomeStatus,
  VirtualIcPanelResult,
} from '@/lib/vc/hypotheses';

const EXPORT_FORMATS: ExportFormatDefinition[] = [
  { id: 'one_page_brief', label: '1-Page Executive Brief', audience: 'Managing Partners', description: 'Tight 1-page decision summary, key numbers, conflicts, and IC readiness.' },
  { id: 'detailed_memo', label: 'Detailed IC Investment Memo', audience: 'Full Investment Committee', description: 'Complete 8-section institutional IC memo with provenance and Virtual IC critiques.' },
  { id: 'partner_briefing', label: 'Partner Pre-Read Briefing', audience: 'Monday Partner Meeting', description: 'Debate agenda, bull vs bear clash points, and unresolved diligence blockers.' },
  { id: 'ic_deck_outline', label: 'IC Deck Outline', audience: 'Deal Team / IC Presentation', description: '10-slide structured IC deck outline tied to verified metrics and evidence IDs.' },
  { id: 'founder_questions', label: 'Founder Diligence Questions', audience: 'Founder / Management Call', description: 'Dynamic sector-specific questions triggered by conflicts and missing disclosures.' },
  { id: 'diligence_checklist', label: 'Sector Diligence Checklist', audience: 'Associate / VDR Team', description: 'Sector-calibrated checklist separating covered vs missing VDR items.' },
  { id: 'portfolio_review', label: 'Portfolio Review Packet', audience: 'Quarterly Portfolio Ops', description: 'Underwriting hypothesis status, thesis drift vs variance audit, and interventions.' },
  { id: 'quarterly_lp_update', label: 'Quarterly LP Update Excerpt', audience: 'Limited Partners (LPs)', description: 'Institutional LP-safe company summary with strict reported/calculated separation.' },
];
import type {
  DealIntakeReconciliationResult,
  IntakeDocType,
  IntakeDocument,
  SupportedCurrency,
} from '@/lib/vc/intakeReconciler';
import type { FundProfile } from '@/lib/vc/types';

interface AscensionDiligenceStudioProps {
  fundProfile: FundProfile;
  uxLayer: UxLayer;
  defaultCompanyName?: string;
  defaultSector?: string;
  onActiveCompanyChange?: (info: { name: string; entityId?: string; summary: string }) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'warn') => void;
}

type StudioTab = 'intake' | 'financials' | 'ic_memo' | 'portfolio_ops' | 'handoff';

const SECTOR_OPTIONS: Array<{ id: SectorId; label: string }> = [
  { id: 'ai_infra_applied_ai', label: 'AI Infra / Applied AI' },
  { id: 'b2b_saas', label: 'B2B SaaS' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'consumer_d2c', label: 'Consumer / D2C' },
  { id: 'fintech', label: 'Fintech' },
  { id: 'deep_tech_healthcare', label: 'Deep Tech / Healthcare' },
];

const KINETIX_CONFLICT_DOCS: IntakeDocument[] = [
  {
    id: 'doc_kinetix_deck',
    title: 'Kinetix_SeriesA_Deck_v4.pdf',
    docType: 'pitch_deck',
    currency: 'USD',
    period: 'Q3 2026',
    content:
      'Slide 6 Traction: Kinetix Clinical AI reached $3.6M ARR growing 2.8x YoY at 81% software gross margin and 128% NRR. Targeting a $18B healthcare AI TAM. Monthly net burn $210K with $4.2M cash on hand.',
  },
  {
    id: 'doc_kinetix_csv',
    title: 'Kinetix_Q3_2026_PnL.csv',
    docType: 'financial_csv',
    currency: 'USD',
    period: 'Q3 2026 Annualized',
    content: [
      'Line Item,Q3 2026 Annualized (USD)',
      'Subscription ARR,3400000',
      'One-time EHR Implementation Services,200000',
      'Total Revenue,3600000',
      'GPU Inference COGS,612000',
      'Hosting & Clinical QA COGS,204000',
      'Monthly Net Burn,245000',
      'Cash on Hand,4200000',
      'NRR,124%',
    ].join('\n'),
  },
  {
    id: 'doc_kinetix_ref',
    title: 'Hospital_CIO_Reference_Note.txt',
    docType: 'reference_note',
    currency: 'USD',
    period: 'Nov 2026',
    content:
      'Reference call with VP Clinical Ops: deployment integrated deeply into Epic EHR workflow; production clinical coding saved 14 hours/week per nurse. Noted onboarding took 8 weeks of vendor engineering support.',
  },
];

function parseOptionalNumber(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export function AscensionDiligenceStudio({
  fundProfile,
  uxLayer,
  defaultCompanyName,
  defaultSector,
  onActiveCompanyChange,
  onNotify,
}: AscensionDiligenceStudioProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>('intake');

  // Shared active deal focus across studio tabs
  const [companyName, setCompanyName] = useState(defaultCompanyName || 'Kinetix Clinical AI');
  const [sector, setSector] = useState<string>(defaultSector || 'AI Infra / Applied AI');
  const [stage, setStage] = useState('Series A');
  const [geography, setGeography] = useState('US Healthcare Enterprise');
  const [activeEntityId, setActiveEntityId] = useState<string | undefined>('ent_kinetix_med');

  // ---------------- TAB 1: MULTI-DOC INTAKE ----------------
  const [docs, setDocs] = useState<IntakeDocument[]>(KINETIX_CONFLICT_DOCS);
  const [ingestLoading, setIngestLoading] = useState(false);
  const [reconciliation, setReconciliation] = useState<DealIntakeReconciliationResult | null>(null);
  const [intakeSectorAudit, setIntakeSectorAudit] = useState<SectorFrameworkAuditResult | null>(null);
  const [persistedEvidenceCount, setPersistedEvidenceCount] = useState(0);

  // ---------------- TAB 2: FINANCIAL LAB & SECTOR FRAMEWORK ----------------
  const [finInputs, setFinInputs] = useState({
    currentArrM: '3.4',
    priorArrM: '1.45',
    annualRevenueM: '3.4',
    annualCogsM: '0.816',
    annualVariableOpexM: '0.34',
    annualFixedOpexM: '4.1',
    annualSalesMarketingM: '1.6',
    annualRnDM: '1.7',
    annualGnAM: '0.8',
    cashOnHandM: '4.2',
    reportedMonthlyBurnK: '245',
    newCustomersAnnual: '48',
    arpaAnnualUsd: '42000',
    annualLogoChurnPct: '6',
    reportedGrossMarginPct: '81',
    reportedNrrPct: '124',
    reportedGrrPct: '93',
    dsoDays: '42',
    dioDays: '0',
    dpoDays: '35',
    entryCheckM: '3.0',
    preMoneyValuationM: '22.0',
    seriesBRaiseM: '15.0',
    seriesBPreM: '65.0',
    horizonYears: '5',
    baseArrCagrPct: '65',
    baseExitMultiple: '10',
    claimedTopDownTamB: '18.0',
    targetBuyersCount: '14000',
    annualAcvUsd: '42000',
    serviceableSharePct: '40',
    obtainableSharePct: '15',
  });
  const [finLoading, setFinLoading] = useState(false);
  const [finModel, setFinModel] = useState<FinancialLabResult | null>(null);
  const [finSectorAudit, setFinSectorAudit] = useState<SectorFrameworkAuditResult | null>(null);
  const [inspectedMetricKey, setInspectedMetricKey] = useState<string | null>('grossMarginPct');

  // ---------------- TAB 3: HYPOTHESES, VIRTUAL IC & MEMO STUDIO ----------------
  const [hypotheses, setHypotheses] = useState<HypothesisRecord[]>([]);
  const [interventions, setInterventions] = useState<PortfolioIntervention[]>([]);
  const [retrospectives, setRetrospectives] = useState<DecisionRetrospective[]>([]);
  const [newHypTitle, setNewHypTitle] = useState('');
  const [newHypStatement, setNewHypStatement] = useState('');
  const [newHypCategory, setNewHypCategory] = useState<HypothesisCategory>('unit_economics');
  const [newHypFalsification, setNewHypFalsification] = useState('');

  const [icLoading, setIcLoading] = useState(false);
  const [virtualIc, setVirtualIc] = useState<VirtualIcPanelResult | null>(null);
  const [memoSections, setMemoSections] = useState<MemoSection[]>([]);
  const [regenLoadingId, setRegenLoadingId] = useState<MemoSectionId | null>(null);
  const [sectionDirectives, setSectionDirectives] = useState<Record<string, string>>({});
  const [selectedExportFormat, setSelectedExportFormat] = useState<ExportFormatId>('one_page_brief');
  const [exportPreview, setExportPreview] = useState<{
    format: ExportFormatId;
    label: string;
    filename: string;
    markdown: string;
  } | null>(null);

  // ---------------- TAB 4: INTERVENTIONS & RETROSPECTIVES ----------------
  const [ivCompany, setIvCompany] = useState('NovaGrid Logistics OS');
  const [ivTitle, setIvTitle] = useState('');
  const [ivOwner, setIvOwner] = useState('Ananya Deshmukh (General Partner)');
  const [ivType, setIvType] = useState<'thesis_drift' | 'operating_variance'>('thesis_drift');
  const [ivExpected, setIvExpected] = useState('');

  const [retCompany, setRetCompany] = useState('Kinetix Clinical AI');
  const [retDecision, setRetDecision] = useState<DecisionRetrospective['decisionMade']>('INVESTED');
  const [retThesis, setRetThesis] = useState('');
  const [retKnownFacts, setRetKnownFacts] = useState('');
  const [retKnownUnknowns, setRetKnownUnknowns] = useState('');
  const [retProcessScore, setRetProcessScore] = useState('78');
  const [retOutcome, setRetOutcome] = useState<RetrospectiveOutcomeStatus>('UNDERPERFORMING');
  const [retMoic, setRetMoic] = useState('0.7');
  const [retLesson, setRetLesson] = useState('');

  // ---------------- TAB 5: THESISRADAR HANDOFF ----------------
  const [handoffInbox, setHandoffInbox] = useState<PersistedHandoffRecord[]>([]);
  const [handoffFeedback, setHandoffFeedback] = useState<PersistedFeedbackRecord[]>([]);
  const [customPacketJson, setCustomPacketJson] = useState(
    JSON.stringify(SAMPLE_THESISRADAR_PACKET, null, 2)
  );
  const [showCustomPacketEditor, setShowCustomPacketEditor] = useState(false);
  const [fbPacketId, setFbPacketId] = useState(SAMPLE_THESISRADAR_PACKET.packetId);
  const [fbCompanyName, setFbCompanyName] = useState(SAMPLE_THESISRADAR_PACKET.companyName);
  const [fbStatus, setFbStatus] = useState<MeridianFeedbackStatus>('progressed');
  const [fbReason, setFbReason] = useState(
    'GitHub velocity and 9 paid VPC deployments match AI Infra thesis; advancing to Partner Deep Diligence with P&L CSV request.'
  );
  const [fbMissingEvidence, setFbMissingEvidence] = useState(
    'Audited inference-adjusted P&L CSV, 12-month enterprise cohort renewal table'
  );
  const [fbWebhookUrl, setFbWebhookUrl] = useState('');
  const [fbDryRun, setFbDryRun] = useState(true);

  // ---------------- ORG EVIDENCE PROVENANCE LEDGER ----------------
  const [orgEvidence, setOrgEvidence] = useState<EvidenceRecord[]>([]);
  const hasMountedFinRef = useRef(false);
  const autoHydratedIcKeyRef = useRef<string | null>(null);

  const loadOrgEvidence = useCallback(async () => {
    try {
      const res = await fetch('/api/evidence');
      if (res.ok) {
        const data = (await res.json()) as { items?: EvidenceRecord[] };
        if (Array.isArray(data.items)) {
          setOrgEvidence(data.items);
        }
      }
    } catch {
      // Non-blocking
    }
  }, []);

  const resolveEvidenceRef = useCallback(
    (
      keywords: string[],
      preferredDocTitle?: string,
      preferredClassification?: 'verified_fact' | 'founder_provided'
    ): { evId: string | null; query: string } => {
      const nameLower = companyName.trim().toLowerCase();
      const firstToken = nameLower.split(/\s+/)[0] || '';
      const companyMatches = orgEvidence.filter((e) => {
        if (activeEntityId && e.entityId === activeEntityId) return true;
        if (!firstToken) return false;
        return (
          e.claim.toLowerCase().includes(firstToken) ||
          e.documentRef.toLowerCase().includes(firstToken) ||
          e.excerpt.toLowerCase().includes(firstToken)
        );
      });

      const docLower = preferredDocTitle?.trim().toLowerCase();
      if (docLower) {
        const byDoc = companyMatches.find(
          (e) =>
            e.documentRef.toLowerCase().includes(docLower) &&
            (keywords.length === 0 ||
              keywords.some((kw) => {
                const k = kw.toLowerCase();
                return (
                  e.claim.toLowerCase().includes(k) || e.excerpt.toLowerCase().includes(k)
                );
              }))
        );
        if (byDoc) return { evId: byDoc.id, query: byDoc.id };

        const byDocAny = companyMatches.find((e) =>
          e.documentRef.toLowerCase().includes(docLower)
        );
        if (byDocAny) return { evId: byDocAny.id, query: byDocAny.id };
      }

      const byKeyword = companyMatches.find((e) => {
        if (preferredClassification && e.classification !== preferredClassification) {
          return false;
        }
        return keywords.some((kw) => {
          const k = kw.toLowerCase();
          return (
            e.claim.toLowerCase().includes(k) ||
            e.excerpt.toLowerCase().includes(k) ||
            e.documentRef.toLowerCase().includes(k)
          );
        });
      });
      if (byKeyword) return { evId: byKeyword.id, query: byKeyword.id };

      const byKeywordAnyClass = companyMatches.find((e) =>
        keywords.some((kw) => {
          const k = kw.toLowerCase();
          return (
            e.claim.toLowerCase().includes(k) ||
            e.excerpt.toLowerCase().includes(k) ||
            e.documentRef.toLowerCase().includes(k)
          );
        })
      );
      if (byKeywordAnyClass) return { evId: byKeywordAnyClass.id, query: byKeywordAnyClass.id };

      if (preferredClassification) {
        const byClass = companyMatches.find((e) => e.classification === preferredClassification);
        if (byClass) return { evId: byClass.id, query: byClass.id };
      }

      if (companyMatches[0]) {
        return { evId: companyMatches[0].id, query: companyMatches[0].id };
      }

      return { evId: null, query: firstToken || '' };
    },
    [orgEvidence, activeEntityId, companyName]
  );

  const loadHypothesesAndOps = useCallback(async () => {
    try {
      const res = await fetch('/api/hypotheses');
      if (res.ok) {
        const data = (await res.json()) as {
          hypotheses: HypothesisRecord[];
          interventions: PortfolioIntervention[];
          retrospectives: DecisionRetrospective[];
        };
        setHypotheses(data.hypotheses);
        setInterventions(data.interventions);
        setRetrospectives(data.retrospectives);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  const loadHandoffInbox = useCallback(async () => {
    try {
      const res = await fetch('/api/handoff/import');
      if (res.ok) {
        const data = (await res.json()) as {
          inbox: PersistedHandoffRecord[];
          feedback: PersistedFeedbackRecord[];
        };
        setHandoffInbox(data.inbox);
        setHandoffFeedback(data.feedback);
        if (data.inbox[0]) {
          setFbPacketId(data.inbox[0].packet.packetId);
          setFbCompanyName(data.inbox[0].packet.companyName);
        }
      }
    } catch {
      // Non-blocking
    }
  }, []);

  const runFinancialModel = useCallback(
    async (saveToOrg = false) => {
      setFinLoading(true);
      try {
        const res = await fetch('/api/financials/model', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            companyName,
            sector,
            entityId: activeEntityId,
            saveToOrg,
            inputs: {
              currentArrM: parseOptionalNumber(finInputs.currentArrM),
              priorArrM: parseOptionalNumber(finInputs.priorArrM),
              annualRevenueM: parseOptionalNumber(finInputs.annualRevenueM),
              annualCogsM: parseOptionalNumber(finInputs.annualCogsM),
              annualVariableOpexM: parseOptionalNumber(finInputs.annualVariableOpexM),
              annualFixedOpexM: parseOptionalNumber(finInputs.annualFixedOpexM),
              annualSalesMarketingM: parseOptionalNumber(finInputs.annualSalesMarketingM),
              annualRnDM: parseOptionalNumber(finInputs.annualRnDM),
              annualGnAM: parseOptionalNumber(finInputs.annualGnAM),
              cashOnHandM: parseOptionalNumber(finInputs.cashOnHandM),
              reportedMonthlyBurnK: parseOptionalNumber(finInputs.reportedMonthlyBurnK),
              newCustomersAnnual: parseOptionalNumber(finInputs.newCustomersAnnual),
              arpaAnnualUsd: parseOptionalNumber(finInputs.arpaAnnualUsd),
              annualLogoChurnPct: parseOptionalNumber(finInputs.annualLogoChurnPct),
              reportedGrossMarginPct: parseOptionalNumber(finInputs.reportedGrossMarginPct),
              reportedNrrPct: parseOptionalNumber(finInputs.reportedNrrPct),
              reportedGrrPct: parseOptionalNumber(finInputs.reportedGrrPct),
              dsoDays: parseOptionalNumber(finInputs.dsoDays),
              dioDays: parseOptionalNumber(finInputs.dioDays),
              dpoDays: parseOptionalNumber(finInputs.dpoDays),
            },
            capTable: {
              entryCheckM: parseOptionalNumber(finInputs.entryCheckM) ?? 0,
              preMoneyValuationM: parseOptionalNumber(finInputs.preMoneyValuationM) ?? 0,
              optionPoolRefreshPct: 10,
              followOnRounds: [
                {
                  name: 'Series B',
                  raiseM: parseOptionalNumber(finInputs.seriesBRaiseM) ?? 15,
                  preMoneyM: parseOptionalNumber(finInputs.seriesBPreM) ?? 65,
                  optionPoolRefreshPct: 5,
                  participateProRata: true,
                },
                {
                  name: 'Series C (Dilutive)',
                  raiseM: 40,
                  preMoneyM: 210,
                  optionPoolRefreshPct: 3,
                  participateProRata: false,
                },
              ],
            },
            horizonYears: parseOptionalNumber(finInputs.horizonYears) ?? 5,
            baseArrCagrPct: parseOptionalNumber(finInputs.baseArrCagrPct) ?? 65,
            baseExitMultiple: parseOptionalNumber(finInputs.baseExitMultiple) ?? 10,
            marketSizing: {
              claimedTopDownTamB: parseOptionalNumber(finInputs.claimedTopDownTamB),
              targetBuyersCount: parseOptionalNumber(finInputs.targetBuyersCount),
              annualAcvUsd: parseOptionalNumber(finInputs.annualAcvUsd),
              serviceableSharePct: parseOptionalNumber(finInputs.serviceableSharePct),
              obtainableSharePct: parseOptionalNumber(finInputs.obtainableSharePct),
            },
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Financial model failed.');
        setFinModel(data.model as FinancialLabResult);
        setFinSectorAudit(data.sectorAudit as SectorFrameworkAuditResult);
        if (saveToOrg) {
          onNotify(`Saved deterministic Financial Lab model (${data.savedId}) to tenant ledger.`, 'success');
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Financial calculation failed.', 'warn');
      } finally {
        setFinLoading(false);
      }
    },
    [companyName, sector, activeEntityId, finInputs, onNotify]
  );

  useEffect(() => {
    void loadHypothesesAndOps();
    void loadHandoffInbox();
    void loadOrgEvidence();
  }, [loadHypothesesAndOps, loadHandoffInbox, loadOrgEvidence]);

  useEffect(() => {
    if (!hasMountedFinRef.current) {
      hasMountedFinRef.current = true;
      void runFinancialModel(false);
      return;
    }
    const t = setTimeout(() => {
      void runFinancialModel(false);
    }, 180);
    return () => clearTimeout(t);
  }, [runFinancialModel]);

  useEffect(() => {
    onActiveCompanyChange?.({
      name: companyName,
      entityId: activeEntityId,
      summary: `${companyName} (${sector}, ${stage}) · Conflicts: ${reconciliation?.conflicts.length ?? 0} · Hypotheses: ${hypotheses.length}`,
    });
  }, [companyName, sector, stage, activeEntityId, reconciliation, hypotheses.length, onActiveCompanyChange]);

  // ---------------- HANDLERS ----------------
  const handleRunIntake = async () => {
    setIngestLoading(true);
    try {
      const res = await fetch('/api/deals/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          companyName,
          sector,
          stage,
          geography,
          documents: docs,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Intake failed.');
      setReconciliation(data.reconciliation as DealIntakeReconciliationResult);
      setIntakeSectorAudit(data.sectorAudit as SectorFrameworkAuditResult);
      setActiveEntityId(data.entity?.id);
      setPersistedEvidenceCount(data.persistedEvidenceIds?.length ?? 0);
      await loadOrgEvidence();
      onNotify(
        data.conflicts.length > 0
          ? `Detected ${data.conflicts.length} cross-document conflict(s) & persisted ${data.persistedEvidenceIds.length} evidence records.`
          : `Reconciled ${docs.length} documents with zero conflicts (${data.persistedEvidenceIds.length} evidence records persisted).`,
        data.conflicts.length > 0 ? 'warn' : 'success'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Deal intake failed.', 'warn');
    } finally {
      setIngestLoading(false);
    }
  };

  const handleCarryToFinancialLab = () => {
    if (!reconciliation) return;
    const nm = reconciliation.normalizedMetrics;
    setFinInputs((prev) => ({
      ...prev,
      currentArrM: nm.arrM.value !== null ? String(nm.arrM.value) : '',
      annualRevenueM: nm.arrM.value !== null ? String(nm.arrM.value) : '',
      reportedGrossMarginPct: nm.grossMarginPct.value !== null ? String(nm.grossMarginPct.value) : '',
      reportedMonthlyBurnK: nm.monthlyBurnK.value !== null ? String(nm.monthlyBurnK.value) : '',
      cashOnHandM: nm.cashOnHandM.value !== null ? String(nm.cashOnHandM.value) : '',
      reportedNrrPct: nm.nrrPct.value !== null ? String(nm.nrrPct.value) : '',
      reportedGrrPct: nm.grrPct.value !== null ? String(nm.grrPct.value) : '',
      claimedTopDownTamB: nm.claimedTamB.value !== null ? String(nm.claimedTamB.value) : '',
    }));
    setActiveTab('financials');
    onNotify('Carried reconciled truth-source metrics into Financial Sensitivity Lab.', 'info');
  };

  const handleCreateHypothesis = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHypTitle.trim() || !newHypStatement.trim()) return;
    const res = await fetch('/api/hypotheses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'hypothesis',
        entityId: activeEntityId,
        companyName,
        title: newHypTitle,
        statement: newHypStatement,
        category: newHypCategory,
        falsificationCriteria: newHypFalsification,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || 'Failed to add hypothesis.', 'warn');
      return;
    }
    setNewHypTitle('');
    setNewHypStatement('');
    setNewHypFalsification('');
    await loadHypothesesAndOps();
    onNotify(`Persisted hypothesis "${data.hypothesis.title}" & mirrored to Org Memory.`, 'success');
  };

  const handleUpdateHypothesisStatus = async (id: string, status: HypothesisStatus) => {
    try {
      const res = await fetch('/api/hypotheses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'hypothesis',
          id,
          status,
          rationale: `Partner studio review updated status to ${status.toUpperCase()}.`,
        }),
      });
      if (res.ok) {
        await loadHypothesesAndOps();
        onNotify(`Hypothesis status updated to ${status.toUpperCase()}.`, status === 'falsified' ? 'warn' : 'info');
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(data.error || 'Could not update hypothesis status.', 'warn');
      }
    } catch {
      onNotify('Network error updating hypothesis.', 'warn');
    }
  };

  const handleGenerateVirtualIc = useCallback(
    async (options?: { silent?: boolean }) => {
      setIcLoading(true);
      try {
        const res = await fetch('/api/ic-studio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'generate',
            companyName,
            sector,
            stage,
            geography,
            fundName: fundProfile.fundName,
            entityId: activeEntityId,
            financialLab: finModel,
            sectorAudit: finSectorAudit ?? intakeSectorAudit,
            conflicts: reconciliation?.conflicts ?? [],
            exportFormat: selectedExportFormat,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Virtual IC generation failed.');
        setVirtualIc(data.virtualIc as VirtualIcPanelResult);
        setMemoSections(data.sections as MemoSection[]);
        setExportPreview(data.activeExport);
        if (!options?.silent) {
          onNotify(
            `Generated 6 AI-Simulated Virtual IC perspectives & 8-section editable Memo Studio.`,
            'success'
          );
        }
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Virtual IC generation failed.', 'warn');
      } finally {
        setIcLoading(false);
      }
    },
    [
      companyName,
      sector,
      stage,
      geography,
      fundProfile.fundName,
      activeEntityId,
      finModel,
      finSectorAudit,
      intakeSectorAudit,
      reconciliation?.conflicts,
      selectedExportFormat,
      onNotify,
    ]
  );

  // Auto-hydrate Tab 3 (6-Lens Virtual IC & 8-Section Memo Studio) on first open when virtualIc is null
  useEffect(() => {
    if (activeTab !== 'ic_memo') return;
    if (virtualIc || icLoading) return;
    if (finLoading && !finModel) return;
    const dealKey = `${companyName.trim().toLowerCase()}|${sector.trim().toLowerCase()}`;
    if (autoHydratedIcKeyRef.current === dealKey) return;
    autoHydratedIcKeyRef.current = dealKey;
    void handleGenerateVirtualIc({ silent: true });
  }, [activeTab, virtualIc, icLoading, finLoading, finModel, companyName, sector, handleGenerateVirtualIc]);

  const handleRegenerateSection = async (sectionId: MemoSectionId) => {
    setRegenLoadingId(sectionId);
    try {
      const res = await fetch('/api/ic-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'regenerate_section',
          companyName,
          sector,
          stage,
          geography,
          fundName: fundProfile.fundName,
          entityId: activeEntityId,
          financialLab: finModel,
          sectorAudit: finSectorAudit ?? intakeSectorAudit,
          conflicts: reconciliation?.conflicts ?? [],
          existingSections: memoSections,
          existingVirtualIc: virtualIc,
          sectionId,
          customDirective: sectionDirectives[sectionId] || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Section regeneration failed.');
      const updatedSec = data.section as MemoSection;
      setMemoSections((prev) => prev.map((s) => (s.id === sectionId ? updatedSec : s)));
      onNotify(`Regenerated "${updatedSec.title}" (v${updatedSec.version}).`, 'success');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Regeneration failed.', 'warn');
    } finally {
      setRegenLoadingId(null);
    }
  };

  const handleSelectExportFormat = async (format: ExportFormatId) => {
    setSelectedExportFormat(format);
    if (!virtualIc || memoSections.length === 0) return;
    try {
      const res = await fetch('/api/ic-studio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'export',
          companyName,
          sector,
          stage,
          geography,
          fundName: fundProfile.fundName,
          entityId: activeEntityId,
          financialLab: finModel,
          sectorAudit: finSectorAudit ?? intakeSectorAudit,
          conflicts: reconciliation?.conflicts ?? [],
          existingSections: memoSections,
          existingVirtualIc: virtualIc,
          exportFormat: format,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        setExportPreview(data.artifact);
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(data.error || 'Could not generate export preview.', 'warn');
      }
    } catch {
      onNotify('Network error generating export preview.', 'warn');
    }
  };

  const handleDownloadExport = () => {
    if (!exportPreview) return;
    const blob = new Blob([exportPreview.markdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exportPreview.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateIntervention = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ivTitle.trim() || !ivExpected.trim()) return;
    try {
      const res = await fetch('/api/hypotheses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'intervention',
          companyName: ivCompany,
          title: ivTitle,
          owner: ivOwner,
          driftVsVariance: ivType,
          expectedImpact: ivExpected,
        }),
      });
      if (res.ok) {
        setIvTitle('');
        setIvExpected('');
        await loadHypothesesAndOps();
        onNotify('Portfolio intervention persisted & mirrored to working memory.', 'success');
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(data.error || 'Could not create portfolio intervention.', 'warn');
      }
    } catch {
      onNotify('Network error creating portfolio intervention.', 'warn');
    }
  };

  const handleAdvanceIntervention = async (id: string, status: InterventionStatus) => {
    try {
      const res = await fetch('/api/hypotheses', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'intervention',
          id,
          status,
          observedOutcome:
            status === 'verified_outcome'
              ? 'Verified operating improvement recorded at monthly board review.'
              : undefined,
        }),
      });
      if (res.ok) {
        await loadHypothesesAndOps();
        onNotify(`Intervention moved to ${status.replace(/_/g, ' ')}.`, 'info');
      } else {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        onNotify(data.error || 'Could not advance intervention.', 'warn');
      }
    } catch {
      onNotify('Network error updating intervention.', 'warn');
    }
  };

  const handleCreateRetrospective = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!retThesis.trim()) return;
    try {
      const res = await fetch('/api/hypotheses', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'retrospective',
          companyName: retCompany,
          decisionMade: retDecision,
          underwritingThesisSnapshot: retThesis,
          knownFactsAtUnderwriting: retKnownFacts.split('\n').map((s) => s.trim()).filter(Boolean),
          knownUnknownsAtUnderwriting: retKnownUnknowns.split('\n').map((s) => s.trim()).filter(Boolean),
          processQualityScore: Number(retProcessScore) || 65,
          outcomeStatus: retOutcome,
          realizedOrCurrentMoic: parseOptionalNumber(retMoic),
          proceduralLessons: retLesson.trim() ? [retLesson.trim()] : [],
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setRetThesis('');
        setRetKnownFacts('');
        setRetKnownUnknowns('');
        setRetLesson('');
        await loadHypothesesAndOps();
        onNotify(
          `Decision Retrospective classified as "${data.retrospective?.quadrantLabel || 'Recorded'}".`,
          'success'
        );
      } else {
        onNotify(data.error || 'Could not record decision retrospective.', 'warn');
      }
    } catch {
      onNotify('Network error recording retrospective.', 'warn');
    }
  };

  const handleImportHandoff = async (payloadObj: unknown) => {
    const res = await fetch('/api/handoff/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadObj),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || 'Handoff import failed.', 'warn');
      return;
    }
    await loadHandoffInbox();
    await loadHypothesesAndOps();
    await loadOrgEvidence();
    onNotify(
      data.deduplicated
        ? `Packet ${data.record.packet.packetId} already imported (idempotent dedup).`
        : `Imported ${data.record.packet.companyName}: created twin + ${data.evidenceCreated.length} signals + ${data.hypothesesCreated.length} hypotheses.`,
      'success'
    );
  };

  const handleSendFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/handoff/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        packetId: fbPacketId,
        companyName: fbCompanyName,
        status: fbStatus,
        reason: fbReason,
        missingEvidence: fbMissingEvidence
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        webhookUrl: fbWebhookUrl.trim() || undefined,
        dryRun: fbDryRun,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onNotify(data.error || 'Feedback sync failed.', 'warn');
      return;
    }
    await loadHandoffInbox();
    onNotify(
      `Feedback "${fbStatus}" recorded for ${fbCompanyName} (${data.webhookStatus}).`,
      'success'
    );
  };

  const inputCls =
    'w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs text-[#121A2E] placeholder:text-[#8A8D98] focus:border-[#4A67E8] focus:outline-none';

  return (
    <div className="space-y-6 pb-20">
      {/* Studio Executive Header */}
      <section className="forest-panel rounded-2xl p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#4A67E8]/45 bg-[#1C2A52] px-3 py-0.5 text-[10px] font-mono uppercase tracking-[0.14em] text-[#B8C4F5]">
              <FlaskConical className="h-3 w-3 text-[#8EA2F7]" />
              Project Ascension · Institutional Deep Diligence Lab
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#FBFBFC]">
              Deep Diligence, Financial Sensitivity &amp; Virtual IC Studio
            </h1>
            <p className="text-xs sm:text-sm text-[#B8BCCB] max-w-3xl">
              Multi-document contradiction reconciliation, deterministic formula-inspectable financial modeling,
              6-sector frameworks, AI-simulated 6-lens IC challenge (never auto-approves), editable Memo Studio, and ThesisRadar handoff sync.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <div className="rounded-xl bg-[#0B0F1A] border border-[#263154] px-3 py-2">
              <div className="text-[10px] uppercase text-[#8E94A6]">Active Focus Deal</div>
              <div className="font-semibold text-[#FBFBFC]">{companyName}</div>
              <div className="text-[10px] text-[#5EEAD4]">{sector} · {stage}</div>
            </div>
            <div className="rounded-xl bg-[#0B0F1A] border border-[#263154] px-3 py-2">
              <div className="text-[10px] uppercase text-[#8E94A6]">Disclosure Depth</div>
              <div className="font-semibold text-[#B8C4F5] uppercase">{uxLayer}</div>
              <div className="text-[10px] text-[#A6ABBC]">Switch in bottom dock</div>
            </div>
          </div>
        </div>

        {/* Sub-Tab Bar */}
        <div className="mt-5 flex flex-wrap gap-1.5 border-t border-[#1F2845] pt-4">
          {([
            { id: 'intake', label: '1. Multi-Doc Conflict Reconciler', icon: FileSpreadsheet },
            { id: 'financials', label: '2. Sector & Financial Sensitivity Lab', icon: Calculator },
            { id: 'ic_memo', label: '3. Hypotheses, 6-Lens Virtual IC & Memo', icon: Scale },
            { id: 'portfolio_ops', label: '4. Interventions & Retrospectives', icon: History },
            { id: 'handoff', label: '5. ThesisRadar Handoff Sync', icon: ArrowRightLeft },
          ] as const).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  active
                    ? 'bg-[#4A67E8] text-white shadow-sm'
                    : 'bg-[#1C2A52]/80 text-[#D3D6DE] hover:bg-[#1E2642] hover:text-white border border-[#263154]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ===================================================================== */}
      {/* TAB 1: MULTI-DOCUMENT INTAKE & CONFLICT RECONCILER                    */}
      {/* ===================================================================== */}
      {activeTab === 'intake' && (
        <div className="space-y-5">
          <div className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                  Multi-Document Deal Intake &amp; Version Conflict Reconciler
                </h2>
                <p className="text-xs text-[#4D5670]">
                  Ingest pitch decks, audited P&amp;L CSVs, founder updates, transcripts &amp; reference notes. Detects numeric contradictions and persists linked EvidenceRecords.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCompanyName('Kinetix Clinical AI');
                    setSector('AI Infra / Applied AI');
                    setDocs(KINETIX_CONFLICT_DOCS);
                    onNotify('Loaded Kinetix Deck (81% GM / $3.6M) vs P&L CSV (76% GM / $3.4M) conflict packet.', 'info');
                  }}
                  className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-1.5 text-xs font-semibold text-[#0E1A36] hover:border-[#4A67E8]"
                >
                  Load Deck vs CSV Conflict Preset
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDocs((prev) => [
                      ...prev,
                      {
                        id: `doc_${Date.now()}`,
                        title: `Document_${prev.length + 1}.txt`,
                        docType: 'founder_update',
                        currency: 'USD',
                        content: '',
                      },
                    ])
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D9DCE5] bg-white px-3 py-1.5 text-xs font-semibold text-[#121A2E] hover:border-[#4A67E8]"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Document
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Company Name</label>
                <input
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Sector Framework</label>
                <select value={sector} onChange={(e) => setSector(e.target.value)} className={inputCls}>
                  {SECTOR_OPTIONS.map((s) => (
                    <option key={s.id} value={s.label}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Stage</label>
                <input value={stage} onChange={(e) => setStage(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Geography</label>
                <input value={geography} onChange={(e) => setGeography(e.target.value)} className={inputCls} />
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
              {docs.map((doc, idx) => (
                <div
                  key={doc.id || idx}
                  className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <input
                      value={doc.title}
                      onChange={(e) =>
                        setDocs((prev) =>
                          prev.map((d, i) => (i === idx ? { ...d, title: e.target.value } : d))
                        )
                      }
                      className="flex-1 rounded border border-[#D9DCE5] bg-white px-2 py-1 text-xs font-semibold text-[#121A2E]"
                    />
                    {docs.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setDocs((prev) => prev.filter((_, i) => i !== idx))}
                        className="p-1 text-[#5E6680] hover:text-[#B91C1C]"
                        aria-label="Remove document"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={doc.docType}
                      onChange={(e) =>
                        setDocs((prev) =>
                          prev.map((d, i) =>
                            i === idx ? { ...d, docType: e.target.value as IntakeDocType } : d
                          )
                        )
                      }
                      className="rounded border border-[#D9DCE5] bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="pitch_deck">Pitch Deck Text</option>
                      <option value="financial_csv">Financial P&amp;L CSV/TSV</option>
                      <option value="founder_update">Founder Update Email</option>
                      <option value="meeting_transcript">Meeting Transcript</option>
                      <option value="reference_note">Reference Note</option>
                    </select>
                    <select
                      value={doc.currency || 'USD'}
                      onChange={(e) =>
                        setDocs((prev) =>
                          prev.map((d, i) =>
                            i === idx
                              ? { ...d, currency: e.target.value as SupportedCurrency }
                              : d
                          )
                        )
                      }
                      className="rounded border border-[#D9DCE5] bg-white px-2 py-1 text-[11px]"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="INR">INR (₹ / Cr)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="GBP">GBP (£)</option>
                    </select>
                  </div>
                  <textarea
                    rows={5}
                    value={doc.content}
                    onChange={(e) =>
                      setDocs((prev) =>
                        prev.map((d, i) => (i === idx ? { ...d, content: e.target.value } : d))
                      )
                    }
                    placeholder="Paste pitch deck slide text, P&L CSV lines, founder update, or transcript..."
                    className="w-full rounded-lg border border-[#D9DCE5] bg-white p-2 font-mono text-[11px] text-[#121A2E] focus:border-[#4A67E8] focus:outline-none"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] font-mono text-[#5E6680]">
                Currency normalized to USD · Missing disclosures explicitly held as Unknown · Persists to Org Evidence Ledger
              </span>
              <button
                type="button"
                disabled={ingestLoading}
                onClick={() => void handleRunIntake()}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-4 py-2.5 text-xs font-semibold border border-[#4A67E8]/60 disabled:opacity-50"
              >
                <ShieldCheck className="h-4 w-4 text-[#8EA2F7]" />
                {ingestLoading ? 'Reconciling Documents...' : 'Reconcile Documents & Persist to Evidence Ledger'}
              </button>
            </div>
          </div>

          {reconciliation && (
            <div className="space-y-4">
              {/* Readiness Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="dossier-sheet rounded-xl p-4">
                  <div className="text-[10px] font-mono uppercase text-[#5E6680]">Audit Readiness</div>
                  <div
                    className={`mt-1 text-base font-bold font-mono ${
                      reconciliation.confidenceSummary.auditReadiness === 'CONFLICT_BLOCKED'
                        ? 'text-[#B91C1C]'
                        : reconciliation.confidenceSummary.auditReadiness === 'DISCLOSURE_GAPS'
                          ? 'text-[#B45309]'
                          : 'text-[#0E7A55]'
                    }`}
                  >
                    {reconciliation.confidenceSummary.auditReadiness.replace(/_/g, ' ')}
                  </div>
                </div>
                <div className="dossier-sheet rounded-xl p-4">
                  <div className="text-[10px] font-mono uppercase text-[#5E6680]">Conflicts Detected</div>
                  <div className="mt-1 text-xl font-bold font-mono text-[#B91C1C] tabular-nums">
                    {reconciliation.conflicts.length}
                  </div>
                </div>
                <div className="dossier-sheet rounded-xl p-4">
                  <div className="text-[10px] font-mono uppercase text-[#5E6680]">Core Disclosures</div>
                  <div className="mt-1 text-xl font-bold font-mono text-[#121A2E] tabular-nums">
                    {reconciliation.confidenceSummary.disclosedCoreMetrics}/
                    {reconciliation.confidenceSummary.totalCoreMetrics}
                  </div>
                </div>
                <div className="dossier-sheet rounded-xl p-4 flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[10px] font-mono uppercase text-[#5E6680]">Evidence Persisted</div>
                    <div className="mt-1 text-xl font-bold font-mono text-[#0E7A55] tabular-nums">
                      {persistedEvidenceCount}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleCarryToFinancialLab}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#4A67E8] text-white px-2.5 py-1.5 text-[11px] font-bold"
                  >
                    To Lab <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </div>

              {/* Explicit Conflicts */}
              {reconciliation.conflicts.length > 0 && (
                <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#991B1B]">
                      <ShieldAlert className="h-4 w-4" />
                      Cross-Document Discrepancies Flagged ({reconciliation.conflicts.length})
                    </div>
                    <button
                      type="button"
                      onClick={() => openEvidenceInspector(companyName.split(/\s+/)[0] || '')}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#FCA5A5] bg-white hover:bg-[#0E1A36] hover:text-[#B8C4F5] hover:border-[#4A67E8] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#991B1B] transition-colors"
                    >
                      <FileCheck2 className="h-3 w-3" />
                      Inspect Provenance
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {reconciliation.conflicts.map((c) => {
                      const evA = resolveEvidenceRef(
                        [c.metricLabel, c.metricKey, c.docA.formatted],
                        c.docA.title,
                        'founder_provided'
                      );
                      const evB = resolveEvidenceRef(
                        [c.metricLabel, c.metricKey, c.docB.formatted],
                        c.docB.title,
                        'verified_fact'
                      );
                      return (
                        <div key={c.id} className="rounded-xl border border-[#FCA5A5] bg-white p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-[#121A2E]">{c.metricLabel}</span>
                            <span className="rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#B91C1C]">
                              {c.severity} · Δ {c.deltaAbs} ({c.deltaPct}%)
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2 text-[11px]">
                            <div className="rounded-lg bg-[#FBFBFC] border border-[#D9DCE5] p-2.5 space-y-1">
                              <div className="font-mono text-[10px] text-[#5E6680] truncate">{c.docA.title}</div>
                              <div className="text-sm font-bold font-mono text-[#121A2E] tabular-nums">{c.docA.formatted}</div>
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] text-[#1E3FBF] font-mono truncate">{c.docA.provenance.replace(/_/g, ' ')}</span>
                                <button
                                  type="button"
                                  onClick={() => openEvidenceInspector(evA.query)}
                                  className="shrink-0 rounded bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-1.5 py-0.5 font-mono text-[9px] font-semibold transition-colors"
                                  title="Inspect claim provenance in Evidence Drawer"
                                >
                                  {evA.evId ? `[${evA.evId}]` : 'Inspect'}
                                </button>
                              </div>
                            </div>
                            <div className="rounded-lg bg-[#EBF7F5] border border-[#9CA8D2] p-2.5 space-y-1">
                              <div className="font-mono text-[10px] text-[#0E7A55] truncate">{c.docB.title}</div>
                              <div className="text-sm font-bold font-mono text-[#0E1A36] tabular-nums">{c.docB.formatted}</div>
                              <div className="flex items-center justify-between gap-1">
                                <span className="text-[10px] text-[#0E7A55] font-mono truncate">{c.docB.provenance.replace(/_/g, ' ')}</span>
                                <button
                                  type="button"
                                  onClick={() => openEvidenceInspector(evB.query)}
                                  className="shrink-0 rounded bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-1.5 py-0.5 font-mono text-[9px] font-semibold transition-colors"
                                  title="Inspect verified truth source in Evidence Drawer"
                                >
                                  {evB.evId ? `[${evB.evId}]` : 'Inspect'}
                                </button>
                              </div>
                            </div>
                          </div>
                          <p className="text-xs text-[#3F4863] leading-snug">{c.explanation}</p>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[#0E1A36] bg-[#EEF1FD] border border-[#B8C4F5] rounded px-2.5 py-1.5">
                            <span>
                              Truth Anchor: <strong>{c.recommendedTruthSource}</strong>
                            </span>
                            <button
                              type="button"
                              onClick={() => openEvidenceInspector(evB.query)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-2 py-0.5 text-[9.5px] font-semibold transition-colors"
                            >
                              <FileCheck2 className="h-2.5 w-2.5" />
                              Inspect Provenance
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Normalized Metrics & Missing Disclosures */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="dossier-sheet rounded-2xl p-5 lg:col-span-2">
                  <h3 className="font-serif text-lg font-semibold text-[#121A2E] mb-3">
                    Normalized Metric Ledger (USD · Zero Fabricated Defaults)
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#D9DCE5] text-left font-mono text-[10px] uppercase text-[#5E6680]">
                          <th className="py-2 pr-3">Metric</th>
                          <th className="py-2 pr-3">Normalized Value</th>
                          <th className="py-2 pr-3">Provenance</th>
                          <th className="py-2">Truth Source</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Object.values(reconciliation.normalizedMetrics).map((m) => {
                          const evRef = resolveEvidenceRef(
                            [m.label, m.key],
                            m.truthSourceDocTitle ?? undefined,
                            m.provenance === 'independently_calculated' ? 'verified_fact' : 'founder_provided'
                          );
                          return (
                            <tr key={m.key} className="border-b border-[#EEF0F5]">
                              <td className="py-2 pr-3 font-medium text-[#121A2E]">{m.label}</td>
                              <td className="py-2 pr-3 font-mono font-bold tabular-nums">
                                {m.formatted}
                                {m.hasConflict && (
                                  <span className="ml-1.5 rounded bg-[#FEF2F2] px-1.5 py-0.5 text-[9px] text-[#B91C1C]">
                                    CONFLICT
                                  </span>
                                )}
                              </td>
                              <td className="py-2 pr-3">
                                <span
                                  className={`rounded-full px-2 py-0.5 font-mono text-[10px] ${
                                    m.provenance === 'independently_calculated'
                                      ? 'bg-[#EBF7F5] text-[#0E7A55]'
                                      : m.provenance === 'company_reported'
                                        ? 'bg-[#EEF1FD] text-[#1E3FBF]'
                                        : 'bg-[#F3F4F6] text-[#6B7280]'
                                  }`}
                                >
                                  {m.provenance.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="py-2 font-mono text-[11px] text-[#4D5670]">
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <span>{m.truthSourceDocTitle || 'Undisclosed'}</span>
                                  <button
                                    type="button"
                                    onClick={() => openEvidenceInspector(evRef.query)}
                                    className="inline-flex items-center gap-1 rounded-full border border-[#4A67E8]/50 bg-[#EEF1FD] hover:bg-[#0E1A36] hover:text-[#B8C4F5] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#1E3FBF] transition-colors"
                                  >
                                    {evRef.evId ? `[${evRef.evId}]` : 'Inspect Provenance'}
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

                <div className="dossier-sheet rounded-2xl p-5 space-y-3">
                  <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                    Missing Disclosures ({reconciliation.missingDisclosures.length})
                  </h3>
                  <div className="space-y-2">
                    {reconciliation.missingDisclosures.map((md) => (
                      <div
                        key={md.metricKey}
                        className="rounded-xl border border-[#B8C4F5] bg-[#EEF1FD] p-3 text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-[#121A2E]">{md.label}</span>
                          <span className="font-mono text-[9px] uppercase text-[#1E3FBF]">{md.severity}</span>
                        </div>
                        <p className="text-[11px] text-[#4D5670]">{md.promptToFounder}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: SECTOR FRAMEWORK & FINANCIAL SENSITIVITY LAB                   */}
      {/* ===================================================================== */}
      {activeTab === 'financials' && (
        <div className="space-y-5">
          {/* Sector Framework Selector */}
          <div className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                  Sector-Specific Diligence Framework &amp; Deterministic Financial Lab
                </h2>
                <p className="text-xs text-[#4D5670]">
                  Clear any input to verify strict <code className="font-mono">Unknown</code> honesty. Click any metric card to inspect its exact deterministic formula.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void runFinancialModel(true)}
                disabled={finLoading}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E1A36] text-[#FBFBFC] px-3.5 py-2 text-xs font-semibold border border-[#4A67E8]/60"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-[#8EA2F7]" />
                {finLoading ? 'Computing...' : 'Save Model Snapshot to Org'}
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {SECTOR_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSector(opt.label)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                    sector === opt.label
                      ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#4A67E8]'
                      : 'bg-[#FBFBFC] text-[#3F4863] border-[#D9DCE5] hover:border-[#4A67E8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Interactive Financial Inputs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-1">
              {([
                ['currentArrM', 'Current ARR ($M)'],
                ['priorArrM', 'Prior Year ARR ($M)'],
                ['annualCogsM', 'Annual COGS ($M)'],
                ['annualVariableOpexM', 'Variable OpEx ($M)'],
                ['annualFixedOpexM', 'Fixed OpEx ($M)'],
                ['annualSalesMarketingM', 'S&M Spend ($M)'],
                ['cashOnHandM', 'Cash on Hand ($M)'],
                ['reportedMonthlyBurnK', 'Reported Burn ($K/mo)'],
                ['newCustomersAnnual', 'New Logos / Yr'],
                ['arpaAnnualUsd', 'Annual ARPA ($)'],
                ['annualLogoChurnPct', 'Logo Churn (%)'],
                ['reportedGrossMarginPct', 'Deck Claimed GM (%)'],
                ['reportedNrrPct', 'Reported NRR (%)'],
                ['dsoDays', 'DSO (days)'],
                ['dpoDays', 'DPO (days)'],
                ['entryCheckM', 'Entry Check ($M)'],
                ['preMoneyValuationM', 'Pre-Money ($M)'],
                ['claimedTopDownTamB', 'Top-Down TAM ($B)'],
                ['targetBuyersCount', 'Bottom-Up Buyers (#)'],
                ['annualAcvUsd', 'Bottom-Up ACV ($)'],
                ['baseArrCagrPct', 'Base ARR CAGR (%)'],
                ['baseExitMultiple', 'Base Exit Mult (x)'],
                ['horizonYears', 'Exit Horizon (Yrs)'],
                ['seriesBPreM', 'Series B Pre ($M)'],
              ] as const).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-[10px] font-mono text-[#5E6680] truncate mb-0.5">
                    {label}
                  </label>
                  <input
                    type="text"
                    value={finInputs[key]}
                    onChange={(e) => setFinInputs((prev) => ({ ...prev, [key]: e.target.value }))}
                    placeholder="Unknown"
                    className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 font-mono text-xs text-[#121A2E] focus:bg-white focus:border-[#4A67E8] focus:outline-none"
                  />
                </div>
              ))}
            </div>
          </div>

          {finModel && (
            <>
              {/* Reported vs Calculated Variance Banner */}
              {finModel.variances.length > 0 && (
                <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-[#991B1B]">
                      <AlertTriangle className="h-4 w-4" />
                      Company-Reported vs Independently-Calculated Discrepancy Detected
                    </div>
                    <button
                      type="button"
                      onClick={() => openEvidenceInspector(companyName.split(/\s+/)[0] || '')}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#FCA5A5] bg-white hover:bg-[#0E1A36] hover:text-[#B8C4F5] hover:border-[#4A67E8] px-2.5 py-1 font-mono text-[10px] font-semibold text-[#991B1B] transition-colors"
                    >
                      <FileCheck2 className="h-3 w-3" />
                      Inspect Provenance
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {finModel.variances.map((v) => {
                      const reportedRef = resolveEvidenceRef(
                        [v.metricLabel, 'gross margin', 'deck'],
                        undefined,
                        'founder_provided'
                      );
                      const verifiedRef = resolveEvidenceRef(
                        [v.metricLabel, 'cogs', 'pnl', 'arr'],
                        undefined,
                        'verified_fact'
                      );
                      return (
                        <div
                          key={v.metricKey}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 border border-[#FECACA] px-3 py-2"
                        >
                          <p className="text-xs text-[#7F1D1D] flex-1 min-w-[220px]">{v.explanation}</p>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {reportedRef.evId && (
                              <button
                                type="button"
                                onClick={() => openEvidenceInspector(reportedRef.query)}
                                className="rounded-full border border-[#B8C4F5] bg-[#EEF1FD] hover:bg-[#0E1A36] hover:text-[#B8C4F5] px-2 py-0.5 font-mono text-[9.5px] font-bold text-[#1E3FBF] transition-colors"
                                title="Inspect company-reported claim in Evidence Drawer"
                              >
                                [{reportedRef.evId}]
                              </button>
                            )}
                            {verifiedRef.evId && verifiedRef.evId !== reportedRef.evId && (
                              <button
                                type="button"
                                onClick={() => openEvidenceInspector(verifiedRef.query)}
                                className="rounded-full bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-2 py-0.5 font-mono text-[9.5px] font-bold transition-colors"
                                title="Inspect verified P&L record in Evidence Drawer"
                              >
                                [{verifiedRef.evId}]
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openEvidenceInspector(verifiedRef.query)}
                              className="inline-flex items-center gap-1 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] hover:bg-[#0E1A36] hover:text-[#B8C4F5] hover:border-[#4A67E8] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#991B1B] transition-colors"
                            >
                              <FileCheck2 className="h-2.5 w-2.5" />
                              Inspect Provenance
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Metrics Grid + Formula Inspector */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {finModel.metricList.map((m) => {
                  const selected = inspectedMetricKey === m.key;
                  const metricKeywords: string[] = [m.label, m.key];
                  if (/grossMargin/i.test(m.key)) metricKeywords.push('gross margin', 'cogs', 'inference');
                  if (/revenueGrowth|breakEven/i.test(m.key)) metricKeywords.push('arr', 'revenue');
                  if (/burn|runway/i.test(m.key)) metricKeywords.push('burn', 'cash');
                  if (/nrr|grr/i.test(m.key)) metricKeywords.push('nrr', 'retention');
                  const evRef = resolveEvidenceRef(
                    metricKeywords,
                    undefined,
                    m.provenance === 'company_reported' ? 'founder_provided' : 'verified_fact'
                  );

                  return (
                    <div
                      key={m.key}
                      role="button"
                      tabIndex={0}
                      onClick={() => setInspectedMetricKey(m.key)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setInspectedMetricKey(m.key);
                        }
                      }}
                      className={`text-left rounded-xl border p-3.5 transition cursor-pointer flex flex-col justify-between gap-2 ${
                        selected
                          ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#4A67E8]'
                          : 'dossier-sheet hover:border-[#4A67E8]'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`text-[10px] font-mono uppercase truncate ${
                              selected ? 'text-[#A6ABBC]' : 'text-[#5E6680]'
                            }`}
                          >
                            {m.label}
                          </span>
                        </div>
                        <div className="mt-1 text-lg font-bold font-mono tabular-nums">{m.formatted}</div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
                        <span
                          className={`inline-block rounded-full px-2 py-0.5 font-mono text-[9px] uppercase ${
                            m.provenance === 'independently_calculated'
                              ? selected
                                ? 'bg-[#0E7A55] text-white'
                                : 'bg-[#EBF7F5] text-[#0E7A55]'
                              : m.provenance === 'company_reported'
                                ? 'bg-[#EEF1FD] text-[#1E3FBF]'
                                : 'bg-[#EEF0F5] text-[#5E6680]'
                          }`}
                        >
                          {m.provenance === 'independently_calculated'
                            ? 'Calculated'
                            : m.provenance === 'company_reported'
                              ? 'Reported'
                              : 'Unknown'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEvidenceInspector(evRef.query);
                          }}
                          className={`inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9px] font-semibold transition-colors ${
                            selected
                              ? 'border-[#4A67E8] bg-[#1C2A52] text-[#B8C4F5] hover:bg-[#4A67E8] hover:text-white'
                              : 'border-[#D9DCE5] bg-[#FBFBFC] text-white hover:border-[#4A67E8] hover:bg-[#0E1A36] hover:text-[#B8C4F5]'
                          }`}
                          title="Inspect supporting evidence in Provenance Drawer"
                        >
                          <FileCheck2 className="h-2.5 w-2.5 shrink-0" />
                          <span>{evRef.evId ? `[${evRef.evId}]` : 'Provenance'}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Formula Inspector Box */}
              {inspectedMetricKey && finModel.metrics[inspectedMetricKey] && (() => {
                const inspectedMetric = finModel.metrics[inspectedMetricKey];
                const inspKeywords: string[] = [inspectedMetric.label, inspectedMetric.key];
                if (/grossMargin/i.test(inspectedMetric.key)) inspKeywords.push('gross margin', 'cogs', 'inference');
                if (/revenueGrowth|breakEven/i.test(inspectedMetric.key)) inspKeywords.push('arr', 'revenue');
                if (/burn|runway/i.test(inspectedMetric.key)) inspKeywords.push('burn', 'cash');
                if (/nrr|grr/i.test(inspectedMetric.key)) inspKeywords.push('nrr', 'retention');
                const inspectedEvRef = resolveEvidenceRef(
                  inspKeywords,
                  undefined,
                  inspectedMetric.provenance === 'company_reported' ? 'founder_provided' : 'verified_fact'
                );
                return (
                  <div className="rounded-xl border border-[#B8C4F5] bg-[#EEF1FD] p-4 flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#0E1A36]">
                        <Info className="h-4 w-4 text-[#1E3FBF]" />
                        <span>
                          Formula Inspector: {inspectedMetric.label} ({inspectedMetric.formatted})
                        </span>
                        <button
                          type="button"
                          onClick={() => openEvidenceInspector(inspectedEvRef.query)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-2.5 py-0.5 font-mono text-[9.5px] font-semibold transition-colors"
                        >
                          <FileCheck2 className="h-2.5 w-2.5" />
                          {inspectedEvRef.evId ? `[${inspectedEvRef.evId}] · Inspect Provenance` : 'Inspect Provenance'}
                        </button>
                      </div>
                      <div className="font-mono text-xs text-[#121A2E]">
                        {inspectedMetric.formula}
                      </div>
                      {inspectedMetric.note && (
                        <div className="text-xs text-[#4D5670]">
                          {inspectedMetric.note}
                        </div>
                      )}
                    </div>
                    <div className="font-mono text-[11px] text-[#4D5670] bg-white rounded-lg border border-[#D9DCE5] px-3 py-2">
                      Inputs: {JSON.stringify(inspectedMetric.inputsUsed)}
                    </div>
                  </div>
                );
              })()}

              {/* Institutional SVG Return Waterfall & Dilution Bridge Visual (Above 5x5 Heatmap) */}
              {(() => {
                const capEvRef = resolveEvidenceRef(['arr', 'pnl', 'cogs'], undefined, 'verified_fact');
                return (
                  <FinancialLabVisualCharts
                    capTable={finModel.capTable}
                    scenarios={finModel.scenarios}
                    horizonYears={finModel.sensitivityMatrix.horizonYears}
                    provenanceLabel={capEvRef.evId ? `[${capEvRef.evId}]` : 'Inspect Provenance'}
                    onInspectProvenance={() => openEvidenceInspector(capEvRef.query)}
                  />
                );
              })()}

              {/* 5x5 Sensitivity Matrix Heatmap + Bottom-Up vs Top-Down TAM */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <div className="dossier-sheet rounded-2xl p-5 lg:col-span-2 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                        5×5 Sensitivity Matrix (Exit Multiple × ARR Growth → Net MOIC &amp; Net IRR)
                      </h3>
                      <p className="text-[11px] font-mono text-[#5E6680]">
                        {finModel.sensitivityMatrix.horizonYears}-yr horizon · {finModel.sensitivityMatrix.feeDragPct}% fee drag · {finModel.sensitivityMatrix.carryPct}% carry
                      </p>
                    </div>
                    {finModel.capTable.valid && (
                      <span className="rounded-lg bg-[#EBF7F5] border border-[#9CA8D2] px-2.5 py-1 font-mono text-[11px] text-[#0E7A55]">
                        Exit Own: {finModel.capTable.finalOwnershipPct}% · Invested: ${finModel.capTable.totalFundInvestedM}M
                      </span>
                    )}
                  </div>

                  {finModel.sensitivityMatrix.valid ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono border-collapse">
                        <thead>
                          <tr>
                            <th className="p-2 text-left text-[10px] uppercase text-[#5E6680] border-b border-[#D9DCE5]">
                              Multiple \ CAGR
                            </th>
                            {finModel.sensitivityMatrix.arrGrowthRatesPct.map((g) => (
                              <th
                                key={g}
                                className="p-2 text-center text-[11px] font-bold text-[#121A2E] border-b border-[#D9DCE5]"
                              >
                                {g}% / yr
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {finModel.sensitivityMatrix.rows.map((row, rIdx) => {
                            const mult = finModel.sensitivityMatrix.exitMultiples[rIdx];
                            return (
                              <tr key={mult}>
                                <td className="p-2 font-bold text-[#0E1A36] border-b border-[#EEF0F5]">
                                  {mult}x ARR
                                </td>
                                {row.map((cell) => {
                                  const moic = cell.netMoic ?? 0;
                                  const tone =
                                    moic >= 8
                                      ? 'bg-[#0E1A36] text-[#FBFBFC]'
                                      : moic >= 4.5
                                        ? 'bg-[#0E7A55] text-white'
                                        : moic >= 2.5
                                          ? 'bg-[#EBF7F5] text-[#0E1A36]'
                                          : moic >= 1.2
                                            ? 'bg-[#EEF1FD] text-[#1E3FBF]'
                                            : 'bg-[#FEF2F2] text-[#991B1B]';
                                  return (
                                    <td key={`${mult}-${cell.arrCagrPct}`} className="p-1 border-b border-[#EEF0F5]">
                                      <div className={`rounded-lg px-2 py-2 text-center ${tone}`}>
                                        <div className="font-bold tabular-nums">{cell.netMoic}x Net</div>
                                        <div className="text-[10px] opacity-85 tabular-nums">
                                          {cell.netIrrPct}% IRR
                                        </div>
                                      </div>
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-[#FBFBFC] border border-[#D9DCE5] p-4 text-xs text-[#4D5670]">
                      Matrix unavailable — missing required inputs:{' '}
                      <strong>{finModel.sensitivityMatrix.missingInputs.join(', ')}</strong>.
                    </div>
                  )}
                </div>

                {/* Bottom-Up vs Top-Down Market Sizing Comparator */}
                <div className="dossier-sheet rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                      Bottom-Up vs Top-Down TAM
                    </h3>
                    <span
                      className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold ${
                        finModel.marketSizing.verdict === 'UNSUPPORTED_TOP_DOWN_TAM'
                          ? 'bg-[#FEF2F2] text-[#B91C1C]'
                          : finModel.marketSizing.verdict === 'CREDIBLE'
                            ? 'bg-[#EBF7F5] text-[#0E7A55]'
                            : 'bg-[#EEF1FD] text-[#1E3FBF]'
                      }`}
                    >
                      {finModel.marketSizing.verdict.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                    <div className="rounded-xl bg-[#FBFBFC] border border-[#D9DCE5] p-3">
                      <div className="text-[10px] text-[#5E6680] uppercase">Top-Down Claim</div>
                      <div className="text-base font-bold text-[#121A2E] mt-0.5">
                        {finModel.marketSizing.claimedTopDownTamB !== null
                          ? `$${finModel.marketSizing.claimedTopDownTamB}B`
                          : 'Unknown'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#EBF7F5] border border-[#9CA8D2] p-3">
                      <div className="text-[10px] text-[#0E7A55] uppercase">Bottom-Up TAM</div>
                      <div className="text-base font-bold text-[#0E1A36] mt-0.5">
                        {finModel.marketSizing.bottomUpTamM !== null
                          ? `$${finModel.marketSizing.bottomUpTamM}M`
                          : 'Unknown'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#D9DCE5] p-3">
                      <div className="text-[10px] text-[#5E6680] uppercase">Bottom-Up SAM</div>
                      <div className="text-sm font-bold text-[#121A2E]">
                        {finModel.marketSizing.bottomUpSamM !== null
                          ? `$${finModel.marketSizing.bottomUpSamM}M`
                          : 'Unknown'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white border border-[#D9DCE5] p-3">
                      <div className="text-[10px] text-[#5E6680] uppercase">Inflation Ratio</div>
                      <div className="text-sm font-bold text-[#B91C1C]">
                        {finModel.marketSizing.inflationRatio !== null
                          ? `${finModel.marketSizing.inflationRatio}x`
                          : '—'}
                      </div>
                    </div>
                  </div>
                  <p className="text-xs text-[#3F4863] leading-relaxed">
                    {finModel.marketSizing.explanation}
                  </p>
                </div>
              </div>

              {/* Multi-Round Cap Table Dilution + Sector KPI Scorecard */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="dossier-sheet rounded-2xl p-5 space-y-3">
                  <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                    Multi-Round Cap Table Dilution &amp; Exit Scenarios
                  </h3>
                  {finModel.capTable.valid && (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs font-mono">
                        <thead>
                          <tr className="border-b border-[#D9DCE5] text-[10px] uppercase text-[#5E6680] text-left">
                            <th className="py-1.5">Round</th>
                            <th className="py-1.5">Post-Money</th>
                            <th className="py-1.5">Fund Check</th>
                            <th className="py-1.5">Ownership After</th>
                          </tr>
                        </thead>
                        <tbody>
                          {finModel.capTable.rounds.map((r) => (
                            <tr key={r.roundName} className="border-b border-[#EEF0F5]">
                              <td className="py-2 font-semibold text-[#121A2E]">{r.roundName}</td>
                              <td className="py-2">${r.postMoneyM}M</td>
                              <td className="py-2">${r.fundCheckThisRoundM}M</td>
                              <td className="py-2 font-bold text-[#0E7A55]">{r.ownershipAfterPct}%</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    {finModel.scenarios.map((s) => (
                      <div key={s.id} className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3">
                        <div className="text-[10px] font-mono uppercase text-[#1E3FBF]">{s.label}</div>
                        <div className="text-base font-bold font-mono text-[#121A2E] mt-0.5">
                          {s.netMoic !== null ? `${s.netMoic}x Net` : 'Unknown'}
                        </div>
                        <div className="text-[10px] font-mono text-[#4D5670]">
                          EV {s.exitValuationM !== null ? `$${s.exitValuationM}M` : '—'} · {s.netIrrPct ?? '—'}% IRR
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {finSectorAudit && (
                  <div className="dossier-sheet rounded-2xl p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                          {finSectorAudit.frameworkName} Scorecard
                        </h3>
                        <p className="text-[11px] text-[#5E6680]">{finSectorAudit.valuationBasis}</p>
                      </div>
                      <span className="rounded-full bg-[#FBFBFC] border border-[#D9DCE5] px-2.5 py-1 font-mono text-[10px]">
                        Coverage: {finSectorAudit.coveragePct}%
                      </span>
                    </div>

                    <div className="space-y-1.5">
                      {finSectorAudit.kpiEvaluations.map((k) => (
                        <div
                          key={k.key}
                          className="flex items-center justify-between rounded-lg border border-[#EEF0F5] px-3 py-2 text-xs"
                        >
                          <span className="font-medium text-[#121A2E]">{k.label}</span>
                          <div className="flex items-center gap-2 font-mono">
                            <span className="font-bold">{k.formattedValue}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[9px] uppercase ${
                                k.rating === 'top_quartile'
                                  ? 'bg-[#EBF7F5] text-[#0E7A55]'
                                  : k.rating === 'red_flag'
                                    ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                    : k.rating === 'unknown'
                                      ? 'bg-[#F3F4F6] text-[#6B7280]'
                                      : 'bg-[#EEF1FD] text-[#1E3FBF]'
                              }`}
                            >
                              {k.rating.replace(/_/g, ' ')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="pt-1">
                      <div className="text-[10px] font-mono uppercase text-[#1E3FBF] font-semibold mb-1.5">
                        Dynamic Sector Founder Diligence Questions
                      </div>
                      <ul className="space-y-1 text-xs text-[#3F4863] list-disc pl-4">
                        {finSectorAudit.founderDiligenceQuestions.slice(0, 4).map((q, i) => (
                          <li key={i}>{q}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: HYPOTHESES, 6-PERSPECTIVE VIRTUAL IC & MEMO STUDIO             */}
      {/* ===================================================================== */}
      {activeTab === 'ic_memo' && (
        <div className="space-y-5">
          {/* Hypothesis Ledger */}
          <div className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                  Falsifiable Investment Hypothesis Ledger
                </h2>
                <p className="text-xs text-[#4D5670]">
                  Persisted per tenant organisation and mirrored to Org Memory. Explicitly tracks untested, validated, weakened, and falsified theses.
                </p>
              </div>
              <button
                type="button"
                disabled={icLoading}
                onClick={() => void handleGenerateVirtualIc({ silent: false })}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-4 py-2.5 text-xs font-semibold border border-[#4A67E8]"
              >
                {icLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#8EA2F7]" />
                ) : (
                  <Sparkles className="h-4 w-4 text-[#8EA2F7]" />
                )}
                {icLoading
                  ? 'Simulating 6-Lens IC...'
                  : virtualIc
                    ? 'Refresh 6-Perspective Virtual IC & Memo Studio'
                    : 'Run 6-Perspective Virtual IC & Memo Studio'}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {hypotheses.map((h) => (
                <div key={h.id} className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] uppercase text-[#1E3FBF] font-bold">
                      {h.companyName} · {h.category}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {h.varianceClassification && (
                        <span className="rounded bg-white border border-[#D9DCE5] px-1.5 py-0.5 font-mono text-[9px] uppercase text-[#3F4863]">
                          {h.varianceClassification.replace(/_/g, ' ')}
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${
                          h.status === 'validated'
                            ? 'bg-[#EBF7F5] text-[#0E7A55]'
                            : h.status === 'falsified'
                              ? 'bg-[#FEF2F2] text-[#B91C1C]'
                              : h.status === 'weakened'
                                ? 'bg-[#EEF1FD] text-[#1E3FBF]'
                                : 'bg-white text-[#4D5670] border border-[#D9DCE5]'
                        }`}
                      >
                        {h.status}
                      </span>
                    </div>
                  </div>
                  <div className="text-sm font-semibold text-[#121A2E]">{h.title}</div>
                  <p className="text-xs text-[#3F4863]">{h.statement}</p>
                  <div className="text-[11px] text-[#5E6680]">
                    <strong>Falsification Criteria:</strong> {h.falsificationCriteria}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(['untested', 'validated', 'weakened', 'falsified'] as HypothesisStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleUpdateHypothesisStatus(h.id, st)}
                        className={`rounded-md px-2 py-1 font-mono text-[10px] uppercase border ${
                          h.status === st
                            ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#0E1A36]'
                            : 'bg-white text-[#4D5670] border-[#D9DCE5] hover:border-[#4A67E8]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateHypothesis} className="rounded-xl border border-[#D9DCE5] bg-white p-4 space-y-2.5">
              <div className="font-mono text-[10px] uppercase font-semibold text-[#1E3FBF]">
                + Register New Falsifiable Hypothesis for {companyName}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  value={newHypTitle}
                  onChange={(e) => setNewHypTitle(e.target.value)}
                  placeholder="Hypothesis title (e.g. Hospital EHR lock-in drives GRR >= 92%)"
                  className={`${inputCls} sm:col-span-2`}
                />
                <select
                  value={newHypCategory}
                  onChange={(e) => setNewHypCategory(e.target.value as HypothesisCategory)}
                  className={inputCls}
                >
                  <option value="unit_economics">Unit Economics</option>
                  <option value="market">Market</option>
                  <option value="moat">Moat</option>
                  <option value="gtm">GTM</option>
                  <option value="team">Team</option>
                  <option value="exit">Exit</option>
                </select>
              </div>
              <input
                value={newHypStatement}
                onChange={(e) => setNewHypStatement(e.target.value)}
                placeholder="Explicit testable thesis statement..."
                className={inputCls}
              />
              <div className="flex flex-wrap gap-2">
                <input
                  value={newHypFalsification}
                  onChange={(e) => setNewHypFalsification(e.target.value)}
                  placeholder="Exact falsification threshold (what disproves this?)"
                  className={`${inputCls} flex-1`}
                />
                <button
                  type="submit"
                  className="rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-4 py-2 text-xs font-semibold"
                >
                  Persist Hypothesis
                </button>
              </div>
            </form>
          </div>

          {/* Auto-Hydrating State for 6-Perspective Virtual IC & Memo Studio */}
          {icLoading && !virtualIc && (
            <div className="rounded-2xl border-2 border-[#4A67E8] bg-[#0E1A36] text-[#FBFBFC] p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-[#8EA2F7] shrink-0 mt-0.5" />
                <div>
                  <div className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#B8C4F5]">
                    Hydrating 6-Lens Virtual IC &amp; 8-Section Memo Studio
                  </div>
                  <p className="text-xs text-[#D3D6DE] mt-0.5">
                    Generating Growth, Downside, Technical, Market, Portfolio Construction &amp; Commercial Operator critiques for <strong>{companyName}</strong>…
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-[#1C2A52] border border-[#4A67E8]/60 px-3 py-1 font-mono text-[10px] text-[#B8C4F5]">
                AI-Simulated · Human Gate Enforced
              </span>
            </div>
          )}

          {/* 6-Perspective Adversarial Virtual IC */}
          {virtualIc && (
            <div className="space-y-4">
              <div className="rounded-xl border-2 border-[#4A67E8] bg-[#0E1A36] text-[#FBFBFC] p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert className="h-5 w-5 text-[#8EA2F7] shrink-0 mt-0.5" />
                  <div>
                    <div className="font-mono text-[11px] font-bold uppercase text-[#B8C4F5]">
                      Governance Guardrail · AI-Simulated IC Perspective Only
                    </div>
                    <p className="text-xs text-[#D3D6DE] mt-0.5">{virtualIc.governanceBanner}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEvidenceInspector(companyName.split(/\s+/)[0] || '')}
                    className="inline-flex items-center gap-1 rounded-full bg-[#FBFBFC] hover:bg-[#4A67E8] text-white px-2.5 py-1 font-mono text-[10px] font-bold transition-colors"
                  >
                    <FileCheck2 className="h-3 w-3" />
                    Inspect Provenance
                  </button>
                  <span className="rounded-full bg-[#1C2A52] border border-[#4A67E8] px-3 py-1 font-mono text-[10px] font-bold text-[#B8C4F5]">
                    GATE: {virtualIc.humanApprovalGate.status.replace(/_/g, ' ')}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                {virtualIc.perspectives.map((p) => (
                  <div key={p.id} className="dossier-sheet rounded-2xl p-4 flex flex-col justify-between gap-2.5">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded bg-[#EEF1FD] border border-[#B8C4F5] px-2 py-0.5 font-mono text-[9px] font-bold text-[#1E3FBF]">
                          {p.badge}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                            p.stance === 'SUPPORTIVE'
                              ? 'bg-[#EBF7F5] text-[#0E7A55]'
                              : p.stance === 'CONCERNED'
                                ? 'bg-[#FEF2F2] text-[#B91C1C]'
                                : 'bg-[#EEF1FD] text-[#1E3FBF]'
                          }`}
                        >
                          {p.stance} · {p.convictionScore}/100
                        </span>
                      </div>
                      <h3 className="font-serif text-base font-semibold text-[#121A2E]">{p.title}</h3>
                      <p className="text-xs text-[#3F4863]">{p.thesisSummary}</p>
                      <ul className="space-y-1 text-[11px] text-[#121A2E] list-disc pl-4">
                        {p.keyPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2">
                      <div className="rounded-lg bg-[#FBFBFC] border border-[#D9DCE5] p-2.5 text-[11px]">
                        <div className="font-mono text-[9px] uppercase text-[#1E3FBF] font-bold">
                          Challenge Question
                        </div>
                        <div className="text-[#121A2E] mt-0.5">{p.challengeQuestions[0]}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {p.citedEvidenceIds.length > 0 ? (
                          p.citedEvidenceIds.map((evId) => (
                            <button
                              key={evId}
                              type="button"
                              onClick={() => openEvidenceInspector(evId)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#0E1A36] hover:bg-[#1F2845] text-[#B8C4F5] px-2 py-0.5 font-mono text-[9.5px] font-semibold transition-colors"
                              title="Inspect cited evidence in Provenance Drawer"
                            >
                              <FileCheck2 className="h-2.5 w-2.5" />
                              [{evId}]
                            </button>
                          ))
                        ) : (
                          <button
                            type="button"
                            onClick={() => openEvidenceInspector(companyName.split(/\s+/)[0] || '')}
                            className="inline-flex items-center gap-1 rounded-full border border-[#D9DCE5] bg-[#FBFBFC] hover:bg-[#0E1A36] hover:text-[#B8C4F5] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#4D5670] transition-colors"
                          >
                            <FileCheck2 className="h-2.5 w-2.5" />
                            Inspect Provenance
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Section-by-Section Memo Studio + 8 Export Formats */}
          {memoSections.length > 0 && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="dossier-sheet rounded-2xl p-5 lg:col-span-2 space-y-4">
                <div>
                  <h3 className="font-serif text-xl font-semibold text-[#121A2E]">
                    Section-by-Section Investment Memo Studio
                  </h3>
                  <p className="text-xs text-[#4D5670]">
                    Edit any section inline or regenerate a single section with a custom partner directive without disturbing your edits elsewhere.
                  </p>
                </div>

                <div className="space-y-3">
                  {memoSections.map((sec) => (
                    <div key={sec.id} className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3.5 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 text-[#1E3FBF]" />
                          <span className="text-xs font-bold text-[#121A2E]">{sec.title}</span>
                          <span className="font-mono text-[10px] text-[#5E6680]">v{sec.version}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={sectionDirectives[sec.id] || ''}
                            onChange={(e) =>
                              setSectionDirectives((prev) => ({ ...prev, [sec.id]: e.target.value }))
                            }
                            placeholder="Optional focus directive..."
                            className="rounded border border-[#D9DCE5] bg-white px-2 py-1 text-[11px] w-40"
                          />
                          <button
                            type="button"
                            disabled={regenLoadingId === sec.id}
                            onClick={() => void handleRegenerateSection(sec.id)}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-2.5 py-1 text-[11px] font-semibold"
                          >
                            <RefreshCw className={`h-3 w-3 ${regenLoadingId === sec.id ? 'animate-spin' : ''}`} />
                            Regenerate
                          </button>
                        </div>
                      </div>
                      <textarea
                        rows={4}
                        value={sec.content}
                        onChange={(e) =>
                          setMemoSections((prev) =>
                            prev.map((s) => (s.id === sec.id ? { ...s, content: e.target.value } : s))
                          )
                        }
                        className="w-full rounded-lg border border-[#D9DCE5] bg-white p-2.5 font-mono text-[11px] text-[#121A2E] focus:border-[#4A67E8] focus:outline-none"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* 8 Export Formats Panel */}
              <div className="dossier-sheet rounded-2xl p-5 space-y-3 h-fit">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
                    8 Institutional Export Formats
                  </h3>
                  <p className="text-xs text-[#4D5670]">
                    All 8 formats are derived deterministically from one verified Deal Digital Twin.
                  </p>
                </div>

                <div className="space-y-1.5">
                  {EXPORT_FORMATS.map((fmt) => (
                    <button
                      key={fmt.id}
                      type="button"
                      onClick={() => void handleSelectExportFormat(fmt.id)}
                      className={`w-full text-left rounded-xl border px-3 py-2 transition ${
                        selectedExportFormat === fmt.id
                          ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#4A67E8]'
                          : 'bg-[#FBFBFC] text-[#121A2E] border-[#D9DCE5] hover:border-[#4A67E8]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span>{fmt.label}</span>
                        <span className="font-mono text-[9px] opacity-75">{fmt.audience}</span>
                      </div>
                    </button>
                  ))}
                </div>

                {exportPreview && (
                  <div className="space-y-2 pt-2 border-t border-[#D9DCE5]">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold text-[#1E3FBF]">
                        {exportPreview.filename}
                      </span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            void navigator.clipboard.writeText(exportPreview.markdown);
                            onNotify(`Copied ${exportPreview.label} markdown.`, 'info');
                          }}
                          className="inline-flex items-center gap-1 rounded border border-[#D9DCE5] bg-white px-2 py-1 text-[10px] font-semibold"
                        >
                          <Copy className="h-3 w-3" /> Copy
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadExport}
                          className="inline-flex items-center gap-1 rounded bg-[#4A67E8] text-white px-2.5 py-1 text-[10px] font-bold"
                        >
                          <Download className="h-3 w-3" /> .md
                        </button>
                      </div>
                    </div>
                    <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 font-mono text-[10px] text-[#121A2E]">
                      {exportPreview.markdown}
                    </pre>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 4: PORTFOLIO INTERVENTIONS & ANTI-HINDSIGHT RETROSPECTIVES        */}
      {/* ===================================================================== */}
      {activeTab === 'portfolio_ops' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Portfolio Intervention Tracker */}
          <div className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                Portfolio Intervention Tracker
              </h2>
              <p className="text-xs text-[#4D5670]">
                Track concrete partner interventions separated by <strong>Thesis Drift</strong> vs <strong>Operating Variance</strong> with owner accountability and verified outcomes.
              </p>
            </div>

            <div className="space-y-2.5">
              {interventions.map((iv) => (
                <div key={iv.id} className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase text-[#1E3FBF]">
                      {iv.companyName} · {iv.driftVsVariance.replace(/_/g, ' ')}
                    </span>
                    <span className="rounded-full bg-white border border-[#D9DCE5] px-2 py-0.5 font-mono text-[10px] uppercase font-semibold">
                      {iv.status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#121A2E]">{iv.title}</div>
                  <div className="text-xs text-[#3F4863]">
                    <strong>Owner:</strong> {iv.owner} · <strong>Target:</strong> {iv.targetDate}
                  </div>
                  <div className="text-xs text-[#3F4863]">
                    <strong>Expected:</strong> {iv.expectedImpact}
                  </div>
                  {iv.observedOutcome && (
                    <div className="rounded bg-[#EBF7F5] px-2.5 py-1.5 text-xs text-[#0E7A55]">
                      <strong>Verified Outcome:</strong> {iv.observedOutcome}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(['planned', 'in_progress', 'delivered', 'verified_outcome'] as InterventionStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => void handleAdvanceIntervention(iv.id, st)}
                        className={`rounded px-2 py-1 font-mono text-[10px] uppercase border ${
                          iv.status === st
                            ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#0E1A36]'
                            : 'bg-white text-[#4D5670] border-[#D9DCE5]'
                        }`}
                      >
                        {st.replace(/_/g, ' ')}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateIntervention} className="rounded-xl border border-[#D9DCE5] bg-white p-4 space-y-2">
              <div className="font-mono text-[10px] font-bold uppercase text-[#1E3FBF]">
                + Log Partner Intervention
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={ivCompany}
                  onChange={(e) => setIvCompany(e.target.value)}
                  placeholder="Portfolio company"
                  className={inputCls}
                />
                <select
                  value={ivType}
                  onChange={(e) => setIvType(e.target.value as 'thesis_drift' | 'operating_variance')}
                  className={inputCls}
                >
                  <option value="thesis_drift">Thesis Drift (Structural)</option>
                  <option value="operating_variance">Operating Variance (Tactical)</option>
                </select>
              </div>
              <input
                value={ivTitle}
                onChange={(e) => setIvTitle(e.target.value)}
                placeholder="Intervention action (e.g. Introduce VP Enterprise Sales / Enforce GM floor)"
                className={inputCls}
              />
              <input
                value={ivOwner}
                onChange={(e) => setIvOwner(e.target.value)}
                placeholder="Responsible Partner Owner"
                className={inputCls}
              />
              <input
                value={ivExpected}
                onChange={(e) => setIvExpected(e.target.value)}
                placeholder="Expected measurable impact"
                className={inputCls}
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3.5 py-2 text-xs font-semibold"
              >
                Create Intervention
              </button>
            </form>
          </div>

          {/* Anti-Hindsight Decision Retrospective */}
          <div className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                Investment Decision Retrospective (Anti-Hindsight Guard)
              </h2>
              <p className="text-xs text-[#4D5670]">
                Explicitly decouples <strong>Decision Process Quality at underwriting time</strong> from <strong>eventual financial outcome</strong> to avoid confusing lucky breaks with rigor or unlucky misses with poor underwriting.
              </p>
            </div>

            <div className="space-y-3">
              {retrospectives.map((r) => (
                <div key={r.id} className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-serif text-base font-semibold text-[#121A2E]">
                      {r.companyName} ({r.decisionMade})
                    </span>
                    <span className="rounded-full bg-[#0E1A36] text-[#B8C4F5] px-2.5 py-0.5 font-mono text-[10px] font-bold">
                      {r.quadrantLabel}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                    <div className="rounded-lg bg-white border border-[#D9DCE5] p-2">
                      <div className="text-[9px] uppercase text-[#5E6680]">Process Quality</div>
                      <div className="font-bold text-[#121A2E]">{r.processQualityScore}/100</div>
                    </div>
                    <div className="rounded-lg bg-white border border-[#D9DCE5] p-2">
                      <div className="text-[9px] uppercase text-[#5E6680]">Outcome</div>
                      <div className="font-bold text-[#121A2E]">{r.outcomeStatus}</div>
                    </div>
                    <div className="rounded-lg bg-white border border-[#D9DCE5] p-2">
                      <div className="text-[9px] uppercase text-[#5E6680]">MOIC</div>
                      <div className="font-bold text-[#121A2E]">
                        {r.realizedOrCurrentMoic !== null ? `${r.realizedOrCurrentMoic}x` : 'Pending'}
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#EEF1FD] border border-[#B8C4F5] p-2.5 text-[11px] text-[#4D5670]">
                    {r.hindsightBiasGuardNote}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleCreateRetrospective} className="rounded-xl border border-[#D9DCE5] bg-white p-4 space-y-2">
              <div className="font-mono text-[10px] font-bold uppercase text-[#1E3FBF]">
                + Record Anti-Hindsight Decision Retrospective
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={retCompany}
                  onChange={(e) => setRetCompany(e.target.value)}
                  placeholder="Company name"
                  className={inputCls}
                />
                <select
                  value={retDecision}
                  onChange={(e) =>
                    setRetDecision(e.target.value as DecisionRetrospective['decisionMade'])
                  }
                  className={inputCls}
                >
                  <option value="INVESTED">INVESTED</option>
                  <option value="PASSED">PASSED</option>
                  <option value="FOLLOWED_ON">FOLLOWED ON</option>
                  <option value="DECLINED_BRIDGE">DECLINED BRIDGE</option>
                </select>
              </div>
              <input
                value={retThesis}
                onChange={(e) => setRetThesis(e.target.value)}
                placeholder="Original underwriting thesis snapshot (as of decision date)"
                className={inputCls}
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[9px] font-mono uppercase text-[#5E6680]">Process Quality (0-100)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={retProcessScore}
                    onChange={(e) => setRetProcessScore(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[9px] font-mono uppercase text-[#5E6680]">Outcome Status</label>
                  <select
                    value={retOutcome}
                    onChange={(e) => setRetOutcome(e.target.value as RetrospectiveOutcomeStatus)}
                    className={inputCls}
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="OUTPERFORMING">OUTPERFORMING</option>
                    <option value="ON_TRACK">ON TRACK</option>
                    <option value="UNDERPERFORMING">UNDERPERFORMING</option>
                    <option value="WRITTEN_OFF">WRITTEN OFF</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[9px] font-mono uppercase text-[#5E6680]">Current/Realized MOIC</label>
                  <input
                    value={retMoic}
                    onChange={(e) => setRetMoic(e.target.value)}
                    placeholder="e.g. 2.4"
                    className={inputCls}
                  />
                </div>
              </div>
              <input
                value={retLesson}
                onChange={(e) => setRetLesson(e.target.value)}
                placeholder="Procedural lesson to commit to Institutional Org Memory..."
                className={inputCls}
              />
              <button
                type="submit"
                className="rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3.5 py-2 text-xs font-semibold"
              >
                Save Retrospective &amp; Mirror Lesson
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 5: THESISRADAR HANDOFF INBOX & FEEDBACK SYNC                      */}
      {/* ===================================================================== */}
      {activeTab === 'handoff' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                  ThesisRadar Handoff Inbox (ascension-handoff-1.0)
                </h2>
                <p className="text-xs text-[#4D5670]">
                  Import sourcing packets directly into MeridianVC deal twins, evidence records &amp; initial hypotheses with zero duplicate research.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleImportHandoff(SAMPLE_THESISRADAR_PACKET)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E1A36] text-[#FBFBFC] px-3 py-2 text-xs font-semibold border border-[#4A67E8]"
                >
                  <GitBranch className="h-3.5 w-3.5 text-[#8EA2F7]" />
                  Import Sample Packet
                </button>
                <button
                  type="button"
                  onClick={() => setShowCustomPacketEditor((v) => !v)}
                  className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] px-3 py-2 text-xs font-semibold"
                >
                  {showCustomPacketEditor ? 'Hide JSON' : 'Paste JSON'}
                </button>
              </div>
            </div>

            {showCustomPacketEditor && (
              <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 space-y-2">
                <textarea
                  rows={8}
                  value={customPacketJson}
                  onChange={(e) => setCustomPacketJson(e.target.value)}
                  className="w-full rounded-lg border border-[#D9DCE5] bg-white p-2 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    try {
                      const parsed = JSON.parse(customPacketJson);
                      void handleImportHandoff(parsed);
                    } catch {
                      onNotify('Invalid JSON in handoff packet editor.', 'warn');
                    }
                  }}
                  className="rounded-lg bg-[#4A67E8] text-white px-3 py-1.5 text-xs font-bold"
                >
                  Import JSON Packet
                </button>
              </div>
            )}

            <div className="space-y-3">
              {handoffInbox.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D9DCE5] bg-[#FBFBFC] p-6 text-center text-xs text-[#5E6680]">
                  No ThesisRadar packets imported yet for this organisation. Click &ldquo;Import Sample Packet&rdquo; to test full twin &amp; evidence conversion.
                </div>
              ) : (
                handoffInbox.map((item) => (
                  <div
                    key={item.packet.packetId}
                    className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#121A2E]">{item.packet.companyName}</div>
                        <div className="font-mono text-[10px] text-[#5E6680]">
                          {item.packet.packetId} · {item.packet.sector} · Match {item.packet.thesisMatchScore}/100 · Conf {item.packet.researchConfidence}/100
                        </div>
                      </div>
                      <span className="rounded-full bg-[#0E1A36] text-[#B8C4F5] px-2.5 py-0.5 font-mono text-[10px] uppercase">
                        {item.currentStatus.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <p className="text-xs text-[#3F4863]">{item.packet.pitchSummary}</p>
                    <div className="flex flex-wrap gap-2 font-mono text-[10px] text-[#0E7A55]">
                      <span>Entity Twin: {item.entityId}</span>
                      <span>· {item.evidenceIds.length} Signals Imported</span>
                      <span>· {item.hypothesisIds.length} Hypotheses Seeded</span>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCompanyName(item.packet.companyName);
                          setSector(item.packet.sector);
                          setStage(item.packet.stage);
                          setActiveEntityId(item.entityId);
                          setFbPacketId(item.packet.packetId);
                          setFbCompanyName(item.packet.companyName);
                          setVirtualIc(null);
                          setMemoSections([]);
                          setExportPreview(null);
                          autoHydratedIcKeyRef.current = null;
                          onNotify(`Switched studio focus to ${item.packet.companyName}.`, 'info');
                        }}
                        className="rounded-lg border border-[#D9DCE5] bg-white px-2.5 py-1 text-[11px] font-semibold hover:border-[#4A67E8]"
                      >
                        Focus in Studio
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Feedback Sync back to ThesisRadar */}
          <div className="dossier-sheet rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="font-serif text-xl font-semibold text-[#121A2E]">
                Structured Feedback Sync → ThesisRadar
              </h2>
              <p className="text-xs text-[#4D5670]">
                Closes the sourcing-to-diligence loop with structured status feedback, missing evidence requests, and optional SSRF-hardened HMAC webhook forwarding.
              </p>
            </div>

            <form onSubmit={handleSendFeedback} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Packet ID</label>
                  <input
                    value={fbPacketId}
                    onChange={(e) => setFbPacketId(e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Company Name</label>
                  <input
                    value={fbCompanyName}
                    onChange={(e) => setFbCompanyName(e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Feedback Status</label>
                <select
                  value={fbStatus}
                  onChange={(e) => setFbStatus(e.target.value as MeridianFeedbackStatus)}
                  className={inputCls}
                >
                  <option value="progressed">progressed — Advancing in MeridianVC Diligence</option>
                  <option value="rejected">rejected — Passed after Quantitative Diligence</option>
                  <option value="thesis_mismatch">thesis_mismatch — Outside Current Fund Mandate</option>
                  <option value="missing_evidence">missing_evidence — Request Additional Sourcing Proof</option>
                  <option value="mandate_update">mandate_update — Recalibrate ThesisRadar Filters</option>
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">Structured Reason</label>
                <textarea
                  rows={3}
                  value={fbReason}
                  onChange={(e) => setFbReason(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-[10px] font-mono uppercase text-[#5E6680] mb-1">
                  Missing Evidence Items (comma-separated, optional)
                </label>
                <input
                  value={fbMissingEvidence}
                  onChange={(e) => setFbMissingEvidence(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                <input
                  value={fbWebhookUrl}
                  onChange={(e) => setFbWebhookUrl(e.target.value)}
                  placeholder="Optional HTTPS ThesisRadar webhook URL"
                  className={`${inputCls} sm:col-span-2`}
                />
                <label className="flex items-center gap-1.5 text-xs text-[#4D5670]">
                  <input
                    type="checkbox"
                    checked={fbDryRun}
                    onChange={(e) => setFbDryRun(e.target.checked)}
                  />
                  Dry-Run (Signed)
                </label>
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-xl bg-[#0E1A36] text-[#FBFBFC] px-4 py-2.5 text-xs font-semibold border border-[#4A67E8]"
              >
                <Send className="h-3.5 w-3.5 text-[#8EA2F7]" />
                Record &amp; Sync Feedback to ThesisRadar
              </button>
            </form>

            {handoffFeedback.length > 0 && (
              <div className="space-y-2 border-t border-[#D9DCE5] pt-3">
                <div className="font-mono text-[10px] uppercase font-bold text-[#1E3FBF]">
                  Synced Feedback Log ({handoffFeedback.length})
                </div>
                {handoffFeedback.slice(0, 5).map((f) => (
                  <div key={f.id} className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-mono text-[10px]">
                      <span className="font-bold text-[#121A2E]">
                        {f.companyName} · {f.status.toUpperCase()}
                      </span>
                      <span className="text-[#0E7A55]">{f.webhookStatus}</span>
                    </div>
                    <p className="text-[#3F4863]">{f.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
