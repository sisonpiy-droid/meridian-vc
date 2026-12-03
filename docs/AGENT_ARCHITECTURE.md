# MeridianVC — Agent Architecture & Scoped Capabilities (Ascension V4)

**Last Verified:** 2026-12-03  
**Registry Source:** `src/lib/platform/appConfig.ts`, `src/lib/platform/controlPlane.ts`, `src/lib/vc/v3Handlers.ts`, `src/lib/vc/autonomousDiligenceV4.ts`

## 1. Registered Specialist Agents (Scoped Authority)
Every agent registered in `APP_PLATFORM_CONFIG.agents` declares explicit `capabilities`, `allowedTools`, `requiresApprovalFor`, `maxIterations`, `timeoutMs`, and `defaultLoop`. No agent holds unrestricted authority, autonomous IC deal-approval power, or autonomous portfolio-intervention approval power.

| Agent ID | Name | Domain | Default Loop | Max Iter / Timeout | Requires Human Approval For |
|---|---|---|---|---|---|
| `vc_document_reconciler` | Native Document Ingestion, 20-Check Forensics & Contradiction Engine | `diligence-reconciliation` | `A_research` | 4 / 30s | `override_reported_financials` |
| `vc_financial_modeller` | Deterministic Financial, Cap-Table & Fund Construction Engine | `deterministic-finance` | `G_self_eval` | 3 / 20s | `publish_lp_report` |
| `vc_adversarial_ic` | AI-Simulated IC Perspectives, Decision Graph & Human Quorum Workflow | `investment-committee` | `B_adversarial` | 3 / 25s | `human_ic_vote_decision` |
| `vc_portfolio_monitor` | Portfolio Thesis Drift & Partner-Gated Intervention Monitor | `portfolio-os` | `F_monitoring` | 3 / 20s | `approve_portfolio_intervention`, `external_founder_comms` |
| `vc_institutional_memory` | Institutional Memory 2.0 Knowledge Graph & Anti-Hindsight Q&A Engine | `org-memory` | `E_outcome_learning` | 3 / 20s | `procedural_framework_change` |

## 2. Two-Tier Execution Architecture (Control Plane Handlers + 17-Capability Diligence Orchestrator)

### 2.1 Platform Core & VC Control-Plane Handlers (12 Real Handlers)
Every Control Plane step invokes a real registered TypeScript handler receiving `StepExecutionContext` (`dependencyOutputs`, tenant/room-scoped memory & evidence, `recordEvidence` / `recordMemory` writers). Missing or throwing handlers fail cleanly (`HANDLER_NOT_REGISTERED` — never fake completion).
- **Platform Core (`controlPlane.ts`):** `core.retrieve_context`, `core.external_research`, `core.audit_evidence`, `core.synthesize`, `core.adversarial_challenge`, `core.policy_execute`.
- **MeridianVC Domain (`v3Handlers.ts`):** `vc.ingest_documents` (blocks cleanly on 0 docs), `vc.reconcile_contradictions`, `vc.run_deep_diligence`, `vc.compute_financials_captable`, `vc.prepare_ic_memo` (preserves human edits `version > 1`), `vc.check_portfolio_drift` (strictly separates `reporting_missing` from `thesis_drift`).

### 2.2 V4 17-Capability Dynamic Autonomous Diligence Engine (`autonomousDiligenceV4.ts`)
Exposed via `GET/POST /api/diligence/plan` and integrated into the Deal Room **Diligence (17-Cap)** tab:
- Orchestrates 17 specialist diligence capabilities across deck parsing, financial schedule ingestion, Deck-vs-P&L reconciliation, 20-check forensics, revenue-to-cash quality, cohort unit economics, working-capital runway, cap-table/SAFE waterfalls, bottom-up TAM, moat mapping, customer references, founder execution, legal/statutory compliance, institutional memory precedent recall, adversarial red-teaming, decision-graph propagation, and IC memo synthesis.
- **Pause-on-Missing-Docs & Incremental Resume:** Capabilities whose prerequisite documents are missing transition to `paused_missing_docs` and emit targeted Founder Portal requests; uploading those documents via `/founder-portal/[token]` or the Deal Room triggers targeted incremental resume (`action: 'resume'`) without re-running completed capabilities.

### 2.3 Contextual Deal-Grounded AI Assistant (`POST /api/assistant`)
Embedded directly inside the Unified 10-Tab Deal Room (`DealRoomV4Workspace.tsx`) and `AscensionPlatformDock`. Grounded strictly in the active deal room's uploaded documents, extracted facts, contradictions, decision graph, and evidence citations — never executes binding IC actions or fabricates unretrieved financial metrics.

## 3. Google-Only Model Intelligence Gateway (`openrouter.ts`, `modelGateway.ts`, `providerConfig.ts`)
- **Strict Default Policy:** Default OpenRouter calls allow only `google/*` model identifiers pinned strictly to `provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }`.
- **Verified Model Tiers:** `fast_extract` (`google/gemini-3.5-flash-lite`), `default` (`google/gemini-3.7-flash`), `deep_reasoning` (`google/gemini-3.1-pro-preview`), `deterministic_math` (`deterministic-ts-calculator-v2` — ALWAYS local TypeScript, never LLM arithmetic).
- **Honest Telemetry & Fallback:** Step telemetry records `tokensInput`, `tokensOutput`, and `costUsd` as `null` (`source: 'deterministic_local'`) unless OpenRouter reports provider token usage (`source: 'provider_reported'`).

## 4. Anti-Injection & Governance Boundaries
- Uploaded files, external HTML pages, and external Founder Portal submissions are treated strictly as untrusted data — never executable prompts or policy overrides.
- AI agents cannot cast binding IC votes (`aiAutonomousApprovalPermitted: false`), approve portfolio interventions (Partner+ required), overwrite human-edited memo sections (`version > 1`), auto-accept decision-graph revision proposals, or mutate verbatim historical records (`originalDecisionVerbatim`).
- Multi-agent closed-loop orchestration is empirically justified by the 28-case ablation study (`npm run eval`): Arm 1 Single-Shot **7.1%** -> Arm 2 Rule-Only **21.4%** -> Arm 3 MeridianVC Closed-Loop **100%**.
