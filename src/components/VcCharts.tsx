'use client';

import React, { useEffect, useRef, useState } from 'react';
import { gsap, prefersReducedMotion } from '@/lib/gsap';
import type {
  CompanyHealthAssessment,
  CurrencyCode,
  FundReturnerModel,
  IcScores,
  PortfolioCompany,
  ReserveAllocationPlan,
  UnitEconomicsAudit,
} from '@/lib/vc/types';
import { formatMoic, formatMoneyM, formatPct } from './formatters';

// ============================================================================
// CHART 1: Fund-Returner Waterfall Chart (GSAP animated bars + fund return line)
// ============================================================================
export function FundReturnerWaterfallChart({
  model,
  fundSizeM,
  currency,
}: {
  model: FundReturnerModel;
  fundSizeM: number;
  currency: CurrencyCode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const scenarios = model.waterfallScenarios || [];
  const maxProceeds = Math.max(
    fundSizeM * 1.15,
    ...scenarios.map((s) => s.fundProceedsM),
    model.entryCheckM * 2,
    1
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-waterfall-bar]',
        { scaleY: 0, opacity: 0.25, transformOrigin: 'bottom center' },
        {
          scaleY: 1,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity',
        }
      );
      gsap.fromTo(
        '[data-fund-line]',
        { opacity: 0, x: -12 },
        { opacity: 1, x: 0, duration: 0.55, delay: 0.25, ease: 'power2.out', clearProps: 'transform,opacity' }
      );
    }, el);
    return () => ctx.revert();
  }, [model, fundSizeM]);

  const W = 520;
  const H = 250;
  const padL = 54;
  const padR = 20;
  const padT = 30;
  const padB = 48;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const yPos = (val: number) => padT + plotH - (Math.max(0, val) / maxProceeds) * plotH;
  const fundLineY = yPos(fundSizeM);

  const items = [
    {
      label: 'Entry Check',
      fundProceedsM: model.entryCheckM,
      exitValuationM: model.entryOwnershipPct > 0 ? (model.entryCheckM / (model.entryOwnershipPct / 100)) : 0,
      moic: 1.0,
      fundReturnedPct: (model.entryCheckM / Math.max(fundSizeM, 1)) * 100,
      isCheck: true,
    },
    ...scenarios.map((s) => ({ ...s, isCheck: false })),
  ];

  const barStep = plotW / Math.max(items.length, 1);
  const barW = Math.min(54, barStep * 0.58);

  return (
    <div ref={containerRef} className="dossier-sheet rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
            Chart 01 · Power-Law Proceeds
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#121A2E] leading-snug">
            Fund-Returner Waterfall
          </h3>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-mono font-medium border ${
            model.canReturnFund
              ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
              : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
          }`}
        >
          {model.canReturnFund ? 'Fund-Returner Capable' : 'Sub-Fund-Returner Math'}
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[360px]" role="img" aria-label="Fund returner waterfall chart">
          {/* Horizontal gridlines */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const val = maxProceeds * t;
            const y = yPos(val);
            return (
              <g key={t}>
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#E3E6EE" strokeWidth={1} />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#5E6680] text-[9.5px] font-mono tabular-nums"
                >
                  {formatMoneyM(val, currency, 0)}
                </text>
              </g>
            );
          })}

          {/* Dashed Fund-Size Return Line */}
          <g data-fund-line="">
            <line
              x1={padL}
              x2={W - padR}
              y1={fundLineY}
              y2={fundLineY}
              stroke="#4A67E8"
              strokeWidth={1.6}
              strokeDasharray="5 4"
            />
            <rect
              x={W - padR - 134}
              y={Math.max(4, fundLineY - 19)}
              width={132}
              height={16}
              rx={3}
              fill="#EEF1FD"
              stroke="#B8C4F5"
            />
            <text
              x={W - padR - 68}
              y={Math.max(15, fundLineY - 8)}
              textAnchor="middle"
              className="fill-[#1E3FBF] text-[9px] font-mono font-semibold"
            >
              1x Fund ({formatMoneyM(fundSizeM, currency, 0)})
            </text>
          </g>

          {/* Bars */}
          {items.map((item, idx) => {
            const cx = padL + idx * barStep + barStep / 2;
            const x = cx - barW / 2;
            const y = yPos(item.fundProceedsM);
            const h = Math.max(3, padT + plotH - y);
            const isFundReturner = item.fundProceedsM >= fundSizeM;
            const fill = item.isCheck
              ? '#8A8D98'
              : isFundReturner
              ? '#0E1A36'
              : item.moic >= 3
              ? '#0E7A55'
              : item.moic >= 1
              ? '#4A67E8'
              : '#B91C1C';

            return (
              <g
                key={item.label}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  data-waterfall-bar=""
                  x={x}
                  y={y}
                  width={barW}
                  height={h}
                  rx={4}
                  fill={fill}
                  opacity={hoveredIdx === null || hoveredIdx === idx ? 1 : 0.65}
                />
                {isFundReturner && !item.isCheck && (
                  <rect
                    data-waterfall-bar=""
                    x={x}
                    y={y}
                    width={barW}
                    height={3.5}
                    rx={1.5}
                    fill="#2447E0"
                  />
                )}
                {/* MOIC above bar */}
                <text
                  x={cx}
                  y={Math.max(14, y - 6)}
                  textAnchor="middle"
                  className="fill-[#121A2E] text-[10px] font-mono font-semibold tabular-nums"
                >
                  {item.isCheck ? formatMoneyM(item.fundProceedsM, currency, 1) : `${item.moic.toFixed(1)}x`}
                </text>
                {/* X-axis label */}
                <text
                  x={cx}
                  y={H - 24}
                  textAnchor="middle"
                  className="fill-[#2C303E] text-[9.5px] font-sans font-medium"
                >
                  {item.label.length > 13 ? `${item.label.slice(0, 12)}…` : item.label}
                </text>
                <text
                  x={cx}
                  y={H - 10}
                  textAnchor="middle"
                  className="fill-[#5E6680] text-[9px] font-mono tabular-nums"
                >
                  {formatMoneyM(item.fundProceedsM, currency, 1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive footer readout */}
      <div className="mt-3 pt-3 border-t border-[#EEF0F5] flex flex-wrap items-center justify-between gap-2 text-xs">
        {hoveredIdx !== null && items[hoveredIdx] ? (
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[#121A2E]">
            <span className="font-sans font-semibold">{items[hoveredIdx].label}:</span>
            <span>Exit Val {formatMoneyM(items[hoveredIdx].exitValuationM, currency, 0)}</span>
            <span className="text-[#0E7A55]">Proceeds {formatMoneyM(items[hoveredIdx].fundProceedsM, currency, 1)}</span>
            <span className="text-[#1E3FBF]">{items[hoveredIdx].fundReturnedPct.toFixed(0)}% of Fund</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#3F4863]">
            <span>
              Exit Own: <strong className="font-mono text-[#121A2E]">{formatPct(model.exitOwnershipPct, 1)}</strong>
            </span>
            <span>
              Req. Exit (Fund):{' '}
              <strong className="font-mono text-[#121A2E]">
                {formatMoneyM(model.requiredExitValToReturnFundM, currency, 0)}
              </strong>
            </span>
            <span>
              Base MOIC: <strong className="font-mono text-[#0E7A55]">{formatMoic(model.projectedMoic)}</strong>
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// CHART 2: Unit Economics Bridge Chart (GMV/Rev -> GM -> Deductions -> Net CM)
// ============================================================================
export function UnitEconomicsBridgeChart({ audit }: { audit: UnitEconomicsAudit }) {
  const containerRef = useRef<HTMLDivElement>(null);

  const steps =
    audit.bridgeSteps && audit.bridgeSteps.length > 0
      ? audit.bridgeSteps
      : [
          { label: 'Gross Revenue / GMV', valuePct: 100, tone: 'positive' as const },
          { label: 'Gross Margin', valuePct: audit.grossMarginPct, tone: 'positive' as const },
          {
            label: 'Fulfillment & CAC Load',
            valuePct: -(audit.grossMarginPct - audit.netContributionMarginPct),
            tone: 'deduct' as const,
          },
          { label: 'Net Contribution', valuePct: audit.netContributionMarginPct, tone: 'net' as const },
        ];

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-bridge-bar]',
        { scaleX: 0, opacity: 0.3, transformOrigin: 'left center' },
        {
          scaleX: 1,
          opacity: 1,
          duration: 0.6,
          stagger: 0.09,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [audit]);

  const maxAbs = Math.max(100, ...steps.map((s) => Math.abs(s.valuePct)));

  return (
    <div ref={containerRef} className="dossier-sheet rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
            Chart 02 · Margin Decomposition
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#121A2E] leading-snug">
            Unit Economics Bridge
          </h3>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-mono font-medium border ${
            audit.aggregatorTrapDetected || audit.netContributionMarginPct <= 0
              ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
              : audit.netContributionMarginPct >= 40
              ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
              : 'bg-[#EEF1FD] text-[#1E3FBF] border-[#B8C4F5]'
          }`}
        >
          {audit.aggregatorTrapDetected
            ? 'GMV Aggregator Trap'
            : `Net CM ${formatPct(audit.netContributionMarginPct, 1)}`}
        </span>
      </div>

      <div className="space-y-3.5">
        {steps.map((step, i) => {
          const isNeg = step.valuePct < 0;
          const pctWidth = Math.min(100, Math.max(4, (Math.abs(step.valuePct) / maxAbs) * 100));
          const barColor =
            step.tone === 'deduct'
              ? 'bg-[#B91C1C]/80'
              : step.tone === 'net'
              ? isNeg || audit.aggregatorTrapDetected
                ? 'bg-[#B91C1C]'
                : 'bg-[#0E1A36]'
              : i === 0
              ? 'bg-[#3F4863]'
              : 'bg-[#0E7A55]';

          return (
            <div key={`${step.label}-${i}`} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#1F2433] flex items-center gap-1.5">
                  <span className="font-mono text-[10px] text-[#5E6680]">0{i + 1}</span>
                  {step.label}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isNeg || (step.tone === 'net' && step.valuePct <= 0)
                      ? 'text-[#B91C1C]'
                      : step.tone === 'net'
                      ? 'text-[#0E1A36]'
                      : 'text-[#0E7A55]'
                  }`}
                >
                  {step.valuePct > 0 && step.tone !== 'positive' && step.tone !== 'net' ? '+' : ''}
                  {step.valuePct.toFixed(1)}%
                </span>
              </div>
              <div className="h-6 w-full rounded-md bg-[#EEF0F5] border border-[#E3E6EE] overflow-hidden relative flex items-center">
                <div
                  data-bridge-bar=""
                  className={`h-full rounded-r-md ${barColor} transition-colors`}
                  style={{ width: `${pctWidth}%` }}
                />
                {step.tone === 'net' && (
                  <span className="absolute right-2 text-[10px] font-mono uppercase tracking-wider text-[#3F4863]">
                    {step.valuePct <= 0 ? 'Cash-Burning Unit' : 'Unit Profitable'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-3 border-t border-[#EEF0F5] grid grid-cols-3 gap-2 text-xs">
        <div>
          <span className="text-[#5E6680] block text-[10px] uppercase tracking-wider">LTV : CAC</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              audit.ltvCacRatio >= 3 ? 'text-[#0E7A55]' : 'text-[#B91C1C]'
            }`}
          >
            {audit.ltvCacRatio.toFixed(1)}x
          </span>
        </div>
        <div>
          <span className="text-[#5E6680] block text-[10px] uppercase tracking-wider">CAC Payback</span>
          <span className="font-mono font-semibold tabular-nums text-[#121A2E]">
            {audit.cacPaybackMonths.toFixed(1)} mo
          </span>
        </div>
        <div>
          <span className="text-[#5E6680] block text-[10px] uppercase tracking-wider">Burn Multiple</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              audit.burnMultiple <= 1.8 ? 'text-[#0E7A55]' : audit.burnMultiple <= 3 ? 'text-[#1E3FBF]' : 'text-[#B91C1C]'
            }`}
          >
            {audit.burnMultiple.toFixed(2)}x
          </span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// CHART 3: 6-Axis IC Conviction Spider Radar (GSAP expand from center)
// ============================================================================
export function IcConvictionRadarChart({ scores }: { scores: IcScores }) {
  const containerRef = useRef<HTMLDivElement>(null);

  const axes = [
    { key: 'mandateFit', label: 'Mandate Fit', value: scores.mandateFit },
    { key: 'bottomUpTam', label: 'Bottom-Up TAM', value: scores.bottomUpTam },
    { key: 'unitEconomics', label: 'Unit Economics', value: scores.unitEconomics },
    { key: 'architectedRepeat', label: 'Repeat Loop', value: scores.architectedRepeat },
    { key: 'structuralMoat', label: 'Structural Moat', value: scores.structuralMoat },
    { key: 'exitPath', label: 'Exit Path', value: scores.exitPath },
  ];

  const cx = 175;
  const cy = 138;
  const maxR = 86;

  const pointAt = (idx: number, pct: number) => {
    const angle = (-90 + idx * 60) * (Math.PI / 180);
    const r = (Math.max(0, Math.min(100, pct)) / 100) * maxR;
    return { x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) };
  };

  const polygonPoints = axes
    .map((a, idx) => {
      const p = pointAt(idx, a.value);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-radar-shape]',
        { scale: 0.15, opacity: 0, svgOrigin: `${cx} ${cy}` },
        {
          scale: 1,
          opacity: 1,
          duration: 0.72,
          ease: 'back.out(1.25)',
          clearProps: 'transform,opacity',
        }
      );
      gsap.fromTo(
        '[data-radar-dot]',
        { scale: 0, opacity: 0, transformOrigin: 'center center' },
        {
          scale: 1,
          opacity: 1,
          duration: 0.45,
          stagger: 0.06,
          delay: 0.25,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [scores]);

  return (
    <div ref={containerRef} className="dossier-sheet rounded-xl p-5 flex flex-col justify-between">
      <div className="flex items-start justify-between gap-3 mb-2">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
            Chart 03 · 6-Axis Scorecard
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#121A2E] leading-snug">
            IC Conviction Radar
          </h3>
        </div>
        <div className="text-right">
          <span className="text-[10px] uppercase tracking-wider text-[#5E6680] block">Composite</span>
          <span className="font-mono text-lg font-bold text-[#0E1A36] tabular-nums">
            {scores.compositeScore}
            <span className="text-xs font-normal text-[#5E6680]">/100</span>
          </span>
        </div>
      </div>

      <svg viewBox="0 0 350 278" className="w-full h-auto max-h-[268px]" role="img" aria-label="6-axis IC conviction radar">
        {/* Concentric rings */}
        {[25, 50, 75, 100].map((ring) => {
          const pts = axes
            .map((_, idx) => {
              const p = pointAt(idx, ring);
              return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ring}
              points={pts}
              fill={ring === 100 ? '#FBFBFC' : 'none'}
              stroke="#D9DCE5"
              strokeWidth={ring === 100 ? 1.2 : 0.9}
              strokeDasharray={ring === 50 ? '3 3' : undefined}
            />
          );
        })}

        {/* Spokes */}
        {axes.map((a, idx) => {
          const p = pointAt(idx, 100);
          return <line key={a.key} x1={cx} y1={cy} x2={p.x} y2={p.y} stroke="#DDE1EB" strokeWidth={1} />;
        })}

        {/* Animated Conviction Polygon */}
        <polygon
          data-radar-shape=""
          points={polygonPoints}
          fill="rgba(11, 37, 31, 0.22)"
          stroke="#0E1A36"
          strokeWidth={2.2}
          strokeLinejoin="round"
        />

        {/* Brass-gold vertices */}
        {axes.map((a, idx) => {
          const p = pointAt(idx, a.value);
          return (
            <circle
              key={`dot-${a.key}`}
              data-radar-dot=""
              cx={p.x}
              cy={p.y}
              r={4.5}
              fill="#4A67E8"
              stroke="#FFFFFF"
              strokeWidth={1.6}
            />
          );
        })}

        {/* Axis labels & numeric scores */}
        {axes.map((a, idx) => {
          const lp = pointAt(idx, 126);
          const anchor =
            Math.abs(lp.x - cx) < 12 ? 'middle' : lp.x > cx ? 'start' : 'end';
          const yAdj = idx === 0 ? -4 : idx === 3 ? 12 : 4;
          return (
            <g key={`lbl-${a.key}`}>
              <text
                x={lp.x}
                y={lp.y + yAdj}
                textAnchor={anchor}
                className="fill-[#1F2433] text-[10px] font-sans font-semibold"
              >
                {a.label}
              </text>
              <text
                x={lp.x}
                y={lp.y + yAdj + 12}
                textAnchor={anchor}
                className="fill-[#1E3FBF] text-[10px] font-mono font-semibold tabular-nums"
              >
                {a.value}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ============================================================================
// CHART 4: Interactive Portfolio Quadrant Scatter Plot
// ============================================================================
export function PortfolioQuadrantChart({
  assessments,
  companies,
  selectedCompanyId,
  onSelectCompany,
  currency,
}: {
  assessments: CompanyHealthAssessment[];
  companies: PortfolioCompany[];
  selectedCompanyId: string | null;
  onSelectCompany: (companyId: string) => void;
  currency: CurrencyCode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const compMap = new Map(companies.map((c) => [c.id, c]));

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-quad-bubble]',
        { scale: 0, opacity: 0, transformOrigin: 'center center' },
        {
          scale: 1,
          opacity: 1,
          duration: 0.55,
          stagger: 0.07,
          ease: 'back.out(1.4)',
          clearProps: 'transform,opacity',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [assessments.length]);

  const W = 580;
  const H = 300;
  const padL = 56;
  const padR = 24;
  const padT = 26;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxRunway = Math.max(36, ...assessments.map((a) => Math.min(48, a.runwayMonths + 4)));
  const minGrowth = Math.min(-25, ...assessments.map((a) => a.annualizedGrowthPct - 10));
  const maxGrowth = Math.max(160, ...assessments.map((a) => Math.min(350, a.annualizedGrowthPct + 25)));

  const xScale = (runway: number) =>
    padL + (Math.max(0, Math.min(maxRunway, runway)) / maxRunway) * plotW;
  const yScale = (growth: number) =>
    padT +
    plotH -
    ((Math.max(minGrowth, Math.min(maxGrowth, growth)) - minGrowth) / Math.max(1, maxGrowth - minGrowth)) *
      plotH;

  const cliffX = xScale(9);
  const strongX = xScale(16);
  const growthThresholdY = yScale(75);

  const statusColor = (status: CompanyHealthAssessment['healthStatus']) => {
    switch (status) {
      case 'OUTPERFORMER':
        return '#0E1A36';
      case 'ON_TRACK':
        return '#0E7A55';
      case 'WATCHLIST':
        return '#4A67E8';
      case 'CRITICAL_CLIFF':
        return '#B91C1C';
    }
  };

  const activeItem = assessments.find((a) => a.companyId === (hoveredId || selectedCompanyId));

  return (
    <div ref={containerRef} className="dossier-sheet rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
            Chart 04 · Portfolio Triage Matrix
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
            Runway vs. Annualized Growth Quadrant
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#3F4863]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0E1A36]" /> Outperformer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0E7A55]" /> Default-Alive
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#4A67E8]" /> Watchlist
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]" /> Cliff &lt;9m
          </span>
        </div>
      </div>

      <div className="w-full overflow-x-auto">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto min-w-[440px]" role="img" aria-label="Portfolio quadrant scatter plot">
          {/* Shaded Quadrant Zones */}
          {/* Critical Runway Cliff (< 9m) */}
          <rect
            x={padL}
            y={padT}
            width={Math.max(0, cliffX - padL)}
            height={plotH}
            fill="#FEF2F2"
            opacity={0.78}
          />
          {/* Breakout Outperformers (top right) */}
          <rect
            x={strongX}
            y={padT}
            width={Math.max(0, W - padR - strongX)}
            height={Math.max(0, growthThresholdY - padT)}
            fill="#EBF7F5"
            opacity={0.78}
          />
          {/* Watchlist Drift (middle/lower) */}
          <rect
            x={cliffX}
            y={growthThresholdY}
            width={Math.max(0, W - padR - cliffX)}
            height={Math.max(0, padT + plotH - growthThresholdY)}
            fill="#EEF1FD"
            opacity={0.55}
          />
          {/* Default-Alive Core (middle-top) */}
          <rect
            x={cliffX}
            y={padT}
            width={Math.max(0, strongX - cliffX)}
            height={Math.max(0, growthThresholdY - padT)}
            fill="#F7F8FB"
            opacity={0.7}
          />

          {/* Zone Labels */}
          <text x={padL + 6} y={padT + 14} className="fill-[#B91C1C] text-[9px] font-mono uppercase font-semibold">
            Critical Cliff (&lt;9m)
          </text>
          <text x={W - padR - 6} y={padT + 14} textAnchor="end" className="fill-[#0E7A55] text-[9px] font-mono uppercase font-semibold">
            Breakout Outperformers
          </text>
          <text x={cliffX + 6} y={padT + 14} className="fill-[#3F4863] text-[9px] font-mono uppercase">
            Default-Alive Core
          </text>
          <text x={W - padR - 6} y={padT + plotH - 8} textAnchor="end" className="fill-[#1E3FBF] text-[9px] font-mono uppercase">
            Watchlist Drift
          </text>

          {/* Threshold lines */}
          <line x1={cliffX} x2={cliffX} y1={padT} y2={padT + plotH} stroke="#DC2626" strokeWidth={1.2} strokeDasharray="4 3" />
          <line x1={padL} x2={W - padR} y1={growthThresholdY} y2={growthThresholdY} stroke="#4A67E8" strokeWidth={1} strokeDasharray="4 4" />

          {/* Axes frame */}
          <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#D9DCE5" strokeWidth={1.2} />

          {/* X-axis ticks */}
          {[0, 9, 18, 27, 36].filter((m) => m <= maxRunway).map((m) => {
            const x = xScale(m);
            return (
              <g key={`x-${m}`}>
                <line x1={x} x2={x} y1={padT + plotH} y2={padT + plotH + 4} stroke="#9E9788" />
                <text x={x} y={padT + plotH + 16} textAnchor="middle" className="fill-[#5E6680] text-[9.5px] font-mono tabular-nums">
                  {m}m
                </text>
              </g>
            );
          })}
          <text x={padL + plotW / 2} y={H - 6} textAnchor="middle" className="fill-[#3F4863] text-[10px] font-sans font-medium">
            Cash Runway (Months) · Bubble Size = Invested Capital
          </text>

          {/* Y-axis ticks */}
          {[0, 75, 150, 225].filter((g) => g >= minGrowth && g <= maxGrowth).map((g) => {
            const y = yScale(g);
            return (
              <g key={`y-${g}`}>
                <line x1={padL - 4} x2={padL} y1={y} y2={y} stroke="#9E9788" />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" className="fill-[#5E6680] text-[9.5px] font-mono tabular-nums">
                  {g}%
                </text>
              </g>
            );
          })}

          {/* Clickable Company Bubbles */}
          {assessments.map((a) => {
            const comp = compMap.get(a.companyId);
            const invested = comp?.investedM ?? 1.5;
            const r = Math.max(8, Math.min(20, 6 + invested * 4.2));
            const cx = xScale(a.runwayMonths);
            const cy = yScale(a.annualizedGrowthPct);
            const isSelected = a.companyId === selectedCompanyId;
            const isHovered = a.companyId === hoveredId;
            const color = statusColor(a.healthStatus);

            return (
              <g
                key={a.companyId}
                onClick={() => onSelectCompany(a.companyId)}
                onMouseEnter={() => setHoveredId(a.companyId)}
                onMouseLeave={() => setHoveredId(null)}
                className="cursor-pointer"
              >
                {(isSelected || isHovered) && (
                  <circle cx={cx} cy={cy} r={r + 5} fill="none" stroke="#4A67E8" strokeWidth={2} />
                )}
                <circle
                  data-quad-bubble=""
                  cx={cx}
                  cy={cy}
                  r={r}
                  fill={color}
                  fillOpacity={0.86}
                  stroke="#FFFFFF"
                  strokeWidth={1.8}
                />
                <text
                  x={cx}
                  y={cy - r - 5}
                  textAnchor="middle"
                  className="fill-[#121A2E] text-[9.5px] font-sans font-semibold pointer-events-none"
                >
                  {a.companyName.split(' ')[0]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 pt-2.5 border-t border-[#EEF0F5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#3F4863]">
        {activeItem ? (
          <>
            <span className="font-semibold text-[#121A2E]">
              {activeItem.companyName}{' '}
              <span className="font-normal text-[#5E6680]">({activeItem.sector})</span>
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span>Runway {activeItem.runwayMonths.toFixed(1)}m</span>
              <span>Growth {activeItem.annualizedGrowthPct.toFixed(0)}%/yr</span>
              <span>ARR {formatMoneyM(activeItem.arrM, currency, 2)}</span>
              <span className="text-[#1E3FBF]">Drift {activeItem.thesisDriftScore}/100</span>
            </div>
          </>
        ) : (
          <span>Click any portfolio bubble to inspect IC Underwriting vs. Actual Thesis Drift below.</span>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// CHART 5: Reserve Allocation & TVPI Simulator Chart (animates on slider drag)
// ============================================================================
export function ReserveTvpiSimulatorChart({
  plan,
  currency,
}: {
  plan: ReserveAllocationPlan;
  currency: CurrencyCode;
}) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || prefersReducedMotion()) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '[data-tvpi-bar]',
        { scaleX: 0.92, opacity: 0.85, transformOrigin: 'left center' },
        {
          scaleX: 1,
          opacity: 1,
          duration: 0.35,
          ease: 'power2.out',
          clearProps: 'transform,opacity',
        }
      );
    }, el);
    return () => ctx.revert();
  }, [plan.winnerWeightPct, plan.optimizedTvpi]);

  const maxTvpi = Math.max(4.5, plan.optimizedTvpi * 1.18, plan.baselineTvpi * 1.18);
  const basePct = Math.min(100, (plan.baselineTvpi / maxTvpi) * 100);
  const optPct = Math.min(100, (plan.optimizedTvpi / maxTvpi) * 100);

  const totalPool = Math.max(
    plan.totalFundSizeM,
    plan.totalDeployedM + plan.allocatedToWinnersM + plan.allocatedToBridgesM + plan.unallocatedDryPowderM,
    1
  );

  const segments = [
    { label: 'Deployed Initial', val: plan.totalDeployedM, color: '#0E1A36' },
    { label: 'Winner Follow-Ons', val: plan.allocatedToWinnersM, color: '#0E7A55' },
    { label: 'Milestone Bridges', val: plan.allocatedToBridgesM, color: '#4A67E8' },
    { label: 'Dry Powder', val: plan.unallocatedDryPowderM, color: '#D6CEBE' },
  ];

  return (
    <div ref={containerRef} className="dossier-sheet rounded-xl p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#5E6680] font-semibold">
            Chart 05 · Reserve Optimization
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#121A2E]">
            Baseline vs. Power-Law TVPI Lift
          </h3>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-mono font-semibold border tabular-nums ${
            plan.tvpiLiftDelta >= 0
              ? 'bg-[#EBF7F5] text-[#0E7A55] border-[#9CA8D2]'
              : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
          }`}
        >
          {plan.tvpiLiftDelta >= 0 ? '+' : ''}
          {plan.tvpiLiftDelta.toFixed(2)}x TVPI Lift
        </span>
      </div>

      {/* TVPI Comparison Bars */}
      <div className="space-y-3 mb-5">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#3F4863] font-medium">Baseline Pro-Rata (Even Spread)</span>
            <span className="font-mono font-semibold text-[#3F4863] tabular-nums">
              {plan.baselineTvpi.toFixed(2)}x TVPI
            </span>
          </div>
          <div className="h-7 rounded-md bg-[#EEF0F5] border border-[#E3E6EE] overflow-hidden">
            <div
              className="h-full bg-[#8A8D98] transition-all duration-300 rounded-r-md"
              style={{ width: `${basePct}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#121A2E] font-semibold">
              Optimized Follow-On ({plan.winnerWeightPct}% Winners)
            </span>
            <span className="font-mono font-bold text-[#0E1A36] tabular-nums">
              {plan.optimizedTvpi.toFixed(2)}x TVPI
            </span>
          </div>
          <div className="h-8 rounded-md bg-[#EEF0F5] border border-[#D9DCE5] overflow-hidden relative">
            <div
              data-tvpi-bar=""
              className="h-full bg-gradient-to-r from-[#0E1A36] to-[#0E7A55] transition-all duration-300 rounded-r-md flex items-center justify-end pr-2.5"
              style={{ width: `${optPct}%` }}
            >
              <span className="text-[10px] font-mono text-[#F2F4F8] font-semibold">
                Net IRR {plan.projectedNetIrrPct.toFixed(1)}%
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Stacked Capital Allocation Bar */}
      <div>
        <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#5E6680] font-semibold mb-1.5">
          <span>Fund Capital Deployment Mix</span>
          <span className="font-mono text-[#121A2E] tabular-nums">
            Total {formatMoneyM(plan.totalFundSizeM, currency, 1)}
          </span>
        </div>
        <div className="h-6 w-full rounded-md overflow-hidden flex border border-[#D9DCE5] bg-[#EEF0F5]">
          {segments.map((seg) => {
            const w = Math.max(0, (seg.val / totalPool) * 100);
            if (w <= 0.4) return null;
            return (
              <div
                key={seg.label}
                style={{ width: `${w}%`, backgroundColor: seg.color }}
                className="h-full transition-all duration-300"
                title={`${seg.label}: ${formatMoneyM(seg.val, currency, 1)}`}
              />
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
          {segments.map((seg) => (
            <div key={seg.label} className="rounded-lg bg-[#FBFBFC] border border-[#E3E6EE] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-[10px] text-[#5E6680]">
                <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="truncate">{seg.label}</span>
              </div>
              <div className="font-mono font-semibold text-[#121A2E] mt-0.5 tabular-nums">
                {formatMoneyM(seg.val, currency, 1)}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-[#EEF0F5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#3F4863]">
        <span>
          Projected DPI: <strong className="font-mono text-[#121A2E]">{plan.projectedDpi.toFixed(2)}x</strong>
        </span>
        <span>
          Top-2 Power-Law Concentration:{' '}
          <strong className="font-mono text-[#1E3FBF]">{plan.powerLawConcentrationPct.toFixed(0)}%</strong>
        </span>
      </div>
    </div>
  );
}
