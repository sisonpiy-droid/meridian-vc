# MeridianVC — Autonomous Diligence & Deal Research Engine (Ascension V4)

**Last Verified:** 2026-12-03  
**Primary Modules:** `src/lib/vc/autonomousDiligenceV4.ts`, `src/lib/vc/documentIngestor.ts`, `src/lib/vc/contradictionEngine.ts`, `src/lib/vc/financialForensicsV4.ts`, `src/lib/vc/frameworks.ts`, `src/lib/vc/v3Handlers.ts`, `src/lib/vc/handoff.ts`  
**API Routes:** `GET/POST /api/diligence/plan`, `POST /api/deals/[id]/documents`, `POST /api/deals/rooms`, `POST /api/handoff/import`, `POST /api/assistant`

---

## 1. Architectural Purpose
Unlike a sector-sourcing engine (handled by companion app ThesisRadar and imported via signed `ascension-handoff-1.0` packets), MeridianVC's Research & Diligence Engine executes **company-level, document-grounded, multi-capability investment diligence** inside tenant-isolated Deal Rooms.

Core epistemic rules enforced across every research step:
1. **Zero Fabrication on Missing Schedules:** If a required primary schedule (e.g., audited financials, cap table, cohort retention, bank proof) is absent, the capability pauses cleanly (`paused_missing_docs`) instead of inventing numbers or defaulting to boilerplate passes.
2. **Strict Separation of Extraction Accuracy vs Independent Verification:** High-accuracy extraction from a founder's `.xlsx` P&L or `.pdf` pitch deck still produces `company_reported_information` / `self_reported_unverified` — NEVER `independently_verified_fact`.
3. **Zero Silent Currency Conversion:** `src/lib/vc/currencyPolicy.ts` preserves native units (`INR Cr/Lakh`, `USD $M/$K`, `EUR`, `GBP`) and refuses hardcoded FX rates; cross-currency checks require an explicit dated, user-approved FX assumption or emit `fx_reconciliation_required`.

---

## 2. 17-Capability Dynamic Autonomous Diligence Engine (`autonomousDiligenceV4.ts`)

Invoked via `GET/POST /api/diligence/plan` (`action: 'plan_and_run' | 'resume'`) and rendered in the Unified 10-Tab Deal Room (**Diligence (17-Cap)** tab):

1. `cap_01_deck_parsing` — Pitch Deck Claim Extraction & Provenance Tagging
2. `cap_02_financial_schedule_ingestion` — Management P&L / BS / Cash-Flow Parsing
3. `cap_03_contradiction_reconciliation` — Deck-vs-P&L Unit, Currency, Period & Basis Reconciliation
4. `cap_04_financial_forensics_20` — 20-Check Institutional Financial Forensics & 8-Dimension Quality Audit
5. `cap_05_revenue_cash_quality` — Revenue Recognition vs Cash Collection & AR Aging Audit
6. `cap_06_unit_economics_cohorts` — Cohort Repeat, LTV/CAC, Payback & Contribution Margin Audit
7. `cap_07_working_capital_runway` — Working Capital (CCC/DSO/DIO/DPO) & Actual Burn Runway Verification
8. `cap_08_captable_safe_waterfall` — Cap-Table 100% Ownership Reconciliation, SAFE Conversion & Waterfall
9. `cap_09_bottom_up_tam_pricing` — Bottom-Up TAM & Emerging-Market Pricing-Wall Validation
10. `cap_10_moat_competitive_map` — Structural Moat Audit & Direct Competitor Benchmarking
11. `cap_11_customer_reference_triangulation` — Customer Reference & Retention Signal Synthesis
12. `cap_12_founder_team_execution` — Founder Background, Execution Velocity & Org Gaps Review
13. `cap_13_legal_regulatory_compliance` — Statutory Filings, GST/Tax, Regulatory & IP Hygiene Check
14. `cap_14_institutional_precedent_match` — Permission-Aware Institutional Memory 2.0 Precedent Recall
15. `cap_15_adversarial_red_team` — Non-Binding Adversarial Red-Team Counterarguments & Falsifiers
16. `cap_16_decision_graph_propagation` — 11-Role Decision Graph Update & Downstream Revision Proposals
17. `cap_17_ic_memo_synthesis` — Versioned 8-Section IC Memo Readiness & Unanswered Questions Compilation

### Incremental Pause & Resume Semantics
- Each capability tracks `status` (`pending`, `completed`, `paused_missing_docs`, `paused_waiting_dependency`, `needs_incremental_rerun`), `executionCount`, `lastRunAt`, `missingDocuments[]`, and `evidenceRefs[]`.
- Paused capabilities emit structured `recommendedFounderRequests[]` that operators can dispatch directly to the isolated **Founder Data Portal** (`/api/founder-portal`).
- When a founder uploads the missing document through `/founder-portal/[token]` (or an analyst uploads into the Deal Room), triggering `action: 'resume'` runs **strictly** the newly unblocked or invalidated capabilities — never re-executing already completed unaffected work (proven in `meridian-vc-v4.test.mjs` V4-6).

---

## 3. Native Multi-Format Document Ingestion Pipeline (`documentIngestor.ts`)
- **Supported Formats:** `.pdf` (`unpdf`), `.xlsx` (`exceljs` with live cell formulas + `Sheet!Cell` provenance), `.pptx` (`jszip` slide XML + speaker notes), `.docx` (`jszip` paragraphs + tables), `.csv`/`.tsv`, `.txt`.
- **Honest Failure Modes:** Zero-byte files report `empty`; image-only scans report `scanned_or_unreadable` with explicit operator warnings (zero fabricated OCR text).
- **Versioning & Deduplication:** Computes SHA-256 hashes per uploaded binary and separates immutable raw file metadata (`documents` / `document_versions`) from extracted typed facts (`extractedFacts` / `financial_observations`).

---

## 4. External Research Providers & SSRF-Safe Web Verification
- External fetches (company websites, competitor pricing, regulatory pages, monitor snapshots) route through `safeFetchExternal()` (`src/lib/platform/ssrf.ts`), blocking private IPs, metadata endpoints, and redirect-to-localhost attacks.
- Optional live web research providers (`tavily_search`, `exa_search`, `firecrawl`, `harmonic`, `tracxn`, `pitchbook`, `dealroom`) are managed via **Provider Center** (`/api/providers`) and default honestly to `not_configured` until customer keys pass live verification.
