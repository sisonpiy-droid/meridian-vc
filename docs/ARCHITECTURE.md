# MeridianVC — System Architecture (Project Ascension V4)

**Last Verified:** 2026-12-03  
**Runtime:** Next.js 15.5 (App Router, `runtime = 'nodejs'`), React 19, TypeScript 5.8, Tailwind CSS 3.4, Node.js (`node:sqlite`, `node:crypto`, `node:dns`), PostgreSQL (`pg`)  
**Verified Footprint:** 48 normalized SQL tables (`0002` + `0003`), **46 compiled Next.js routes** (43 API routes + `/` + `/founder-portal/[token]` + `/icon.svg`, plus `/_not-found`), 52/52 passing automated tests.

## 1. High-Level Architecture Diagram

```mermaid
graph TB
  subgraph Client["Next.js 15 App Router UI (100% Client-Safe — Zero node:* Imports)"]
    Shell["MeridianApp.tsx (Section 29 4-Group Navigation + CommandPalette + Empty Onboarding)"]
    DR["DealRoomV4Workspace / AscensionV3Workspace (Unified 10-Tab Deal Room + Deal AI Assistant)"]
    V4Views["V4 Studios: FinancialForensicsV4 · DecisionGraphV4 · FounderPortalManager · FundConstructionLab · InstitutionalMemoryV4 · PortfolioInterventionsV4 · ProviderCenterV4"]
    ExtPortal["Standalone Route: /founder-portal/[token] -> FounderPortalPublicView (Strict IC Isolation)"]
    Dock["AscensionPlatformDock (Exec/Ops/Adv + Control Plane + Evidence + Auth)"]
  end

  subgraph API["Server API Layer — 43 Node.js App Router Route Handlers (46 Built Routes Total)"]
    AuthAPI["/api/auth/* & /api/org & /api/health"]
    DealAPI["/api/deals/rooms, /api/deals/[id]/documents, /api/deals/[id]/export, /api/deals/ingest, /api/diligence, /api/diligence/plan"]
    V4API["/api/forensics, /api/decision-graph, /api/evidence-graph, /api/founder-portal, /api/founder-portal/[token], /api/fund-construction, /api/providers"]
    DomainAPI["/api/financials/model, /api/captable, /api/ic-workflow, /api/ic-studio"]
    PostAPI["/api/portfolio, /api/portfolio/interventions, /api/hypotheses, /api/lp-reports*, /api/institutional-memory, /api/institutional-memory/graph"]
    PlatAPI["/api/control-plane/runs*, /api/worker/tick, /api/monitor/tick, /api/memory, /api/evidence, /api/outcomes, /api/assistant, /api/integrations, /api/handoff/*, /api/webhook"]
  end

  subgraph Platform["Ascension V4 Platform Core (src/lib/platform/)"]
    AuthMod["auth.ts (scrypt + HMAC HttpOnly + 4 Roles + Restricted Rooms)"]
    CryptoMod["crypto.ts (AES-256-GCM + Webhook HMAC + Same-Origin CSRF + Cron Token)"]
    SSRFMod["ssrf.ts (DNS-Rebinding & Private-IP Guard + Safe External Fetcher)"]
    CPMod["controlPlane.ts (Executable Handler Registry + Leases + Checkpoints + Loops A–G)"]
    EvGraph["evidenceGraph.ts (9-Tier Epistemic Provenance + Revision Propagation)"]
    GWMod["openrouter.ts, modelGateway.ts & providerConfig.ts (Google-Only OpenRouter Pinning + Honest Live Probes)"]
  end

  subgraph VCDomain["MeridianVC V4 Domain Engines (src/lib/vc/)"]
    ClientSafe["Client-Safe Math: currencyPolicy.ts, financialStudio.ts, fundConstructionLab.ts"]
    Forensic["financialForensicsV4.ts (20 Checks + 8-Dim Quality) & contradictionEngine.ts"]
    GraphPlan["decisionGraphV4.ts (11 Roles) & autonomousDiligenceV4.ts (17-Cap Pause/Resume)"]
    PortalIC["founderPortalV4.ts (HMAC Isolated Portal) & icWorkflow.ts (Human Quorum != AI)"]
    IngestExp["documentIngestor.ts (unpdf, exceljs, jszip) & documentExports.ts (DOCX, PPTX, PDF, XLSX)"]
    MemHandlers["institutionalMemory.ts (6-Type Knowledge Graph), v3Handlers.ts, handoff.ts"]
  end

  subgraph Persistence["Normalized 48-Table Relational Persistence (0002 + 0003)"]
    PG["Neon Serverless PostgreSQL (pg.Pool + TLS via DATABASE_URL + ASCENSION_STRICT_DB=1)"]
    SQLite["Normalized node:sqlite WAL (.ascension-data/meridian-vc.v3.sqlite — Local Dev/Test)"]
    Worker["Standalone Worker Daemon (scripts/worker.mjs + /api/worker/tick)"]
  end

  Shell --> DR & V4Views & Dock
  DR & V4Views & Dock --> API
  ExtPortal --> V4API
  API --> AuthMod & Platform & VCDomain
  Platform & VCDomain --> Persistence
  Worker --> CPMod & Persistence
```

