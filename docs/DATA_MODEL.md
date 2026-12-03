# MeridianVC — Normalized Relational Data Model & Migrations

**Last Verified:** 2026-12-03  
**Active Schema Version:** `0002_ascension_v3_normalized`  
**Migration SQL:** `db/migrations/0002_ascension_v3_normalized.sql`  
**Migration Runner:** `npm run db:migrate` (`scripts/migrate.mjs`)  
**DB Adapter:** `src/lib/platform/db.ts` & `src/lib/platform/store.ts`

## 1. Architectural Shift in Ascension V3
Migration `0002_ascension_v3_normalized.sql` eliminates the legacy single-row JSONB blob (`ascension_app_state` from `0001_ascension_core.sql`) and replaces it with **19 normalized, tenant-scoped, concurrency-safe operational tables** plus the `ascension_schema_migrations` tracking table (20 tables total). Test `ascension-v3-core.test.mjs` §2.4 verifies that `ascension_app_state` does not exist and all normalized tables are created.

## 2. Normalized Table Catalog (19 Operational Tables + 1 Migration Table)

| # | Table | Purpose & Key Columns | Key Constraints / Indexes |
|---|---|---|---|
| 0 | `ascension_schema_migrations` | Idempotent schema version ledger (`version`, `applied_at`) | `PRIMARY KEY (version)` |
| 1 | `organisations` | Multi-tenant root (`id`, `slug`, `name`, `app_slug`, `retention_days`, `settings_json`) | `UNIQUE (slug)` |
| 2 | `users` | Auth accounts (`id`, `email`, `display_name`, `password_hash`, `password_salt`) | `UNIQUE (email)` |
| 3 | `memberships` | Per-org RBAC (`org_id`, `user_id`, `role` in `admin/partner/analyst/viewer`, `restricted_room_ids_json`) | `PRIMARY KEY (org_id, user_id)`, FK CASCADE |
| 4 | `sessions` | Hashed sessions (`id`, `token_hash`, `user_id`, `org_id`, `csrf_token`, `expires_at`) | `UNIQUE (token_hash)`, `idx_sessions_expiry` |
| 5 | `agent_runs` | Durable Control Plane runs (`id`, `org_id`, `workflow_type`, `loop_type`, `state`, `idempotency_key`, `lease_owner`, `lease_expires_at`, `checkpoint_step_index`, `budget_json`, `resource_usage_json`, `approval_required`) | `UNIQUE (org_id, idempotency_key)`, `idx_agent_runs_org_state`, `idx_agent_runs_lease` |
| 6 | `agent_run_steps` | Per-step execution & checkpoint records (`id`, `run_id`, `step_index`, `step_id`, `handler_key`, `status`, `depends_on_json`, `input_json`, `output_json`, `telemetry_json`, `error`) | `UNIQUE (run_id, step_id)`, `idx_run_steps_run` |
| 7 | `entities` | Canonicalized entity digital twins (`id`, `org_id`, `canonical_key`, `entity_type`, `aliases_json`, `restricted_room_id`, `attributes_json`, `snapshots_json`) | `UNIQUE (org_id, canonical_key)`, `idx_entities_org_type` |
| 8 | `entity_edges` | Temporal observed vs inferred entity graph edges (`from_entity_id`, `to_entity_id`, `relation`, `epistemic_type`, `confidence`, `evidence_ids_json`, `valid_from`, `valid_until`) | `idx_edges_org`, FK CASCADE |
| 9 | `memory_items` | 4-layer immutable org memory (`layer` in `working/episodic/semantic/procedural`, `restricted_room_id`, `immutable_original`, `superseded_by`) | `idx_memory_org_layer` |
| 10 | `evidence_ledger` | Verifiable provenance claims (`claim`, `classification`, `source_url`, `document_ref`, `excerpt`, `source_type`, `source_reliability`, `section_ref`, `evidence_version`, `cited_evidence_ids_json`, `contradicts_evidence_ids_json`, `content_hash`) | `idx_evidence_org_entity`, `idx_evidence_hash` |
| 11 | `outcomes` | Loop E expected vs actual outcomes (`metric_basis` in `measured/user_reported/estimated/hypothetical`, `recommendation_accepted`, `rework_required`, `user_correction`) | `idx_outcomes_org` |
| 12 | `monitors` | External Loop F URL watch schedules (`source_key`, `target_url`, `cadence_minutes`, `cron_expression`, `last_status`, `last_http_status`, `last_content_hash`, `seen_fingerprints_json`) | `idx_monitors_org` |
| 13 | `monitor_snapshots` | Historical fetched URL snapshots for real line diffing (`monitor_id`, `url`, `content_hash`, `http_status`, `extracted_text`, `diff_summary`, `materiality_score`) | `idx_monitor_snapshots_monitor` |
| 14 | `notifications` | Severity-tagged alerts (`severity` in `info/warning/critical`, `title`, `body`, `entity_id`, `run_id`, `read_at`) | `idx_notifications_org` |
| 15 | `integrations` | Encrypted per-org integration vault (`provider`, `status` in `unconnected/connected/degraded/auth_error`, `encrypted_config`, `key_version`, `field_mapping_json`, `webhook_secret_hash`, `sync_history_json`) | `UNIQUE (org_id, provider)`, `idx_integrations_org` |
| 16 | `webhook_deliveries` | Idempotent inbound webhook delivery ledger (`provider`, `event_id`, `payload_hash`, `verified`) | `UNIQUE (org_id, provider, event_id)` |
| 17 | `audit_logs` | Immutable per-org governance & security audit trail (`actor_id`, `actor_role`, `action`, `resource_type`, `resource_id`, `details_json`) | `idx_audit_org` |
| 18 | `domain_records` | Tenant & restricted-room-scoped VC records (`record_type`, `entity_key`, `restricted_room_id`, `version`, `payload_json`) | `UNIQUE (org_id, record_type, entity_key)`, `idx_domain_records_lookup` |
| 19 | `gateway_metrics` | Model gateway call/cache/fallback/latency aggregates (`route_key`, `calls`, `cache_hits`, `fallbacks`, `failures`, `total_latency_ms`) | `PRIMARY KEY (route_key)` |

