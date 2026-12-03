# MeridianVC — Product Requirements Document (PRD — Project Ascension V4)

**Project:** Project Ascension V4 — Institutional Venture Capital Operating System  
**Last Verified:** 2026-12-03  
**Verification Basis:** `npx tsc --noEmit` (EXIT 0), `npm test` (**52/52 PASS**), `npm run build` (EXIT 0, **46 routes**)

## 1. Product Purpose & Operating Invariants
MeridianVC is a multi-tenant institutional VC operating system spanning inbound Deal Rooms, multi-format binary document ingestion, 20-check non-accusatory financial forensics, 11-role investment decision graphs, isolated external founder diligence portals, 17-capability pause/resume autonomous diligence, deterministic business-model / cap-table / fund-construction modeling, human-governed Investment Committee (IC) workflows, Institutional Memory 2.0 knowledge graphs, partner-gated portfolio interventions, LP reporting, and native binary deliverable generation.

### Non-Negotiable Ascension V4 Invariants
1. **Strict Empty-Workspace Integrity:** Newly registered fund organisations start genuinely empty (`STARTER_DEALS = []`, `SEEDED_PORTFOLIO = []`, zero synthetic deals, holdings, returns, or hours-saved).
2. **Zero Hardcoded FX Defaults:** Native currency (`INR` / `USD` / `EUR` / `GBP`) and units are preserved via `currencyPolicy.ts`; cross-currency comparisons without an explicit dated, user-approved FX assumption emit `fx_reconciliation_required`.
3. **Strict 9-Tier Epistemic Provenance & Extraction vs Verification Separation:** Every extracted claim preserves verbatim source provenance (`Page N`, `Slide N`, `Sheet!CellRef`, `Table N · Row M`). Management accounts and founder spreadsheets remain `company_reported_information` / `self_reported_unverified` regardless of extraction accuracy.
4. **Non-Accusatory Financial Forensics Taxonomy:** Uses neutral analytical statuses (`cleared`, `accounting_difference`, `reporting_inconsistency`, `risk_flag`, `unresolved_contradiction`, `fx_reconciliation_required`, `insufficient_documents`).
5. **External Founder Portal Isolation (`/founder-portal/[token]`):** Authenticated exclusively via expiring HMAC tokens; exposes ONLY requested documents, questionnaires, deadlines, and founder uploads — NEVER internal IC memos, scores, hypotheses, or partner votes.
6. **Deterministic Financial, Cap-Table & Fund Construction Math:** All unit economics, 5-year projections, 100%-validated cap tables, exit waterfalls, LP TVPI/DPI/RVPI/XIRR, and Fund Construction Lab scenarios (`hypothetical_scenario` — strictly not forecasts) execute in unit-tested TypeScript.
7. **Human IC Authority Separation:** AI generates strictly non-binding `AI-Simulated IC Perspectives` (`isSimulated: true`, `canCastBindingVote: false`). Only authorised, non-recused human IC roster partners may cast binding votes or record investment decisions (`aiAutonomousApprovalPermitted: false`).
8. **Honest Reporting vs Performance Separation:** Missing founder portfolio updates classify strictly as `reporting_missing` / `unassessed_missing_report` — never `thesis_drift`. Portfolio interventions follow a partner-gated lifecycle (`proposed -> approved (Partner+) -> completed -> observed_outcome`).
9. **Honest External Status:** Unprovisioned Neon PostgreSQL (`DATABASE_URL`), invalid/absent `OPENROUTER_API_KEY`, and unconfigured vendor OAuth connectors are surfaced transparently in Provider Center (`/api/providers`) with honest fallback modes.

## 2. Functional Requirements & Verification Matrix

