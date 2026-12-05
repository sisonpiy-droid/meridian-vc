'use client';

// MeridianVC — Project Ascension V4
// Interactive Investment Decision Graph (11 Roles) + Incremental Impact Propagation View
// Client-safe (zero node:* imports). Wired to GET/POST /api/decision-graph.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  History,
  Link2,
  ListTree,
  Loader2,
  Network,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react';

type DecisionRole =
  | 'hypothesis'
  | 'supporting_evidence'
  | 'counterevidence'
  | 'financial_assumption'
  | 'risk'
  | 'diligence_finding'
  | 'unanswered_question'
  | 'investment_condition'
  | 'ic_decision'
  | 'portfolio_milestone'
  | 'actual_outcome';

interface DecisionNodeView {
  id: string;
  label: string;
  content: string;
  decisionRole: DecisionRole;
  epistemicClass: string;
  extractionAccuracy: string;
  verificationStatus: string;
  documentLocation?: string;
  version: number;
  supersededBy?: string;
  createdAt: string;
  metadata?: Record<string, unknown>;
}

interface DecisionEdgeView {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  edgeType: string;
  weight: number;
  rationale: string;
}

interface RevisionProposalView {
  id: string;
  triggerNodeId: string;
  affectedNodeIds: string[];
  affectedModels: string[];
  affectedHypotheses: string[];
  materiality: 'low' | 'medium' | 'high' | 'critical';
  summary: string;
  beforeSnapshot: Record<string, unknown>;
  proposedAfter: Record<string, unknown>;
  status: 'pending_review' | 'accepted' | 'rejected';
  reviewedBy?: string;
  createdAt: string;
}

interface DecisionGraphViewPayload {
  dealRoomId: string;
  orgId: string;
  nodes: DecisionNodeView[];
  edges: DecisionEdgeView[];
  proposals: RevisionProposalView[];
  historicalVersionChains: Array<{
    latestNodeId: string;
    label: string;
    decisionRole: DecisionRole;
    versions: Array<{
      id: string;
      version: number;
      content: string;
      createdAt: string;
      supersededBy?: string;
    }>;
  }>;
  stats: {
    totalActiveNodes: number;
    totalHistoricalSupersededNodes: number;
    totalEdges: number;
    hypothesesCount: number;
    supportingEvidenceCount: number;
    counterevidenceCount: number;
    unansweredQuestionsCount: number;
    openConditionsCount: number;
    recordedDecisionsCount: number;
    actualOutcomesCount: number;
    pendingRevisionProposals: number;
  };
}

interface DealRoomOption {
  id: string;
  companyName: string;
  sector: string;
}

const ROLE_META: Record<
  DecisionRole,
  { label: string; col: number; fill: string; stroke: string; badge: string }
> = {
  supporting_evidence: {
    label: 'Supporting Evidence',
    col: 0,
    fill: '#EBF7F5',
    stroke: '#0E7A55',
    badge: 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]',
  },
  counterevidence: {
    label: 'Counterevidence',
    col: 0,
    fill: '#FEF2F2',
    stroke: '#B91C1C',
    badge: 'bg-[#FEF2F2] text-[#991B1B] border-[#FECACA]',
  },
  unanswered_question: {
    label: 'Unanswered Question',
    col: 0,
    fill: '#EEF1FD',
    stroke: '#B45309',
    badge: 'bg-[#EEF1FD] text-[#92400E] border-[#FDE68A]',
  },
  financial_assumption: {
    label: 'Financial Assumption',
    col: 1,
    fill: '#EFF6FF',
    stroke: '#1D4ED8',
    badge: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  },
  hypothesis: {
    label: 'Hypothesis',
    col: 1,
    fill: '#FBFBFC',
    stroke: '#0E1A36',
    badge: 'bg-[#0E1A36] text-[#FBFBFC] border-[#0E1A36]',
  },
  diligence_finding: {
    label: 'Diligence Finding',
    col: 2,
    fill: '#F0FDF4',
    stroke: '#15803D',
    badge: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
  },
  risk: {
    label: 'Risk',
    col: 2,
    fill: '#FFF7ED',
    stroke: '#C2410C',
    badge: 'bg-[#FFF7ED] text-[#C2410C] border-[#FDBA74]',
  },
  investment_condition: {
    label: 'Investment Condition',
    col: 3,
    fill: '#FEFCE8',
    stroke: '#1E3FBF',
    badge: 'bg-[#FEFCE8] text-[#1E3FBF] border-[#FDE68A]',
  },
  ic_decision: {
    label: 'IC Decision',
    col: 3,
    fill: '#0E1A36',
    stroke: '#2447E0',
    badge: 'bg-[#0E1A36] text-[#B8C4F5] border-[#4A67E8]',
  },
  portfolio_milestone: {
    label: 'Portfolio Milestone',
    col: 4,
    fill: '#F5F3FF',
    stroke: '#6D28D9',
    badge: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  },
  actual_outcome: {
    label: 'Actual Outcome',
    col: 4,
    fill: '#ECFDF5',
    stroke: '#047857',
    badge: 'bg-[#ECFDF5] text-[#065F46] border-[#A7F3D0]',
  },
};

