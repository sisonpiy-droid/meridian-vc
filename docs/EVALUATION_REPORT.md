# MeridianVC — Independent Evaluation & Ablation Report

**Generated:** 2026-12-02

## 1. Automated Unit & Security Regression Suite
- **Result:** 28/28 PASS (test/meridian.test.mjs)

## 2. Core Multi-Agent Ablation Study (`npm run eval`)
- **Result:** 28/28 (100%) — Arm 1 Baseline 7.1% -> Arm 2 Rule-Only 21.4% -> Arm 3 MeridianVC Closed-Loop 100%
- **Artifact:** `src/data/eval-results.json`

## 3. Project Ascension Independent Unseen Adversarial Evaluation (`npm run eval:ascension`)
- **Result:** 16/16 (100%) | Avg case latency: 151.72ms
- **Artifact:** `src/data/ascension-eval-results.json`

| Case ID | Category | Scenario | Result | Latency | Measured Observation |
|---|---|---|---|---|---|
| `ASC-01` | `eval` | Cross-Doc Conflict Detection — Deck (81% GM, $3.6M ARR) vs Audited CSV (76% GM, $3.4M ARR) | **PASS** | 44.13ms | conflicts=3 (arr=true, gm=true, burn=true), truthArr=$3.4M, truthGm=76%, contradictingDrafts=true |
| `ASC-02` | `eval` | Currency & Period Normalization — INR Cr Founder Update vs USD CSV + MRR Annualization | **PASS** | 15.42ms | conflicts=2, truthArr=$2.8M, truthGm=65%, cashProvenance=unknown |
| `ASC-03` | `eval` | Missing Input & Division-by-Zero Honesty — Zero Fabricated Numbers | **PASS** | 6.91ms | unknownCount=16, zeroChurnLtv=Unknown (unknown) |
| `ASC-04` | `eval` | Reported vs Independently Calculated Variance Detection (GM & CAC) | **PASS** | 515.71ms | variances=2, calcGM=68%, calcCAC=$15000 |
| `ASC-05` | `eval` | Unsupported Top-Down TAM Detection (895x Vendor Inflation + Missing Bottom-Up Buyers) | **PASS** | 2.23ms | inflated=UNSUPPORTED_TOP_DOWN_TAM(894.74x), noBottomUp=UNSUPPORTED_TOP_DOWN_TAM, empty=UNKNOWN |
| `ASC-06` | `eval` | Sector-Specific Framework Differentiation (SaaS vs Marketplace vs D2C vs AI Infra) | **PASS** | 18.09ms | ids=[b2b_saas,marketplace,consumer_d2c,ai_infra_applied_ai], redFlags=[3,2,3,3], distinctKpis=true |
| `ASC-07` | `eval` | Multi-Round Dilution & 5x5 Sensitivity Matrix Strict Monotonicity | **PASS** | 24.21ms | entryOwn=20%, exitOwn=12.16%, matrix5x5Monotonic=true |
| `ASC-08` | `eval` | Hypothesis Falsification — Structural Thesis Drift vs Tactical Operating Variance | **PASS** | 3.57ms | drift=thesis_drift/falsified, variance=operating_variance/validated |
| `ASC-09` | `eval` | Decision Retrospective — Anti-Hindsight Bias Separation of Process Quality vs Outcome | **PASS** | 0.92ms | 84/WRITTEN_OFF="Unlucky Miss (Good Process + Bad Outcome)" / 38/OUTPERFORMING="Lucky Break (Flawed Process + Good Outcome)" |
| `ASC-10` | `eval` | 6-Perspective AI-Simulated Virtual IC Governance & 8 Twin-Derived Export Formats | **PASS** | 17.03ms | perspectives=6, allAiLabeled=true, autoApprove=false, sections=8, exports=8 |
| `ASC-11` | `eval` | Restricted Deal-Room ACL Enforcement (Analyst Blocked from room_ic_confidential, Partner Allowed) | **PASS** | 879.87ms | analystBlocked(mem=true,ent=true,ev=true,ingest=403), partnerAllowed(mem=true,ev=true) |
| `ASC-12` | `eval` | Cross-Tenant Isolation — Org B Strictly Isolated from Org A Evidence, Memory & Hypotheses | **PASS** | 291.7ms | orgA_ev=2, orgB_ev=0, orgB_mem=0, orgB_hyp=0 |
| `ASC-13` | `eval` | Historical Precedent Recall — Hybrid Search Recalls GPU COGS Rule & NovaGrid Drift Lesson | **PASS** | 119.13ms | gpuTop=mem_mer_1(0.4627), driftTop=mem_mer_2(0.4658) |
| `ASC-14` | `eval` | Control Plane — Analyst Denied Approval, Partner Approves, Idempotency Dedup & DLQ Retry | **PASS** | 312.12ms | gated=awaiting_approval, dedup=true, analystDenied=true, approved=completed, dlq=dead_letter->completed |
| `ASC-15` | `eval` | Evidence Integrity Audit — Circular Citations, Stale (>90d) & Unsupported Inference Detection | **PASS** | 0.93ms | cycles=1, stale=EV-STALE-1, unsupported=EV-UNSUP-1 |
| `ASC-16` | `eval` | ThesisRadar Handoff Round-Trip (Import -> Twin/Evidence/Hypotheses -> Feedback + SSRF Block) | **PASS** | 175.62ms | import=201(ev=2,hyp=2), dedup=true, ssrfBlocked=400, fb=201(status=progressed), healthOk=true |

## Evaluation Integrity Disclosure
- Unseen adversarial scenarios test failure modes deterministically without weakening assertions or using the generating LLM as sole judge.
- Genuine product bugs uncovered during eval runs (e.g., intermediate financial rounding loss, bare-domain entity merging with `Inc.`, anti-thesis substring collision on `Sil-ico-n`, and mutable in-memory run references) were fixed at root cause and re-verified.
