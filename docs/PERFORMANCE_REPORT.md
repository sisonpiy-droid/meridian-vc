# MeridianVC — Performance & Observability Report

**Last Verified:** 2026-12-03  
**Runtime:** Next.js 15.5 (`runtime = 'nodejs'`), Node.js native `node:sqlite` (WAL mode) / PostgreSQL `pg.Pool`

## 1. Measured Latency & Execution Benchmarks
- **Deterministic Core Engine (`src/data/eval-results.json`):** 28-case closed-loop suite averages **10.84ms** per case.
- **Unseen Adversarial Suite (`src/data/ascension-eval-results.json`):** 16 end-to-end cases (including auth, multi-tenant SQL writes, hybrid TF-IDF search, and control-plane runs) average **128.56ms** per case (sub-millisecond to ~5ms for pure deterministic calculators like `ASC-05` 0.73ms and `ASC-08` 1.08ms).
- **Binary Document Parsing & Exports (`meridian-vc-v3.test.mjs`):** Programmatic binary generation + ingestion of PDF (`unpdf`), XLSX (`exceljs`), PPTX (`jszip`), DOCX (`jszip`), contradiction reconciliation, and 6 binary exports (`.docx`, `.pptx`, `.pdf`, `.xlsx`, LP `.pdf`, LP `.xlsx`) complete well inside single-second execution locally.
- **Build Output (`npm run build`):** Clean Next.js 15.5 compilation of **35 routes** (EXIT 0) with zero TypeScript errors (`npx tsc --noEmit` EXIT 0).

## 2. Database & Concurrency Performance Design
- **Normalized Schema (`0002_ascension_v3_normalized.sql`):** Eliminated whole-state JSONB blob serialization bottlenecks in favor of targeted indexed tables (`idx_agent_runs_org_state`, `idx_agent_runs_lease`, `idx_run_steps_run`, `idx_domain_records_lookup`, `idx_evidence_org_entity`, `idx_memory_org_layer`, `idx_monitor_snapshots_monitor`).
- **Connection Pooling & SQLite Tuning:**
  - PostgreSQL: `pg.Pool` with `max: 10` connections and scoped client transactions.
  - Local SQLite: `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`, `PRAGMA busy_timeout = 5000`, and `BEGIN IMMEDIATE` transaction serialization.
- **Control-Plane Guardrails:** `MAX_CONCURRENT_RUNS_PER_ORG = 4`, 60-second worker leases (`DEFAULT_LEASE_MS = 60_000`), and step-level checkpointing (`checkpoint_step_index`) prevent duplicate work and runaway loops.

## 3. Bundle Isolation & Network Bounds
- **Server-Only External Packages (`next.config.ts`):** `pg`, `exceljs`, `jszip`, `docx`, `pptxgenjs`, `pdf-lib`, and `unpdf` are excluded from client browser bundles via `serverExternalPackages`.
- **Outbound HTTP Guardrails (`ssrf.ts` & `openrouter.ts`):**
  - External scrapes/monitors enforce a 9-second abort timeout and `maxBytes = 350_000` (350KB) response cap.
  - OpenRouter calls enforce 8–15 second abort timeouts and in-memory SHA-256 keyed TTL response caching (`modelGateway.ts`) to prevent redundant calls.

## 4. Observability & Honest Telemetry
- **Zero Fabricated Telemetry:** Step telemetry (`agent_run_steps.telemetry_json`) records `source: 'deterministic_local'` with `tokensInput: null`, `tokensOutput: null`, `costUsd: null` when executing locally, and `source: 'provider_reported'` only when OpenRouter returns real usage metadata.
- **Gateway Metrics (`gateway_metrics` table):** Persists per-route `calls`, `cache_hits`, `fallbacks`, `failures`, and `total_latency_ms`.
- **Health & Audit Surface:** `GET /api/health` exposes live `databaseStatus` (`engine`, `durableProduction`, `schemaVersion`, `warning`) and `authSecretConfigured`; `audit_logs` records timestamped actor/role/resource events per org.
