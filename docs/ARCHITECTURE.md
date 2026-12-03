# MeridianVC — System Architecture (Project Ascension V3)

**Last Verified:** 2026-12-03  
**Runtime:** Next.js 15.5 (App Router, `runtime = 'nodejs'`), React 19, TypeScript 5.8, Node.js (`node:sqlite`, `node:crypto`, `node:dns`), PostgreSQL (`pg`)

## 1. High-Level Architecture Diagram

```mermaid
graph TB
  subgraph Client["Next.js 15 App Router UI (src/components/)"]
    V3UI["AscensionV3Workspace (Deal Rooms, Contradictions, Financial/CapTable Lab, Human IC, Portfolio, LP, Memory)"]
    CoreUI["MeridianApp + AscensionDiligenceStudio + FinancialLabCharts"]
    Dock["AscensionPlatformDock (Exec/Ops/Adv + Assistant + Evidence + Control Plane + Auth + Integrations)"]
  end

  subgraph API["Server API Layer — 33 App Router Route Handlers (35 Built Routes Total)"]
    AuthAPI["/api/auth/* & /api/org & /api/health"]
    CPAPI["/api/control-plane/runs* & /api/worker/tick & /api/monitor/tick"]
    DealAPI["/api/deals/rooms, /api/deals/[id]/documents, /api/deals/[id]/export, /api/deals/ingest"]
    DomainAPI["/api/financials/model, /api/captable, /api/ic-workflow, /api/ic-studio, /api/diligence"]
    PostAPI["/api/portfolio, /api/hypotheses, /api/lp-reports*, /api/institutional-memory"]
    PlatAPI["/api/memory, /api/evidence, /api/outcomes, /api/assistant, /api/integrations, /api/handoff/*, /api/webhook"]
  end

  subgraph Platform["Ascension V3 Platform Core (src/lib/platform/)"]
    AuthMod["auth.ts (scrypt + HMAC HttpOnly + 4 Roles + Restricted Rooms)"]
    CryptoMod["crypto.ts (AES-256-GCM + Webhook HMAC + Same-Origin CSRF + Cron Token)"]
    SSRFMod["ssrf.ts (DNS-Rebinding & Private-IP Guard + Safe External Fetcher)"]
    CPMod["controlPlane.ts (Executable Handler Registry + Leases + Checkpoints + Loops A–G)"]
    MonMod["monitor.ts (External URL Snapshots + SHA-256 Line Diff + WAF Honesty)"]
    GWMod["openrouter.ts & modelGateway.ts (Google-Only OpenRouter Pinning + Deterministic Fallback)"]
    MemEv["memory.ts (4-Layer TF-IDF + Entity Graph) & evidence.ts (9 Classes + Cycle/Stale Audit)"]
    IntMod["integrations.ts (Encrypted Credential Vault + Live Probe Verification)"]
  end

  subgraph VCDomain["MeridianVC V3 Domain Engines (src/lib/vc/)"]
    Ingest["documentIngestor.ts (unpdf, exceljs, jszip PPTX/DOCX, CSV/TXT)"]
    Contra["contradictionEngine.ts (Unit/FX/Period/Basis Reconciliation)"]
    FinStudio["financialStudio.ts (D2C/SaaS/Marketplace + Cap Table + LP TVPI/XIRR)"]
    ICMod["icWorkflow.ts (Human Quorum/Recusal/Votes + Non-Binding AI Perspectives)"]
    InstMem["institutionalMemory.ts (Verbatim History + ACL Precedent Retrieval)"]
    ExportMod["documentExports.ts (Single-Snapshot DOCX, PPTX, PDF, XLSX)"]
    V3Handlers["v3Handlers.ts (6 Executable VC Control-Plane Step Handlers)"]
    LegacyCore["diligence.ts, frameworks.ts, financials.ts, hypotheses.ts, portfolio.ts, handoff.ts"]
  end

  subgraph Persistence["Normalized Relational Persistence (0002_ascension_v3_normalized)"]
    PG["PostgreSQL 15+ (pg.Pool via DATABASE_URL — Durable Production)"]
    SQLite["Normalized node:sqlite WAL (.ascension-data/*.v3.sqlite — Local Dev/Test)"]
    Worker["Standalone Worker Daemon (scripts/worker.mjs + /api/worker/tick)"]
  end

  Client --> API
  API --> AuthMod
  API --> Platform
  API --> VCDomain
  V3Handlers --> CPMod
  VCDomain --> GWMod
  Platform --> Persistence
  VCDomain --> Persistence
  Worker --> CPMod
  Worker --> Persistence
```

## 2. Server-Only Package & Bundle Isolation
`next.config.ts` isolates server-only binary/database libraries via:
`serverExternalPackages: ['pg', 'exceljs', 'jszip', 'docx', 'pptxgenjs', 'pdf-lib', 'unpdf']`.
All document parsing, binary export generation, cryptographic routines (`node:crypto`), DNS SSRF checks (`node:dns/promises`), and SQLite/PostgreSQL drivers execute strictly inside Node.js server route handlers (`export const runtime = 'nodejs'`) and standalone scripts (`scripts/migrate.mjs`, `scripts/worker.mjs`).

## 3. Core Subsystem Responsibilities

