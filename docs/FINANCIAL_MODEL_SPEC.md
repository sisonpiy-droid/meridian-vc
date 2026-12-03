# MeridianVC — Deterministic Financial, Forensics, Cap-Table, LP & Fund Construction Specification (Ascension V4)

**Last Verified:** 2026-12-03  
**Client-Safe Deterministic Modules (Zero `node:*` imports):** `src/lib/vc/currencyPolicy.ts`, `src/lib/vc/financialStudio.ts`, `src/lib/vc/fundConstructionLab.ts`  
**Server Forensics & Reconciliation Modules:** `src/lib/vc/financialForensicsV4.ts`, `src/lib/vc/contradictionEngine.ts`, `src/lib/vc/financials.ts`  
**API Routes:** `/api/forensics`, `/api/financials/model`, `/api/captable`, `/api/fund-construction`, `/api/lp-reports`, `/api/deals/[id]/export`

---

## 1. Zero-LLM Arithmetic & Native Currency / FX Policy (`currencyPolicy.ts`)
1. **100% Deterministic TypeScript Arithmetic:** LLMs never compute revenue sums, gross margins, cash-conversion cycles, cap-table ownership, liquidation waterfalls, TVPI/DPI/RVPI/XIRR, or fund-returner multiples. Every equation executes deterministically in unit-tested TypeScript.
2. **Zero Hardcoded FX Defaults (Verified in `meridian-vc-v4.test.mjs` V4-1 & V4-10):**
   - Monetary values retain their native currency (`INR`, `USD`, `EUR`, `GBP`) and unit scale (`Cr`, `Lakh`, `M`, `K`, `exact`).
   - Comparing two metrics in different currencies WITHOUT an explicit, dated, user-approved `FxConversionPolicy` (`rate`, `asOfDate`, `source`, `approvedBy`) refuses conversion and emits **`fx_reconciliation_required`**.
   - Never silently multiplies or divides by hardcoded FX constants (e.g., `83` or `84`).

---

## 2. 20-Check Institutional Financial Forensics Engine (`financialForensicsV4.ts`)

Invoked via `GET/POST /api/forensics` and surfaced in `FinancialForensicsV4View.tsx` and the Deal Room **Contradictions & Forensics** tab.

### Non-Accusatory Status Taxonomy
Every check emits strictly one of 7 neutral analytical statuses (never accusatory "fraud" labels):
- `cleared`
- `accounting_difference`
- `reporting_inconsistency`
- `risk_flag`
- `unresolved_contradiction`
- `fx_reconciliation_required`
- `insufficient_documents`

### Complete 20-Check Matrix
1. **GMV vs Net Revenue Conflation** — Checks whether gross transaction value is presented as top-line GAAP/Ind-AS revenue.
2. **Deck vs P&L Revenue Reconciliation** — Reconciles pitch-deck headline revenue/ARR against management P&L after currency/period alignment.
3. **Revenue vs Cash Collection Gap** — Flags receivables growth or operating cash collection materially lagging recognized revenue.
4. **Gross Margin vs Contribution Margin Basis** — Distinguishes CM1/CM2/CM3 marketing/logistics exclusions from statutory Gross Margin.
5. **EBITDA vs Operating Cash Flow Divergence** — Measures earnings quality (`OCF / EBITDA` gap, capitalized opex, working-capital drag).
6. **Stated Runway vs Actual Cash-Burn Runway** — Recomputes runway strictly from `endingCash / actualMonthlyNetBurn` vs founder-stated months.
7. **Cash Balance Continuity Check** — Validates `Opening Cash + Operating CF + Investing CF + Financing CF = Closing Cash`.
8. **Balance Sheet Identity Check** — Validates `Total Assets = Total Liabilities + Shareholders' Equity` within rounding tolerance.
9. **Working Capital & Cash Conversion Cycle (CCC)** — Evaluates `DSO + DIO - DPO` strain as revenue scales.
10. **Inventory Obsolescence & DIO Creep** — Flags inventory days rising faster than COGS growth (critical in Consumer/D2C).
11. **Receivables Concentration & DSO Drift** — Flags B2B/distributor receivables outpacing revenue growth.
12. **Payables Stretch & Supplier Stress** — Identifies artificial cash preservation via abnormal DPO extension.
13. **Marketing Efficiency & Paid-CAC Dependence** — Checks marketing % of revenue and contribution margin after customer acquisition.
14. **RTO / Returns & Discount Leakage** — Checks gross-to-net revenue deductions, marketplace returns, and promotional subsidies.
15. **ARR vs Recognized Revenue Bridge** — Reconciles annualized run-rate/bookings claims against GAAP/Ind-AS recognized revenue.
16. **Customer Concentration Risk** — Flags top-1 / top-5 customer share thresholds.
17. **Related-Party & Non-Operating Income Distortion** — Separates core operating revenue from one-off/related-party/other income.
18. **Debt, Covenant & Off-Balance-Sheet Exposure** — Evaluates working-capital debt, venture debt servicing, and contingent liabilities.
19. **Statutory / Tax / GST Filing Alignment** — Checks whether figures match statutory audited/tax filings or remain unverified management accounts.
20. **Multi-Currency & FX Basis Consistency** — Verifies native currency alignment or surfaces `fx_reconciliation_required`.