## 3. MeridianVC Domain Record Types (`domain_records.record_type`)
Managed by `src/lib/vc/dealRoomStore.ts` and `src/lib/vc/institutionalMemory.ts`:
- `vc_deal_room`: `DealRoomRecord` (stores versioned `documents[]` separately from `extractedFacts[]`, `contradictions[]`, `financialModel`, `capTable`, `icWorkflow`, and optional `restrictedRoomId`)
- `vc_fund_ic_policy`: `FundIcPolicy` (`icRoster`, `quorumRequiredCount`, `approvalThresholdPct`, `allowConflictRecusal`, `aiAutonomousApprovalPermitted: false`)
- `vc_cap_table`: Saved `CapTableIntelligenceResult` snapshots
- `vc_portfolio_holding`: `PortfolioMonitoringRecordV3` (targets, latest submitted metrics, `reportingStatus`, `performanceStatus`, `driftAlerts`)
- `vc_fund_cashflows`: Dated `FundCashFlowEvent[]` ledger for cash-flow XIRR
- `vc_lp_report`: Saved `LpReportResult` snapshots
- `institutional_memory_entry`: `InstitutionalMemoryEntry` (immutable `originalDecisionVerbatim` + append-only `annotations[]` + optional `restrictedRoomId`)

## 4. Dual-Mode Relational Execution & Honest Status Reporting
- **PostgreSQL (`DATABASE_URL` set):** Connects via `pg.Pool` (`max: 10`, automatic migration apply on connect, full ACID `BEGIN/COMMIT/ROLLBACK` transactions). Reports `engine: 'postgresql'`, `durableProduction: true`.
- **Normalized Local SQLite (`DATABASE_URL` unset in dev/test):** Initializes `node:sqlite` (`PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 5000`) at `.ascension-data/meridian-vc.v3.sqlite` with the exact same 19 operational tables. Reports `engine: 'sqlite-local-dev'`, `durableProduction: false`.
- **Strict Production Fail-Closed (`ASCENSION_STRICT_DB=1` without `DATABASE_URL`):** Throws `DATABASE_NOT_CONFIGURED` rather than silently falling back to ephemeral storage.
- **Unconfigured Production Preview (`VERCEL` or `NODE_ENV=production` without `DATABASE_URL`):** Reports `engine: 'unconfigured-ephemeral-preview'` with an explicit warning via `GET /api/health` and `getDatabaseStatus()`.
