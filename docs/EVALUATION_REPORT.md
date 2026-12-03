# MeridianVC — Independent Verification, Test & Evaluation Report

**Last Verified:** 2026-12-03  
**Build & Typecheck:** `npx tsc --noEmit` (EXIT 0) | `npm run build` (Next.js 15.5, EXIT 0, 35 routes)

## 1. Automated Unit, Platform Core, Security & V3 Acceptance Suite (`npm test`)
**Total Result: 42/42 PASS (0 failures, 0 skipped)**

### 1.1 `test/meridian.test.mjs` — 28/28 PASS
- **IC Diligence Auditors (#1–#8):** Bottom-up TAM inflation (`>5x` -> `INFLATED_VENDOR_TAM`), emerging-market pricing-wall detection, GMV aggregator-trap forced PASS, weak moat buzzword stripping, negative thesis enforcement, closed-loop portfolio precedent feedback (`E6`), power-law waterfall math, bounded red-team critic convergence (`>=85/100`).
- **Portfolio & Security (#9–#17):** Founder update NLP + hidden risk cues, missing burn/cash disclosure trap, thesis-drift diffing, follow-on reserve TVPI monotonicity (`30% -> 95%`), SSRF + webhook HMAC verification, XSS-escaped HTML & Carta CSV round-trip, BYOK local fallback, live Next.js API route handlers, quick-mode pitch note parser.
- **Ascension Platform & Domain Suites (#18–#28):** Salted `scrypt` auth & RBAC invites, strict cross-tenant isolation, `room_ic_confidential` ACL enforcement, Control Plane lifecycle (pause/resume/approval RBAC/idempotency/DLQ retry), hybrid TF-IDF memory & entity canonical dedup, Evidence Integrity Auditor (circular citations, `>90d` stale, duplicate hashes, unsupported inferences), 6 sector frameworks, deterministic Financial Lab, multi-doc reconciler, hypotheses/drift-vs-variance/anti-hindsight retrospectives/6-lens Virtual IC, ThesisRadar `ascension-handoff-1.0` round-trip.

### 1.2 `test/ascension-v3-core.test.mjs` — 8/8 PASS
- **§2.6 Anonymous Guest Security:** Unauthenticated visitor receives `viewer`-only `anonymous-guest` with `restrictedRoomIds: []`.
- **§3.0 Empty Workspace + Cross-Tenant Isolation:** Newly registered Alpha & Beta orgs start with 0 entities, 0 evidence, 0 outcomes; Alpha's confidential `domain_records` are unreadable by Beta.
- **§2.1–2.2 Real Executable Handlers & Zero Fabricated Telemetry:** Step 2 consumes Step 1 `dependencyOutputs`; `tokensInput`, `tokensOutput`, `costUsd`, `tokensEstimated` remain strictly `null`; 0 supported claims yields `0%` evidence coverage (never hardcoded 75%).
- **§2.1 Handler Failure Propagation:** Unregistered handler fails with `HANDLER_NOT_REGISTERED`; throwing handler fails run and blocks downstream dependent step.
- **§2.3 Durable Worker Lease & Crash-Restart Resume:** Queued run completes step 1 (`checkpointStepIndex = 1`), DB connection resets & lease expires, second worker (`worker_b_restarted`) claims and finishes run cleanly.
- **§2.4 Normalized Relational Schema & Strict DB Fail-Closed:** Confirms all normalized operational tables exist (`organisations`, `users`, `agent_runs`, `agent_run_steps`, `evidence_ledger`, `monitor_snapshots`, `integrations`, `domain_records`), confirms legacy `ascension_app_state` is absent, and proves `ASCENSION_STRICT_DB=1` without `DATABASE_URL` rejects with `DATABASE_NOT_CONFIGURED`.
- **§2.5 External Monitor Diffing & WAF Honesty:** Captures baseline snapshot, detects real pricing diff (`newMaterialDeltas = 1`, `triggeredRunIds.length = 1`), and reports HTTP 403 Cloudflare challenge honestly as `blocked_waf`.
- **§2.6 Crypto, HMAC, SSRF & Integration Vault Honesty:** Rejects `169.254.169.254`, `127.0.0.1`, `file:///etc/passwd`; proves AES-256-GCM round-trip and webhook HMAC verification; proves all catalog providers default to `unconnected`.

### 1.3 `test/meridian-vc-v3.test.mjs` — 6/6 PASS (Covering M1–M12 Acceptance Criteria)
- **M1 Strict Empty-Workspace Integrity:** Verifies `STARTER_DEALS.length === 0`, `SEEDED_PORTFOLIO.length === 0`, and 0 deal rooms / 0 holdings for newly registered orgs.
- **M2–M5 Real Binary Multi-Format Ingestion & Contradiction Engine:** Programmatically generates real binary `.pdf` (`pdf-lib`), `.xlsx` (`exceljs` with formulas), `.pptx` (`pptxgenjs`), and `.docx` (`docx`); verifies `extractionStatus: 'extracted'`, exact `Page 1`, `P&L!...`, `Slide 1` citations, honest `empty` status on 0-byte PDF, planted Deck-vs-P&L contradiction detection (Revenue INR 25 Cr vs 14.5 Cr / GM 65% vs 48%), plausible benign explanations, and `resolved_benign` workflow.
- **M6 Autonomous Diligence Control-Plane Blocking:** Proves 5-step `buildDealDiligenceSteps()` run blocks cleanly at `vc.ingest_documents` (`status: 'blocked'`) when a deal room has 0 uploaded documents.
- **M7–M8 Deterministic Financial Studio + Cap Table + LP Reporting + Real Binary Exports:** Verifies Consumer D2C 5-year projections & exact Gross Margin (`58%`), cap-table 100% ownership reconciliation (`ownershipSumsTo100 === true`) with SAFE conversion, ESOP top-up, and exit waterfalls; validates binary `.pdf` (`%PDF` magic bytes), `.docx` (`word/document.xml`), `.pptx` (`ppt/presentation.xml`), and `.xlsx` (`xl/workbook.xml`); verifies LP reporting separates reported vs independently verified NAV (`tvpiReported > tvpiVerifiedOnly`, `unverifiedNavGapM > 0`) plus binary LP PDF & XLSX exports.
- **M9 Fund-Specific Human IC Governance:** Configures 3-member roster with quorum=2, edits memo, submits for review, posts partner comment, recuses GP3 (and proves GP3 voting throws `CONFLICT_RECUSED`), proves `AI-Simulated IC Perspectives` carry `isSimulated: true` and `canCastBindingVote: false`, records binding GP1 + GP2 votes, and commits quorum-verified `CONDITIONAL` decision.
- **M10–M12 Institutional Memory ACLs, Portfolio Missing-Report Handling & ThesisRadar Handoff:** Proves analyst without `room_ic_confidential` cannot retrieve confidential historical memo while org owner can; proves portfolio holding with `latestSubmittedMetrics: null` produces `reportingMissingCount = 1` and `thesisDriftCount = 0`; proves ThesisRadar `ascension-handoff-1.0` packet validation and artifact generation.

## 2. Core Multi-Agent Ablation Study (`npm run eval`)
**Artifact:** `src/data/eval-results.json` — **28/28 (100%)**

| Evaluation Arm | Overall Pass Rate | TAM Inflation Catch | Aggregator Trap Catch | Weak Moat Rejection | Thesis Drift Catch | Missing Disclosure Catch | Avg Latency |
|---|---|---|---|---|---|---|---|
| Arm 1: Single-Shot Baseline | 7.1% | 0% | 0% | 0% | 0% | 0% | 0.23ms |
| Arm 2: Rule-Only Screener | 21.4% | 0% | 50% | 0% | 25% | 0% | 0.21ms |
| **Arm 3: MeridianVC Closed-Loop** | **100.0%** | **100%** | **100%** | **100%** | **100%** | **100%** | **10.84ms** |

## 3. Independent Unseen Adversarial Evaluation (`npm run eval:ascension`)
**Artifact:** `src/data/ascension-eval-results.json` — **16/16 (100%)** | **Avg Case Latency: 128.56ms**
Covers `ASC-01` through `ASC-16`: cross-doc conflict reconciliation, currency/period normalization, missing-input & division-by-zero honesty, reported vs calculated variance, unsupported top-down TAM detection (`894.74x`), 6-sector differentiation, multi-round dilution + 5x5 monotonicity, structural thesis drift vs tactical variance, anti-hindsight decision retrospectives, non-binding Virtual IC governance, restricted room ACL, cross-tenant isolation, precedent recall, control-plane approval & DLQ retry, evidence cycle/stale audit, and ThesisRadar round-trip + SSRF block.

## 4. Honest Evaluation Limitations
- Live Google Gemini LLM quality via OpenRouter could not be benchmarked in this verification pass because `OPENROUTER_API_KEY` returned HTTP 401; all 42 tests and deterministic eval assertions exercise the validated deterministic local code paths directly.
- PostgreSQL integration was verified at DDL/adapter/strict-mode level; live multi-node PostgreSQL concurrency testing awaits a provisioned `DATABASE_URL`.
