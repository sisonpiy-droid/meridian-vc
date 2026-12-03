# MeridianVC — Changelog

## [Ascension V4.0.0] — 2026-12-03
### Verified Engineering Milestones
- `npx tsc --noEmit`: EXIT 0 (zero errors)
- `npm test`: **52/52 PASS** (`test/meridian.test.mjs` 28/28, `test/ascension-v3-core.test.mjs` 8/8, `test/meridian-vc-v3.test.mjs` 6/6, `test/meridian-vc-v4.test.mjs` 10/10)
- `npm run build`: EXIT 0 (Next.js 15.5, **46 compiled routes** including standalone `/founder-portal/[token]`)

### Added — Ascension V4 Institutional Backend & Persistence
- **48-Table Normalized Schema (`db/migrations/0003_ascension_v4_intelligence.sql`):** Added 28 V4 institutional VC tables covering funds, mandates, rubrics, research projects, sources, 9-tier evidence graph nodes/edges, revision proposals, financial observations/models, hypotheses, documents/versions, diligence requests, founder portal invites/submissions, IC memos/reviews/votes/decisions, portfolio companies/metrics/interventions, thesis monitoring events, and provider configurations.
- **Native Currency & Zero Hardcoded FX Policy (`src/lib/vc/currencyPolicy.ts`):** Preserves native currency/units and emits `fx_reconciliation_required` unless an explicit dated, user-approved FX assumption is supplied.
- **Audit Finding #6 Epistemic Hardening (`documentIngestor.ts`, `evidenceGraph.ts`):** Strictly separates extraction accuracy from independent verification (`company_reported_information` / `self_reported_unverified`).
- **20-Check Institutional Financial Forensics Engine (`financialForensicsV4.ts`, `/api/forensics`):** Non-accusatory 7-status taxonomy + 8-Dimension Financial Quality Assessment.
- **11-Role Investment Decision Graph (`decisionGraphV4.ts`, `/api/decision-graph`, `/api/evidence-graph`):** Immutable supersession and downstream reviewable `revision_proposals`.
- **Isolated External Founder Data Portal (`founderPortalV4.ts`, `/api/founder-portal`, `/api/founder-portal/[token]`):** Expiring HMAC tokens, multipart/JSON submission validation, strict internal-IC visibility isolation, and targeted capability triggers.
- **17-Capability Dynamic Autonomous Diligence Engine (`autonomousDiligenceV4.ts`, `/api/diligence/plan`):** Pauses cleanly on missing docs (`paused_missing_docs`) and resumes strictly newly unblocked capabilities without re-running completed work.
- **Deterministic Fund Construction Lab (`fundConstructionLab.ts`, `/api/fund-construction`):** Client-safe deterministic fund-returner math, 4 power-law scenarios, and reserve sensitivity strictly labeled `hypothetical_scenario`.
- **Institutional Memory 2.0 Knowledge Graph (`/api/institutional-memory/graph`):** 6-type knowledge graph, ACL enforcement, anti-hindsight cited Q&A, and `insufficient_data` guard.
- **Partner-Gated Portfolio Interventions & Thesis Drift Timeline (`/api/portfolio/interventions`):** Enforces `proposed -> approved (Partner+) -> completed -> observed_outcome` while strictly separating `reporting_missing` from `thesis_drift`.
- **Section 32 Provider Configuration Center (`providerConfig.ts`, `/api/providers`):** Encrypted per-org provider vault with live HTTP verification probes and honest unconnected fallback disclosures.

### Added — Ascension V4 Institutional Frontend UI & Section 40 Documentation
- **Standalone Isolated Route:** `src/app/founder-portal/[token]/page.tsx` + `src/components/FounderPortalPublicView.tsx`.
- **7 Dedicated V4 Studio Views (100% Client-Safe, Zero `node:*` Imports):** `FinancialForensicsV4View.tsx`, `DecisionGraphV4View.tsx`, `FounderPortalManagerView.tsx`, `FundConstructionLabView.tsx`, `InstitutionalMemoryV4View.tsx`, `PortfolioInterventionsV4View.tsx`, `ProviderCenterV4View.tsx`.
- **Unified 10-Tab Deal Room Workspace + Deal AI Assistant:** `DealRoomV4Workspace.tsx` (re-exported via `AscensionV3Workspace.tsx`).
- **Section 29 4-Group Navigation & Onboarding:** Upgraded `navTypes.ts`, `MeridianApp.tsx`, `CommandPalette.tsx`, and `HowToUseView.tsx` into 4 clean groups (`Deals`, `Research & Decisions`, `Portfolio`, `Knowledge & Administration`).
- **Complete 21-Document Section 40 Suite:** Created/updated all 21 institutional docs under `docs/` including `RESEARCH_ENGINE.md`, `EVIDENCE_GRAPH.md`, `FINANCIAL_MODEL_SPEC.md`, `COMPETITIVE_BENCHMARK.md`, `BUILD_PROGRESS.md`, `CREDENTIALS_REQUIRED.md`, `NEON_SETUP.md`, and `LIVE_ACCEPTANCE_TEST.md`.

