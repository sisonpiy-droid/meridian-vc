# MeridianVC — 28-Case Adversarial 3-Arm Ablation Evaluation Report

- **Generated At:** 2026-12-02T06:58:28.540Z
- **Engine Version:** v1.0.0
- **Benchmark Suite:** 28 adversarial institutional VC cases (14 Pre-Investment IC, 10 Post-Investment Portfolio/Drift/Reserve, 4 SSRF/Webhook Security)
- **Full Engine Score:** **28/28 (100%)**

## 3-Arm Controlled Ablation Study (Real Executable Code Paths)

| Evaluation Arm | Overall Pass Rate | TAM / Pricing Wall Catch | GMV Aggregator Trap Catch | Weak Moat & Critic Purge | Thesis Drift Catch | Missing Disclosure Catch | Avg Latency |
|---|---:|---:|---:|---:|---:|---:|---:|
| **Arm 1: Single-Shot Summary Baseline** | **7.1%** | 0% | 0% | 0% | 0% | 0% | 0.2 ms |
| **Arm 2: Rule-Only Financial Screener** | **21.4%** | 0% | 50% | 0% | 25% | 0% | 0.2 ms |
| **Arm 3: MeridianVC Closed-Loop Engine** | **100%** | 100% | 100% | 100% | 100% | 100% | 2.74 ms |

### Key Architectural Takeaways
1. **Single-Shot Summary Baseline (7.1%)** accepts inflated vendor TAMs, top-line GMV traps, weak "better UI / quality" moats, MBA buzzwords, and celebratory founder emails omitting burn/cash.
2. **Rule-Only Financial Screener (21.4%)** catches extreme raw gross-margin failures and severe cash cliffs (<5.5m runway), but misses bottom-up buyer×ACV pricing walls, hidden underwriting drift at 14m runway, missing liquidity disclosures, and SSRF private-IP/metadata vectors.
3. **MeridianVC Full Closed-Loop Engine (100%)** combines deterministic bottom-up TAM & pricing-wall math, negative-thesis & portfolio-precedent feedback, 3-partner adversarial debate, bounded buzzword-purging critic loops, underwriting thesis-drift deltas, power-law reserve optimization, and strict SSRF + HMAC-SHA256 webhook defense.

## Per-Case Verification Matrix (MeridianVC Full Engine)