## 2. Server-Only Package & Client Bundle Isolation
- `next.config.ts` isolates server-only binary/database libraries via `serverExternalPackages: ['pg', 'exceljs', 'jszip', 'docx', 'pptxgenjs', 'pdf-lib', 'unpdf']`.
- Only `src/lib/vc/currencyPolicy.ts`, `src/lib/vc/financialStudio.ts`, and `src/lib/vc/fundConstructionLab.ts` are imported by `'use client'` UI components (verified zero `node:*` imports in `src/components/`).
- Standalone external portal `/founder-portal/[token]` (`src/app/founder-portal/[token]/page.tsx` → `FounderPortalPublicView.tsx`) renders completely outside `MeridianApp.tsx` and calls strictly `/api/founder-portal/[token]`.

## 3. Core Subsystem Responsibilities

### 3.1 Platform Layer (`src/lib/platform/`)
- **`db.ts` & `store.ts`:** Normalized 48-table relational adapter (`0002_ascension_v3_normalized.sql` + `0003_ascension_v4_intelligence.sql`) supporting Neon PostgreSQL `pg.Pool` (automatic TLS on `.neon.tech` / `sslmode=require`), local `node:sqlite` (WAL + `PRAGMA foreign_keys = ON`), and `ASCENSION_STRICT_DB=1` fail-closed enforcement.
- **`auth.ts` & `crypto.ts`:** Per-org multi-tenant isolation, salted `scrypt` auth, HMAC-SHA256 `HttpOnly` session cookies, RBAC hierarchy (`admin > partner > analyst > viewer`), `restrictedRoomIds`, AES-256-GCM integration/provider credential envelopes, expiring HMAC Founder Portal tokens, CSRF protection, and timing-safe `CRON_SECRET`.
- **`controlPlane.ts`:** Real executable step-handler registry with DAG dependency output chaining, durable 60s worker leases, step checkpointing, concurrency limits, DLQ retry, and honest `null` telemetry.
- **`evidenceGraph.ts`:** 9-tier epistemic provenance model, immutable supersession, and downstream revision proposal generation.
- **`providerConfig.ts`, `openrouter.ts`, `modelGateway.ts`:** Section 32 provider catalog with encrypted keys, live HTTP verification probes, Google-only OpenRouter pinning (`google/*` → `google-vertex` / `google-ai-studio`, `allow_fallbacks: false`), and honest unconnected fallback disclosures.

### 3.2 MeridianVC V4 Domain Layer (`src/lib/vc/`)
- **`currencyPolicy.ts`:** Preserves native currency/units and enforces explicit dated/user-approved FX conversion (`fx_reconciliation_required` when missing).
- **`documentIngestor.ts` & `contradictionEngine.ts`:** Multi-format PDF/XLSX/PPTX/DOCX/CSV/TXT parsing separating extraction accuracy from independent verification (`company_reported_information` / `self_reported_unverified`) + cross-document reconciliation.
- **`financialForensicsV4.ts`:** 20-check non-accusatory financial forensics + 8-Dimension Financial Quality Assessment.
- **`decisionGraphV4.ts`:** 11-role investment decision graph with version-preserving incremental propagation.
- **`founderPortalV4.ts`:** Isolated diligence request & expiring HMAC invite portal with strict internal-IC visibility separation and targeted capability triggers.
- **`autonomousDiligenceV4.ts`:** 17-capability dynamic autonomous diligence engine with pause on missing schedules and incremental resume.
- **`financialStudio.ts` & `fundConstructionLab.ts`:** Consumer D2C/SaaS/Marketplace studio, 100%-validated cap table & exit waterfalls, LP DPI/RVPI/TVPI/XIRR, and deterministic Fund Construction Lab (`hypothetical_scenario`).
- **`icWorkflow.ts`, `institutionalMemory.ts`, `documentExports.ts`, `v3Handlers.ts`, `handoff.ts`:** Human IC quorum workflow separated from AI perspectives, 6-type Institutional Memory 2.0 knowledge graph + anti-hindsight Q&A, single-snapshot `.docx`/`.pptx`/`.pdf`/`.xlsx` exports, and ThesisRadar `ascension-handoff-1.0`.

## 4. Built Route Inventory (46 Routes)
- **Pages & Assets (3):** `/`, `/founder-portal/[token]`, `/icon.svg` (plus `/_not-found`)
- **Auth & Org (6):** `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/org`, `/api/health`
- **Deal Rooms, Ingestion, Diligence & Exports (7):** `/api/deals/rooms`, `/api/deals/[id]/documents`, `/api/deals/[id]/export`, `/api/deals/ingest`, `/api/diligence`, `/api/diligence/plan`, `/api/ic-studio`
- **V4 Forensics, Decision Graph, Evidence Graph & Founder Portal (5):** `/api/forensics`, `/api/decision-graph`, `/api/evidence-graph`, `/api/founder-portal`, `/api/founder-portal/[token]`
- **Financial, Cap-Table, Fund Lab & IC (4):** `/api/financials/model`, `/api/captable`, `/api/fund-construction`, `/api/ic-workflow`
- **Portfolio, Interventions, LP & Institutional Memory (7):** `/api/portfolio`, `/api/portfolio/interventions`, `/api/hypotheses`, `/api/lp-reports`, `/api/lp-reports/export`, `/api/institutional-memory`, `/api/institutional-memory/graph`
- **Control Plane, Worker, Providers, Assistant & Handoff (14):** `/api/control-plane/runs`, `/api/control-plane/runs/[id]`, `/api/worker/tick`, `/api/monitor/tick`, `/api/memory`, `/api/evidence`, `/api/outcomes`, `/api/assistant`, `/api/providers`, `/api/integrations`, `/api/handoff/import`, `/api/handoff/feedback`, `/api/webhook`, `/api/test-model`