## [Ascension V3.0.0] — 2026-12-03
### Verified Engineering Milestones
- `npx tsc --noEmit`: EXIT 0
- `npm test`: **42/42 PASS** (`test/meridian.test.mjs` 28/28, `test/ascension-v3-core.test.mjs` 8/8, `test/meridian-vc-v3.test.mjs` 6/6)
- `npm run build`: EXIT 0 (Next.js 15.5, 35 compiled routes)

### Added — Ascension V3 Platform Core
- **Normalized 19-Table Operational Schema (`db/migrations/0002_ascension_v3_normalized.sql`):** Replaced legacy single-row JSONB `ascension_app_state` blob with normalized PostgreSQL + local `node:sqlite` (WAL, FK ON) tables and `ASCENSION_STRICT_DB=1` fail-closed mode.
- **Real Executable Agent Runtime & Durable Worker (`controlPlane.ts`, `scripts/worker.mjs`, `/api/worker/tick`):** Added real handler registration (`registerStepHandler`), step dependency output chaining, 60s worker leases, checkpoint recovery across crashes/restarts, and honest `null` telemetry when no live LLM provider reports usage.
- **Google-Only OpenRouter Gateway (`openrouter.ts`):** Enforced `google/*` model allowlist pinned strictly to `provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }`.
- **Hardened Security & Vault (`auth.ts`, `crypto.ts`, `ssrf.ts`, `integrations.ts`):** Unauthenticated visitors restricted to viewer-only `anonymous-guest` with 0 restricted rooms; AES-256-GCM integration credential encryption; DNS-resolving SSRF guard; live-probed integration statuses defaulting honestly to `unconnected`; real external URL snapshot diffing with honest `blocked_waf` reporting (`monitor.ts`).

### Added — MeridianVC V3 Institutional Capabilities
- **Native Multi-Format Binary Document Ingestion (`documentIngestor.ts`, `/api/deals/[id]/documents`):** Real binary extraction via `unpdf` (PDF), `exceljs` (XLSX values + formulas + `Sheet!Cell`), and `jszip` (PPTX slides/speaker notes + DOCX tables/paragraphs), plus CSV/TXT and honest `scanned_or_unreadable`/`empty` classification.
- **Deck-vs-P&L Contradiction Engine (`contradictionEngine.ts`):** Normalizes units (Cr/Lakh/$M/$K), currencies (INR/USD), periods (FY/CY/Run-Rate), and accounting definitions (GMV vs Net Revenue, CM1 vs P&L GM) prior to materiality scoring and human resolution tracking.
- **Business-Model Financial, Cap-Table & LP Studio (`financialStudio.ts`, `/api/captable`, `/api/lp-reports`):** Deterministic Consumer D2C/Omnichannel, B2B SaaS, and Marketplace/Fintech models; 100%-validated cap table with SAFEs/convertibles/ESOP/exit waterfalls; LP DPI/RVPI/TVPI/XIRR separating reported vs independently verified NAV.
- **Real Binary Institutional Exports (`documentExports.ts`, `/api/deals/[id]/export`, `/api/lp-reports/export`):** Single-snapshot `.docx`, `.pptx`, `.pdf`, and `.xlsx` deal exports plus `.pdf` and `.xlsx` LP deliverables.
- **Fund-Specific Human IC Governance (`icWorkflow.ts`, `/api/ic-workflow`):** Configurable IC roster, quorum, approval threshold, veto rules, conflict recusal, 8-section editable versioned memo, partner comments/change requests, and binding human voting strictly separated from non-binding `AI-Simulated IC Perspectives`.
- **Permission-Aware Institutional Memory (`institutionalMemory.ts`, `/api/institutional-memory`):** Verbatim historical IC archive (`originalDecisionVerbatim` immutable) with post-decision annotations and tenant + `restrictedRoomId` ACL enforcement.
- **Autonomous VC Control-Plane Handlers (`v3Handlers.ts`, `dealRoomStore.ts`, `AscensionV3Workspace.tsx`):** 6 registered `vc.*` step handlers, empty-by-default workspaces (`STARTER_DEALS = []`, `SEEDED_PORTFOLIO = []`), and portfolio monitoring strictly separating `reporting_missing` from `thesis_drift`.

## [Ascension V2 / Core Platform] — 2026-12-02
- Initial shared multi-tenant platform (`0001_ascension_core.sql`), 6 sector frameworks, 5x5 sensitivity charts (`FinancialLabCharts.tsx`), ThesisRadar `ascension-handoff-1.0` contract, 28-case ablation (`npm run eval`), and 16-case unseen adversarial evaluation (`npm run eval:ascension`).

## [V1.0.0] — 2026-12-01
- Core closed-loop IC diligence engine, founder update NLP, follow-on reserve optimizer, SSRF-hardened webhooks, and Next.js 15 UI.
