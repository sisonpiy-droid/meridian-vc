'use client';

// MeridianVC — Project Ascension V4
// Institutional Memory 2.0 — 6-Type Fund Knowledge Graph + Anti-Hindsight Historical Q&A
// Client-safe (zero node:* imports). Wired to GET/POST /api/institutional-memory/graph
// and POST /api/institutional-memory.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookMarked,
  Clock,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
} from 'lucide-react';

type KnowledgeNodeType = 'sector' | 'company' | 'assumption' | 'decision' | 'person' | 'outcome';

interface KnowledgeNodeView {
  id: string;
  nodeType: KnowledgeNodeType;
  label: string;
  summary: string;
  sourceDocId?: string;
  decisionDate?: string;
  restrictedRoomId?: string;
}

interface KnowledgeEdgeView {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  edgeType: string;
  citation: string;
}

interface KnowledgeGraphPayload {
  orgId: string;
  builtAt: string;
  nodes: KnowledgeNodeView[];
  edges: KnowledgeEdgeView[];
  countsByType: Record<KnowledgeNodeType, number>;
  accessibleMemoryEntriesCount: number;
  accessibleDecisionRecordsCount: number;
  aclEnforced: true;
}

interface CitedDecisionTimeRecordView {
  documentId: string;
  companyName: string;
  sector: string;
  stage: string;
  decisionDate: string;
  decisionTimeSnapshot: {
    originalDecisionVerbatim: string;
    assumptionsAtEntry: string[];
    sourceFileName?: string;
  };
  postDecisionReality: {
    outcomeTag: string;
    postDecisionAnnotations: Array<{
      addedAt: string;
      addedBy: string;
      lessonLearned: string;
      outcomeUpdate?: string;
    }>;
    diligenceBlindSpots: string[];
  };
  relevanceScore: number;
  matchedTerms: string[];
}

interface InstitutionalMemoryQaPayload {
  question: string;
  answeredAt: string;
  orgId: string;
  sufficiencyStatus:
    | 'no_accessible_data'
    | 'insufficient_sample_for_pattern'
    | 'sufficient_for_synthesis';
  canGeneralizePattern: boolean;
  minimumSampleRequiredForPattern: number;
  matchedAccessibleRecordsCount: number;
  totalAccessibleRecordsCount: number;
  answerSummary: string;
  hindsightBiasGuardNote: string;
  generalizationGuardNote: string | null;
  citedRecords: CitedDecisionTimeRecordView[];
  recurringPatterns: Array<{ pattern: string; supportingDocumentIds: string[]; count: number }>;
  blindSpotsIdentified: Array<{
    blindSpot: string;
    companyName: string;
    documentId: string;
    decisionDate: string;
  }>;
}

const NODE_TYPE_META: Record<
  KnowledgeNodeType,
  { label: string; col: number; fill: string; stroke: string; badge: string }
> = {
  sector: {
    label: 'Sector',
    col: 0,
    fill: '#FBFBFC',
    stroke: '#1E3FBF',
    badge: 'bg-[#FBFBFC] text-[#1E3FBF] border-[#D9DCE5]',
  },
  company: {
    label: 'Company',
    col: 1,
    fill: '#0E1A36',
    stroke: '#2447E0',
    badge: 'bg-[#0E1A36] text-[#FBFBFC] border-[#0E1A36]',
  },
  assumption: {
    label: 'Assumption',
    col: 2,
    fill: '#EFF6FF',
    stroke: '#1D4ED8',
    badge: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  decision: {
    label: 'Decision',
    col: 3,
    fill: '#EEF1FD',
    stroke: '#B45309',
    badge: 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]',
  },
  person: {
    label: 'Person',
    col: 4,
    fill: '#F5F3FF',
    stroke: '#6D28D9',
    badge: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  },
  outcome: {
    label: 'Outcome',
    col: 5,
    fill: '#EBF7F5',
    stroke: '#0E7A55',
    badge: 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]',
  },
};

const ALL_NODE_TYPES: KnowledgeNodeType[] = [
  'sector',
  'company',
  'assumption',
  'decision',
  'person',
  'outcome',
];

