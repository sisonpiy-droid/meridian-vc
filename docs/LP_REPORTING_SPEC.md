# MeridianVC — LP Reporting & Valuation Transparency Specification

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/vc/financialStudio.ts` (`computeLpReport`, `computeCashFlowXirrPct`), `src/app/api/lp-reports/route.ts`, `src/app/api/lp-reports/export/route.ts`, `src/lib/vc/documentExports.ts` (`exportLpReportPdf`, `exportLpReportXlsx`)  
**Verification:** `test/meridian-vc-v3.test.mjs` (M7–M8 PASS)

## 1. Institutional Design Principle: Reported vs Independently Verified NAV
LP reporting in early-stage VC is routinely distorted when unpriced internal markups or founder-quoted valuations are blended silently with audited or third-party priced rounds. MeridianVC deterministically computes **both** valuation bases side by side in every `LpReportResult` and every binary export:

- **Company-Reported Unrealised NAV (`unrealisedReportedNavM`):** Sum of `reportedUnrealisedNavM` across all holdings.
- **Independently Verified Unrealised NAV (`unrealisedVerifiedOnlyNavM`):**
  1. Uses explicit `independentlyVerifiedNavM` when provided as a finite number.
  2. Otherwise, if `valuationBasis === 'independently_verified'`, uses `reportedUnrealisedNavM`.
  3. If `valuationBasis === 'written_down'`, preserves the downward mark (`reportedUnrealisedNavM`).
  4. For unverified `company_reported` or `cost_basis` holdings, conservatively holds unrealised NAV at remaining cost basis (`max(0, initialInvestedM + followOnInvestedM - realisedProceedsM)`).
- **Unverified NAV Gap (`unverifiedNavGapM`):** `unrealisedReportedNavM - unrealisedVerifiedOnlyNavM`, explicitly surfaced to GPs and LPs along with a standardized `valuationMethodologyDisclosure`.

## 2. Deterministic Capital & Multiple Formulas (`computeLpReport`)
All monetary totals execute in validated TypeScript (unit `$M` for USD or `₹ Cr` for INR; zero LLM arithmetic):

| Metric | Formula | Null / Edge Handling |
|---|---|---|
| `initialCapitalDeployedM` | `Σ max(0, initialInvestedM)` | `0` if empty portfolio |
| `followOnCapitalDeployedM` | `Σ max(0, followOnInvestedM)` | `0` if empty portfolio |
| `totalCapitalDeployedM` (Paid-In) | `initialCapitalDeployedM + followOnCapitalDeployedM` | `0` if empty |
| `dryPowderRemainingM` | `max(0, committedCapitalM - totalCapitalDeployedM)` | Never negative |
| `DPI` | `realisedProceedsM / totalCapitalDeployedM` | `null` when Paid-In = `0` |
| `RVPI (Reported / Verified)` | `unrealisedNav / totalCapitalDeployedM` | `null` when Paid-In = `0` |
| `TVPI (Reported / Verified)` | `(realisedProceedsM + unrealisedNav) / totalCapitalDeployedM` | `null` when Paid-In = `0` |
| Per-Holding `reportedMoic` / `verifiedMoic` | `(realisedProceedsM + nav) / totalInvestedM` | `null` when `totalInvestedM = 0` |

## 3. Deterministic Cash-Flow XIRR (`computeCashFlowXirrPct`)
- **Input Series:** Dated `FundCashFlowEvent[]` (`date: YYYY-MM-DD`, negative = capital calls/outflows, positive = LP distributions/inflows) appended with a terminal positive cash flow equal to `unrealisedReportedNavM` (for `netXirrReportedPct`) and `unrealisedVerifiedOnlyNavM` (for `netXirrVerifiedOnlyPct`) as of `asOfDate`.
- **Solver:** Exact 365-day year-fraction NPV root-finding via 100-iteration bracketed bisection over `[-95%, +500%]` (auto-expanding to `+2000%` for outlier venture returns), converging within `1e-7`.
- **Honest Non-Solvable Behavior:** Returns `null` with an explanatory `xirrNote` when fewer than 2 valid dated flows exist, both positive and negative cash flows are not present, horizon is `< 0.02` years (~1 week), or no root exists inside the bracket — never fabricates an IRR.

## 4. API & Binary Deliverable Exports
- **`GET /api/lp-reports`:** Computes live report from persisted tenant `vc_portfolio_holding` and `vc_fund_cashflows` records plus returns `savedReports[]`.
- **`POST /api/lp-reports` (`analyst+`):** Computes and saves a dated `LpReportResult` snapshot (`domain_records`, `record_type = 'vc_lp_report'`) and optionally updates the fund's dated cash-flow ledger (`vc_fund_cashflows`).
- **`GET/POST /api/lp-reports/export?format=pdf|xlsx`:**
  - **LP Letter `.pdf` (`exportLpReportPdf` via `pdf-lib`):** Multi-page formatted PDF containing Fund Capital & Return Multiples (Reported vs Verified), Portfolio Holdings Schedule, XIRR note, and Valuation Methodology Disclosure (verified `%PDF` binary output).
  - **LP Workbook `.xlsx` (`exportLpReportXlsx` via `exceljs`):** 3-worksheet Excel workbook (`Fund_Summary` with live `=B4+B5`/`=C4+C5` paid-in formulas, `Portfolio_Schedule`, and `Cash_Flows_XIRR`) consuming the exact same `LpReportResult` snapshot so PDF and XLSX figures match identically.
- **Governance:** Per `appConfig.ts`, `vc_financial_modeller` flags `publish_lp_report` under `requiresApprovalFor` so external LP distribution remains human-approved.
