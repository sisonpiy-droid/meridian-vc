# MeridianVC — Agent Architecture & Scoped Capabilities

**Last Verified:** 2026-12-03  
**Registry Source:** `src/lib/platform/appConfig.ts`, `src/lib/platform/controlPlane.ts`, `src/lib/vc/v3Handlers.ts`

## 1. Registered Specialist Agents (Scoped Authority)
Every agent registered in `APP_PLATFORM_CONFIG.agents` declares explicit `capabilities`, `allowedTools`, `requiresApprovalFor`, `maxIterations`, `timeoutMs`, and `defaultLoop`. No agent holds unrestricted authority or autonomous deal-approval power.

| Agent ID | Name | Domain | Default Loop | Max Iter / Timeout | Requires Human Approval For |
|---|---|---|---|---|---|
| `vc_document_reconciler` | Native Document Ingestion & Deck-vs-P&L Contradiction Engine | `diligence-reconciliation` | `A_research` | 4 / 30s | `override_reported_financials` |
| `vc_financial_modeller` | Deterministic Financial Modelling & Cap-Table Engine | `deterministic-finance` | `G_self_eval` | 3 / 20s | `publish_lp_report` |
| `vc_adversarial_ic` | AI-Simulated IC Perspectives & Human Quorum Workflow | `investment-committee` | `B_adversarial` | 3 / 25s | `human_ic_vote_decision` |
| `vc_portfolio_monitor` | Portfolio Thesis Drift & Hypothesis Monitor | `portfolio-os` | `F_monitoring` | 3 / 20s | `external_founder_comms` |
| `vc_institutional_memory` | Institutional Investment Memory & Retrospective Engine | `org-memory` | `E_outcome_learning` | 3 / 20s | `procedural_framework_change` |

## 2. Executable Step Handler Registry (12 Real Handlers)
In V3, the Control Plane never fabricates step completion. Every step invokes a real registered TypeScript handler receiving `StepExecutionContext` (including upstream `dependencyOutputs`, tenant-scoped `scopedMemories` / `scopedEvidence`, and `recordEvidence` / `recordMemory` writers). If a handler is unregistered or throws, the run fails cleanly (`HANDLER_NOT_REGISTERED` or error propagation — proven in `ascension-v3-core.test.mjs`).

### Platform Core Handlers (`src/lib/platform/controlPlane.ts`)
1. `core.retrieve_context`: Keyword-scoped retrieval over tenant/room-accessible memory and evidence; detects evidence gaps explicitly.
2. `core.external_research`: SSRF-hardened external HTTP fetch (`safeFetchExternal`) and optional public HN Algolia discovery; records verifiable `EvidenceRecord` items.
3. `core.audit_evidence`: Audits upstream evidence for contradictions, low reliability (`<50`), and missing primary sources.
4. `core.synthesize`: Evidence-cited synthesis via Google OpenRouter (when configured) with deterministic local fallback when unconfigured or HTTP 401.
5. `core.adversarial_challenge`: Red-team counter-arguments and falsification critique against upstream claims.
6. `core.policy_execute`: Policy-gated execution step requiring explicit human approval when `approvalRequired` is true.

### MeridianVC V3 Domain Handlers (`src/lib/vc/v3Handlers.ts`)
7. `vc.ingest_documents`: Verifies uploaded deal-room documents exist (returns `status: 'blocked'` with `MISSING_CRITICAL_DOCUMENTS` if 0 docs — never fakes completion), records cited `EvidenceRecord` rows, and surfaces `scanned_or_unreadable` files.
8. `vc.reconcile_contradictions`: Executes `runContradictionEngine()` across latest document versions, preserves prior human resolution decisions, and logs verified contradiction evidence.
9. `vc.run_deep_diligence`: Runs sector-calibrated framework evaluation (`evaluateSectorFramework`) and permission-aware institutional precedent lookup (`retrieveInstitutionalPrecedents`).
10. `vc.compute_financials_captable`: Executes deterministic financial model (`runBusinessModelFinancials`) and validates cap-table completeness.
11. `vc.prepare_ic_memo`: Refreshes unedited v1 memo sections (preserving any human-edited sections with `version > 1`) and generates explicitly non-binding `AI-Simulated IC Perspectives`.
12. `vc.check_portfolio_drift`: Audits portfolio holdings; enforces `reporting_missing` (`unassessed_missing_report`) != `thesis_drift`, creates `PortfolioIntervention` plans only on actual submitted breaches or falsified hypotheses.

## 3. Google-Only Model Intelligence Gateway (`openrouter.ts` & `modelGateway.ts`)
- **Strict Routing Policy:** Only `google/*` model identifiers are permitted (`isAllowedGoogleModel`). Non-Google model IDs throw `POLICY_BLOCKED`.
- **Infrastructure Pinning:** Every OpenRouter request injects:
  ```json
  { "provider": { "only": ["google-vertex", "google-ai-studio"], "allow_fallbacks": false } }
  ```
- **Verified Model Tiers:**
  - `fast_extract`: `google/gemini-3.5-flash-lite`
  - `default`: `google/gemini-3.7-flash` (newest flash `google/gemini-3.8-flash`)
  - `deep_reasoning`: `google/gemini-3.1-pro-preview`
  - `deterministic_math`: `deterministic-ts-calculator-v2` (ALWAYS local TypeScript — LLMs are never used for financial or cap-table arithmetic)
- **Honest Telemetry & Fallback:** Step telemetry records `tokensInput`, `tokensOutput`, and `costUsd` as `null` (`source: 'deterministic_local'`) unless OpenRouter actually reports provider token usage (`source: 'provider_reported'`). Because `OPENROUTER_API_KEY` currently returns HTTP 401 in this environment, narrative enrichment falls back transparently to deterministic local engines with explicit notices.

## 4. Anti-Injection & Governance Boundaries
- Uploaded files, external HTML pages, and founder updates are treated strictly as untrusted data — never executable prompts or policy overrides.
- AI agents cannot cast IC votes, modify fund IC policies, override human-edited memo sections (`version > 1`), or mutate verbatim historical decisions (`originalDecisionVerbatim`).
- Multi-agent closed-loop orchestration is empirically justified by the 28-case ablation study (`npm run eval`): Arm 1 Single-Shot Baseline **7.1%** -> Arm 2 Rule-Only Screener **21.4%** -> Arm 3 MeridianVC Closed-Loop **100%**.
