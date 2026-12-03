'use client';

import React, { useEffect, useRef } from 'react';
import { Cpu, GitCompareArrows, Lock, ShieldCheck } from 'lucide-react';
import { animateStaggerEntrance } from '@/lib/gsap';

export function ArchitectureView() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return animateStaggerEntrance(containerRef.current, '[data-gsap-card]', {
      y: 14,
      duration: 0.45,
      stagger: 0.06,
    });
  }, []);

  return (
    <div ref={containerRef} className="space-y-6 pb-12">
      <div data-gsap-card="" className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-[0.14em] text-[#1E3FBF] font-semibold">
            Closed-Loop Multi-Agent System Blueprint
          </p>
          <h1 className="font-serif text-3xl font-semibold text-[#121A2E] mt-0.5">
            Pre-Investment IC ↔ Post-Investment Portfolio Architecture
          </h1>
          <p className="text-sm text-[#3F4863] mt-1 max-w-3xl">
            MeridianVC eliminates the amnesia between deal underwriting and portfolio management by binding a
            deterministic quantitative engine, adversarial IC partner debate, and live founder-update drift feedback
            into one traceable DAG.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBFBFC] border border-[#D9DCE5] px-3 py-1 text-xs font-mono text-[#0E1A36]">
          <Cpu className="w-3.5 h-3.5 text-[#4A67E8]" />
          Dual-Mode: Local Quant + BYOK LLM
        </span>
      </div>

      {/* Intentional Dark-Forest Schematic Frame on Warm Cream Parchment */}
      <div
        data-gsap-card=""
        className="rounded-2xl bg-[#0A0D16] border border-[#1D2540] p-4 sm:p-6 shadow-xl overflow-x-auto"
      >
        <div className="flex items-center justify-between mb-4 pb-3 border-b border-[#171E34] min-w-[820px]">
          <div className="flex items-center gap-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#2447E0]" />
            <span className="font-mono text-xs uppercase tracking-[0.16em] text-[#B8C4F5] font-semibold">
              MeridianVC · Closed-Loop Agentic Execution Topology
            </span>
          </div>
          <span className="font-mono text-[11px] text-[#888FA8]">
            SSRF Guarded · OTel Span Traced · Zero Mandatory External DB
          </span>
        </div>

        <svg
          viewBox="0 0 1040 590"
          className="w-full h-auto min-w-[820px]"
          role="img"
          aria-label="MeridianVC closed-loop IC and Portfolio architecture diagram"
        >
          <defs>
            <marker id="arrowGold" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#2447E0" />
            </marker>
            <marker id="arrowTeal" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#5EEAD4" />
            </marker>
            <marker id="arrowMuted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#888FA8" />
            </marker>
          </defs>

          {/* Subtle dot grid */}
          <pattern id="archGrid" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="1" cy="1" r="0.8" fill="#1A213A" />
          </pattern>
          <rect x="0" y="0" width="1040" height="590" fill="url(#archGrid)" rx="12" />

          {/* TOP TIER: PRE-INVESTMENT IC DILIGENCE DAG */}
          <rect x="20" y="20" width="1000" height="225" rx="12" fill="#0E1A36" fillOpacity="0.72" stroke="#202948" strokeWidth="1.2" />
          <text x="38" y="44" className="fill-[#B8C4F5] text-[11px] font-mono font-semibold uppercase" letterSpacing="1.6">
            TIER 01 · PRE-INVESTMENT IC DILIGENCE DAG (POST /api/diligence)
          </text>

          {/* Node 1: Live Web + Deal Ingestion */}
          <rect x="38" y="66" width="175" height="148" rx="9" fill="#13182A" stroke="#2B3760" strokeWidth="1.2" />
          <text x="52" y="88" className="fill-[#5EEAD4] text-[10px] font-mono uppercase">01 · INGEST &amp; FETCH</text>
          <text x="52" y="109" className="fill-[#FBFBFC] text-[13px] font-semibold">Deal + Live URL</text>
          <text x="52" y="130" className="fill-[#A5ABBD] text-[10.5px]">• SSRF-safe HTML scrape</text>
          <text x="52" y="148" className="fill-[#A5ABBD] text-[10.5px]">• CSV batch pipeline triage</text>
          <text x="52" y="166" className="fill-[#A5ABBD] text-[10.5px]">• FundProfile mandate bind</text>
          <text x="52" y="184" className="fill-[#2447E0] text-[10.5px]">• Inject Active Lessons ↑</text>

          {/* Parallel Fan-out Quant Audits */}
          <line x1="213" y1="140" x2="245" y2="95" stroke="#5EEAD4" strokeWidth="1.4" markerEnd="url(#arrowTeal)" />
          <line x1="213" y1="140" x2="245" y2="140" stroke="#5EEAD4" strokeWidth="1.4" markerEnd="url(#arrowTeal)" />
          <line x1="213" y1="140" x2="245" y2="188" stroke="#5EEAD4" strokeWidth="1.4" markerEnd="url(#arrowTeal)" />

          {/* Node 2A */}
          <rect x="252" y="64" width="210" height="44" rx="7" fill="#151B2E" stroke="#283359" />
          <text x="264" y="82" className="fill-[#FBFBFC] text-[11.5px] font-semibold">Bottom-Up TAM &amp; Pricing Wall</text>
          <text x="264" y="98" className="fill-[#9BA1B5] text-[10px] font-mono">Buyers × ACV vs. Vendor Claim</text>

          {/* Node 2B */}
          <rect x="252" y="118" width="210" height="44" rx="7" fill="#151B2E" stroke="#283359" />
          <text x="264" y="136" className="fill-[#FBFBFC] text-[11.5px] font-semibold">Unit Econ &amp; Aggregator Trap</text>
          <text x="264" y="152" className="fill-[#9BA1B5] text-[10px] font-mono">GMV→GM→Net CM, Weak Moat</text>

          {/* Node 2C */}
          <rect x="252" y="172" width="210" height="44" rx="7" fill="#151B2E" stroke="#283359" />
          <text x="264" y="190" className="fill-[#FBFBFC] text-[11.5px] font-semibold">Fund-Returner Waterfall Math</text>
          <text x="264" y="206" className="fill-[#9BA1B5] text-[10px] font-mono">Dilution, Exit MOIC, 1x Fund</text>

          {/* Converge to 3-Partner Debate */}
          <line x1="462" y1="86" x2="496" y2="132" stroke="#888FA8" strokeWidth="1.3" markerEnd="url(#arrowMuted)" />
          <line x1="462" y1="140" x2="496" y2="140" stroke="#888FA8" strokeWidth="1.3" markerEnd="url(#arrowMuted)" />
          <line x1="462" y1="194" x2="496" y2="148" stroke="#888FA8" strokeWidth="1.3" markerEnd="url(#arrowMuted)" />

          {/* Node 3: 3-Partner Adversarial Debate */}
          <rect x="504" y="66" width="228" height="148" rx="9" fill="#13182A" stroke="#4A67E8" strokeWidth="1.3" />
          <text x="518" y="88" className="fill-[#2447E0] text-[10px] font-mono uppercase">03 · ADVERSARIAL IC ARENA</text>
          <text x="518" y="109" className="fill-[#FBFBFC] text-[13px] font-semibold">3-Partner Cited Debate</text>
          <text x="518" y="131" className="fill-[#5EEAD4] text-[10.5px]">• Lead Champion (Bull Case)</text>
          <text x="518" y="149" className="fill-[#FCA5A5] text-[10.5px]">• Skeptical Bear (Pre-Mortem)</text>
          <text x="518" y="167" className="fill-[#B8C4F5] text-[10.5px]">• Fund Economist (MOIC Gate)</text>
          <text x="518" y="190" className="fill-[#888FA8] text-[10px] font-mono">Evidence Graph [E1..En]</text>

          <line x1="732" y1="140" x2="764" y2="140" stroke="#2447E0" strokeWidth="1.5" markerEnd="url(#arrowGold)" />

          {/* Node 4: Bounded Critic + Memo & Baseline */}
          <rect x="772" y="66" width="230" height="148" rx="9" fill="#13182A" stroke="#2B3760" strokeWidth="1.2" />
          <text x="786" y="88" className="fill-[#5EEAD4] text-[10px] font-mono uppercase">04 · CRITIC &amp; SYNTHESIS</text>
          <text x="786" y="109" className="fill-[#FBFBFC] text-[13px] font-semibold">Red-Team Critic Loop</text>
          <text x="786" y="130" className="fill-[#A5ABBD] text-[10.5px]">• Strips pitch buzzwords</text>
          <text x="786" y="148" className="fill-[#A5ABBD] text-[10.5px]">• Score progression audit</text>
          <text x="786" y="166" className="fill-[#A5ABBD] text-[10.5px]">• HTML Memo / Slack / Affinity</text>
          <text x="786" y="190" className="fill-[#2447E0] text-[10.5px] font-semibold">• Locks UnderwritingBaseline</text>

          {/* CLOSED-LOOP BRIDGES (MIDDLE RIBBON) */}
          {/* Right Downward Bridge: Commit Check */}
          <path
            d="M 887 214 L 887 338"
            fill="none"
            stroke="#2447E0"
            strokeWidth="2.2"
            strokeDasharray="6 4"
            markerEnd="url(#arrowGold)"
          />
          <rect x="716" y="258" width="290" height="46" rx="8" fill="#1C2234" stroke="#2447E0" strokeWidth="1.2" />
          <text x="861" y="277" textAnchor="middle" className="fill-[#B8C4F5] text-[11px] font-mono font-semibold">
            COMMIT CHECK &amp; LOCK BASELINE ↓
          </text>
          <text x="861" y="294" textAnchor="middle" className="fill-[#C5C9D6] text-[10px]">
            Deducts Fund Cash · Onboards UnderwritingBaseline
          </text>

          {/* Left Upward Bridge: Active Portfolio Lessons Feedback */}
          <path
            d="M 126 346 L 126 222"
            fill="none"
            stroke="#5EEAD4"
            strokeWidth="2.2"
            strokeDasharray="6 4"
            markerEnd="url(#arrowTeal)"
          />
          <rect x="40" y="258" width="318" height="46" rx="8" fill="#141A2E" stroke="#5EEAD4" strokeWidth="1.2" />
          <text x="199" y="277" textAnchor="middle" className="fill-[#5EEAD4] text-[11px] font-mono font-semibold">
            ↑ CLOSED-LOOP PORTFOLIO PRECEDENT SIGNAL
          </text>
          <text x="199" y="294" textAnchor="middle" className="fill-[#C5C9D6] text-[10px]">
            Live Drift Lessons Warn Partners on Future Similar Deals
          </text>

          {/* Center Storage/Telemetry Pill */}
          <rect x="385" y="262" width="305" height="38" rx="19" fill="#0E1A36" stroke="#2B365B" />
          <text x="537" y="285" textAnchor="middle" className="fill-[#FBFBFC] text-[11px] font-mono">
            OTel Trace Spans (trc_*) + LocalStorage Ledger
          </text>

          {/* BOTTOM TIER: POST-INVESTMENT PORTFOLIO & RESERVE ENGINE */}
          <rect x="20" y="346" width="1000" height="224" rx="12" fill="#0E1A36" fillOpacity="0.72" stroke="#202948" strokeWidth="1.2" />
          <text x="38" y="370" className="fill-[#5EEAD4] text-[11px] font-mono font-semibold uppercase" letterSpacing="1.6">
            TIER 02 · POST-INVESTMENT PORTFOLIO HEALTH, DRIFT &amp; RESERVES (POST /api/portfolio)
          </text>

          {/* Node 5: Portfolio Ledger & Founder Email NLP */}
          <rect x="752" y="392" width="250" height="154" rx="9" fill="#13182A" stroke="#2B3760" strokeWidth="1.2" />
          <text x="766" y="414" className="fill-[#2447E0] text-[10px] font-mono uppercase">05 · FOUNDER UPDATE NLP</text>
          <text x="766" y="435" className="fill-[#FBFBFC] text-[13px] font-semibold">Messy Email &amp; CSV Parser</text>
          <text x="766" y="457" className="fill-[#A5ABBD] text-[10.5px]">• Parses MRR, MoM, Burn, Cash</text>
          <text x="766" y="475" className="fill-[#A5ABBD] text-[10.5px]">• Flags omitted burn/cash traps</text>
          <text x="766" y="493" className="fill-[#A5ABBD] text-[10.5px]">• Detects hidden bridge/ICP cues</text>
          <text x="766" y="518" className="fill-[#5EEAD4] text-[10px] font-mono">Updates live PortfolioCompany</text>

          <line x1="752" y1="469" x2="708" y2="469" stroke="#5EEAD4" strokeWidth="1.5" markerEnd="url(#arrowTeal)" />

          {/* Node 6: Underwriting vs Actual Drift Engine */}
          <rect x="444" y="392" width="256" height="154" rx="9" fill="#13182A" stroke="#4A67E8" strokeWidth="1.3" />
          <text x="458" y="414" className="fill-[#2447E0] text-[10px] font-mono uppercase">06 · THESIS DRIFT AUDITOR</text>
          <text x="458" y="435" className="fill-[#FBFBFC] text-[13px] font-semibold">IC Baseline vs. Actual Diff</text>
          <text x="458" y="457" className="fill-[#A5ABBD] text-[10.5px]">• GM / Net CM / Burn Multiple diff</text>
          <text x="458" y="475" className="fill-[#FCA5A5] text-[10.5px]">• Runway Cliff (&lt;9m) &amp; Silent Killers</text>
          <text x="458" y="493" className="fill-[#A5ABBD] text-[10.5px]">• Generates Founder Call Agenda</text>
          <text x="458" y="518" className="fill-[#5EEAD4] text-[10px] font-mono">Emits activePortfolioLessons[]</text>

          <line x1="444" y1="469" x2="400" y2="469" stroke="#5EEAD4" strokeWidth="1.5" markerEnd="url(#arrowTeal)" />

          {/* Node 7: Power-Law Reserve Optimizer & LP Exports */}
          <rect x="38" y="392" width="354" height="154" rx="9" fill="#13182A" stroke="#2B3760" strokeWidth="1.2" />
          <text x="52" y="414" className="fill-[#5EEAD4] text-[10px] font-mono uppercase">07 · POWER-LAW RESERVES &amp; LP OUTPUTS</text>
          <text x="52" y="435" className="fill-[#FBFBFC] text-[13px] font-semibold">Follow-On TVPI Simulator &amp; Dispatch</text>
          <text x="52" y="457" className="fill-[#A5ABBD] text-[10.5px]">• Interactive Winner Weight Slider (30%–95%)</text>
          <text x="52" y="475" className="fill-[#A5ABBD] text-[10.5px]">• Double-Down Lead / Pro-Rata / Bridge / Pass</text>
          <text x="52" y="493" className="fill-[#A5ABBD] text-[10.5px]">• Printable Quarterly LP HTML + Carta CSV</text>
          <text x="52" y="518" className="fill-[#B8C4F5] text-[10px] font-mono">SSRF-Safe Webhook → Slack / Affinity / Notion</text>
        </svg>
      </div>

      {/* 4 Engineering Principles Cards */}
      <div data-gsap-card="" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="dossier-sheet rounded-xl p-5 space-y-2">
          <GitCompareArrows className="w-5 h-5 text-[#0E7A55]" />
          <h3 className="font-serif text-base font-semibold text-[#121A2E]">True Closed-Loop State</h3>
          <p className="text-xs text-[#3F4863] leading-relaxed">
            IC diligence writes an immutable <code className="font-mono text-[11px]">UnderwritingBaseline</code> on check
            commit; portfolio drift feeds <code className="font-mono text-[11px]">activePortfolioLessons</code> right back
            into future deal screens.
          </p>
        </div>
        <div className="dossier-sheet rounded-xl p-5 space-y-2">
          <ShieldCheck className="w-5 h-5 text-[#4A67E8]" />
          <h3 className="font-serif text-base font-semibold text-[#121A2E]">Deterministic Quant Core</h3>
          <p className="text-xs text-[#3F4863] leading-relaxed">
            TAM multiplication, GMV-to-Net-CM waterfalls, Burn Multiple, Runway months, and Fund-Returner MOIC never rely on
            LLM hallucinated arithmetic.
          </p>
        </div>
        <div className="dossier-sheet rounded-xl p-5 space-y-2">
          <Lock className="w-5 h-5 text-[#B91C1C]" />
          <h3 className="font-serif text-base font-semibold text-[#121A2E]">SSRF &amp; Secret Hygiene</h3>
          <p className="text-xs text-[#3F4863] leading-relaxed">
            Live URL fetches and outbound webhooks reject private/loopback/metadata IP ranges on the server; BYOK LLM keys
            live strictly in browser <code className="font-mono text-[11px]">sessionStorage</code>.
          </p>
        </div>
        <div className="dossier-sheet rounded-xl p-5 space-y-2">
          <Cpu className="w-5 h-5 text-[#0E1A36]" />
          <h3 className="font-serif text-base font-semibold text-[#121A2E]">OpenTelemetry Spans</h3>
          <p className="text-xs text-[#3F4863] leading-relaxed">
            Every IC and Portfolio run emits structured <code className="font-mono text-[11px]">TraceSpan</code> timing,
            token estimates, cost estimates, and raw JSON node payloads.
          </p>
        </div>
      </div>
    </div>
  );
}