interface InstitutionalMemoryV4ViewProps {
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

export function InstitutionalMemoryV4View({ onNotify }: InstitutionalMemoryV4ViewProps) {
  const [graph, setGraph] = useState<KnowledgeGraphPayload | null>(null);
  const [loadingGraph, setLoadingGraph] = useState(false);
  const [filterSector, setFilterSector] = useState('');
  const [filterCompany, setFilterCompany] = useState('');
  const [activeNodeTypeFilter, setActiveNodeTypeFilter] = useState<'all' | KnowledgeNodeType>('all');

  // Anti-Hindsight Historical Q&A
  const [question, setQuestion] = useState('');
  const [minSampleSize, setMinSampleSize] = useState(3);
  const [asking, setAsking] = useState(false);
  const [qaResult, setQaResult] = useState<InstitutionalMemoryQaPayload | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Import Verbatim Historical Decision Form
  const [showImport, setShowImport] = useState(false);
  const [impCompany, setImpCompany] = useState('');
  const [impSector, setImpSector] = useState('Consumer / D2C');
  const [impStage, setImpStage] = useState('Seed');
  const [impDecisionDate, setImpDecisionDate] = useState(new Date().toISOString().slice(0, 10));
  const [impOutcomeTag, setImpOutcomeTag] = useState('invested');
  const [impVerbatim, setImpVerbatim] = useState('');
  const [impAssumptions, setImpAssumptions] = useState('');
  const [impBlindSpots, setImpBlindSpots] = useState('');
  const [importing, setImporting] = useState(false);

  const loadGraph = useCallback(async () => {
    setLoadingGraph(true);
    setErrorMsg(null);
    try {
      const params = new URLSearchParams();
      if (filterSector.trim()) params.set('sector', filterSector.trim());
      if (filterCompany.trim()) params.set('companyName', filterCompany.trim());
      const qs = params.toString() ? `?${params.toString()}` : '';
      const res = await fetch(`/api/institutional-memory/graph${qs}`, { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as KnowledgeGraphPayload & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to load Fund Knowledge Graph.');
        return;
      }
      setGraph(data);
    } catch {
      setErrorMsg('Network error fetching /api/institutional-memory/graph.');
    } finally {
      setLoadingGraph(false);
    }
  }, [filterSector, filterCompany]);

  useEffect(() => {
    void loadGraph();
    const onAuthChanged = () => {
      void loadGraph();
    };
    window.addEventListener('ascension:auth-changed', onAuthChanged);
    return () => window.removeEventListener('ascension:auth-changed', onAuthChanged);
  }, [loadGraph]);

  const handleAskQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setAsking(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/institutional-memory/graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: question.trim(),
          sector: filterSector.trim() || undefined,
          companyName: filterCompany.trim() || undefined,
          minSampleSizeForPattern: minSampleSize,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as InstitutionalMemoryQaPayload & {
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Historical Q&A failed.');
        return;
      }
      setQaResult(data);
    } catch {
      setErrorMsg('Network error running Institutional Memory Q&A.');
    } finally {
      setAsking(false);
    }
  };

  const handleImportHistoricalRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impCompany.trim() || !impVerbatim.trim()) return;
    setImporting(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/institutional-memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          artifactType: 'historical_memo',
          companyName: impCompany.trim(),
          sector: impSector.trim(),
          stage: impStage.trim(),
          decisionDate: impDecisionDate,
          outcomeTag: impOutcomeTag,
          title: `${impCompany.trim()} — Historical IC Record (${impDecisionDate})`,
          originalDecisionVerbatim: impVerbatim.trim(),
          fullText: impVerbatim.trim(),
          keyAssumptionsAtEntry: impAssumptions
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
          diligenceBlindSpots: impBlindSpots
            .split('\n')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(
          data.error || 'Sign in as Analyst/Partner to archive immutable historical IC records.'
        );
        return;
      }
      setImpCompany('');
      setImpVerbatim('');
      setImpAssumptions('');
      setImpBlindSpots('');
      setShowImport(false);
      await loadGraph();
      onNotify?.('Archived verbatim historical IC record into Institutional Memory 2.0.', 'success');
    } finally {
      setImporting(false);
    }
  };

  const visibleNodes = useMemo(() => {
    if (!graph) return [];
    if (activeNodeTypeFilter === 'all') return graph.nodes;
    return graph.nodes.filter((n) => n.nodeType === activeNodeTypeFilter);
  }, [graph, activeNodeTypeFilter]);

  // Compact 6-column SVG overview
  const svgGraph = useMemo(() => {
    const nodes = graph?.nodes.slice(0, 36) ?? [];
    const buckets: Record<number, KnowledgeNodeView[]> = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [] };
    for (const n of nodes) {
      buckets[NODE_TYPE_META[n.nodeType].col].push(n);
    }
    const maxRows = Math.max(1, ...Object.values(buckets).map((b) => b.length));
    const colW = 180;
    const nodeW = 152;
    const nodeH = 48;
    const rowGap = 64;
    const padX = 16;
    const padY = 40;
    const width = padX * 2 + colW * 6;
    const height = Math.max(200, padY + maxRows * rowGap + 20);
    const pos = new Map<string, { x: number; y: number; node: KnowledgeNodeView }>();
    for (let c = 0; c < 6; c++) {
      buckets[c].forEach((n, r) => {
        pos.set(n.id, { x: padX + c * colW, y: padY + r * rowGap, node: n });
      });
    }
    return { width, height, nodeW, nodeH, colW, padX, pos, nodes };
  }, [graph]);

  return (
    <div className="space-y-6">
      {/* Masthead */}
      <section className="rounded-2xl bg-[#0E1A36] border border-[#1C233D] p-6 text-[#FBFBFC] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2A3A66] border border-[#4A67E8]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B8C4F5]">
                Ascension V4 · Institutional Memory 2.0
              </span>
              <span className="rounded-full bg-[#13192B] border border-[#273257] px-2.5 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                6-Type Knowledge Graph · Anti-Hindsight Q&amp;A · Insufficient-Data Guard
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
              Fund Knowledge Graph &amp; Anti-Hindsight Historical Q&amp;A
            </h2>
            <p className="text-xs text-[#C2C6D3] max-w-3xl">
              Connects sectors, companies, underwriting assumptions, immutable verbatim decisions,
              people, and post-decision outcomes with tenant &amp; restricted-room ACL enforcement.
              Refuses to generalize patterns when accessible sample size is insufficient.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowImport((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#2447E0] hover:bg-[#8EA2F7] text-white px-3.5 py-2 text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" />
              Archive Verbatim IC Record
            </button>
            <button
              type="button"
              onClick={() => void loadGraph()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C2A52] hover:bg-[#1E2642] border border-[#273257] px-3 py-2 text-xs font-mono text-[#B8C4F5]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingGraph ? 'animate-spin' : ''}`} />
              Rebuild Graph
            </button>
          </div>
        </div>

        {/* 6-Type Node Counts */}
        {graph && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-2 border-t border-[#1C233D] font-mono text-xs">
            {ALL_NODE_TYPES.map((t) => (
              <div key={t} className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
                <span className="text-[10px] text-[#8E94A6] uppercase block">
                  {NODE_TYPE_META[t].label}s
                </span>
                <span className="text-base font-bold text-[#FBFBFC] tabular-nums">
                  {graph.countsByType[t] ?? 0}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B]">
          {errorMsg}
        </div>
      )}

      {/* Import Historical IC Record Form */}
      {showImport && (
        <form onSubmit={handleImportHistoricalRecord} className="dossier-sheet rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
              Archive Immutable Decision-Time Record (POST /api/institutional-memory)
            </div>
            <button
              type="button"
              onClick={() => setShowImport(false)}
              className="font-mono text-[10px] underline text-[#5E6680]"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
            <input
              type="text"
              required
              value={impCompany}
              onChange={(e) => setImpCompany(e.target.value)}
              placeholder="Company Name *"
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={impSector}
              onChange={(e) => setImpSector(e.target.value)}
              placeholder="Sector"
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
            />
            <input
              type="text"
              value={impStage}
              onChange={(e) => setImpStage(e.target.value)}
              placeholder="Stage"
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2"
            />
            <input
              type="date"
              value={impDecisionDate}
              onChange={(e) => setImpDecisionDate(e.target.value)}
              className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 font-mono"
            />
            <select
              value={impOutcomeTag}
              onChange={(e) => setImpOutcomeTag(e.target.value)}
              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2"
            >
              <option value="invested">Invested</option>
              <option value="passed">Passed</option>
              <option value="outperformed">Outperformed</option>
              <option value="underperformed">Underperformed</option>
              <option value="written_off">Written Off</option>
              <option value="exited">Exited</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            value={impVerbatim}
            onChange={(e) => setImpVerbatim(e.target.value)}
            placeholder="Original IC Decision Verbatim (preserved immutably to prevent hindsight revision)…"
            className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <textarea
              rows={2}
              value={impAssumptions}
              onChange={(e) => setImpAssumptions(e.target.value)}
              placeholder="Assumptions at entry (one per line, optional)"
              className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              value={impBlindSpots}
              onChange={(e) => setImpBlindSpots(e.target.value)}
              placeholder="Diligence blind spots noted post-decision (one per line, optional)"
              className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-4 py-2 text-xs font-semibold disabled:opacity-50"
            >
              {importing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Immutable Record
            </button>
          </div>
        </form>
      )}

      {/* Anti-Hindsight Historical Q&A Console */}
      <section className="dossier-sheet rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF0F5] pb-3">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
              <Search className="w-3.5 h-3.5" />
              Anti-Hindsight Historical Q&amp;A (Cites Exact Internal Docs Only)
            </div>
            <p className="text-xs text-[#4D5670] mt-0.5">
              Separates decision-time underwriting snapshots from post-decision outcomes and blocks
              premature pattern claims below sample threshold.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EBF7F5] border border-[#9CA8D2] px-2.5 py-0.5 font-mono text-[10px] text-[#0E7A55]">
            <Lock className="w-3 h-3" /> Tenant + Room ACL Enforced
          </span>
        </div>

        <form onSubmit={handleAskQuestion} className="grid grid-cols-1 lg:grid-cols-12 gap-2.5">
          <input
            type="text"
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask fund history (e.g., What patterns explain gross margin misses in Consumer D2C deals?)"
            className="lg:col-span-6 rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs"
          />
          <input
            type="text"
            value={filterSector}
            onChange={(e) => setFilterSector(e.target.value)}
            placeholder="Sector filter (opt)"
            className="lg:col-span-2 rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 text-xs"
          />
          <div className="lg:col-span-2 flex items-center gap-1.5 rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs">
            <span className="font-mono text-[10px] text-[#5E6680] whitespace-nowrap">Min N:</span>
            <input
              type="number"
              min={2}
              max={20}
              value={minSampleSize}
              onChange={(e) => setMinSampleSize(Number(e.target.value))}
              className="w-full bg-transparent font-mono text-xs focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={asking}
            className="lg:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-4 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {asking ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5 text-[#8EA2F7]" />
            )}
            Query Memory
          </button>
        </form>

        {qaResult && (
          <div className="space-y-4 pt-2 border-t border-[#EEF0F5]">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                  qaResult.sufficiencyStatus === 'sufficient_for_synthesis'
                    ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
                    : 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]'
                }`}
              >
                {qaResult.sufficiencyStatus.replace(/_/g, ' ')}
              </span>
              <span className="font-mono text-[11px] text-[#4D5670]">
                Matched {qaResult.matchedAccessibleRecordsCount} / {qaResult.totalAccessibleRecordsCount}{' '}
                accessible records (Pattern threshold: ≥{qaResult.minimumSampleRequiredForPattern})
              </span>
            </div>

            <div className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-4 text-xs text-[#121A2E] leading-relaxed">
              {qaResult.answerSummary}
            </div>

            {qaResult.generalizationGuardNote && (
              <div className="rounded-xl border border-[#FDE68A] bg-[#EEF1FD] px-4 py-3 text-xs text-[#92400E] flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <strong className="font-mono uppercase text-[10px] block">
                    Insufficient-Data Pattern Guard Active
                  </strong>
                  <span>{qaResult.generalizationGuardNote}</span>
                </div>
              </div>
            )}

            <div className="rounded-lg border border-[#9CA8D2] bg-[#EBF7F5] px-3.5 py-2 text-[11px] text-[#0E7A55] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>{qaResult.hindsightBiasGuardNote}</span>
            </div>

            {/* Strictly Separated Decision-Time vs Post-Decision Citations */}
            {qaResult.citedRecords.length > 0 && (
              <div className="space-y-3">
                <div className="font-mono text-[10px] uppercase text-[#5E6680] font-semibold">
                  Cited Internal Records ({qaResult.citedRecords.length})
                </div>
                {qaResult.citedRecords.map((rec) => (
                  <div
                    key={rec.documentId}
                    className="rounded-xl border border-[#D9DCE5] bg-white p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF0F5] pb-2">
                      <div className="font-serif text-base font-semibold text-[#0E1A36]">
                        {rec.companyName}{' '}
                        <span className="font-sans text-xs font-normal text-[#4D5670]">
                          ({rec.sector} · {rec.stage})
                        </span>
                      </div>
                      <div className="font-mono text-[10px] text-[#1E3FBF]">
                        Doc: {rec.documentId} · Decision Date: {rec.decisionDate}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] p-3 space-y-1.5">
                        <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase font-bold text-[#0E1A36]">
                          <Clock className="w-3.5 h-3.5 text-[#1E3FBF]" />
                          Known At Decision Time (Immutable Verbatim)
                        </div>
                        <p className="text-[#121A2E] italic">
                          &ldquo;{rec.decisionTimeSnapshot.originalDecisionVerbatim}&rdquo;
                        </p>
                        {rec.decisionTimeSnapshot.assumptionsAtEntry.length > 0 && (
                          <ul className="list-disc pl-4 text-[11px] text-[#4F5361]">
                            {rec.decisionTimeSnapshot.assumptionsAtEntry.map((a, i) => (
                              <li key={i}>{a}</li>
                            ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-lg border border-[#9CA8D2] bg-[#EBF7F5]/60 p-3 space-y-1.5">
                        <div className="font-mono text-[10px] uppercase font-bold text-[#0E7A55]">
                          Post-Decision Reality (Retrospective Layer · {rec.postDecisionReality.outcomeTag})
                        </div>
                        {rec.postDecisionReality.diligenceBlindSpots.length > 0 && (
                          <div className="text-[11px] text-[#991B1B]">
                            <strong>Blind Spots:</strong>{' '}
                            {rec.postDecisionReality.diligenceBlindSpots.join('; ')}
                          </div>
                        )}
                        {rec.postDecisionReality.postDecisionAnnotations.length > 0 ? (
                          <ul className="list-disc pl-4 text-[11px] text-[#343A4E]">
                            {rec.postDecisionReality.postDecisionAnnotations.map((an, i) => (
                              <li key={i}>
                                {an.lessonLearned}{' '}
                                <span className="font-mono text-[10px] text-[#5E6680]">
                                  ({an.addedBy}, {an.addedAt.slice(0, 10)})
                                </span>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[11px] text-[#4D5670]">
                            No retrospective annotations added yet.
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* 6-Type Knowledge Graph Explorer */}
      <section className="dossier-sheet rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF0F5] pb-3">
          <div>
            <h3 className="font-serif text-xl font-semibold text-[#0E1A36]">
              6-Type Fund Knowledge Graph Explorer
            </h3>
            <p className="text-xs text-[#4D5670]">
              {graph?.nodes.length ?? 0} nodes · {graph?.edges.length ?? 0} cited edges ·{' '}
              {graph?.accessibleMemoryEntriesCount ?? 0} accessible memory records
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={filterCompany}
              onChange={(e) => setFilterCompany(e.target.value)}
              placeholder="Filter company…"
              className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-1.5 text-xs"
            />
            <div className="flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => setActiveNodeTypeFilter('all')}
                className={`rounded-full px-2.5 py-1 font-mono text-[10px] border ${
                  activeNodeTypeFilter === 'all'
                    ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#0E1A36]'
                    : 'bg-[#FBFBFC] text-[#4D5670] border-[#D9DCE5]'
                }`}
              >
                All
              </button>
              {ALL_NODE_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveNodeTypeFilter(t)}
                  className={`rounded-full px-2.5 py-1 font-mono text-[10px] border ${
                    activeNodeTypeFilter === t
                      ? 'bg-[#0E1A36] text-[#FBFBFC] border-[#0E1A36]'
                      : 'bg-[#FBFBFC] text-[#4D5670] border-[#D9DCE5]'
                  }`}
                >
                  {NODE_TYPE_META[t].label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {!graph || graph.nodes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#D5CEBE] bg-[#FBFBFC] p-8 text-center space-y-2">
            <BookMarked className="w-6 h-6 text-[#1E3FBF] mx-auto" />
            <div className="font-serif text-base font-semibold text-[#121A2E]">
              Empty Institutional Knowledge Graph (0 Records)
            </div>
            <p className="text-xs text-[#4D5670] max-w-md mx-auto">
              New fund workspaces start genuinely empty. Archive verbatim historical IC decisions or
              memos above to build your permission-aware Fund Knowledge Graph.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto rounded-xl border border-[#EEF0F5] bg-[#FBFBFC]">
              <svg
                width={svgGraph.width}
                height={svgGraph.height}
                viewBox={`0 0 ${svgGraph.width} ${svgGraph.height}`}
                role="img"
                aria-label="Fund Knowledge Graph across 6 entity types"
                className="block min-w-full"
              >
                {ALL_NODE_TYPES.map((t, i) => (
                  <text
                    key={t}
                    x={svgGraph.padX + i * svgGraph.colW}
                    y={22}
                    fontSize="10"
                    fontWeight="700"
                    fill="#1E3FBF"
                    fontFamily="monospace"
                  >
                    {NODE_TYPE_META[t].label.toUpperCase()}
                  </text>
                ))}
                {graph.edges.map((e) => {
                  const a = svgGraph.pos.get(e.fromNodeId);
                  const b = svgGraph.pos.get(e.toNodeId);
                  if (!a || !b) return null;
                  return (
                    <line
                      key={e.id}
                      x1={a.x + svgGraph.nodeW / 2}
                      y1={a.y + svgGraph.nodeH / 2}
                      x2={b.x + svgGraph.nodeW / 2}
                      y2={b.y + svgGraph.nodeH / 2}
                      stroke="#94A3B8"
                      strokeWidth={1.2}
                      opacity={0.7}
                    />
                  );
                })}
                {svgGraph.nodes.map((n) => {
                  const pt = svgGraph.pos.get(n.id);
                  if (!pt) return null;
                  const meta = NODE_TYPE_META[n.nodeType];
                  const isDark = n.nodeType === 'company';
                  return (
                    <g key={n.id} transform={`translate(${pt.x}, ${pt.y})`}>
                      <rect
                        width={svgGraph.nodeW}
                        height={svgGraph.nodeH}
                        rx={8}
                        fill={meta.fill}
                        stroke={meta.stroke}
                        strokeWidth={1.3}
                      />
                      <text
                        x={8}
                        y={20}
                        fontSize="10"
                        fontWeight="600"
                        fill={isDark ? '#FBFBFC' : '#121A2E'}
                      >
                        {n.label.length > 21 ? `${n.label.slice(0, 20)}…` : n.label}
                      </text>
                      <text
                        x={8}
                        y={36}
                        fontSize="8.5"
                        fill={isDark ? '#C2C6D3' : '#4D5670'}
                        fontFamily="monospace"
                      >
                        {n.decisionDate || n.nodeType}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {visibleNodes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full border px-2 py-0.5 font-mono text-[9px] uppercase font-semibold ${
                        NODE_TYPE_META[n.nodeType].badge
                      }`}
                    >
                      {NODE_TYPE_META[n.nodeType].label}
                    </span>
                    {n.decisionDate && (
                      <span className="font-mono text-[10px] text-[#5E6680]">{n.decisionDate}</span>
                    )}
                  </div>
                  <div className="font-semibold text-[#121A2E]">{n.label}</div>
                  <p className="text-[#4F5361] line-clamp-2">{n.summary}</p>
                </div>
              ))}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