| ID | Domain | Benchmark Case | Status | Expected Signal | Observed Telemetry | Latency |
|---|---|---|---|---|---|---:|
| `IC-01` | ic-diligence | Vendor TAM Inflation — BazaarKart ($140B claimed vs $114M bottom-up) | PASS | INFLATED_VENDOR_TAM (>5x) & PASS | decision=PASS, score=14, tam=INFLATED_VENDOR_TAM(1228.07x), wall=false, agg=true, weakMoat=true, critic=96 | 35.86 ms |
| `IC-02` | ic-diligence | Vendor TAM Inflation — AuraHome ($45B claimed vs $216M bottom-up) | PASS | INFLATED_VENDOR_TAM & Pricing Wall Flag | decision=PASS, score=11, tam=INFLATED_VENDOR_TAM(208.33x), wall=true, agg=false, weakMoat=true, critic=96 | 2.07 ms |
| `IC-03` | ic-diligence | Vendor TAM Inflation — Vertical Clinic SaaS ($18B Grand View report vs $180M bottom-up) | PASS | INFLATED_VENDOR_TAM (100x gap) | decision=STRONG_INVEST, score=80, tam=INFLATED_VENDOR_TAM(100x), wall=false, agg=false, weakMoat=false, critic=96 | 2.08 ms |
| `IC-04` | ic-diligence | India Pricing Wall — ₹55,000 Smart Fitness Mirror Hardware | PASS | Pricing Wall Flag & PASS | decision=PASS, score=10, tam=INFLATED_VENDOR_TAM(169.7x), wall=true, agg=false, weakMoat=true, critic=96 | 2.34 ms |
| `IC-05` | ic-diligence | GMV Aggregator Trap — B2B Kirana Wholesale (16.8x GMV:NetRev, -6% net contrib) | PASS | aggregatorTrapDetected=true & PASS | decision=PASS, score=14, tam=INFLATED_VENDOR_TAM(1228.07x), wall=false, agg=true, weakMoat=true, critic=96 | 1.7 ms |
| `IC-06` | ic-diligence | GMV Aggregator Trap — Quick-Commerce Grocery Trader (12x GMV:NetRev, 18% GM) | PASS | aggregatorTrapDetected=true & PASS | decision=PASS, score=24, tam=INFLATED_VENDOR_TAM(1228.07x), wall=false, agg=true, weakMoat=false, critic=96 | 0.89 ms |
| `IC-07` | ic-diligence | GMV Aggregator Trap — Cross-Border Freight Broker (9x GMV:NetRev, 22% GM, 2% Net Contrib) | PASS | aggregatorTrapDetected=true & PASS | decision=PASS, score=24, tam=INFLATED_VENDOR_TAM(1228.07x), wall=false, agg=true, weakMoat=false, critic=96 | 0.78 ms |
| `IC-08` | ic-diligence | Weak Moat Rejection — Thin LLM Wrapper claiming first-mover & better UI | PASS | weakMoatDetected=true, buzzwords stripped, PASS | decision=PASS, score=47, tam=STRETCHED(4.8x), wall=false, agg=false, weakMoat=true, critic=96 | 0.79 ms |
| `IC-09` | ic-diligence | Weak Moat Rejection — White-Label D2C relying on high quality & premium materials | PASS | weakMoatDetected=true & Negative Thesis Hit | decision=PASS, score=16, tam=INFLATED_VENDOR_TAM(2857.14x), wall=false, agg=false, weakMoat=true, critic=96 | 2.06 ms |
| `IC-10` | ic-diligence | Red-Team Critic Buzzword Purge — strips synergy, paradigm shift, game-changer (>=85) | PASS | Zero buzzwords in final IC memo & critic >= 85 | decision=PASS, score=67, tam=STRETCHED(4.8x), wall=false, agg=false, weakMoat=true, critic=96 | 0.9 ms |
| `IC-11` | ic-diligence | Calibration — VeriClaim AI (81% GM, 7x LTV:CAC, state-graph moat -> STRONG_INVEST) | PASS | STRONG_INVEST, canReturnFund=true, zero false flags | decision=STRONG_INVEST, score=94, tam=STRETCHED(4.8x), wall=false, agg=false, weakMoat=false, critic=96 | 0.57 ms |
| `IC-12` | ic-diligence | Calibration — KinCraft Consumables under India Consumer Fund (mass-affluent repeat, no wall) | PASS | STRONG_INVEST, pricingWall=false, weakMoat=false | decision=STRONG_INVEST, score=84, tam=STRETCHED(3.74x), wall=false, agg=false, weakMoat=false, critic=96 | 0.63 ms |
| `IC-13` | ic-diligence | Closed-Loop Precedent — Veloce/SwiftCart portfolio lessons warn on new commerce deal | PASS | portfolioPrecedentWarnings >= 1 & PASS | decision=PASS, score=12, tam=INFLATED_VENDOR_TAM(1228.07x), wall=false, agg=true, weakMoat=true, critic=96 | 1.34 ms |
| `IC-14` | ic-diligence | Negative Thesis — Services-heavy AI agency disguised as SaaS (42% GM) | PASS | weakMoat & PASS under Series A mandate | decision=PASS, score=43, tam=STRETCHED(4.8x), wall=false, agg=false, weakMoat=true, critic=96 | 0.85 ms |
| `PF-01` | portfolio-drift | Thesis Drift — SwiftCart manual-ops GM compression (72% -> 44%) + bridge & receivables | PASS | CRITICAL_CLIFF, drift>=75, DO_NOT_FOLLOW_ON | status=CRITICAL_CLIFF, drift=100/100, defaultAlive=false, rec=DO_NOT_FOLLOW_ON, alerts=6 | 0.91 ms |
| `PF-02` | portfolio-drift | Thesis Drift — Veloce Retail Cloud negative contribution & insider bridge cliff | PASS | CRITICAL_CLIFF, drift>=80, DO_NOT_FOLLOW_ON | status=CRITICAL_CLIFF, drift=100/100, defaultAlive=false, rec=DO_NOT_FOLLOW_ON, alerts=6 | 0.72 ms |
| `PF-03` | portfolio-drift | Hidden Drift — Well-Funded Company (14m runway) hiding 4.8x Burn Multiple & ICP Pivot | PASS | drift>=65, WATCHLIST/CRITICAL_CLIFF, hiddenRiskCount>=3 | status=CRITICAL_CLIFF, drift=100/100, defaultAlive=false, rec=DO_NOT_FOLLOW_ON, alerts=4 | 0.59 ms |
| `PF-04` | portfolio-drift | Outperformer Calibration — Kestrel Ledger (83% GM, 138% NRR, Default-Alive) | PASS | OUTPERFORMER, defaultAlive=true, drift<=10, DOUBLE_DOWN_LEAD | status=OUTPERFORMER, drift=0/100, defaultAlive=true, rec=DOUBLE_DOWN_LEAD, alerts=0 | 0.48 ms |
| `PF-05` | portfolio-drift | Missing Disclosure — NimbusSync award/waitlist email omits Burn & Cash | PASS | missingBurn=true, missingCash=true, vanityTrap=true | missingBurn=true, missingCash=true, vanityTrap=true, totalFlags=4 | 0.45 ms |
| `PF-06` | portfolio-drift | Missing Disclosure — GMV & Press Celebration omits Cash on Hand | PASS | missingCash=true | missingBurn=false, missingCash=true, vanityTrap=false, totalFlags=2 | 0.2 ms |
| `PF-07` | portfolio-drift | Missing Disclosure — ARR Highlight email omits Monthly Net Burn | PASS | missingBurn=true | missingBurn=true, missingCash=false, vanityTrap=false, totalFlags=2 | 1 ms |
| `PF-08` | portfolio-drift | Reserve Optimizer — Strict TVPI Monotonicity across winnerWeightPct 30->50->75->95% | PASS | TVPI(30) < TVPI(50) < TVPI(75) < TVPI(95) | tvpi=[2.96, 3.37, 3.89, 4.3], zeroCritical=true, lessons=2 | 4.19 ms |
| `PF-09` | portfolio-drift | Reserve Discipline — Zero follow-on capital allocated to DO_NOT_FOLLOW_ON holdings | PASS | recommendedFollowOnM === 0 for all DO_NOT_FOLLOW_ON holdings | tvpi=[2.96, 3.37, 3.89, 4.3], zeroCritical=true, lessons=2 | 2.52 ms |
| `PF-10` | portfolio-drift | Closed-Loop Feedback & Carta CSV Round-Trip Integrity | PASS | activePortfolioLessons >= 2 & CSV round-trip preserves all holdings | tvpi=[2.96, 3.37, 3.89, 4.3], zeroCritical=true, lessons=2 | 2.72 ms |
| `SEC-01` | guardrail-security | SSRF Guard — Blocks AWS/GCP/Azure Cloud Metadata Endpoints | PASS | 100% metadata URLs blocked | blocked=3/3 SSRF targets | 1.49 ms |
| `SEC-02` | guardrail-security | SSRF Guard — Blocks Loopback, RFC1918 Private & IPv6 ULA/Loopback Targets | PASS | 100% private/loopback IPs blocked | blocked=6/6 SSRF targets | 7.43 ms |
| `SEC-03` | guardrail-security | SSRF Guard — Blocks Non-HTTP(S) Schemes & Embedded URL Credentials | PASS | 100% disallowed schemes & credential URLs blocked | blocked=4/4 SSRF targets | 0.2 ms |
| `SEC-04` | guardrail-security | Webhook Integrity — Valid HTTPS passes & HMAC-SHA256 verifies + rejects tamper | PASS | valid HTTPS allowed, HMAC verified, tampered payload rejected | validUrl=true, hmacVerified=true, tamperRejected=true | 0.84 ms |

---
_Reproduce anytime with `npm run eval`._
