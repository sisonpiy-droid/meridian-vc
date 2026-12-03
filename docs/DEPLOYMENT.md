# MeridianVC — Deployment & Operations Guide

**Last Verified:** 2026-12-03  
**Framework:** Next.js 15.5 (App Router, Node.js runtime)  
**Schema Version:** `0002_ascension_v3_normalized`

## 1. Environment Variables

| Variable | Required | Purpose & Behavior |
|---|---|---|
| `DATABASE_URL` | **Required for durable prod** | PostgreSQL 15+ connection string (Neon/Supabase/RDS). Enables `pg.Pool` durable persistence across serverless cold starts and multi-instance workers. |
| `ASCENSION_STRICT_DB` | Recommended (`1` in prod) | When set to `1`, fails closed with `DATABASE_NOT_CONFIGURED` if `DATABASE_URL` is absent (prevents accidental ephemeral SQLite preview in production). |
| `AUTH_SECRET` | **Required for prod** | `>=32`-char random secret for HMAC-SHA256 session cookie signing (`ascension_sid_meridian_vc`). Without it, an ephemeral per-process secret is generated and sessions invalidate on restart. |
| `CREDENTIAL_ENCRYPTION_KEY` | **Required for prod vault** | `>=32`-char secret for AES-256-GCM encryption of per-org integration credentials (`CREDENTIAL_ENCRYPTION_KEY_V2` supported for key rotation; falls back to `AUTH_SECRET`). |
| `CRON_SECRET` | **Required for scheduled ticks** | Bearer token protecting `GET /api/monitor/tick` and `GET /api/worker/tick` scheduler invocations. |
| `OPENROUTER_API_KEY` | Optional (required for live LLM) | OpenRouter API key for Google-only Gemini routing (`google/*` pinned to `google-vertex`/`google-ai-studio`). App runs 100% deterministically without it. |
| `ASCENSION_DATA_DIR` | Optional (local/test only) | Overrides `.ascension-data/` directory for local normalized SQLite (`meridian-vc.v3.sqlite`). |

## 2. Local Development & Verification Commands
```bash
npm ci
npx tsc --noEmit          # TypeScript check (verified EXIT 0)
npm test                  # 42/42 tests across meridian, ascension-v3-core, meridian-vc-v3
npm run build             # Next.js 15.5 production build (verified EXIT 0, 35 routes)
npm run dev               # Local server at http://localhost:3000
```

## 3. Database Migration (`0002_ascension_v3_normalized.sql`)
```bash
export DATABASE_URL="postgresql://user:pass@host:5432/meridian_vc?sslmode=require"
npm run db:migrate        # Executes scripts/migrate.mjs -> applies 0002_ascension_v3_normalized.sql
```
- When `DATABASE_URL` is unset, `scripts/migrate.mjs` exits 0 and local development auto-initializes the identical normalized schema in `node:sqlite`.
- `createPostgresAdapter()` in `src/lib/platform/db.ts` also applies `0002_ascension_v3_normalized.sql` idempotently (`CREATE TABLE IF NOT EXISTS`) on first pool initialization.

## 4. Background Worker & Cron Operations
- **Standalone Persistent Worker (recommended for VMs/containers):**
  ```bash
  npm run worker                                    # One-shot batch (scripts/worker.mjs --once)
  node --import tsx scripts/worker.mjs --poll=5000  # Continuous daemon polling every 5s
  ```
- **HTTP Worker & Monitor Ticks (serverless / external cron):**
  - `GET /api/worker/tick` with `Authorization: Bearer $CRON_SECRET` claims queued and expired-lease runs (`claimAndExecutePendingRuns`, batch size 5).
  - `GET /api/monitor/tick` with `Authorization: Bearer $CRON_SECRET` runs Loop F URL snapshot diffing (wired to daily `0 6 * * *` in `vercel.json`).

## 5. Production Health Check & Smoke Verification
Call `GET /api/health` after deployment and confirm:
- HTTP `200`, `status: "ok"`, `schemaVersion: "0002_ascension_v3_normalized"`.
- `databaseStatus.engine === "postgresql"` and `databaseStatus.durableProduction === true`.
- `authSecretConfigured === true`.
- `storageMode` reflects PostgreSQL rather than `unconfigured-ephemeral-preview`.
