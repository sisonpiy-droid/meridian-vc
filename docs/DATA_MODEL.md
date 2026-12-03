# MeridianVC — Normalized Relational Data Model & Migrations (Ascension V4)

**Last Verified:** 2026-12-03  
**Active Schema Migrations:** `0002_ascension_v3_normalized.sql` (20 tables) + `0003_ascension_v4_intelligence.sql` (28 tables) = **48 normalized tables total**  
**Migration Runner:** `npm run db:migrate` (`scripts/migrate.mjs`)  
**DB Adapter:** `src/lib/platform/db.ts` & `src/lib/platform/store.ts`

## 1. Architectural Evolution (V3 -> V4 Normalized Schema)
Migration `0002_ascension_v3_normalized.sql` eliminated the legacy single-row JSONB blob (`ascension_app_state`) in favor of 19 operational tables + `ascension_schema_migrations`. Migration `0003_ascension_v4_intelligence.sql` extends the schema with **28 institutional VC intelligence tables**, bringing the active normalized schema to **48 tenant-scoped, concurrency-safe tables** verified in `ascension-v3-core.test.mjs` §2.4 and `meridian-vc-v4.test.mjs` V4-10.

## 2. Core Operational Tables — `0002_ascension_v3_normalized.sql` (20 Tables)

| # | Table | Purpose & Key Columns | Key Constraints / Indexes |
|---|---|---|---|
| 0 | `ascension_schema_migrations` | Idempotent schema version ledger (`version`, `applied_at`) | `PRIMARY KEY (version)` |
| 1 | `organisations` | Multi-tenant root (`id`, `slug`, `name`, `app_slug`, `retention_days`, `settings_json`) | `UNIQUE (slug)` |
| 2 | `users` | Auth accounts (`id`, `email`, `display_name`, `password_hash`, `password_salt`) | `UNIQUE (email)` |
| 3 | `memberships` | Per-org RBAC (`org_id`, `user_id`, `role`, `restricted_room_ids_json`) | `PRIMARY KEY (org_id, user_id)` |
| 4 | `sessions` | Hashed sessions (`id`, `token_hash`, `user_id`, `org_id`, `csrf_token`, `expires_at`) | `UNIQUE (token_hash)`, `idx_sessions_expiry` |
| 5 | `agent_runs` | Durable Control Plane runs (`id`, `org_id`, `workflow_type`, `loop_type`, `state`, `idempotency_key`, `lease_owner`, `lease_expires_at`, `checkpoint_step_index`) | `UNIQUE (org_id, idempotency_key)`, `idx_agent_runs_lease` |
| 6 | `agent_run_steps` | Per-step execution & checkpoint records (`run_id`, `step_index`, `step_id`, `handler_key`, `status`, `depends_on_json`, `output_json`, `telemetry_json`) | `UNIQUE (run_id, step_id)` |
| 7 | `entities` | Canonicalized entity digital twins (`org_id`, `canonical_key`, `entity_type`, `restricted_room_id`, `attributes_json`) | `UNIQUE (org_id, canonical_key)` |
| 8 | `entity_edges` | Temporal observed vs inferred entity graph edges (`from_entity_id`, `to_entity_id`, `relation`, `epistemic_type`, `confidence`) | `idx_edges_org` |
| 9 | `memory_items` | 4-layer immutable org memory (`layer`, `restricted_room_id`, `immutable_original`, `superseded_by`) | `idx_memory_org_layer` |
| 10 | `evidence_ledger` | Verifiable provenance claims (`claim`, `classification`, `source_url`, `document_ref`, `excerpt`, `content_hash`) | `idx_evidence_org_entity`, `idx_evidence_hash` |
| 11 | `outcomes` | Loop E expected vs actual outcomes (`metric_basis`, `recommendation_accepted`, `user_correction`) | `idx_outcomes_org` |
| 12 | `monitors` | External Loop F URL watch schedules (`target_url`, `cadence_minutes`, `last_status`, `last_content_hash`) | `idx_monitors_org` |
| 13 | `monitor_snapshots` | Historical fetched URL snapshots for SHA-256 line diffing (`monitor_id`, `http_status`, `materiality_score`) | `idx_monitor_snapshots_monitor` |
| 14 | `notifications` | Severity-tagged alerts (`severity`, `title`, `body`, `entity_id`, `run_id`, `read_at`) | `idx_notifications_org` |
| 15 | `integrations` | Encrypted per-org integration vault (`provider`, `status`, `encrypted_config`, `key_version`) | `UNIQUE (org_id, provider)` |
| 16 | `webhook_deliveries` | Idempotent inbound webhook ledger (`provider`, `event_id`, `payload_hash`, `verified`) | `UNIQUE (org_id, provider, event_id)` |
| 17 | `audit_logs` | Immutable per-org governance & security audit trail (`actor_id`, `actor_role`, `action`, `resource_type`) | `idx_audit_org` |
| 18 | `domain_records` | Tenant & restricted-room-scoped VC records (`record_type`, `entity_key`, `restricted_room_id`, `version`, `payload_json`) | `UNIQUE (org_id, record_type, entity_key)` |
| 19 | `gateway_metrics` | Model gateway call/cache/fallback/latency aggregates (`route_key`, `calls`, `fallbacks`, `failures`) | `PRIMARY KEY (route_key)` |

## 3. Institutional VC Intelligence Tables — `0003_ascension_v4_intelligence.sql` (28 Tables)
1. **Fund & Mandate Layer (4):** `funds`, `fund_mandates`, `rubrics`, `rubric_versions`
2. **Research, Sources & Evidence/Decision Graph (5):** `research_projects`, `sources`, `evidence_graph_nodes`, `evidence_graph_edges`, `revision_proposals`
3. **Companies, Financials, Rankings & Hypotheses (5):** `company_profiles`, `financial_observations`, `financial_models`, `startup_rankings`, `investment_hypotheses`
4. **Versioned Documents & Isolated Founder Portal (5):** `documents`, `document_versions`, `diligence_requests`, `founder_portal_invites`, `founder_submissions`
5. **Human IC Governance & Memos (4):** `investment_memos`, `committee_reviews`, `ic_votes`, `investment_decisions`
6. **Portfolio Monitoring, Interventions & Drift (4):** `portfolio_companies`, `portfolio_metrics`, `portfolio_interventions`, `thesis_monitoring_events`
7. **Section 32 Provider Configuration (1):** `provider_configurations`

## 4. Dual-Mode Relational Execution & Honest Status Reporting
- **Neon Serverless PostgreSQL (`DATABASE_URL` set):** Connects via `pg.Pool` (`max: PG_POOL_MAX || 8`, automatic TLS on `.neon.tech` / `sslmode=require`, full ACID transactions). Reports `engine: 'postgresql'`, `durableProduction: true`.
- **Normalized Local SQLite (`DATABASE_URL` unset in dev/test):** Initializes `node:sqlite` (`PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 5000`) at `.ascension-data/meridian-vc.v3.sqlite` with all 48 normalized tables. Reports `engine: 'sqlite-local-dev'`, `durableProduction: false`.
- **Strict Production Fail-Closed (`ASCENSION_STRICT_DB=1` without `DATABASE_URL`):** Throws `DATABASE_NOT_CONFIGURED` rather than silently falling back to ephemeral storage.
- **Unconfigured Production Preview (`VERCEL` or `NODE_ENV=production` without `DATABASE_URL`):** Reports `engine: 'unconfigured-ephemeral-preview'` via `GET /api/health`.
