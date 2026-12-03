# MeridianVC — Project Ascension V4 Build Progress Ledger

**Last Updated:** 2026-12-03  
**Repository:** `C:/Users/sison/Desktop/coding/meridian-vc`  
**Verification Status:** `npx tsc --noEmit` EXIT 0 | `npm test` **52/52 PASS** | `npm run build` EXIT 0 (**46 routes**)

---

## 1. Completed Ascension V4 Engineering Phases

| Phase | Scope | Artifacts Delivered | Verification |
|---|---|---|---|
| **Phase 1: Normalized V4 Schema & Platform Core** | 48-table normalized SQL schema (`0002` + `0003`), Neon `pg.Pool` SSL + local `node:sqlite`, `ASCENSION_STRICT_DB=1`, zero hardcoded FX policy (`currencyPolicy.ts`), 9-tier epistemic provenance & extraction-vs-verification separation | `db/migrations/0003_ascension_v4_intelligence.sql`, `src/lib/platform/db.ts`, `src/lib/platform/evidenceGraph.ts`, `src/lib/platform/providerConfig.ts`, `src/lib/vc/currencyPolicy.ts`, `src/lib/vc/documentIngestor.ts` | `V4-1`, `V4-2`, `V4-10` PASS |
| **Phase 2: 20-Check Financial Forensics Engine** | Non-accusatory 20-check financial reconciliation engine + 8-Dimension Financial Quality Assessment + explicit dated FX policy enforcement | `src/lib/vc/financialForensicsV4.ts`, `src/app/api/forensics/route.ts` | `V4-3` PASS |
| **Phase 3: 11-Role Decision Graph & Propagation** | 11-role investment decision graph (`evidence`, `financial_observation`, `assumption`, `hypothesis`, `counterevidence`, `risk`, `unanswered_question`, `diligence_request`, `ic_condition`, `decision`, `portfolio_monitoring_signal`), immutable supersession & revision proposals | `src/lib/vc/decisionGraphV4.ts`, `src/app/api/decision-graph/route.ts`, `src/app/api/evidence-graph/route.ts` | `V4-4` PASS |
| **Phase 4: Isolated External Founder Portal** | Investor diligence request manager, expiring HMAC invite tokens, strict internal-IC visibility isolation, multipart/JSON submission validation & targeted diligence workflow triggers | `src/lib/vc/founderPortalV4.ts`, `src/app/api/founder-portal/route.ts`, `src/app/api/founder-portal/[token]/route.ts` | `V4-5` PASS |
| **Phase 5: 17-Capability Dynamic Autonomous Diligence** | 17-capability dependency DAG that pauses cleanly on missing schedules (`paused_missing_docs`), generates targeted founder requests, and resumes incrementally without re-running completed capabilities | `src/lib/vc/autonomousDiligenceV4.ts`, `src/app/api/diligence/plan/route.ts` | `V4-6` PASS |
| **Phase 6: Deterministic Fund Return Lab, Institutional Memory 2.0 & Portfolio Interventions** | Deterministic Fund Construction Lab (`hypothetical_scenario`), 6-type Institutional Memory 2.0 Knowledge Graph + anti-hindsight Q&A with insufficient-data guard, Partner-gated Portfolio Interventions (`proposed -> approved -> completed -> observed_outcome`) & Thesis Drift Timeline | `src/lib/vc/fundConstructionLab.ts`, `src/app/api/fund-construction/route.ts`, `src/lib/vc/institutionalMemory.ts`, `src/app/api/institutional-memory/graph/route.ts`, `src/app/api/portfolio/interventions/route.ts`, `src/app/api/providers/route.ts` | `V4-7`, `V4-8`, `V4-9` PASS |
| **Phase 7: Premium Institutional V4 Frontend & Navigation Architecture** | Standalone `/founder-portal/[token]` external route, 7 dedicated V4 studio views, Unified 10-Tab Deal Room Workspace + Deal-Grounded AI Assistant, Section 29 4-group navigation shell (`Deals`, `Research & Decisions`, `Portfolio`, `Knowledge & Administration`), updated Command Palette & Empty-Workspace onboarding | `src/app/founder-portal/[token]/page.tsx`, `FounderPortalPublicView.tsx`, `FounderPortalManagerView.tsx`, `FinancialForensicsV4View.tsx`, `DecisionGraphV4View.tsx`, `FundConstructionLabView.tsx`, `InstitutionalMemoryV4View.tsx`, `PortfolioInterventionsV4View.tsx`, `ProviderCenterV4View.tsx`, `DealRoomV4Workspace.tsx`, `AscensionV3Workspace.tsx`, `MeridianApp.tsx`, `navTypes.ts`, `CommandPalette.tsx`, `HowToUseView.tsx` | `npx tsc --noEmit` EXIT 0, `npm run build` EXIT 0 (46 routes), zero `node:*` imports in client bundle |
| **Phase 8: Section 40 Documentation Suite** | Complete 21-document institutional specification, audit, architecture, security, evaluation, Neon migration, and live acceptance test suite under `docs/` | All 21 required Section 40 docs + preserved V3 specialist specs | Verified on disk |

---

## 2. Remaining External Deployment Milestones (Requires Customer/Operator Credentials)
1. Provision Neon PostgreSQL (`DATABASE_URL`, `ASCENSION_STRICT_DB=1`) and execute `npm run db:migrate`.
2. Provision valid funded `OPENROUTER_API_KEY` (and optional `TAVILY_API_KEY`) to activate live Google Gemini narrative synthesis and external web verification.
3. Run the Live Acceptance Test protocol (`docs/LIVE_ACCEPTANCE_TEST.md`) against the Neon-backed staging/production deployment.