const ALL_ROLES = Object.keys(ROLE_META) as DecisionRole[];

const EDGE_TYPES = [
  'supports',
  'contradicts',
  'derives_from',
  'depends_on',
  'challenges',
  'validates',
  'triggers_condition',
  'monitors',
] as const;

interface DecisionGraphV4ViewProps {
  dealRoomId?: string;
  onNotify?: (msg: string, tone?: 'success' | 'info' | 'warn') => void;
}

export function DecisionGraphV4View({
  dealRoomId: fixedDealRoomId,
  onNotify,
}: DecisionGraphV4ViewProps) {
  const [rooms, setRooms] = useState<DealRoomOption[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState(fixedDealRoomId || '');
  const [graph, setGraph] = useState<DecisionGraphViewPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [includeSuperseded, setIncludeSuperseded] = useState(false);
  const [viewMode, setViewMode] = useState<'both' | 'svg' | 'list'>('both');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  // Add Node form
  const [nodeRole, setNodeRole] = useState<DecisionRole>('hypothesis');
  const [nodeLabel, setNodeLabel] = useState('');
  const [nodeContent, setNodeContent] = useState('');
  const [nodeLocation, setNodeLocation] = useState('');
  const [falsificationCondition, setFalsificationCondition] = useState('');
  const [submittingNode, setSubmittingNode] = useState(false);

  // Link Nodes form
  const [fromNodeId, setFromNodeId] = useState('');
  const [toNodeId, setToNodeId] = useState('');
  const [edgeType, setEdgeType] = useState<string>('supports');
  const [edgeRationale, setEdgeRationale] = useState('');
  const [linking, setLinking] = useState(false);

  // Supersede & Propagate form
  const [supersedeOpen, setSupersedeOpen] = useState(false);
  const [supersedeContent, setSupersedeContent] = useState('');
  const [supersedeChangeDesc, setSupersedeChangeDesc] = useState('');
  const [propagating, setPropagating] = useState(false);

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
          rooms?: Array<{ id: string; companyName: string; sector: string }>;
        };
        if (cancelled) return;
        const list = data.rooms || [];
        setRooms(list);
        if (list.length > 0 && !selectedRoomId) {
          setSelectedRoomId(list[0].id);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [fixedDealRoomId, selectedRoomId]);

  const loadGraph = useCallback(async () => {
    if (!selectedRoomId) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetch(
        `/api/decision-graph?dealRoomId=${encodeURIComponent(selectedRoomId)}&includeSuperseded=${includeSuperseded ? 'true' : 'false'}`,
        { cache: 'no-store' }
      );
      const data = (await res.json().catch(() => ({}))) as DecisionGraphViewPayload & {
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || `Failed to load decision graph (HTTP ${res.status}).`);
        return;
      }
      setGraph(data);
    } catch {
      setErrorMsg('Network error fetching /api/decision-graph.');
    } finally {
      setLoading(false);
    }
  }, [selectedRoomId, includeSuperseded]);

  useEffect(() => {
    void loadGraph();
    const onAuthChanged = () => {
      void loadGraph();
    };
    window.addEventListener('ascension:auth-changed', onAuthChanged);
    return () => window.removeEventListener('ascension:auth-changed', onAuthChanged);
  }, [loadGraph]);

  const handleAddNode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !nodeLabel.trim() || !nodeContent.trim()) return;
    setSubmittingNode(true);
    setErrorMsg(null);
    try {
      const res = await fetch('/api/decision-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'add_node',
          dealRoomId: selectedRoomId,
          role: nodeRole,
          label: nodeLabel.trim(),
          content: nodeContent.trim(),
          documentLocation: nodeLocation.trim() || undefined,
          falsificationCondition: falsificationCondition.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        node?: DecisionNodeView;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Sign in as Analyst/Partner to add decision graph nodes.');
        return;
      }
      setNodeLabel('');
      setNodeContent('');
      setNodeLocation('');
      setFalsificationCondition('');
      await loadGraph();
      if (data.node) setSelectedNodeId(data.node.id);
      onNotify?.(`Added ${ROLE_META[nodeRole].label} node to Decision Graph.`, 'success');
    } finally {
      setSubmittingNode(false);
    }
  };

  const handleLinkNodes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromNodeId || !toNodeId || fromNodeId === toNodeId) return;
    setLinking(true);
    try {
      const res = await fetch('/api/decision-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'link_nodes',
          fromNodeId,
          toNodeId,
          edgeType,
          rationale: edgeRationale.trim() || `${edgeType} relationship`,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error || 'Failed to link nodes.');
        return;
      }
      setEdgeRationale('');
      await loadGraph();
      onNotify?.(`Linked nodes via "${edgeType}".`, 'success');
    } finally {
      setLinking(false);
    }
  };

  const selectedNode = useMemo(
    () => graph?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph, selectedNodeId]
  );

  const handleSupersedeAndPropagate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoomId || !selectedNode || !supersedeContent.trim()) return;
    setPropagating(true);
    try {
      const res = await fetch('/api/decision-graph', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'supersede_and_propagate',
          dealRoomId: selectedRoomId,
          supersedesNodeId: selectedNode.id,
          role: selectedNode.decisionRole,
          label: `${selectedNode.label} (v${selectedNode.version + 1})`,
          updatedContent: supersedeContent.trim(),
          changeDescription:
            supersedeChangeDesc.trim() || `Superseded ${selectedNode.label} with updated evidence`,
          beforeSnapshot: { content: selectedNode.content, version: selectedNode.version },
          proposedAfter: { content: supersedeContent.trim(), version: selectedNode.version + 1 },
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        newNode?: DecisionNodeView;
        error?: string;
      };
      if (!res.ok) {
        setErrorMsg(data.error || 'Supersede & propagate failed.');
        return;
      }
      setSupersedeOpen(false);
      setSupersedeContent('');
      setSupersedeChangeDesc('');
      await loadGraph();
      if (data.newNode) setSelectedNodeId(data.newNode.id);
      onNotify?.(
        'Created new node version preserving prior reasoning and propagated downstream revision proposals.',
        'success'
      );
    } finally {
      setPropagating(false);
    }
  };

  const handleReviewProposal = async (proposalId: string, decision: 'accepted' | 'rejected') => {
    const res = await fetch('/api/decision-graph', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'review_proposal',
        proposalId,
        decision,
      }),
    });
    if (res.ok) {
      await loadGraph();
      onNotify?.(`Revision proposal marked as ${decision}.`, 'success');
    } else {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(data.error || 'Unable to review revision proposal.');
    }
  };

  // Compute deterministic SVG coordinates across 5 columns
  const svgLayout = useMemo(() => {
    const nodes = graph?.nodes ?? [];
    const colBuckets: Record<number, DecisionNodeView[]> = { 0: [], 1: [], 2: [], 3: [], 4: [] };
    for (const n of nodes) {
      const col = ROLE_META[n.decisionRole]?.col ?? 1;
      colBuckets[col].push(n);
    }
    const maxRows = Math.max(1, ...Object.values(colBuckets).map((arr) => arr.length));
    const colWidth = 220;
    const nodeW = 188;
    const nodeH = 66;
    const rowGap = 86;
    const padX = 24;
    const padY = 48;
    const width = padX * 2 + colWidth * 5;
    const height = Math.max(280, padY + maxRows * rowGap + 24);

    const pos = new Map<string, { x: number; y: number; node: DecisionNodeView }>();
    for (let c = 0; c < 5; c++) {
      colBuckets[c].forEach((n, r) => {
        pos.set(n.id, {
          x: padX + c * colWidth,
          y: padY + r * rowGap,
          node: n,
        });
      });
    }
    return { width, height, nodeW, nodeH, pos, colWidth, padX };
  }, [graph]);

  const colHeaders = [
    '1. Evidence & Questions',
    '2. Assumptions & Hypotheses',
    '3. Findings & Risks',
    '4. Conditions & IC Decision',
    '5. Milestones & Outcomes',
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl bg-[#0E1A36] border border-[#1C233D] p-6 text-[#FBFBFC] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[#2A3A66] border border-[#4A67E8]/60 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-[#B8C4F5]">
                Ascension V4 · 11-Role Investment Decision Graph
              </span>
              <span className="rounded-full bg-[#13192B] border border-[#273257] px-2.5 py-0.5 font-mono text-[10px] text-[#5EEAD4]">
                Version-Preserving Incremental Propagation
              </span>
            </div>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold">
              Investment Decision Graph &amp; Revision Proposals
            </h2>
            <p className="text-xs text-[#C2C6D3] max-w-3xl">
              Connects hypotheses, supporting &amp; counter evidence, financial assumptions, risks,
              diligence findings, unanswered questions, investment conditions, IC decisions,
              portfolio milestones, and actual outcomes without erasing historical reasoning.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!fixedDealRoomId && (
              <select
                value={selectedRoomId}
                onChange={(e) => setSelectedRoomId(e.target.value)}
                className="rounded-lg border border-[#263154] bg-[#0B0F1A] px-3 py-2 text-xs text-[#FBFBFC]"
              >
                <option value="">Select Deal Room…</option>
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.companyName} ({r.sector})
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#263154] bg-[#0B0F1A] px-3 py-2 text-xs text-[#D3D6DE]">
              <input
                type="checkbox"
                checked={includeSuperseded}
                onChange={(e) => setIncludeSuperseded(e.target.checked)}
                className="accent-[#2447E0]"
              />
              Show Superseded
            </label>
            <button
              type="button"
              onClick={() => void loadGraph()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1C2A52] hover:bg-[#1E2642] border border-[#273257] px-3 py-2 text-xs font-mono text-[#B8C4F5]"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {graph && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 pt-2 border-t border-[#1C233D] text-xs font-mono">
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Active Nodes</span>
              <span className="text-base font-bold text-[#FBFBFC] tabular-nums">
                {graph.stats.totalActiveNodes}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Edges</span>
              <span className="text-base font-bold text-[#5EEAD4] tabular-nums">
                {graph.stats.totalEdges}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Hypotheses</span>
              <span className="text-base font-bold text-[#B8C4F5] tabular-nums">
                {graph.stats.hypothesesCount}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Counterevidence</span>
              <span className="text-base font-bold text-[#FCA5A5] tabular-nums">
                {graph.stats.counterevidenceCount}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Prior Versions</span>
              <span className="text-base font-bold text-[#FBFBFC] tabular-nums">
                {graph.stats.totalHistoricalSupersededNodes}
              </span>
            </div>
            <div className="rounded-lg bg-[#0B0F1A] border border-[#1D253F] px-3 py-2">
              <span className="text-[10px] text-[#8E94A6] uppercase block">Pending Proposals</span>
              <span className="text-base font-bold text-[#8EA2F7] tabular-nums">
                {graph.stats.pendingRevisionProposals}
              </span>
            </div>
          </div>
        )}
      </section>

      {errorMsg && (
        <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-xs text-[#991B1B] flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg(null)} className="font-mono text-[10px] underline">
            Dismiss
          </button>
        </div>
      )}

      {!selectedRoomId ? (
        <div className="dossier-sheet rounded-2xl p-10 text-center space-y-2">
          <Network className="w-7 h-7 text-[#1E3FBF] mx-auto" />
          <div className="font-serif text-lg font-semibold text-[#121A2E]">
            Select or Create a Deal Room
          </div>
          <p className="text-xs text-[#4D5670] max-w-md mx-auto">
            Every Deal Room has an isolated 11-role Investment Decision Graph tracking hypotheses,
            evidence, assumptions, conditions, IC decisions, and actual outcomes.
          </p>
        </div>
      ) : (
        <>
          {/* Add Node & Link Nodes Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <form
              onSubmit={handleAddNode}
              className="lg:col-span-7 dossier-sheet rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                <Plus className="w-3.5 h-3.5" /> Add Decision Graph Node
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={nodeRole}
                  onChange={(e) => setNodeRole(e.target.value as DecisionRole)}
                  className="rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 text-xs text-[#121A2E]"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={nodeLabel}
                  onChange={(e) => setNodeLabel(e.target.value)}
                  placeholder="Node label (e.g., Gross margin holds above 58%)"
                  className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs text-[#121A2E]"
                />
              </div>
              <textarea
                rows={2}
                required
                value={nodeContent}
                onChange={(e) => setNodeContent(e.target.value)}
                placeholder="Evidence-grounded statement, assumption details, or decision rationale…"
                className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-2 text-xs text-[#121A2E]"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={nodeLocation}
                  onChange={(e) => setNodeLocation(e.target.value)}
                  placeholder="Citation / Document Location (optional)"
                  className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={falsificationCondition}
                  onChange={(e) => setFalsificationCondition(e.target.value)}
                  placeholder="Falsification trigger (optional)"
                  className="rounded-lg border border-[#D9DCE5] bg-white px-3 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submittingNode}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {submittingNode ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Plus className="w-3.5 h-3.5 text-[#8EA2F7]" />
                  )}
                  Add Node
                </button>
              </div>
            </form>

            <form
              onSubmit={handleLinkNodes}
              className="lg:col-span-5 dossier-sheet rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                <Link2 className="w-3.5 h-3.5" /> Connect Nodes (Typed Edge)
              </div>
              <select
                value={fromNodeId}
                onChange={(e) => setFromNodeId(e.target.value)}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 text-xs"
              >
                <option value="">From Node…</option>
                {(graph?.nodes ?? []).map((n) => (
                  <option key={n.id} value={n.id}>
                    [{ROLE_META[n.decisionRole]?.label}] {n.label}
                  </option>
                ))}
              </select>
              <select
                value={edgeType}
                onChange={(e) => setEdgeType(e.target.value)}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 font-mono text-xs"
              >
                {EDGE_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <select
                value={toNodeId}
                onChange={(e) => setToNodeId(e.target.value)}
                className="w-full rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] px-2.5 py-2 text-xs"
              >
                <option value="">To Target Node…</option>
                {(graph?.nodes ?? []).map((n) => (
                  <option key={n.id} value={n.id}>
                    [{ROLE_META[n.decisionRole]?.label}] {n.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={edgeRationale}
                onChange={(e) => setEdgeRationale(e.target.value)}
                placeholder="Rationale for causal/evidential edge…"
                className="w-full rounded-lg border border-[#D9DCE5] bg-white px-3 py-1.5 text-xs"
              />
              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={linking || !fromNodeId || !toNodeId || fromNodeId === toNodeId}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {linking ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5 text-[#8EA2F7]" />}
                  Create Edge
                </button>
              </div>
            </form>
          </div>

          {/* View Mode Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-lg border border-[#D9DCE5] bg-[#FBFBFC] p-0.5 text-xs">
              {[
                { id: 'both' as const, label: 'SVG + Structured List', icon: Network },
                { id: 'svg' as const, label: 'SVG Graph Only', icon: GitBranch },
                { id: 'list' as const, label: 'Accessible List Only', icon: ListTree },
              ].map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setViewMode(m.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold transition-colors ${
                      viewMode === m.id
                        ? 'bg-[#0E1A36] text-[#FBFBFC]'
                        : 'text-[#4D5670] hover:text-[#0E1A36]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
            {selectedNode && (
              <span className="text-xs font-mono text-[#0E7A55]">
                Inspecting: {selectedNode.label} (v{selectedNode.version})
              </span>
            )}
          </div>

          {/* Interactive SVG Node-Edge Graph */}
          {(viewMode === 'both' || viewMode === 'svg') && (
            <section className="dossier-sheet rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#1E3FBF] font-semibold">
                  Interactive Causal &amp; Evidential Graph (Click any node to inspect or supersede)
                </span>
                <span className="font-mono text-[10px] text-[#5E6680]">
                  {graph?.nodes.length ?? 0} nodes · {graph?.edges.length ?? 0} edges
                </span>
              </div>

              {!graph || graph.nodes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#D5CEBE] bg-[#FBFBFC] p-8 text-center text-xs text-[#4D5670]">
                  No decision graph nodes recorded for this deal room yet. Add a Hypothesis,
                  Supporting Evidence, or Financial Assumption above, or run 20-Check Forensics.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-[#EEF0F5] bg-[#FBFBFC]">
                  <svg
                    width={svgLayout.width}
                    height={svgLayout.height}
                    viewBox={`0 0 ${svgLayout.width} ${svgLayout.height}`}
                    role="img"
                    aria-label="Investment Decision Graph visualization"
                    className="block min-w-full"
                  >
                    <defs>
                      <marker
                        id="dg-arrow"
                        markerWidth="8"
                        markerHeight="6"
                        refX="8"
                        refY="3"
                        orient="auto"
                      >
                        <polygon points="0 0, 8 3, 0 6" fill="#5E6680" />
                      </marker>
                      <marker
                        id="dg-arrow-red"
                        markerWidth="8"
                        markerHeight="6"
                        refX="8"
                        refY="3"
                        orient="auto"
                      >
                        <polygon points="0 0, 8 3, 0 6" fill="#B91C1C" />
                      </marker>
                    </defs>

                    {/* Column headers */}
                    {colHeaders.map((title, idx) => (
                      <text
                        key={title}
                        x={svgLayout.padX + idx * svgLayout.colWidth}
                        y={24}
                        fontSize="10"
                        fontWeight="700"
                        fill="#1E3FBF"
                        fontFamily="monospace"
                      >
                        {title}
                      </text>
                    ))}

                    {/* Edges */}
                    {graph.edges.map((e) => {
                      const p1 = svgLayout.pos.get(e.fromNodeId);
                      const p2 = svgLayout.pos.get(e.toNodeId);
                      if (!p1 || !p2) return null;
                      const x1 = p1.x + svgLayout.nodeW;
                      const y1 = p1.y + svgLayout.nodeH / 2;
                      const x2 = p2.x;
                      const y2 = p2.y + svgLayout.nodeH / 2;
                      const isRed = e.edgeType === 'contradicts' || e.edgeType === 'challenges';
                      const highlighted =
                        selectedNodeId === e.fromNodeId || selectedNodeId === e.toNodeId;
                      const midX = (x1 + x2) / 2;
                      return (
                        <g key={e.id}>
                          <path
                            d={`M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`}
                            fill="none"
                            stroke={isRed ? '#B91C1C' : highlighted ? '#0E1A36' : '#94A3B8'}
                            strokeWidth={highlighted ? 2.2 : 1.4}
                            strokeDasharray={isRed ? '4 3' : undefined}
                            markerEnd={isRed ? 'url(#dg-arrow-red)' : 'url(#dg-arrow)'}
                          />
                          <text
                            x={midX}
                            y={(y1 + y2) / 2 - 4}
                            textAnchor="middle"
                            fontSize="9"
                            fill={isRed ? '#991B1B' : '#4D5670'}
                            fontFamily="monospace"
                          >
                            {e.edgeType}
                          </text>
                        </g>
                      );
                    })}

                    {/* Nodes */}
                    {graph.nodes.map((n) => {
                      const pt = svgLayout.pos.get(n.id);
                      if (!pt) return null;
                      const meta = ROLE_META[n.decisionRole] ?? ROLE_META.hypothesis;
                      const isSelected = selectedNodeId === n.id;
                      const isDark = n.decisionRole === 'ic_decision';
                      return (
                        <g
                          key={n.id}
                          transform={`translate(${pt.x}, ${pt.y})`}
                          onClick={() => setSelectedNodeId(n.id)}
                          style={{ cursor: 'pointer' }}
                        >
                          <rect
                            width={svgLayout.nodeW}
                            height={svgLayout.nodeH}
                            rx={10}
                            fill={meta.fill}
                            stroke={isSelected ? '#2447E0' : meta.stroke}
                            strokeWidth={isSelected ? 2.8 : 1.4}
                            opacity={n.supersededBy ? 0.55 : 1}
                          />
                          <text
                            x={10}
                            y={18}
                            fontSize="9"
                            fontWeight="700"
                            fill={isDark ? '#B8C4F5' : meta.stroke}
                            fontFamily="monospace"
                          >
                            {meta.label.slice(0, 22).toUpperCase()} · v{n.version}
                          </text>
                          <text
                            x={10}
                            y={36}
                            fontSize="11"
                            fontWeight="600"
                            fill={isDark ? '#FBFBFC' : '#121A2E'}
                          >
                            {n.label.length > 24 ? `${n.label.slice(0, 23)}…` : n.label}
                          </text>
                          <text
                            x={10}
                            y={53}
                            fontSize="9"
                            fill={isDark ? '#C2C6D3' : '#4D5670'}
                            fontFamily="monospace"
                          >
                            {n.supersededBy
                              ? 'SUPERSEDED (PRESERVED)'
                              : n.verificationStatus.slice(0, 24)}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              )}

              {/* Selected Node Inspector & Supersede Action */}
              {selectedNode && (
                <div className="rounded-xl border border-[#4A67E8]/60 bg-[#FBFBFC] p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                            ROLE_META[selectedNode.decisionRole]?.badge
                          }`}
                        >
                          {ROLE_META[selectedNode.decisionRole]?.label}
                        </span>
                        <span className="font-mono text-[10px] text-[#5E6680]">
                          v{selectedNode.version} · {selectedNode.epistemicClass} ·{' '}
                          {selectedNode.verificationStatus}
                        </span>
                      </div>
                      <h4 className="font-serif text-base font-semibold text-[#0E1A36] mt-1">
                        {selectedNode.label}
                      </h4>
                    </div>
                    {!selectedNode.supersededBy && (
                      <button
                        type="button"
                        onClick={() => {
                          setSupersedeOpen((v) => !v);
                          setSupersedeContent(selectedNode.content);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] hover:bg-[#1C2A52] text-[#FBFBFC] px-3 py-1.5 text-xs font-semibold"
                      >
                        <GitBranch className="w-3.5 h-3.5 text-[#8EA2F7]" />
                        Supersede &amp; Propagate Impact
                      </button>
                    )}
                  </div>
                  <p className="text-xs text-[#343A4E] leading-relaxed">{selectedNode.content}</p>
                  {selectedNode.documentLocation && (
                    <div className="font-mono text-[11px] text-[#1E3FBF]">
                      Citation: {selectedNode.documentLocation}
                    </div>
                  )}

                  {supersedeOpen && (
                    <form
                      onSubmit={handleSupersedeAndPropagate}
                      className="rounded-xl border border-[#D9DCE5] bg-white p-3.5 space-y-2.5"
                    >
                      <div className="font-mono text-[10px] uppercase text-[#1E3FBF] font-semibold">
                        Create v{selectedNode.version + 1} (Preserves v{selectedNode.version} &amp; Generates Revision Proposals)
                      </div>
                      <textarea
                        rows={2}
                        required
                        value={supersedeContent}
                        onChange={(e) => setSupersedeContent(e.target.value)}
                        placeholder="New evidence-backed content…"
                        className="w-full rounded-lg border border-[#D9DCE5] px-3 py-2 text-xs"
                      />
                      <input
                        type="text"
                        value={supersedeChangeDesc}
                        onChange={(e) => setSupersedeChangeDesc(e.target.value)}
                        placeholder="Why did this change? (e.g., Founder uploaded audited FY26 P&L)"
                        className="w-full rounded-lg border border-[#D9DCE5] px-3 py-1.5 text-xs"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSupersedeOpen(false)}
                          className="rounded-lg border border-[#D9DCE5] px-3 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={propagating}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3.5 py-1.5 text-xs font-semibold disabled:opacity-50"
                        >
                          {propagating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          Supersede &amp; Propagate
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Accessible Structured List View */}
          {(viewMode === 'both' || viewMode === 'list') && graph && graph.nodes.length > 0 && (
            <section className="dossier-sheet rounded-2xl p-5 space-y-4">
              <h3 className="font-serif text-lg font-semibold text-[#0E1A36]">
                Structured Decision Ledger ({graph.nodes.length} Nodes)
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-[#EEF0F5] font-mono text-[10px] uppercase text-[#5E6680]">
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Label &amp; Content</th>
                      <th className="py-2 pr-3">Epistemic / Verification</th>
                      <th className="py-2">Version</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F5]">
                    {graph.nodes.map((n) => (
                      <tr
                        key={n.id}
                        onClick={() => setSelectedNodeId(n.id)}
                        className={`cursor-pointer hover:bg-[#FBFBFC] ${
                          selectedNodeId === n.id ? 'bg-[#FBFBFC]' : ''
                        }`}
                      >
                        <td className="py-2.5 pr-3 whitespace-nowrap align-top">
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                              ROLE_META[n.decisionRole]?.badge
                            }`}
                          >
                            {ROLE_META[n.decisionRole]?.label}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 align-top">
                          <div className="font-semibold text-[#121A2E]">{n.label}</div>
                          <div className="text-[#4F5361] mt-0.5">{n.content}</div>
                          {n.documentLocation && (
                            <div className="font-mono text-[10px] text-[#1E3FBF] mt-0.5">
                              {n.documentLocation}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-[10px] text-[#4D5670] align-top">
                          <div>{n.epistemicClass}</div>
                          <div className="text-[#0E7A55]">{n.verificationStatus}</div>
                        </td>
                        <td className="py-2.5 font-mono text-[11px] whitespace-nowrap align-top">
                          v{n.version}
                          {n.supersededBy && (
                            <span className="block text-[9px] text-[#92400E]">Superseded</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Revision Proposals Queue & Historical Version Chains */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 font-serif text-lg font-semibold text-[#0E1A36]">
                <GitBranch className="w-4 h-4 text-[#4A67E8]" />
                Incremental Revision Proposals ({graph?.proposals.length ?? 0})
              </div>
              {!graph || graph.proposals.length === 0 ? (
                <p className="text-xs text-[#4D5670]">
                  No revision proposals yet. Superseding an evidence or assumption node propagates
                  downstream impact here for human review.
                </p>
              ) : (
                <div className="space-y-3">
                  {graph.proposals.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3.5 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono text-[10px] uppercase font-bold text-[#1E3FBF]">
                          {p.materiality} materiality · {p.status.replace(/_/g, ' ')}
                        </span>
                        <span className="font-mono text-[10px] text-[#5E6680]">
                          {p.affectedNodeIds.length} downstream node(s)
                        </span>
                      </div>
                      <p className="text-[#121A2E] font-medium">{p.summary}</p>
                      {p.status === 'pending_review' && (
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void handleReviewProposal(p.id, 'accepted')}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#0E1A36] text-[#FBFBFC] px-3 py-1 text-[11px] font-semibold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#5EEAD4]" /> Accept Revision
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleReviewProposal(p.id, 'rejected')}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-[#991B1B] px-3 py-1 text-[11px] font-semibold"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="dossier-sheet rounded-2xl p-5 space-y-3">
              <div className="flex items-center gap-2 font-serif text-lg font-semibold text-[#0E1A36]">
                <History className="w-4 h-4 text-[#0E7A55]" />
                Preserved Historical Version Chains ({graph?.historicalVersionChains.length ?? 0})
              </div>
              {!graph || graph.historicalVersionChains.length === 0 ? (
                <p className="text-xs text-[#4D5670]">
                  Superseded versions are retained immutably here so partners can audit how beliefs
                  evolved as new diligence evidence arrived.
                </p>
              ) : (
                <div className="space-y-3">
                  {graph.historicalVersionChains.map((chain) => (
                    <div
                      key={chain.latestNodeId}
                      className="rounded-xl border border-[#D9DCE5] bg-[#FBFBFC] p-3 space-y-1.5 text-xs"
                    >
                      <div className="font-semibold text-[#0E1A36]">{chain.label}</div>
                      {chain.versions.map((v) => (
                        <div
                          key={v.id}
                          className="rounded-lg bg-white border border-[#EEF0F5] px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="font-mono font-bold text-[#1E3FBF] mr-2">
                            v{v.version}
                          </span>
                          <span className="text-[#343A4E]">{v.content}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
