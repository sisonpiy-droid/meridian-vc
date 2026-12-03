# MeridianVC — Deck-vs-P&L Contradiction Engine Specification

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/vc/contradictionEngine.ts`, `src/app/api/deals/[id]/documents/route.ts`, `src/app/api/deals/rooms/route.ts`  
**Verification:** `test/meridian-vc-v3.test.mjs` (M2–M5 PASS), `test/meridian.test.mjs` (#26 PASS), `ASC-01` & `ASC-02` PASS

## 1. Objective & Anti-False-Positive Reconciliation Pipeline
Venture diligence frequently compares founder pitch decks (PDF/PPTX) against audited P&Ls or MIS workbooks (XLSX/CSV). Rather than raising noisy alerts on unit or definition differences, `runContradictionEngine()` reconciles four dimensions **before** declaring a contradiction:

1. **Unit Normalization:** Converts INR Crores / Lakhs and USD Millions / Thousands into a shared normalized scale before comparing (`unitReconciled: boolean`).
2. **Currency Normalization:** Reconciles `INR` vs `USD` (and `EUR`/`GBP`) using an explicit FX rate (`DEFAULT_FX_INR_PER_USD = 84.0`, configurable via `fxInrPerUsd`, logged in `reconciliationChecks.fxRateUsed`).
3. **Period Basis Verification:** Detects `periodKind` differences (e.g., `run_rate` or `cy` vs audited `fy`) and records `periodMismatchDetected: true` prior to materiality scoring.
4. **Accounting Definition Distinction:**
   - **GMV vs Net Revenue (`definitionWarnings`):** When one document reports `gmv` and another reports `revenue`/`arr` (`gmv > 1.4x revenue`), the engine emits a `definitionWarning` computing the implied net take rate rather than a false same-metric misstatement.
   - **Retention Basis Separation:** Prevents `GRR` facts from colliding with `NRR` facts (`isSameMetricComparable`).
   - **Margin & Profitability Basis:** Flags `accountingDefinitionMismatchDetected` when `accountingBasis` differs (e.g., CM1 product margin vs full P&L landed Gross Margin, or Adjusted EBITDA vs statutory EBITDA).

## 2. Deterministic Materiality Thresholds (`evaluateMateriality`)

| Metric Family | Within Tolerance (`reconciledMatches`) | `low` | `medium` | `high` | `critical` |
|---|---|---|---|---|---|
| **Percentage Metrics** (`gross_margin`, `retention`, `revenue_growth`, `channel_economics`) | `< 2.0pp` AND `< 3.0%` rel | — | `2.0–3.99pp` | `4.0–7.99pp` (or `>= 8pp` with period/basis mismatch) | `>= 8.0pp` (same period & basis) |
| **Runway** (`runway`) | `< 5.0%` AND `< 1.0 mo` | — | `5.0–11.99%` | `12.0–24.99%` | `>= 25.0%` OR `>= 4.0 mo` |
| **Monetary / Count Metrics** (`revenue`, `arr`, `cash_burn`, `profitability`, `customer_count`) | `< 3.5%` rel | `3.5–4.99%` | `5.0–9.99%` | `10.0–19.99%` (or `>= 20%` with period/basis mismatch) | `>= 20.0%` (same period & basis) |

Claims from the same document (`a.documentId === b.documentId`) are never flagged against themselves. Pitch-deck claims are consistently ordered as `claimA` against financial-model / management-account claims as `claimB`.

## 3. Output Structure (`ContradictionItem`)
Every detected contradiction includes:
- `claimA` & `claimB`: Exact `documentName`, `documentVersion`, `sourceLocation` (e.g. `PitchDeck.pdf · Page 1` vs `FY26_PnL.xlsx · P&L!B3`), `rawQuote`, `rawValueFormatted`, `period`, `accountingBasis`, and Excel `formula` if present.
- `quantitativeDelta`: `absDelta`, `pctDelta`, `unit` (`pp`, `months`, `INR Cr`, `USD M`, `customers`), and human-readable `summary`.
- `reconciliationChecks`: Flags & audit notes documenting unit, FX, period, and accounting checks performed.
- `plausibleBenignExplanations[]`: Domain-grounded benign hypotheses (e.g., gross billing vs GAAP/Ind-AS net revenue after returns/discounts/GST; CM1 vs landed COGS including logistics/packaging/GPU inference; operating vs total cash burn).
- `investigationPrompt`: Specific written diligence question requesting an itemized bridge tied to audited financials (optionally enriched via Google Gemini `google/gemini-3.7-flash` on OpenRouter when `OPENROUTER_API_KEY` is active; deterministically complete when HTTP 401/offline).

## 4. Human Resolution Lifecycle (`resolveContradictionItem`)
Resolved via `PATCH /api/deals/rooms` (`action: 'resolve_contradiction'`, `analyst+` role):
- **Statuses:** `open` -> `founder_queried` -> `resolved_benign` | `confirmed_misstatement` | `analyst_override`.
- **Metadata Captured:** `resolvedBy`, `resolvedAt`, `acceptedBasis` (`claim_a` | `claim_b` | `custom_reconciled`), `resolutionNote`, `founderResponse`.
- **Re-Run Preservation:** Re-uploading additional documents or running `vc.reconcile_contradictions` preserves existing human resolutions keyed by `metricCategory::claimA.sourceLocation::claimB.sourceLocation`.
