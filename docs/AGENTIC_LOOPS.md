# MeridianVC — Bounded Agentic Loops (Loops A–G) & Durable Execution

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/platform/controlPlane.ts`, `src/lib/vc/v3Handlers.ts`, `scripts/worker.mjs`, `/api/worker/tick`

## 1. Durable Run State Machine

```mermaid
stateDiagram-v2
  [*] --> queued: createControlPlaneRun (queueOnly or worker)
  queued --> running: acquireLease (lease_owner + 60s TTL)
  running --> awaiting_approval: Approval Gate Triggered
  running --> paused: Operator Pause
  running --> blocked: Missing Critical Evidence (e.g. 0 Docs)
  paused --> queued: Operator Resume
  blocked --> queued: Resume After Evidence Added
  awaiting_approval --> queued: Partner/Admin Approve
  awaiting_approval --> cancelled: Partner/Admin Reject
  running --> failed: Missing Handler / Fatal Error
  running --> dead_letter: Retries Exhausted / Transient Fault
  dead_letter --> queued: Operator Retry DLQ
  running --> completed: All Steps Completed Within Budget
  running --> cancelled: Operator Cancel
```

## 2. Durable Worker Leasing, Checkpoints & Crash Recovery
- **Relational Persistence:** Runs persist in `agent_runs` and each step persists independently in `agent_run_steps` with `step_index`, `depends_on_json`, `input_json`, `output_json`, `telemetry_json`, and `error`.
- **Lease & Concurrency Control:** `executeRunWithLease()` claims a run with `lease_owner` and `lease_expires_at` (`DEFAULT_LEASE_MS = 60_000`), enforcing `MAX_CONCURRENT_RUNS_PER_ORG = 4`.
- **Crash-Restart Recovery:** Each completed step advances `checkpoint_step_index` in the database. If a worker process restarts or crashes mid-run, `claimAndExecutePendingRuns()` (invoked by `scripts/worker.mjs` or `POST/GET /api/worker/tick`) reclaims runs whose `lease_expires_at` has elapsed and resumes cleanly from the next pending step without re-executing completed steps (verified in `ascension-v3-core.test.mjs` §2.3).
- **Idempotency:** Unique constraint `UNIQUE (org_id, idempotency_key)` prevents duplicate run execution on retries or repeated cron/webhook triggers.

## 3. Bounded Loops A–G

| Loop | Plan Steps (`buildLoopPlan`) | Hard Bounds (Default Budget) | Human Approval & Safety Policy |
|---|---|---|---|
| **Loop A: Research** (`A_research`) | `core.retrieve_context` -> `core.external_research` -> `core.audit_evidence` -> `core.synthesize` (or custom 5-step `vc.*` diligence DAG) | `maxIterations <= 6`, `maxElapsedMs <= 60s`, `maxToolCalls <= 20` | Blocks (`state: 'blocked'`) if critical deal-room docs are missing; never invents facts |
| **Loop B: Adversarial Reasoning** (`B_adversarial`) | `core.retrieve_context` -> `core.adversarial_challenge` -> `core.synthesize` | Bounded iterations & step timeouts (25s) | AI critiques are strictly non-binding (`isSimulated: true`, `canCastBindingVote: false`) |
| **Loop C: Decision** (`C_decision`) | `core.retrieve_context` -> `core.adversarial_challenge` -> `core.policy_execute` | Bounded | **Approval gate enforced** (`awaiting_approval`, requires `partner`/`admin` role); IC decisions occur strictly via human IC quorum |
| **Loop D: Execution** (`D_execution`) | `core.retrieve_context` -> `core.policy_execute` | `idempotencyKey` dedup + `maxRetries = 2` | **Approval gate enforced** + immutable `audit_logs` entry |
| **Loop E: Outcome Learning** (`E_outcome_learning`) | `core.retrieve_context` -> `core.synthesize` | Bounded | Drafts reviewable proposals only; never auto-mutates production code, policies, or verbatim historical records |
| **Loop F: Continuous Monitoring** (`F_monitoring`) | `core.retrieve_context` -> `core.external_research` -> `core.audit_evidence` (or `vc.check_portfolio_drift`) | Vercel daily cron `0 6 * * *` (`vercel.json`) + `cadenceMinutes >= 60` + SHA-256 snapshot dedup | Read-only external polling; WAF/403/429 logged as `blocked_waf`; materiality `>= 35` triggers investigation run; missing portfolio reports never marked as drift |
| **Loop G: Self-Evaluation** (`G_self_eval`) | `core.retrieve_context` -> `core.audit_evidence` | Bounded | Computes honest `evidenceCoveragePct` (`0%` when 0 claims supported — never hardcoded 75%) and flags stale/circular/contradictory claims |

## 4. Custom 5-Step Autonomous VC Diligence DAG (`buildDealDiligenceSteps`)
Launched via `POST /api/deals/rooms` (`action: 'run_autonomous_diligence'`):
1. `vc_1_ingest` (`vc.ingest_documents`) -> blocks if 0 documents uploaded.
2. `vc_2_reconcile` (`vc.reconcile_contradictions`, depends on `vc_1_ingest`) -> runs Deck-vs-P&L reconciliation.
3. `vc_3_diligence` (`vc.run_deep_diligence`, depends on `vc_2_reconcile`) -> runs sector framework + institutional memory precedent lookup.
4. `vc_4_financials` (`vc.compute_financials_captable`, depends on `vc_2_reconcile`) -> runs deterministic financials + cap-table checks.
5. `vc_5_ic_memo` (`vc.prepare_ic_memo`, depends on `vc_3_diligence`, `vc_4_financials`) -> refreshes unedited memo sections + generates non-binding AI-Simulated IC Perspectives.