| Capability | Impl Status | Backend API / Engine | Frontend Surface | Verification |
|---|---|---|---|---|
| **Unified 10-Tab Deal Room + Deal AI Assistant** | **Implemented** | `/api/deals/rooms`, `/api/deals/[id]/documents`, `/api/deals/[id]/export`, `/api/assistant` | `DealRoomV4Workspace.tsx` (`AscensionV3Workspace.tsx`) | `M1–M8`, `V4-1..6`, Build EXIT 0 |
| **Native Multi-Format Document Ingestion + 9-Tier Epistemic** | **Implemented** | `documentIngestor.ts`, `evidenceGraph.ts`, `currencyPolicy.ts`, `POST /api/deals/[id]/documents` | Deal Room **Documents** tab | `M2–M5`, `V4-1`, `V4-2` PASS |
| **20-Check Financial Forensics & 8-Dimension Quality** | **Implemented** | `financialForensicsV4.ts`, `GET/POST /api/forensics` | `FinancialForensicsV4View.tsx` + Deal Room **Contradictions & Forensics** tab | `V4-3` PASS |
| **11-Role Investment Decision Graph & Propagation** | **Implemented** | `decisionGraphV4.ts`, `GET/POST /api/decision-graph`, `/api/evidence-graph` | `DecisionGraphV4View.tsx` + Deal Room **Hypotheses & Graph** tab | `V4-4` PASS |
| **Isolated External Founder Data Portal** | **Implemented** | `founderPortalV4.ts`, `/api/founder-portal`, `/api/founder-portal/[token]` | `FounderPortalManagerView.tsx` + standalone `/founder-portal/[token]` (`FounderPortalPublicView.tsx`) | `V4-5` PASS |
| **17-Capability Dynamic Autonomous Diligence (Pause/Resume)** | **Implemented** | `autonomousDiligenceV4.ts`, `GET/POST /api/diligence/plan` | Deal Room **Diligence (17-Cap)** tab | `V4-6` PASS |
| **Business-Model Financial Studio & Cap-Table Waterfall** | **Implemented** | `financialStudio.ts`, `/api/financials/model`, `/api/captable` | Deal Room **Financials** tab | `M7–M8`, `meridian.test.mjs` #24–25 PASS |
| **Deterministic Fund Return & Portfolio Construction Lab** | **Implemented** | `fundConstructionLab.ts`, `GET/POST /api/fund-construction` | `FundConstructionLabView.tsx` | `V4-7` PASS |
| **Fund-Specific Human IC Quorum & 8-Section Memo Studio** | **Implemented** | `icWorkflow.ts`, `GET/POST /api/ic-workflow` | Deal Room **Memo** & **IC Governance** tabs + `IcDiligenceView.tsx` | `M9` PASS |
| **Institutional Memory 2.0 (6-Type Graph + Anti-Hindsight Q&A)** | **Implemented** | `institutionalMemory.ts`, `/api/institutional-memory/graph`, `/api/institutional-memory` | `InstitutionalMemoryV4View.tsx` | `M10`, `V4-8` PASS |
| **Partner-Gated Portfolio Interventions & Thesis Drift Timeline** | **Implemented** | `/api/portfolio/interventions`, `/api/portfolio`, `vc.check_portfolio_drift` | `PortfolioInterventionsV4View.tsx` + `PortfolioReserveView.tsx` | `M11`, `V4-9` PASS |
| **LP Reporting & Single-Snapshot Binary Exports** | **Implemented** | `documentExports.ts`, `/api/deals/[id]/export`, `/api/lp-reports*` | One-click `.docx`, `.pptx`, `.pdf`, `.xlsx` exports | `M7–M8` PASS |
| **Section 32 Provider & Integration Configuration Center** | **Implemented** | `providerConfig.ts`, `GET/POST /api/providers`, `/api/integrations` | `ProviderCenterV4View.tsx` + `IntegrationsView.tsx` | `ascension-v3-core` §2.6 PASS |
| **ThesisRadar Handoff Bridge (`ascension-handoff-1.0`)** | **Implemented** | `POST /api/handoff/import`, `POST /api/handoff/feedback`, `handoff.ts` | Deal Room **ThesisRadar Handoff** modal | `M12`, `meridian.test.mjs` #28 PASS |

## 3. Section 29 4-Group Navigation & Progressive Disclosure UX
- **Home:** Launchpad (`guide`) with empty-workspace quick-start onboarding.
- **Deals:** Deal Rooms (`deal-rooms`), IC Diligence (`ic`), Founder Data Portal (`founder-portal`).
- **Research & Decisions:** Financial Forensics (`forensics`), Decision Graph (`decision-graph`), Diligence Studio (`studio`).
- **Portfolio:** Portfolio & LP (`portfolio`), Interventions & Drift (`interventions`), Fund Construction Lab (`fund-lab`).
- **Knowledge & Administration:** Institutional Memory (`memory`), Provider Center (`providers`), Webhooks & Sync (`integrations`), Eval Benchmarks (`evals`), Architecture (`architecture`), Settings (`settings`).
- **Progressive Layers:** `executive` (verdicts, quorum, drift, LP multiples), `operator` (10-tab deal room, forensics, portal requests, memos, interventions), `advanced` (control-plane DAGs, worker leases, evidence graph audits, provider probes, eval benchmarks).

## 4. Non-Functional Requirements
- **Strict Tenant & Room Isolation:** Every read, write, search, export, and agent run resolves `principal.orgId` server-side and enforces `restrictedRoomIds`. Unauthenticated visitors receive viewer-only `anonymous-guest` access with zero restricted rooms.
- **Google-Only LLM Routing Policy:** Default live LLM traffic routes strictly through OpenRouter (`https://openrouter.ai/api/v1/chat/completions`) to `google/*` models pinned to `google-vertex` and `google-ai-studio` (`allow_fallbacks: false`).
- **Security Hardening:** Salted `scrypt` password hashing, HMAC-SHA256 `HttpOnly` cookies, expiring HMAC Founder Portal tokens, AES-256-GCM integration credential encryption, DNS-resolving SSRF guard, webhook HMAC verification, and OWASP security headers.
