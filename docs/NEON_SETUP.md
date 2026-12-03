# MeridianVC — Neon Serverless PostgreSQL Setup & Production Migration Guide (Ascension V4)

MeridianVC ships with a production-compatible **48-table normalized PostgreSQL schema** (`db/migrations/0002_ascension_v3_normalized.sql` + `db/migrations/0003_ascension_v4_intelligence.sql`) and runs automatically against normalized local SQLite (`node:sqlite`) during local development and offline testing.

---

## 1. Creating the Neon Database

1. Sign in to [Neon Console](https://console.neon.tech) and create a project (recommended: **PostgreSQL 16+**, region closest to your Vercel deployment, e.g., `ap-south-1` Mumbai/Singapore for India funds or `us-east-1`).
2. Create a dedicated production database (`meridian_vc_prod`) and non-superuser application role with least-privilege DDL/DML grants.
3. Enable **Connection Pooling** in Neon and copy TWO connection strings:
   - **Pooled URL (`-pooler` hostname)** → use for runtime `DATABASE_URL` in Vercel / serverless / workers.
   - **Direct URL (non-pooler hostname)** → use for running `npm run db:migrate` (DDL migrations).

---

## 2. Environment Variables & Pooling Requirements

Set the following environment variables in Vercel (Production & Preview) and in your persistent worker host:

```bash
# Pooled Neon connection string (SSL required)
DATABASE_URL="postgresql://<role>:***@<endpoint>-pooler.<region>.aws.neon.tech/meridian_vc_prod?sslmode=require"

# Connection pool ceiling per runtime instance (keep <= 8 for serverless, <= 15 for worker)
PG_POOL_MAX=8

# MANDATORY IN PRODUCTION: fails closed with DATABASE_NOT_CONFIGURED if DATABASE_URL is absent
ASCENSION_STRICT_DB=1

# Mandatory cryptographic secrets (generate via: openssl rand -hex 32)
AUTH_SECRET="<64-char-hex>"
ASCENSION_ENCRYPTION_KEY="<64-char-hex>"
CREDENTIAL_ENCRYPTION_KEY="<64-char-hex>"
CRON_SECRET="<64-char-hex>"
WORKER_SECRET="<64-char-hex>"
```

How `src/lib/platform/db.ts` handles Neon automatically:
- Detects `.neon.tech` or `sslmode=require` and enforces `ssl: { rejectUnauthorized: true }`.
- Configures `pg.Pool` with `max: Number(process.env.PG_POOL_MAX || 8)`, `idleTimeoutMillis: 30000`, `connectionTimeoutMillis: 10000`.
- Refuses silent fallback to ephemeral SQLite whenever `ASCENSION_STRICT_DB=1`.

---

## 3. Running Production Migrations

Execute against the **direct (non-pooler)** Neon connection URL before switching traffic:

```bash
cd C:/Users/sison/Desktop/coding/meridian-vc
DATABASE_URL="<direct-neon-url>" npm run db:migrate
```

`scripts/migrate.mjs` applies all `db/migrations/*.sql` files in deterministic sorted order:
1. `0002_ascension_v3_normalized.sql` — 19 operational tables + `ascension_schema_migrations` (`organisations`, `users`, `memberships`, `sessions`, `agent_runs`, `agent_run_steps`, `entities`, `entity_edges`, `memory_items`, `evidence_ledger`, `outcomes`, `monitors`, `monitor_snapshots`, `notifications`, `integrations`, `webhook_deliveries`, `audit_logs`, `domain_records`, `gateway_metrics`).
2. `0003_ascension_v4_intelligence.sql` — 28 institutional VC intelligence tables (`funds`, `fund_mandates`, `rubrics`, `rubric_versions`, `research_projects`, `sources`, `evidence_graph_nodes`, `evidence_graph_edges`, `revision_proposals`, `company_profiles`, `financial_observations`, `financial_models`, `startup_rankings`, `investment_hypotheses`, `documents`, `document_versions`, `diligence_requests`, `founder_portal_invites`, `founder_submissions`, `investment_memos`, `committee_reviews`, `ic_votes`, `investment_decisions`, `portfolio_companies`, `portfolio_metrics`, `portfolio_interventions`, `thesis_monitoring_events`, `provider_configurations`).

Verify recorded migrations:
```sql
SELECT version, applied_at FROM ascension_schema_migrations ORDER BY version ASC;
```

---

## 4. Security, Backups & Post-Connect Tenant Verification

- **Encryption in transit & at rest:** Neon enforces TLS 1.3 and AES-256 storage encryption; application-layer provider & integration secrets are additionally encrypted via `AES-256-GCM` (`src/lib/platform/crypto.ts`) using `ASCENSION_ENCRYPTION_KEY` / `CREDENTIAL_ENCRYPTION_KEY`.
- **Point-in-Time Recovery (PITR) & Branching:** Enable Neon PITR (>= 7 days) and create an isolated Neon branch before schema upgrades. Export encrypted `pg_dump --format=custom` nightly snapshots to private object storage.
- **Row-Level Tenant & Founder Portal Isolation Check (Post-Connect):**
  1. Register two distinct organisations (`Fund Alpha`, `Fund Beta`) via `POST /api/auth/register`.
  2. Create a Deal Room, Decision Graph node, and Founder Portal invite in `Fund Alpha`.
  3. Query `/api/deals/rooms`, `/api/decision-graph`, `/api/forensics`, `/api/founder-portal`, `/api/institutional-memory/graph`, and `/api/portfolio/interventions` authenticated as `Fund Beta` — verify `0` rows leaked.
  4. Open the signed `/founder-portal/[token]` URL without an investor cookie — verify ONLY requested documents/questionnaires are returned and ZERO internal IC memos, votes, hypotheses, or scores appear.
  5. Verify `GET /api/health` returns `"engine": "postgresql"` and `"durableProduction": true`.
- **PostgreSQL-Specific Load Items Requiring Live Verification Once Neon Is Connected:**
  - Multi-worker lease contention under simultaneous `/api/worker/tick` + persistent `scripts/worker.mjs` processes.
  - Pool saturation behavior under sustained concurrent writes (`PG_POOL_MAX` tuning).
  - Live `EXPLAIN ANALYZE` query plans on `idx_eg_nodes_org_scope`, `idx_rev_prop_org`, and `idx_fin_obs_org` at >= 50k rows.