### 8-Dimension Financial Quality Assessment
Aggregates check outcomes into 8 transparent qualitative & quantitative dimensions (each carrying explicit data completeness):
1. Revenue Recognition Quality
2. Margin Structure & Cost Integrity
3. Cash Conversion & Earnings Quality
4. Working Capital Discipline
5. Liquidity & Runway Realism
6. Balance Sheet & Leverage Health
7. Unit Economics & Retention Sustainability
8. Reporting Transparency & Audit Readiness

---

## 3. Business-Model Financial Studio & Cap-Table Waterfall (`financialStudio.ts`)
- **Three Sector-Native Templates:**
  1. `consumer_d2c` (AOV, orders, 90-day repeat %, RTO/return %, CM1/CM2/CM3, DSO/DIO/DPO working capital).
  2. `b2b_saas` (ARR/MRR, gross margin, net dollar retention, CAC payback, Magic Number, Rule of 40, burn multiple).
  3. `marketplace_fintech` (GMV/TPV, net take rate, subsidies/incentives, credit/fraud loss, contribution margin).
- **Cap-Table Intelligence (`computeCapTableIntelligence`):**
  - Strictly validates **`postRoundOwnershipSumPct === 100.00%`** (`ownershipSumsTo100: true`).
  - Models pre-money & post-money SAFEs (valuation cap + discount), convertible notes with simple accrued interest, option pool top-up (pre- vs post-money shuffle), non-participating & participating preferred liquidation preference waterfalls, and carries an explicit **non-legal-opinion charter disclaimer**.

---

## 4. Deterministic Fund Return & Portfolio Construction Lab (`fundConstructionLab.ts`)
- Wired to `GET/POST /api/fund-construction` and `FundConstructionLabView.tsx`.
- **Epistemic Labeling Rule:** Every simulation output is tagged `outputClassification: 'hypothetical_scenario'` and explicitly distinguished from forecasts or return guarantees.
- **Deterministic Outputs:**
  - Fee & Net Investable Capital math (management fees over fund life + org expenses → exact investable pool).
  - Initial vs Follow-On Reserve allocation, implied deal count, average initial cheque, and reserve-to-initial ratio.
  - **Fund-Returner Math:** Required exit enterprise value for a single breakout winner to return 1x Gross Fund given entry valuation, entry ownership, and assumed multi-round dilution.
  - **4 Deterministic Power-Law Scenarios** (Loss-Heavy / Base Power-Law / Breakout Winner / Outlier Decacorn) computing Gross MOIC, Net MOIC after fees & carry, Gross/Net TVPI, and DPI/RVPI profiles.
  - **Follow-On Reserve Concentration Sensitivity:** Monotonic impact of concentrating reserves into top-decile breakout winners vs pro-rata spray.

---

## 5. LP Quarterly Reporting Engine (`computeLpReport` & `computeCashFlowXirrPct`)
- Strictly separates **Company-Reported NAV** (`tvpiReported`, `rvpiReported`) from **Independently Verified NAV** (`tvpiVerifiedOnly`, `unverifiedNavGapM`).
- Computes exact dated cash-flow XIRR via Newton-Raphson / bisection solver and exports identical figures to `.pdf` and 3-tab `.xlsx`.
