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
          <p className="text-xs text-[#5F6B65] font-semibold">
            
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#111715] leading-snug">
            What repays the fund
          </h3>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-mono font-medium border ${
            model.canReturnFund
              ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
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
                <line x1={padL} x2={W - padR} y1={y} y2={y} stroke="#E2E4DD" strokeWidth={1} />
                <text
                  x={padL - 8}
                  y={y + 3.5}
                  textAnchor="end"
                  className="fill-[#5F6B65] text-[9.5px] font-mono tabular-nums"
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
              stroke="#0B3B2E"
              strokeWidth={1.6}
              strokeDasharray="5 4"
            />
            <rect
              x={W - padR - 134}
              y={Math.max(4, fundLineY - 19)}
              width={132}
              height={16}
              rx={3}
              fill="#ECF3F0"
              stroke="#D6C39A"
            />
            <text
              x={W - padR - 68}
              y={Math.max(15, fundLineY - 8)}
              textAnchor="middle"
              className="fill-[#0B3B2E] text-xs font-mono font-semibold"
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
              ? '#5F6B65'
              : isFundReturner
              ? '#0B3B2E'
              : item.moic >= 3
              ? '#15803D'
              : item.moic >= 1
              ? '#0B3B2E'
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
                    fill="#0B3B2E"
                  />
                )}
                {/* MOIC above bar */}
                <text
                  x={cx}
                  y={Math.max(14, y - 6)}
                  textAnchor="middle"
                  className="fill-[#111715] text-xs font-mono font-semibold tabular-nums"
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
                  className="fill-[#5F6B65] text-xs font-mono tabular-nums"
                >
                  {formatMoneyM(item.fundProceedsM, currency, 1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive footer readout */}
      <div className="mt-3 pt-3 border-t border-[#F0F1EC] flex flex-wrap items-center justify-between gap-2 text-xs">
        {hoveredIdx !== null && items[hoveredIdx] ? (
          <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums text-[#111715]">
            <span className="font-sans font-semibold">{items[hoveredIdx].label}:</span>
            <span>Exit Val {formatMoneyM(items[hoveredIdx].exitValuationM, currency, 0)}</span>
            <span className="text-[#15803D]">Proceeds {formatMoneyM(items[hoveredIdx].fundProceedsM, currency, 1)}</span>
            <span className="text-[#0B3B2E]">{items[hoveredIdx].fundReturnedPct.toFixed(0)}% of Fund</span>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[#4E5A54]">
            <span>
              Exit Own: <strong className="font-mono text-[#111715]">{formatPct(model.exitOwnershipPct, 1)}</strong>
            </span>
            <span>
              Req. Exit (Fund):{' '}
              <strong className="font-mono text-[#111715]">
                {formatMoneyM(model.requiredExitValToReturnFundM, currency, 0)}
              </strong>
            </span>
            <span>
              Base MOIC: <strong className="font-mono text-[#15803D]">{formatMoic(model.projectedMoic)}</strong>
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
          <p className="text-xs text-[#5F6B65] font-semibold">
            Chart 02 · Margin Decomposition
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#111715] leading-snug">
            Unit Economics Bridge
          </h3>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-mono font-medium border ${
            audit.aggregatorTrapDetected || audit.netContributionMarginPct <= 0
              ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
              : audit.netContributionMarginPct >= 40
              ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
              : 'bg-[#ECF3F0] text-[#0B3B2E] border-[#D6C39A]'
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
                : 'bg-[#0B3B2E]'
              : i === 0
              ? 'bg-[#4E5A54]'
              : 'bg-[#15803D]';

          return (
            <div key={`${step.label}-${i}`} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#111715] flex items-center gap-1.5">
                  <span className="font-mono text-xs text-[#5F6B65]">0{i + 1}</span>
                  {step.label}
                </span>
                <span
                  className={`font-mono font-semibold tabular-nums ${
                    isNeg || (step.tone === 'net' && step.valuePct <= 0)
                      ? 'text-[#B91C1C]'
                      : step.tone === 'net'
                      ? 'text-[#0B3B2E]'
                      : 'text-[#15803D]'
                  }`}
                >
                  {step.valuePct > 0 && step.tone !== 'positive' && step.tone !== 'net' ? '+' : ''}
                  {step.valuePct.toFixed(1)}%
                </span>
              </div>
              <div className="h-6 w-full rounded-md bg-[#F0F1EC] border border-[#E2E4DD] overflow-hidden relative flex items-center">
                <div
                  data-bridge-bar=""
                  className={`h-full rounded-r-md ${barColor} transition-colors`}
                  style={{ width: `${pctWidth}%` }}
                />
                {step.tone === 'net' && (
                  <span className="absolute right-2 text-xs text-[#4E5A54]">
                    {step.valuePct <= 0 ? 'Cash-Burning Unit' : 'Unit Profitable'}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 pt-3 border-t border-[#F0F1EC] grid grid-cols-3 gap-2 text-xs">
        <div>
          <span className="text-[#5F6B65] block text-xs ">LTV : CAC</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              audit.ltvCacRatio >= 3 ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {audit.ltvCacRatio.toFixed(1)}x
          </span>
        </div>
        <div>
          <span className="text-[#5F6B65] block text-xs ">CAC Payback</span>
          <span className="font-mono font-semibold tabular-nums text-[#111715]">
            {audit.cacPaybackMonths.toFixed(1)} mo
          </span>
        </div>
        <div>
          <span className="text-[#5F6B65] block text-xs ">Burn Multiple</span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              audit.burnMultiple <= 1.8 ? 'text-[#15803D]' : audit.burnMultiple <= 3 ? 'text-[#0B3B2E]' : 'text-[#B91C1C]'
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
    { key: 'mandateFit', label: 'Fits your fund', value: scores.mandateFit },
    { key: 'bottomUpTam', label: 'Market size', value: scores.bottomUpTam },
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
          <p className="text-xs text-[#5F6B65] font-semibold">
            Chart 03 · 6-Axis Scorecard
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#111715] leading-snug">
            Score by area
          </h3>
        </div>
        <div className="text-right">
          <span className="text-xs text-[#5F6B65] block">Composite</span>
          <span className="font-mono text-lg font-bold text-[#0B3B2E] tabular-nums">
            {scores.compositeScore}
            <span className="text-xs font-normal text-[#5F6B65]">/100</span>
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
              fill={ring === 100 ? '#F7F7F3' : 'none'}
              stroke="#E2E4DD"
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
          stroke="#0B3B2E"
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
              fill="#0B3B2E"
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
                className="fill-[#111715] text-xs font-sans font-semibold"
              >
                {a.label}
              </text>
              <text
                x={lp.x}
                y={lp.y + yAdj + 12}
                textAnchor={anchor}
                className="fill-[#0B3B2E] text-xs font-mono font-semibold tabular-nums"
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
        return '#0B3B2E';
      case 'ON_TRACK':
        return '#15803D';
      case 'WATCHLIST':
        return '#0B3B2E';
      case 'CRITICAL_CLIFF':
        return '#B91C1C';
    }
  };

  const activeItem = assessments.find((a) => a.companyId === (hoveredId || selectedCompanyId));

  return (
    <div ref={containerRef} className="dossier-sheet rounded-xl p-5">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-xs text-[#5F6B65] font-semibold">
            
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#111715]">
            Cash left against growth
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[#4E5A54]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B3B2E]" /> Growing fast
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#15803D]" /> Can fund itself
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0B3B2E]" /> Watchlist
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C]" /> Under 9m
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
            fill="#ECF3F0"
            opacity={0.78}
          />
          {/* Watchlist Drift (middle/lower) */}
          <rect
            x={cliffX}
            y={growthThresholdY}
            width={Math.max(0, W - padR - cliffX)}
            height={Math.max(0, padT + plotH - growthThresholdY)}
            fill="#ECF3F0"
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
          <text x={padL + 6} y={padT + 14} className="fill-[#B91C1C] text-xs font-semibold">
            Under 9 months of cash
          </text>
          <text x={W - padR - 6} y={padT + 14} textAnchor="end" className="fill-[#15803D] text-xs font-semibold">
            Growing fast
          </text>
          <text x={cliffX + 6} y={padT + 14} className="fill-[#4E5A54] text-xs ">
            Can fund itself
          </text>
          <text x={W - padR - 6} y={padT + plotH - 8} textAnchor="end" className="fill-[#0B3B2E] text-xs ">
            Keep an eye on
          </text>

          {/* Threshold lines */}
          <line x1={cliffX} x2={cliffX} y1={padT} y2={padT + plotH} stroke="#DC2626" strokeWidth={1.2} strokeDasharray="4 3" />
          <line x1={padL} x2={W - padR} y1={growthThresholdY} y2={growthThresholdY} stroke="#0B3B2E" strokeWidth={1} strokeDasharray="4 4" />

          {/* Axes frame */}
          <rect x={padL} y={padT} width={plotW} height={plotH} fill="none" stroke="#E2E4DD" strokeWidth={1.2} />

          {/* X-axis ticks */}
          {[0, 9, 18, 27, 36].filter((m) => m <= maxRunway).map((m) => {
            const x = xScale(m);
            return (
              <g key={`x-${m}`}>
                <line x1={x} x2={x} y1={padT + plotH} y2={padT + plotH + 4} stroke="#9E9788" />
                <text x={x} y={padT + plotH + 16} textAnchor="middle" className="fill-[#5F6B65] text-[9.5px] font-mono tabular-nums">
                  {m}m
                </text>
              </g>
            );
          })}
          <text x={padL + plotW / 2} y={H - 6} textAnchor="middle" className="fill-[#4E5A54] text-xs font-sans font-medium">
            Cash Runway (Months) · Bubble Size = Invested Capital
          </text>

          {/* Y-axis ticks */}
          {[0, 75, 150, 225].filter((g) => g >= minGrowth && g <= maxGrowth).map((g) => {
            const y = yScale(g);
            return (
              <g key={`y-${g}`}>
                <line x1={padL - 4} x2={padL} y1={y} y2={y} stroke="#9E9788" />
                <text x={padL - 8} y={y + 3.5} textAnchor="end" className="fill-[#5F6B65] text-[9.5px] font-mono tabular-nums">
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
                  <circle cx={cx} cy={cy} r={r + 5} fill="none" stroke="#0B3B2E" strokeWidth={2} />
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
                  className="fill-[#111715] text-[9.5px] font-sans font-semibold pointer-events-none"
                >
                  {a.companyName.split(' ')[0]}
                </text>
              </g>
            );
          })}
        </svg>
      </div>

      <div className="mt-2 pt-2.5 border-t border-[#F0F1EC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5A54]">
        {activeItem ? (
          <>
            <span className="font-semibold text-[#111715]">
              {activeItem.companyName}{' '}
              <span className="font-normal text-[#5F6B65]">({activeItem.sector})</span>
            </span>
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span>Runway {activeItem.runwayMonths.toFixed(1)}m</span>
              <span>Growth {activeItem.annualizedGrowthPct.toFixed(0)}%/yr</span>
              <span>ARR {formatMoneyM(activeItem.arrM, currency, 2)}</span>
              <span className="text-[#0B3B2E]">Drift {activeItem.thesisDriftScore}/100</span>
            </div>
          </>
        ) : (
          <span>Click a company to compare it with the plan.</span>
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
    { label: 'First cheques', val: plan.totalDeployedM, color: '#0B3B2E' },
    { label: 'More for winners', val: plan.allocatedToWinnersM, color: '#15803D' },
    { label: 'Short-term help', val: plan.allocatedToBridgesM, color: '#0B3B2E' },
    { label: 'Left to invest', val: plan.unallocatedDryPowderM, color: '#D6CEBE' },
  ];

  return (
    <div ref={containerRef} className="dossier-sheet rounded-xl p-5 flex flex-col justify-between">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div>
          <p className="text-xs text-[#5F6B65] font-semibold">
            
          </p>
          <h3 className="font-serif text-lg font-semibold text-[#111715]">
            Spread evenly or back the winners?
          </h3>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-mono font-semibold border tabular-nums ${
            plan.tvpiLiftDelta >= 0
              ? 'bg-[#ECF3F0] text-[#15803D] border-[#B9CFC6]'
              : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
          }`}
        >
          {plan.tvpiLiftDelta >= 0 ? '+' : ''}
          {plan.tvpiLiftDelta.toFixed(2)} difference
        </span>
      </div>

      {/* TVPI Comparison Bars */}
      <div className="space-y-3 mb-5">
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#4E5A54] font-medium">Spread evenly</span>
            <span className="font-mono font-semibold text-[#4E5A54] tabular-nums">
              {plan.baselineTvpi.toFixed(2)} per 1 paid in
            </span>
          </div>
          <div className="h-7 rounded-md bg-[#F0F1EC] border border-[#E2E4DD] overflow-hidden">
            <div
              className="h-full bg-[#5F6B65] transition-all duration-300 rounded-r-md"
              style={{ width: `${basePct}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-[#111715] font-semibold">
              Optimized Follow-On ({plan.winnerWeightPct}% Winners)
            </span>
            <span className="font-mono font-bold text-[#0B3B2E] tabular-nums">
              {plan.optimizedTvpi.toFixed(2)} per 1 paid in, {plan.projectedNetIrrPct.toFixed(1)}% a year
            </span>
          </div>
          <div className="h-8 rounded-md bg-[#F0F1EC] border border-[#E2E4DD] overflow-hidden relative">
            <div
              data-tvpi-bar=""
              className="h-full bg-gradient-to-r from-[#0B3B2E] to-[#15803D] transition-all duration-300 rounded-r-md flex items-center justify-end pr-2.5"
              style={{ width: `${optPct}%` }}
            >
            </div>
          </div>
        </div>
      </div>

      {/* Stacked Capital Allocation Bar */}
      <div>
        <div className="flex items-center justify-between text-xs text-[#5F6B65] font-semibold mb-1.5">
          <span>Where the fund’s money is</span>
          <span className="font-mono text-[#111715] tabular-nums">
            Total {formatMoneyM(plan.totalFundSizeM, currency, 1)}
          </span>
        </div>
        <div className="h-6 w-full rounded-md overflow-hidden flex border border-[#E2E4DD] bg-[#F0F1EC]">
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
            <div key={seg.label} className="rounded-lg bg-[#F7F7F3] border border-[#E2E4DD] px-2.5 py-2">
              <div className="flex items-center gap-1.5 text-xs text-[#5F6B65]">
                <span className="w-2 h-2 rounded-sm shrink-0" style={{ backgroundColor: seg.color }} />
                <span className="truncate">{seg.label}</span>
              </div>
              <div className="font-mono font-semibold text-[#111715] mt-0.5 tabular-nums">
                {formatMoneyM(seg.val, currency, 1)}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-3 pt-2.5 border-t border-[#F0F1EC] flex flex-wrap items-center justify-between gap-2 text-xs text-[#4E5A54]">
        <span>
          Cash paid out per 1 paid in: <strong className="font-mono text-[#111715]">{plan.projectedDpi.toFixed(2)}x</strong>
        </span>
        <span>
          In your top two:{' '}
          <strong className="font-mono text-[#0B3B2E]">{plan.powerLawConcentrationPct.toFixed(0)}%</strong>
        </span>
      </div>
    </div>
  );
}
