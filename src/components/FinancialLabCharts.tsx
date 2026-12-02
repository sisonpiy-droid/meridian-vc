'use client';

import React, { useMemo, useState } from 'react';
import { FileCheck2 } from 'lucide-react';
import type { CapTableResult, ExitScenarioResult } from '@/lib/vc/financials';

interface FinancialLabVisualChartsProps {
  capTable: CapTableResult;
  scenarios: ExitScenarioResult[];
  horizonYears: number;
  provenanceLabel?: string;
  onInspectProvenance: () => void;
}

interface DilutionBridgeStep {
  id: string;
  label: string;
  sublabel: string;
  valuePct: number;
  prevPct: number;
  deltaPp: number | null;
  color: string;
  postMoneyM: number | null;
  fundCheckM: number | null;
  cumulativeInvestedM: number | null;
  optionPoolPct: number | null;
  formula: string;
  isFinal?: boolean;
}

const SCENARIO_STYLE: Record<
  ExitScenarioResult['id'],
  {
    shortLabel: string;
    fill: string;
    tint: string;
    patternId: string;
    badgeCls: string;
  }
> = {
  downside: {
    shortLabel: 'Downside',
    fill: '#9E3B2B',
    tint: '#F9ECE9',
    patternId: 'meridian-irr-stripe-downside',
    badgeCls: 'bg-[#F9ECE9] text-[#9E3B2B] border-[#E6B8AF]',
  },
  base: {
    shortLabel: 'Base Case',
    fill: '#B68D40',
    tint: '#FBF5E7',
    patternId: 'meridian-irr-stripe-base',
    badgeCls: 'bg-[#FBF5E7] text-[#8E6923] border-[#E5D2A3]',
  },
  upside: {
    shortLabel: 'Upside',
    fill: '#0B251F',
    tint: '#E8F1EE',
    patternId: 'meridian-irr-stripe-upside',
    badgeCls: 'bg-[#E8F1EE] text-[#0B251F] border-[#A7C9BF]',
  },
};

function formatRoundBridgeLabel(roundName: string, idx: number): string {
  if (idx === 0 || /entry/i.test(roundName)) return 'Entry Ownership';
  const cleaned = roundName.replace(/\s*\(.*?\)\s*/g, '').trim();
  if (/^post-/i.test(cleaned)) return cleaned;
  return `Post-${cleaned}`;
}

