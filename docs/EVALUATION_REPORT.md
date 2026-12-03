# MeridianVC — Independent Verification, Test & Evaluation Report (Ascension V4)

**Last Verified:** 2026-12-03  
**Build & Typecheck:** `npx tsc --noEmit` (EXIT 0) | `npm run build` (Next.js 15.5, EXIT 0, **46 routes**)

## 1. Automated Unit, Platform Core, Security, V3 & V4 Acceptance Suite (`npm test`)
**Total Result: 52/52 PASS (0 failures, 0 skipped)**

### 1.1 `test/meridian.test.mjs` — 28/28 PASS
- **IC Diligence Auditors (#1–#8):** Bottom-up TAM inflation (`>5x` -> `INFLATED_VENDOR_TAM`), emerging-market pricing-wall detection, GMV aggregator-trap forced PASS, weak moat buzzword stripping, negative thesis enforcement, closed-loop portfolio precedent feedback (`E6`), power-law waterfall math, bounded red-team critic convergence (`>=85/100`).
- **Portfolio & Security (#9–#17):** Founder update NLP + hidden risk cues, missing burn/cash disclosure trap, thesis-drift diffing, follow-on reserve TVPI monotonicity (`30% -> 95%`), SSRF + webhook HMAC verification, XSS-escaped HTML & Carta CSV round-trip, BYOK local fallback, live Next.js API route handlers, quick-mode pitch note parser.
- **Ascension Platform & Domain Suites (#18–#28):** Salted `scrypt` auth & RBAC invites, strict cross-tenant isolation, `room_ic_confidential` ACL enforcement, Control Plane lifecycle (pause/resume/approval RBAC/idempotency/DLQ retry), hybrid TF-IDF memory & entity canonical dedup, Evidence Integrity Auditor (circular citations, `>90d` stale, duplicate hashes, unsupported inferences), 6 sector frameworks, deterministic Financial Lab, multi-doc reconciler, hypotheses/drift-vs-variance/anti-hindsight retrospectives/6-lens Virtual IC, ThesisRadar `ascension-handoff-1.0` round-trip.

### 1.2 `test/ascension-v3-core.test.mjs` — 8/8 PASS
- **§2.6 Anonymous Guest Security:** Unauthenticated visitor receives `viewer`-only `anonymous-guest` with `restrictedRoomIds: []`.
- **§3.0 Empty Workspace + Cross-Tenant Isolation:** Newly registered Alpha & Beta orgs start with 0 entities, 0 evidence, 0 outcomes; Alpha's confidential `domain_records` are unreadable by Beta.
- **§2.1–2.2 Real Executable Handlers & Zero Fabricated Telemetry:** Step 2 consumes Step 1 `dependencyOutputs`; `tokensInput`, `tokensOutput`, `costUsd`, `tokensEstimated` remain strictly `null`; 0 supported claims yields `0%` evidence coverage.
- **§2.1 Handler Failure Propagation:** Unregistered handler fails with `HANDLER_NOT_REGISTERED`; throwing handler blocks downstream steps.
- **§2.3 Durable Worker Lease & Crash-Restart Resume:** Reclaims expired lease cleanly and finishes from `checkpointStepIndex`.
- **§2.4 Normalized Relational Schema & Strict DB Fail-Closed:** Confirms normalized operational tables exist, legacy `ascension_app_state` is absent, and `ASCENSION_STRICT_DB=1` without `DATABASE_URL` rejects with `DATABASE_NOT_CONFIGURED`.
- **§2.5 External Monitor Diffing & WAF Honesty:** Real pricing diff triggers investigation; Cloudflare HTTP 403 reports `blocked_waf`.
- **§2.6 Crypto, HMAC, SSRF & Integration Vault Honesty:** Rejects `169.254.169.254`, `127.0.0.1`, `file://`; verifies AES-256-GCM & HMAC; confirms providers default to `unconnected`.

### 1.3 `test/meridian-vc-v3.test.mjs` — 6/6 PASS (M1–M12 Acceptance Criteria)
- **M1 Strict Empty-Workspace Integrity:** `STARTER_DEALS.length === 0`, `SEEDED_PORTFOLIO.length === 0`, 0 deal rooms/holdings on registration.
- **M2–M5 Real Binary Multi-Format Ingestion & Contradiction Engine:** Programmatically generated `.pdf`, `.xlsx`, `.pptx`, `.docx` extract with exact Page/Sheet!Cell/Slide citations; 0-byte PDF reports `empty`; Deck-vs-P&L contradictions detected and resolved cleanly.
- **M6 Autonomous Diligence Blocking:** 5-step `buildDealDiligenceSteps()` blocks at `vc.ingest_documents` when 0 docs uploaded.
- **M7–M8 Financial Studio, Cap Table, LP Reporting & Real Binary Exports:** D2C 5Y model, 100% cap-table reconciliation + waterfall, verified binary `.pdf`/`.docx`/`.pptx`/`.xlsx`, LP reported vs verified NAV separation.
- **M9 Human IC Governance:** Quorum=2, conflict recusal blocks voting (`CONFLICT_RECUSED`), non-binding AI perspectives (`isSimulated: true`, `canCastBindingVote: false`), binding human decision.
- **M10–M12 Institutional Memory ACLs, Portfolio Missing-Report Handling & ThesisRadar Handoff.**

### 1.4 `test/meridian-vc-v4.test.mjs` — 10/10 PASS (Ascension V4 Acceptance Criteria)
- **V4-1 Zero Hardcoded FX Defaults:** Native currency/units preserved; cross-currency comparison without dated approved FX emits `fx_reconciliation_required`.
- **V4-2 Audit Finding #6:** Management accounts and founder spreadsheets parsed at high accuracy remain strictly `company_reported_information` / `self_reported_unverified` — NEVER independently verified.
- **V4-3 20-Check Financial Forensics & 8-Dimension Quality + `/api/forensics`:** Neutral non-accusatory taxonomy across all 20 checks + 8 quality dimensions.
- **V4-4 11-Role Investment Decision Graph + Propagation + `/api/decision-graph`:** Superseding a node preserves prior history and generates reviewable downstream `revision_proposals`.
- **V4-5 Isolated External Founder Portal + `/api/founder-portal/[token]`:** Expiring HMAC token validation, multipart/JSON submission validation, strict isolation from internal IC memos/votes/scores, and targeted capability triggers.
- **V4-6 17-Capability Dynamic Autonomous Diligence + `/api/diligence/plan`:** Pauses cleanly on missing docs (`paused_missing_docs`) and resumes ONLY newly unblocked capabilities without re-running completed work.
- **V4-7 Deterministic Fund Return & Portfolio Construction Lab + `/api/fund-construction`:** Deterministic fund-returner math, 4 power-law scenarios, reserve sensitivity — all strictly labeled `hypothetical_scenario`.
- **V4-8 Institutional Memory 2.0 + `/api/institutional-memory/graph`:** 6-type knowledge graph, restricted ACL filtering, anti-hindsight cited Q&A, and `insufficient_data` guard.
- **V4-9 Portfolio Interventions & Thesis Drift Timeline + `/api/portfolio/interventions`:** Partner-gated lifecycle (`proposed -> approved -> completed -> observed_outcome`) and `reporting_missing != thesis_drift`.
- **V4-10 Client-Safety, Zero Hardcoded FX, Empty Workspace & 48 Normalized Tables:** Verifies zero `node:*` imports in client modules, zero hardcoded FX defaults, empty workspace, and all V4 normalized tables created.

## 2. Core Multi-Agent Ablation & Unseen Adversarial Evaluations
- **`npm run eval` (`src/data/eval-results.json`):** **28/28 (100%)** across 3-arm ablation (Arm 1 Single-Shot **7.1%** -> Arm 2 Rule-Only **21.4%** -> Arm 3 MeridianVC Closed-Loop **100.0%**, avg latency 10.84ms).
- **`npm run eval:ascension` (`src/data/ascension-eval-results.json`):** **16/16 (100%)** across `ASC-01`..`ASC-16`, avg latency 128.56ms.

## 3. Honest Evaluation Limitations
- Live Google Gemini LLM quality via OpenRouter could not be benchmarked in this pass because `OPENROUTER_API_KEY` returned HTTP 401; all 52 automated tests and deterministic eval assertions exercise the validated deterministic local code paths directly.
- Neon PostgreSQL integration is verified at DDL (`0002` + `0003`), `pg.Pool` SSL adapter, and `ASCENSION_STRICT_DB=1` levels; live multi-worker PostgreSQL contention testing awaits a provisioned Neon `DATABASE_URL` (protocol in `docs/LIVE_ACCEPTANCE_TEST.md`).
