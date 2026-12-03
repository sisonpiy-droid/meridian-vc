# MeridianVC — Changelog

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