export function FinancialLabVisualCharts({
  capTable,
  scenarios,
  horizonYears,
  provenanceLabel,
  onInspectProvenance,
}: FinancialLabVisualChartsProps) {
  const [activeStepIdx, setActiveStepIdx] = useState<number | null>(null);
  const [activeScenarioId, setActiveScenarioId] = useState<ExitScenarioResult['id'] | null>(null);

  // Build deterministic 4-step dilution bridge: Entry -> Post-Series B -> Post-Series C -> Exit Ownership
  const dilutionSteps = useMemo<DilutionBridgeStep[]>(() => {
    if (!capTable.valid || capTable.rounds.length === 0 || capTable.finalOwnershipPct === null) {
      return [];
    }
    const barPalette = ['#0B251F', '#154C40', '#2E6659'];
    const steps: DilutionBridgeStep[] = capTable.rounds.map((r, idx) => {
      const prev = idx === 0 ? r.ownershipAfterPct : r.ownershipBeforePct;
      const deltaPp = idx === 0 ? null : Number((r.ownershipAfterPct - prev).toFixed(2));
      const sublabel =
        idx === 0
          ? `$${r.fundCheckThisRoundM}M check · $${r.postMoneyM}M post`
          : r.fundCheckThisRoundM > 0
            ? `Pro-rata $${r.fundCheckThisRoundM}M · $${r.postMoneyM}M post`
            : `No pro-rata · $${r.postMoneyM}M post`;
      return {
        id: `round-${idx}`,
        label: formatRoundBridgeLabel(r.roundName, idx),
        sublabel,
        valuePct: r.ownershipAfterPct,
        prevPct: prev,
        deltaPp,
        color: barPalette[Math.min(idx, barPalette.length - 1)],
        postMoneyM: r.postMoneyM,
        fundCheckM: r.fundCheckThisRoundM,
        cumulativeInvestedM: r.cumulativeFundInvestedM,
        optionPoolPct: r.optionPoolDilutionPct,
        formula: r.formula,
      };
    });

    const entryOwn = capTable.entryOwnershipPct ?? steps[0].valuePct;
    const netDeltaPp = Number((capTable.finalOwnershipPct - entryOwn).toFixed(2));
    steps.push({
      id: 'exit-ownership',
      label: 'Exit Ownership',
      sublabel: `Total deployed $${capTable.totalFundInvestedM ?? 0}M`,
      valuePct: capTable.finalOwnershipPct,
      prevPct: entryOwn,
      deltaPp: netDeltaPp,
      color: '#B68D40',
      postMoneyM: null,
      fundCheckM: null,
      cumulativeInvestedM: capTable.totalFundInvestedM,
      optionPoolPct: null,
      formula: capTable.formulaSummary,
      isFinal: true,
    });

    return steps;
  }, [capTable]);

  // SVG Geometry — Chart A: Ownership Dilution Bridge
  const bridgeW = 560;
  const bridgePadL = 158;
  const bridgePadR = 88;
  const bridgePadT = 26;
  const bridgePadB = 26;
  const rowStep = 44;
  const barH = 22;
  const bridgeH = Math.max(216, bridgePadT + Math.max(4, dilutionSteps.length) * rowStep + bridgePadB);
  const bridgePlotW = bridgeW - bridgePadL - bridgePadR;
  const maxOwnVal = Math.max(
    15,
    ...dilutionSteps.map((s) => Math.max(s.valuePct, s.prevPct))
  );
  const ownScaleMax = Math.ceil((maxOwnVal * 1.15) / 5) * 5;
  const ownX = (pct: number) =>
    bridgePadL + (Math.max(0, Math.min(ownScaleMax, pct)) / Math.max(1, ownScaleMax)) * bridgePlotW;

  const focusedStep =
    activeStepIdx !== null && dilutionSteps[activeStepIdx]
      ? dilutionSteps[activeStepIdx]
      : dilutionSteps[dilutionSteps.length - 1] ?? null;

  // SVG Geometry — Chart B: 3-Case Exit Return Comparison (Grouped MOIC + Net IRR)
  const validScenarios = useMemo(
    () => scenarios.filter((s) => s.netMoic !== null && s.netIrrPct !== null),
    [scenarios]
  );
  const hasValidScenarios = validScenarios.length > 0;

  const compW = 560;
  const compH = 236;
  const compPadL = 48;
  const compPadR = 52;
  const compPadT = 34;
  const compPadB = 54;
  const compPlotW = compW - compPadL - compPadR;
  const compPlotH = compH - compPadT - compPadB;

  const maxMoicRaw = Math.max(
    4,
    ...validScenarios.map((s) => Math.max(0, s.netMoic ?? 0))
  );
  const moicAxisMax =
    maxMoicRaw <= 10
      ? Math.ceil(maxMoicRaw / 2) * 2
      : maxMoicRaw <= 30
        ? Math.ceil(maxMoicRaw / 5) * 5
        : Math.ceil(maxMoicRaw / 10) * 10;

  const maxIrrRaw = Math.max(
    40,
    ...validScenarios.map((s) => Math.max(0, s.netIrrPct ?? 0))
  );
  const irrAxisMax = Math.ceil((maxIrrRaw * 1.12) / 20) * 20;

  const moicY = (val: number) =>
    compPadT + compPlotH - (Math.max(0, Math.min(moicAxisMax, val)) / Math.max(1, moicAxisMax)) * compPlotH;
  const irrY = (val: number) =>
    compPadT + compPlotH - (Math.max(0, Math.min(irrAxisMax, val)) / Math.max(1, irrAxisMax)) * compPlotH;

  const focusedScenario =
    scenarios.find((s) => s.id === activeScenarioId) ??
    scenarios.find((s) => s.id === 'base') ??
    scenarios[0] ??
    null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* ================================================================= */}
      {/* (a) OWNERSHIP DILUTION BRIDGE — HORIZONTAL STEP / BRIDGE SVG      */}
      {/* ================================================================= */}
      <div className="dossier-sheet rounded-2xl p-5 flex flex-col justify-between space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
              Chart A · Cap Table Dilution Bridge
            </p>
            <h3 className="font-serif text-lg font-semibold text-[#10211B] leading-snug">
              Ownership Dilution Bridge
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {capTable.valid && capTable.totalDilutionPct !== null && (
              <span className="rounded-full bg-[#FAF8F3] border border-[#DFD9CC] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0B251F] tabular-nums">
                -{capTable.totalDilutionPct}% Cum. Dilution
              </span>
            )}
            <button
              type="button"
              onClick={onInspectProvenance}
              className="inline-flex items-center gap-1 rounded-full border border-[#B68D40]/50 bg-[#FBF6EA] hover:bg-[#0B251F] hover:text-[#E5D2A3] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#8E6923] transition-colors"
              title="Open Evidence Provenance Inspector"
            >
              <FileCheck2 className="h-2.5 w-2.5" />
              {provenanceLabel || 'Inspect Provenance'}
            </button>
          </div>
        </div>

        {dilutionSteps.length > 0 ? (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${bridgeW} ${bridgeH}`}
              className="w-full h-auto min-w-[400px]"
              role="img"
              aria-label="Ownership dilution bridge horizontal step chart"
            >
              {/* Vertical scale gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const tickVal = Math.round(ownScaleMax * t * 10) / 10;
                const x = ownX(tickVal);
                return (
                  <g key={`grid-${t}`}>
                    <line
                      x1={x}
                      x2={x}
                      y1={bridgePadT - 4}
                      y2={bridgePadT + dilutionSteps.length * rowStep - 6}
                      stroke={t === 0 ? '#C9C0AE' : '#ECE7DC'}
                      strokeWidth={t === 0 ? 1.2 : 1}
                      strokeDasharray={t === 0 ? undefined : '2 3'}
                    />
                    <text
                      x={x}
                      y={bridgePadT - 10}
                      textAnchor="middle"
                      className="fill-[#6B7A74] text-[9px] font-mono tabular-nums"
                    >
                      {tickVal}%
                    </text>
                  </g>
                );
              })}

              {/* Vertical step connectors between consecutive rounds */}
              {dilutionSteps.slice(0, -1).map((step, idx) => {
                const xEnd = ownX(step.valuePct);
                const y1 = bridgePadT + idx * rowStep + barH + 5;
                const y2 = bridgePadT + (idx + 1) * rowStep + 5;
                return (
                  <line
                    key={`conn-${step.id}`}
                    x1={xEnd}
                    x2={xEnd}
                    y1={y1}
                    y2={y2}
                    stroke="#B68D40"
                    strokeWidth={1.1}
                    strokeDasharray="2.5 2.5"
                    opacity={0.85}
                  />
                );
              })}

              {/* Horizontal step rows */}
              {dilutionSteps.map((step, idx) => {
                const yTop = bridgePadT + idx * rowStep + 5;
                const barW = Math.max(4, ownX(step.valuePct) - bridgePadL);
                const prevX = ownX(step.prevPct);
                const currX = ownX(step.valuePct);
                const hasDilutionWedge = !step.isFinal && step.prevPct > step.valuePct + 0.01;
                const isSelected = activeStepIdx === idx;

                return (
                  <g
                    key={step.id}
                    onMouseEnter={() => setActiveStepIdx(idx)}
                    onMouseLeave={() => setActiveStepIdx(null)}
                    onClick={() => setActiveStepIdx(idx)}
                    className="cursor-pointer"
                  >
                    {/* Subtle hover row band */}
                    <rect
                      x={2}
                      y={yTop - 6}
                      width={bridgeW - 4}
                      height={barH + 14}
                      rx={7}
                      fill={isSelected ? '#FBF6EA' : 'transparent'}
                      stroke={isSelected ? '#E5D2A3' : 'transparent'}
                      strokeWidth={1}
                    />

                    {/* Step name & sublabel */}
                    <text
                      x={10}
                      y={yTop + 10}
                      className={`text-[10.5px] font-sans font-semibold ${
                        step.isFinal ? 'fill-[#8E6923]' : 'fill-[#10211B]'
                      }`}
                    >
                      {step.label}
                    </text>
                    <text
                      x={10}
                      y={yTop + 21}
                      className="fill-[#6B7A74] text-[8.5px] font-mono"
                    >
                      {step.sublabel.length > 30 ? `${step.sublabel.slice(0, 29)}…` : step.sublabel}
                    </text>

                    {/* Track */}
                    <rect
                      x={bridgePadL}
                      y={yTop}
                      width={bridgePlotW}
                      height={barH}
                      rx={4}
                      fill="#F5F2EB"
                      stroke="#E5DFD2"
                      strokeWidth={0.9}
                    />

                    {/* Dilution erosion ghost wedge */}
                    {hasDilutionWedge && (
                      <rect
                        x={currX}
                        y={yTop + 1}
                        width={Math.max(2, prevX - currX)}
                        height={barH - 2}
                        rx={2}
                        fill="#9E3B2B"
                        fillOpacity={0.14}
                        stroke="#9E3B2B"
                        strokeWidth={0.9}
                        strokeDasharray="2.5 2"
                      />
                    )}

                    {/* Primary Ownership Bar */}
                    <rect
                      x={bridgePadL}
                      y={yTop}
                      width={barW}
                      height={barH}
                      rx={4}
                      fill={step.color}
                      opacity={activeStepIdx === null || isSelected ? 1 : 0.72}
                    />

                    {/* Subtle gold end-cap on Exit Ownership */}
                    {step.isFinal && (
                      <rect
                        x={bridgePadL + Math.max(0, barW - 4)}
                        y={yTop}
                        width={4}
                        height={barH}
                        rx={1.5}
                        fill="#0B251F"
                      />
                    )}

                    {/* Right-aligned tabular-nums readout */}
                    <text
                      x={bridgeW - 8}
                      y={yTop + 11}
                      textAnchor="end"
                      className={`text-[11px] font-mono font-bold tabular-nums ${
                        step.isFinal ? 'fill-[#8E6923]' : 'fill-[#0B251F]'
                      }`}
                    >
                      {step.valuePct.toFixed(2)}%
                    </text>
                    <text
                      x={bridgeW - 8}
                      y={yTop + 21}
                      textAnchor="end"
                      className={`text-[8.5px] font-mono tabular-nums ${
                        step.deltaPp !== null && step.deltaPp < 0
                          ? 'fill-[#9E3B2B]'
                          : 'fill-[#6B7A74]'
                      }`}
                    >
                      {step.deltaPp === null
                        ? 'Entry'
                        : step.isFinal
                          ? `${step.deltaPp >= 0 ? '+' : ''}${step.deltaPp.toFixed(2)}pp net`
                          : `${step.deltaPp >= 0 ? '+' : ''}${step.deltaPp.toFixed(2)}pp`}
                    </text>
                  </g>
                );
              })}

              {/* Legend strip inside SVG bottom */}
              <g transform={`translate(${bridgePadL}, ${bridgeH - 12})`}>
                <rect x={0} y={-7} width={9} height={7} rx={1.5} fill="#0B251F" />
                <text x={13} y={0} className="fill-[#52655E] text-[8.5px] font-mono">
                  Retained Stake
                </text>
                <rect
                  x={92}
                  y={-7}
                  width={9}
                  height={7}
                  rx={1.5}
                  fill="#9E3B2B"
                  fillOpacity={0.18}
                  stroke="#9E3B2B"
                  strokeDasharray="2 1.5"
                />
                <text x={105} y={0} className="fill-[#52655E] text-[8.5px] font-mono">
                  Round Dilution
                </text>
                <rect x={184} y={-7} width={9} height={7} rx={1.5} fill="#B68D40" />
                <text x={197} y={0} className="fill-[#52655E] text-[8.5px] font-mono">
                  Exit Ownership
                </text>
              </g>
            </svg>
          </div>
        ) : (
          <div className="rounded-xl bg-[#FAF8F3] border border-[#DFD9CC] p-4 text-xs text-[#52655E]">
            Enter positive Entry Check and Pre-Money Valuation to render the multi-round ownership dilution bridge.
          </div>
        )}

        {/* Interactive Formula Readout Footer */}
        <div className="pt-2.5 border-t border-[#EFECE3] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {focusedStep ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[#475852]">
              <span className="font-sans font-semibold text-[#10211B]">{focusedStep.label}:</span>
              <span className="text-[#0B251F] font-bold">{focusedStep.valuePct.toFixed(2)}%</span>
              {focusedStep.cumulativeInvestedM !== null && (
                <span>Cum. Deployed ${focusedStep.cumulativeInvestedM}M</span>
              )}
              {focusedStep.optionPoolPct !== null && (
                <span className="text-[#8E6923]">Pool {focusedStep.optionPoolPct}%</span>
              )}
            </div>
          ) : (
            <span className="text-[#6B7A74]">Hover or click any round bar to inspect dilution math.</span>
          )}
        </div>
      </div>

      {/* ================================================================= */}
      {/* (b) 3-CASE EXIT RETURN COMPARISON — GROUPED MOIC & NET IRR SVG    */}
      {/* ================================================================= */}
      <div className="dossier-sheet rounded-2xl p-5 flex flex-col justify-between space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <p className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#8E6923] font-semibold">
              Chart B · 3-Case Exit Return Comparison ({horizonYears}Y Net)
            </p>
            <h3 className="font-serif text-lg font-semibold text-[#10211B] leading-snug">
              Downside / Base / Upside MOIC &amp; Net IRR
            </h3>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-[#475852]">
              <span className="inline-block h-2 w-2 rounded-sm bg-[#0B251F]" /> MOIC
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-[9.5px] text-[#475852]">
              <span className="inline-block h-2 w-2 rounded-sm border border-[#0B251F] bg-[#E8F1EE]" /> Net IRR
            </span>
            <button
              type="button"
              onClick={onInspectProvenance}
              className="inline-flex items-center gap-1 rounded-full border border-[#B68D40]/50 bg-[#FBF6EA] hover:bg-[#0B251F] hover:text-[#E5D2A3] px-2 py-0.5 font-mono text-[9.5px] font-semibold text-[#8E6923] transition-colors"
              title="Open Evidence Provenance Inspector"
            >
              <FileCheck2 className="h-2.5 w-2.5" />
              {provenanceLabel || 'Inspect Provenance'}
            </button>
          </div>
        </div>

        {hasValidScenarios ? (
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${compW} ${compH}`}
              className="w-full h-auto min-w-[400px]"
              role="img"
              aria-label="3-case exit return grouped bar chart comparing Downside, Base, and Upside MOIC and Net IRR"
            >
              <defs>
                <pattern
                  id="meridian-irr-stripe-downside"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="6" height="6" fill="#F9ECE9" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#9E3B2B" strokeWidth="2.2" strokeOpacity="0.55" />
                </pattern>
                <pattern
                  id="meridian-irr-stripe-base"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="6" height="6" fill="#FBF5E7" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#B68D40" strokeWidth="2.2" strokeOpacity="0.58" />
                </pattern>
                <pattern
                  id="meridian-irr-stripe-upside"
                  width="6"
                  height="6"
                  patternUnits="userSpaceOnUse"
                  patternTransform="rotate(45)"
                >
                  <rect width="6" height="6" fill="#E8F1EE" />
                  <line x1="0" y1="0" x2="0" y2="6" stroke="#0B251F" strokeWidth="2.2" strokeOpacity="0.48" />
                </pattern>
              </defs>

              {/* Axis headers */}
              <text
                x={compPadL - 6}
                y={16}
                textAnchor="end"
                className="fill-[#0B251F] text-[8.5px] font-mono font-bold uppercase"
              >
                MOIC (x)
              </text>
              <text
                x={compW - compPadR + 6}
                y={16}
                textAnchor="start"
                className="fill-[#8E6923] text-[8.5px] font-mono font-bold uppercase"
              >
                Net IRR
              </text>

              {/* Dual-axis horizontal gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = compPadT + compPlotH - t * compPlotH;
                const mTick = Math.round(moicAxisMax * t * 10) / 10;
                const iTick = Math.round(irrAxisMax * t);
                return (
                  <g key={`ygrid-${t}`}>
                    <line
                      x1={compPadL}
                      x2={compW - compPadR}
                      y1={y}
                      y2={y}
                      stroke={t === 0 ? '#BFB6A4' : '#ECE7DC'}
                      strokeWidth={t === 0 ? 1.2 : 1}
                      strokeDasharray={t === 0 ? undefined : '2 3'}
                    />
                    <text
                      x={compPadL - 7}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-[#6B7A74] text-[9px] font-mono tabular-nums"
                    >
                      {mTick}x
                    </text>
                    <text
                      x={compW - compPadR + 7}
                      y={y + 3}
                      textAnchor="start"
                      className="fill-[#8E6923] text-[9px] font-mono tabular-nums"
                    >
                      {iTick}%
                    </text>
                  </g>
                );
              })}

              {/* 3 Grouped Scenario Clusters */}
              {scenarios.map((s, idx) => {
                const st = SCENARIO_STYLE[s.id];
                const groupW = compPlotW / Math.max(1, scenarios.length);
                const centerX = compPadL + idx * groupW + groupW / 2;
                const barW = 38;
                const gap = 10;
                const moicX = centerX - gap / 2 - barW;
                const irrX = centerX + gap / 2;

                const moicVal = s.netMoic ?? 0;
                const irrVal = s.netIrrPct ?? 0;
                const yM = moicY(moicVal);
                const hM = Math.max(4, compPadT + compPlotH - yM);
                const yI = irrY(Math.max(0, irrVal));
                const hI = irrVal <= 0 ? 4 : Math.max(4, compPadT + compPlotH - yI);

                const isHovered = activeScenarioId === s.id;

                return (
                  <g
                    key={s.id}
                    onMouseEnter={() => setActiveScenarioId(s.id)}
                    onMouseLeave={() => setActiveScenarioId(null)}
                    onClick={() => setActiveScenarioId(s.id)}
                    className="cursor-pointer"
                  >
                    {/* Subtle hover cluster panel */}
                    <rect
                      x={centerX - barW - gap / 2 - 12}
                      y={compPadT - 14}
                      width={barW * 2 + gap + 24}
                      height={compPlotH + 58}
                      rx={8}
                      fill={isHovered ? '#FAF8F3' : 'transparent'}
                      stroke={isHovered ? '#E5D2A3' : 'transparent'}
                      strokeWidth={1}
                    />

                    {/* Net MOIC solid bar */}
                    <rect
                      x={moicX}
                      y={yM}
                      width={barW}
                      height={hM}
                      rx={4}
                      fill={st.fill}
                      opacity={activeScenarioId === null || isHovered ? 1 : 0.72}
                    />
                    <text
                      x={moicX + barW / 2}
                      y={Math.max(compPadT - 4, yM - 5)}
                      textAnchor="middle"
                      fill={st.fill}
                      className="text-[10px] font-mono font-bold tabular-nums"
                    >
                      {s.netMoic !== null ? `${s.netMoic.toFixed(1)}x` : '—'}
                    </text>

                    {/* Net IRR hatched paired bar */}
                    <rect
                      x={irrX}
                      y={yI}
                      width={barW}
                      height={hI}
                      rx={4}
                      fill={`url(#${st.patternId})`}
                      stroke={st.fill}
                      strokeWidth={1.4}
                      opacity={activeScenarioId === null || isHovered ? 1 : 0.72}
                    />
                    <text
                      x={irrX + barW / 2}
                      y={Math.max(compPadT - 4, yI - 5)}
                      textAnchor="middle"
                      fill={irrVal < 0 ? '#9E3B2B' : '#10211B'}
                      className="text-[10px] font-mono font-bold tabular-nums"
                    >
                      {s.netIrrPct !== null ? `${s.netIrrPct.toFixed(1)}%` : '—'}
                    </text>

                    {/* X-axis cluster label */}
                    <text
                      x={centerX}
                      y={compPadT + compPlotH + 17}
                      textAnchor="middle"
                      fill={st.fill}
                      className="text-[11px] font-serif font-bold"
                    >
                      {st.shortLabel}
                    </text>
                    <text
                      x={centerX}
                      y={compPadT + compPlotH + 30}
                      textAnchor="middle"
                      className="fill-[#52655E] text-[8.5px] font-mono tabular-nums"
                    >
                      {s.arrCagrPct}% CAGR · {s.exitMultiple}x
                    </text>
                    <text
                      x={centerX}
                      y={compPadT + compPlotH + 41}
                      textAnchor="middle"
                      className="fill-[#8E6923] text-[8.5px] font-mono tabular-nums"
                    >
                      EV {s.exitValuationM !== null ? `$${s.exitValuationM}M` : '—'}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        ) : (
          <div className="rounded-xl bg-[#FAF8F3] border border-[#DFD9CC] p-4 text-xs text-[#52655E]">
            Return comparison unavailable — provide positive Current ARR, Entry Check, and Pre-Money Valuation.
          </div>
        )}

        {/* Interactive Scenario Readout Footer */}
        <div className="pt-2.5 border-t border-[#EFECE3] flex flex-wrap items-center justify-between gap-2 text-[11px]">
          {focusedScenario && focusedScenario.netMoic !== null ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono tabular-nums text-[#475852]">
              <span
                className={`rounded-full border px-2 py-0.5 text-[9.5px] font-bold ${
                  SCENARIO_STYLE[focusedScenario.id].badgeCls
                }`}
              >
                {focusedScenario.label}
              </span>
              <span>
                Term ARR <strong className="text-[#10211B]">${focusedScenario.terminalArrM}M</strong>
              </span>
              <span>
                Net Proceeds <strong className="text-[#0B251F]">${focusedScenario.netFundProceedsM}M</strong>
              </span>
              <span>
                Gross <strong className="text-[#52655E]">{focusedScenario.grossMoic}x</strong> → Net{' '}
                <strong className="text-[#8E6923]">{focusedScenario.netMoic}x</strong>
              </span>
            </div>
          ) : (
            <span className="text-[#6B7A74]">Hover or click any scenario cluster to inspect net waterfall proceeds.</span>
          )}
        </div>
      </div>
    </div>
  );
}
