# MeridianVC — Fund-Specific Human IC Workflow & Governance Specification

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/vc/icWorkflow.ts`, `src/app/api/ic-workflow/route.ts`, `src/lib/vc/dealRoomStore.ts`  
**Verification:** `test/meridian-vc-v3.test.mjs` (M9 PASS), `test/meridian.test.mjs` (#27 PASS), `ASC-10` PASS

## 1. Immutable Governance Invariant
MeridianVC enforces a hard architectural boundary between AI analysis and binding investment authority:
- `FundIcPolicy.aiAutonomousApprovalPermitted` is **hardcoded `false`** (`saveFundIcPolicy()` forces `aiAutonomousApprovalPermitted: false` on every write).
- AI agents may **only** produce `AiSimulatedIcPerspective` objects explicitly carrying:
  - `badge: 'AI-Simulated IC Perspective (Non-Binding — Cannot Vote or Approve)'`
  - `isSimulated: true`
  - `canCastBindingVote: false`
- Only authenticated human members listed on the organisation's `FundIcPolicy.icRoster` (with `partner` or `admin` role and not conflict-recused) may cast binding votes or record final IC decisions.

## 2. Configurable Fund IC Policy (`FundIcPolicy`)
Persisted per organisation in `domain_records` (`record_type = 'vc_fund_ic_policy'`, `entity_key = 'default_policy'`), editable by `partner`/`admin` via `POST /api/ic-workflow` (`action: 'update_policy'`):
- `icRoster[]`: Authorised voting members (`id`, `userId`, `email`, `name`, `role`, `votingWeight`, `canVeto`).
- `quorumRequiredCount`: Minimum eligible non-recused human IC votes required (`>= 1`).
- `approvalThresholdPct`: Weighted percentage of non-abstain votes required to pass `APPROVE` (clamped `50–100%`, default `60%`).
- `allowConflictRecusal`: Enables formal conflict-of-interest recusal tracking (default `true`).
- `requiredDocCategories`: Document categories checked at submission (default `['pitch_deck', 'financial_model']`).
- `stages`: `['intake', 'diligence', 'memo_draft', 'partner_review', 'ic_voting', 'decided']`.

## 3. Section-Based Editable Investment Memo Studio
Every deal room initializes an 8-section versioned memo (`EditableMemoSection[]`):
1. `executive_summary` — Executive Summary & Investment Thesis
2. `market_and_tam` — Market Structure & Bottom-Up Sizing
3. `business_model_unit_econ` — Business Model & Unit Economics
4. `financials_and_reconciliation` — Financial Performance & Deck-vs-P&L Reconciliation
5. `cap_table_and_deal_terms` — Cap Table, SAFEs & Proposed Round Structure
6. `competitive_moat` — Competitive Landscape & Defensibility
7. `risks_and_contradictions` — Key Risks, Contradictions & Falsification Conditions
8. `diligence_plan_and_recommendation` — Diligence Action Plan & Human IC Recommendation

- **Version Tracking & Edit Protection:** `applyEditMemoSection()` increments `version`, appends to `editHistory` (last 20 edits), and logs an `IcWorkflowAuditEntry`. Subsequent document uploads or autonomous `vc.prepare_ic_memo` runs refresh only unedited `version === 1` sections — human edits (`version > 1`) are never overwritten.

## 4. Review, Recusal, Quorum, Veto & Binding Decision Rules
Supported actions on `POST /api/ic-workflow`:
- **`submit_for_review` (`analyst+`):** Transitions stage to `partner_review` and reports `missingRequiredDocs[]` against `policy.requiredDocCategories`.
- **`partner_comment` (`analyst+`) / `request_changes` (`partner+`):** Records `PartnerReviewComment` tied to an optional `sectionId`. A `change_request` increments `changeRequestsOpen` and moves stage back to `memo_draft`.
- **`declare_recusal` (`analyst+`):** Records `ConflictRecusalRecord` (`memberEmail`, `reason`, `recordedAt`), removes any prior vote cast by that member, recalculates eligible voters & quorum, and permanently blocks that member from voting on the deal (`CONFLICT_RECUSED`).
- **`cast_human_vote` (`partner+`):** Rejects recused members (`CONFLICT_RECUSED`) and non-roster users (`NOT_ON_IC_ROSTER`). Records `approve | conditional | reject | abstain` with `votingWeight`, `rationale`, and optional `conditions[]`, transitions stage to `ic_voting`, and logs to `audit_logs`.
- **`record_decision` (`partner+`):** Enforces three hard gates before recording `APPROVE | CONDITIONAL | REJECT | DEFER`:
  1. `APPROVE` / `CONDITIONAL` rejected with `QUORUM_NOT_MET` if `quorumStatus.quorumMet === false`.
  2. `APPROVE` rejected with `VETO_ACTIVE` if any eligible roster member with `canVeto: true` voted `reject`.
  3. `APPROVE` rejected with `THRESHOLD_NOT_MET` if `approveWeightedPct < policy.approvalThresholdPct`.
- **`generate_ai_perspectives` (`analyst+`):** Generates 3 non-binding lenses (`Simulated Deal Champion`, `Simulated Skeptical Bear`, `Simulated Fund Economist`) grounded in deal facts, open contradictions, and institutional memory precedents (plus optional Google Gemini bear commentary when `OPENROUTER_API_KEY` is active).

## 5. Single-Snapshot Binary IC Deliverables (`documentExports.ts`)
`GET/POST /api/deals/[id]/export?format=docx|pptx|pdf|xlsx` constructs ONE canonical `DealExportSnapshot` containing validated metrics, contradictions, memo sections, human IC governance (quorum, human votes, clearly badged AI perspectives), and cap-table summary — guaranteeing identical numbers across `.docx`, `.pptx`, `.pdf`, and `.xlsx` outputs.