### 3.1 Platform Layer (`src/lib/platform/`)
- **`db.ts` & `store.ts`:** Normalized 19-table operational relational adapter (plus `ascension_schema_migrations`) supporting PostgreSQL `pg.Pool` when `DATABASE_URL` is configured, normalized local `node:sqlite` (WAL + `PRAGMA foreign_keys = ON`) for dev/test, and `ASCENSION_STRICT_DB=1` fail-closed mode. Replaces the legacy single-row `ascension_app_state` JSONB blob.
- **`auth.ts` & `crypto.ts`:** Per-org multi-tenant isolation, salted `scrypt` password auth, HMAC-SHA256 `HttpOnly` session cookies, RBAC hierarchy (`admin > partner > analyst > viewer`), `restrictedRoomIds` filtering, AES-256-GCM integration credential envelopes, same-origin CSRF checks, and timing-safe `CRON_SECRET` scheduler auth.
- **`controlPlane.ts`:** Real executable step-handler registry (`registerStepHandler`) with DAG dependency output chaining (`dependencyOutputs`), durable lease acquisition (`lease_owner`, `lease_expires_at`), step checkpointing (`checkpoint_step_index`), concurrency limits (`MAX_CONCURRENT_RUNS_PER_ORG = 4`), retry/DLQ recovery, and honest `null` telemetry when no live provider reports usage.
- **`openrouter.ts` & `modelGateway.ts`:** Enforces Google-only OpenRouter routing (`google/*` models pinned strictly to `provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }`). Always routes `deterministic_math` to local TypeScript calculators and falls back transparently if OpenRouter is unconfigured or returns HTTP 401/error.
- **`ssrf.ts`, `monitor.ts`, `integrations.ts`:** DNS-resolving SSRF guard (blocks loopback, RFC1918, CGNAT, link-local metadata `169.254.169.254`, IPv6 ULA/link-local, non-HTTP(S) schemes, and post-redirect targets), real external URL snapshot diffing with honest `blocked_waf` classification, and live-probed integration status (`unconnected` by default).

### 3.2 MeridianVC Domain Layer (`src/lib/vc/`)
- **`documentIngestor.ts`:** Native binary parsing for PDF, XLSX (values + formulas + `Sheet!Cell`), PPTX (slide XML + speaker notes), DOCX (tables + paragraphs), CSV/TSV, and TXT.
- **`contradictionEngine.ts`:** Cross-document reconciliation normalizing INR Cr/Lakh and USD $M/$K, FX rates, FY/CY/Run-Rate periods, and accounting definitions before scoring materiality (`critical | high | medium | low`).
- **`financialStudio.ts`:** Deterministic Consumer D2C/Omnichannel, B2B SaaS, and Marketplace/Fintech financial studio, Cap-Table Intelligence (100% validation, SAFEs/convertibles, ESOP top-up, exit waterfalls), and LP Reporting (DPI/RVPI/TVPI/XIRR separating reported vs independently verified NAV).
- **`icWorkflow.ts`:** Configurable fund IC policy, 8-section editable versioned memo, partner comments/change requests, conflict-of-interest recusal, binding human voting/quorum/veto enforcement, and clearly badged non-binding `AI-Simulated IC Perspectives`.
- **`institutionalMemory.ts`:** Immutable verbatim historical IC archive (`originalDecisionVerbatim` never mutated), post-decision annotations, and tenant/room-scoped precedent retrieval.
- **`documentExports.ts`:** Single-source-of-truth `DealExportSnapshot` and `LpReportResult` rendered into verified binary `.docx`, `.pptx`, `.pdf`, and `.xlsx` deliverables.
- **`dealRoomStore.ts` & `v3Handlers.ts`:** Tenant-scoped persistence into normalized `domain_records` and 6 registered autonomous VC step handlers (`vc.*`).
- **`handoff.ts`:** Schema-validated `ascension-handoff-1.0` contract linking ThesisRadar and MeridianVC without shared runtime memory or database coupling.

## 4. Built Route Inventory (35 Routes)
- **Pages & Assets (2):** `/`, `/icon.svg` (plus built-in `/_not-found`)
- **Auth & Org (6):** `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`, `/api/org`, `/api/health`
- **Control Plane, Worker & Platform (9):** `/api/control-plane/runs`, `/api/control-plane/runs/[id]`, `/api/worker/tick`, `/api/monitor/tick`, `/api/memory`, `/api/evidence`, `/api/outcomes`, `/api/assistant`, `/api/integrations`
- **Deal Rooms, Ingestion & Exports (6):** `/api/deals/rooms`, `/api/deals/[id]/documents`, `/api/deals/[id]/export`, `/api/deals/ingest`, `/api/diligence`, `/api/ic-studio`
- **Financial, Cap-Table, IC, Memory, Portfolio & LP (8):** `/api/financials/model`, `/api/captable`, `/api/ic-workflow`, `/api/institutional-memory`, `/api/portfolio`, `/api/hypotheses`, `/api/lp-reports`, `/api/lp-reports/export`
- **Handoff, Webhooks & Model Probe (4):** `/api/handoff/import`, `/api/handoff/feedback`, `/api/webhook`, `/api/test-model`
