# MeridianVC — Evidence Graph, 9-Tier Epistemic Provenance & 11-Role Investment Decision Graph (Ascension V4)

**Last Verified:** 2026-12-03  
**Primary Modules:** `src/lib/platform/evidenceGraph.ts`, `src/lib/vc/decisionGraphV4.ts`, `src/lib/vc/documentIngestor.ts`, `src/lib/vc/institutionalMemory.ts`  
**API Routes:** `GET/POST /api/evidence-graph`, `GET/POST /api/decision-graph`, `GET/POST /api/evidence`, `GET/POST /api/institutional-memory/graph`  
**Frontend Surfaces:** `DecisionGraphV4View.tsx`, `DealRoomV4Workspace.tsx` (Documents & Hypotheses/Graph tabs), `InstitutionalMemoryV4View.tsx`

---

## 1. Strict 9-Tier Epistemic Provenance Taxonomy

Every extracted metric, uploaded claim, and evidence node in MeridianVC carries an explicit epistemic classification (`src/lib/platform/evidenceGraph.ts`) alongside **two separate, orthogonal quality fields**:
- **`extractionAccuracy`**: How accurately the parser read characters/cells from the source artifact (`high`, `medium`, `low`, `unreadable`).
- **`verificationStatus`**: Whether the underlying financial/business claim has been independently corroborated outside management representations (`independently_verified`, `cross_checked_internal`, `self_reported_unverified`, `disputed_contradiction`, `unverifiable`).

### The 9 Epistemic Tiers
1. `independently_verified_fact` — Statutory filings, audited financial statements with auditor sign-off, bank/payment-gateway proofs, verified third-party registry records.
2. `primary_source_observation` — Directly observed storefront pricing, live product specs, timestamped primary web snapshots, verifiable public contracts.
3. `third_party_secondary_report` — Attributed external research reports, licensed private-market datasets (PitchBook/Tracxn/Harmonic), industry benchmarks.
4. `company_reported_information` — Unaudited management accounts, P&L spreadsheets, MIS exports, board decks, and founder-uploaded financial schedules (**never upgraded to `independently_verified_fact` regardless of extraction accuracy**).
5. `founder_reported_information` — Pitch decks, verbal founder statements, email updates, and Founder Portal questionnaire answers.
6. `deterministic_calculation` — Derived financial studio, cap-table, forensic ratio, or fund-construction arithmetic computed from explicit cited inputs.
7. `analyst_assumption` — Explicit operator-entered modeling assumptions (e.g., target exit multiple, dated approved FX assumption, future dilution %).
8. `inferred_synthesis` — Structured synthesis or red-team hypothesis inferred across multiple linked evidence nodes.
9. `hypothetical_scenario` — Sensitivity grids, downside stress tests, and Fund Construction Lab power-law scenarios (strictly non-forecast).

> **Audit Finding #6 Guarantee (Verified in `meridian-vc-v4.test.mjs` V4-2):** Management accounts and founder spreadsheets parsed with 100% extraction accuracy remain strictly `company_reported_information` / `self_reported_unverified`.

---

## 2. 11-Role Investment Decision Graph (`decisionGraphV4.ts`)

MeridianVC models every deal's reasoning chain as a tenant-isolated, version-preserving directed graph persisted in normalized `evidence_graph_nodes`, `evidence_graph_edges`, and `revision_proposals` tables:

| # | Decision Role | Purpose |
|---|---|---|
| 1 | `evidence` | Raw cited facts anchored to `Page N`, `Slide N`, `Sheet!Cell`, or URL snapshot |
| 2 | `financial_observation` | Typed monetary/ratio measurements with native currency & accounting basis |
| 3 | `assumption` | Explicit underwriting assumptions (e.g., CAC payback, churn ceiling, FX rate) |
| 4 | `hypothesis` | Falsifiable investment thesis pillars bound to measurable thresholds |
| 5 | `counterevidence` | Contradicting figures, negative customer references, or forensic risk findings |
| 6 | `risk` | Structural business, regulatory, concentration, or execution downside risks |
| 7 | `unanswered_question` | Open diligence gaps blocking conviction or IC approval |
| 8 | `diligence_request` | Active founder data/clarification requests linked to `/founder-portal/[token]` |
| 9 | `ic_condition` | Binding closing conditions attached by Partners to a `CONDITIONAL` IC decision |
| 10 | `decision` | Recorded human IC decision (`APPROVE`, `CONDITIONAL`, `REJECT`, `DEFER`) |
| 11 | `portfolio_monitoring_signal` | Post-investment actuals & thesis-drift observations closing the feedback loop |

### Directed Edge Relations
`supports`, `contradicts`, `depends_on`, `supersedes`, `blocks`, `mitigates`, `triggers_request`, `derived_from`.

---

## 3. Version-Preserving Incremental Impact Propagation
When an analyst or founder upload supersedes an existing node (`POST /api/decision-graph` with `action: 'supersede_and_propagate'`):
1. **History Is Never Overwritten:** The prior node is marked `superseded` (`supersededByNodeId = newNode.id`) and preserved immutably for anti-hindsight auditability.
2. **BFS/DFS Downstream Traversal:** The engine traverses outgoing `depends_on` / `supports` / `derived_from` edges to identify affected hypotheses, assumptions, risks, and IC memo sections.
3. **Reviewable Revision Proposals:** For every impacted downstream node, MeridianVC creates a `revision_proposals` record (`pending_review`) detailing the upstream change and suggested adjustment. Partners/analysts explicitly `accept` or `reject` each proposal in `DecisionGraphV4View.tsx` — AI never silently rewrites historical underwriting conclusions.

---

## 4. Institutional Memory 2.0 — 6-Type Fund Knowledge Graph (`institutionalMemory.ts`)
Across deals and funds, `GET/POST /api/institutional-memory/graph` links 6 canonical knowledge types (`ic_decision`, `pass_rationale`, `sector_learning`, `post_mortem`, `founder_reference`, `portfolio_intervention_outcome`), enforces `restrictedRoomId` ACL filtering, preserves verbatim historical decisions (`originalDecisionVerbatim`), and answers historical queries with exact internal document citations — returning an explicit **`insufficient_data`** guard whenever the fund's actual records do not substantiate an answer.
