# MeridianVC — Bounded Agentic Loops (Loops A–G), Pause/Resume Diligence & Incremental Propagation (Ascension V4)

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/platform/controlPlane.ts`, `src/lib/vc/v3Handlers.ts`, `src/lib/vc/autonomousDiligenceV4.ts`, `src/lib/vc/decisionGraphV4.ts`, `src/lib/vc/founderPortalV4.ts`, `scripts/worker.mjs`, `/api/worker/tick`, `/api/diligence/plan`

## 1. Durable Run State Machine

```mermaid
stateDiagram-v2
  [*] --> queued: createControlPlaneRun
  queued --> running: acquireLease (lease_owner + 60s TTL)
  running --> awaiting_approval: Approval Gate Triggered
  running --> paused: Operator Pause / Missing Schedules
  running --> blocked: Missing Critical Evidence (0 Docs)
  paused --> queued: Incremental Resume After Upload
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
- **Relational Persistence:** Runs persist in `agent_runs` and steps in `agent_run_steps` with `step_index`, `depends_on_json`, `input_json`, `output_json`, `telemetry_json`, and `error`.
- **Lease & Concurrency Control:** `executeRunWithLease()` claims runs with 60s TTL leases and enforces `MAX_CONCURRENT_RUNS_PER_ORG = 4`.
- **Crash-Restart Recovery:** Completed steps advance `checkpoint_step_index`; `claimAndExecutePendingRuns()` reclaims expired leases cleanly without re-executing completed steps (`ascension-v3-core.test.mjs` §2.3).
- **Idempotency:** Unique `(org_id, idempotency_key)` prevents duplicate run execution on retries or webhook/cron triggers.

## 3. Bounded Loops A–G

| Loop | Plan Steps | Hard Bounds | Human Governance & Safety Policy |
|---|---|---|---|
| **Loop A: Research** (`A_research`) | `core.retrieve_context` -> `core.external_research` -> `core.audit_evidence` -> `core.synthesize` (plus 5-step `vc.*` DAG & 17-capability plan) | `maxIterations <= 6`, `maxElapsedMs <= 60s`, `maxToolCalls <= 20` | Blocks/pauses cleanly on missing documents; never invents financial figures |
| **Loop B: Adversarial Reasoning** (`B_adversarial`) | `core.retrieve_context` -> `core.adversarial_challenge` -> `core.synthesize` | Bounded iterations & step timeouts (25s) | AI critiques are strictly non-binding (`isSimulated: true`, `canCastBindingVote: false`) |
| **Loop C: Decision** (`C_decision`) | `core.retrieve_context` -> `core.adversarial_challenge` -> `core.policy_execute` | Bounded | Partner+ approval gate; IC decisions strictly via human IC quorum (`aiAutonomousApprovalPermitted: false`) |
| **Loop D: Execution** (`D_execution`) | `core.retrieve_context` -> `core.policy_execute` | `idempotencyKey` dedup + `maxRetries = 2` | Partner+ approval gate + immutable `audit_logs` entry |
| **Loop E: Outcome Learning** (`E_outcome_learning`) | `core.retrieve_context` -> `core.synthesize` + Portfolio Interventions observed outcomes | Bounded | Drafts reviewable proposals & records observed outcomes; never auto-mutates policies or verbatim history |
| **Loop F: Continuous Monitoring** (`F_monitoring`) | `core.external_research` -> `core.audit_evidence` + `vc.check_portfolio_drift` + Thesis Drift Timeline | Daily Vercel cron `0 6 * * *` + SHA-256 snapshot dedup | Read-only polling; WAF logged as `blocked_waf`; missing reports (`reporting_missing`) NEVER labeled `thesis_drift` |
| **Loop G: Self-Evaluation** (`G_self_eval`) | `core.retrieve_context` -> `core.audit_evidence` + 20-Check Forensics | Bounded | Computes honest `evidenceCoveragePct` (`0%` on 0 supported claims) + flags circular/stale/contradictory claims |

## 4. V4 Incremental Loops (17-Capability Diligence, Founder Portal Trigger & Decision Graph Propagation)
1. **17-Capability Dynamic Diligence Loop (`/api/diligence/plan`):** Runs only capabilities whose prerequisite documents and upstream dependencies are present; pauses blocked capabilities as `paused_missing_docs` and emits targeted founder diligence requests.
2. **Founder Portal Event Loop (`/api/founder-portal/[token]`):** When a founder uploads a requested file or questionnaire response via an expiring HMAC invite token, the backend validates the submission, links it to the Deal Room without exposing internal IC data, and returns `triggeredCapabilities[]` and `triggeredWorkflowIds[]` so only newly unblocked capabilities resume incrementally (`V4-5` & `V4-6` PASS).
3. **Decision Graph Supersession & Revision Proposal Loop (`/api/decision-graph`):** Superseding any node preserves historical versions immutably and propagates reviewable `revision_proposals` downstream to impacted hypotheses, risks, and IC conditions for human partner review (`V4-4` PASS).
4. **Partner-Gated Portfolio Intervention Loop (`/api/portfolio/interventions`):** Follows strict state transitions `proposed -> approved (Partner+) -> completed -> observed_outcome`, feeding realized results back into Institutional Memory 2.0 (`V4-9` PASS).
