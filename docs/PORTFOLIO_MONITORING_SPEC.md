# MeridianVC — Portfolio Monitoring & Thesis-Drift Specification

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/vc/dealRoomStore.ts`, `src/lib/vc/v3Handlers.ts` (`vc.check_portfolio_drift`), `src/app/api/portfolio/route.ts`, `src/lib/vc/hypotheses.ts`, `src/lib/vc/portfolio.ts`  
**Verification:** `test/meridian-vc-v3.test.mjs` (M10–M12 PASS), `test/meridian.test.mjs` (#9–12, #27 PASS), `ASC-08` & `ASC-09` PASS

## 1. Core Invariant: Missing Report != Thesis Drift
A classic failure mode in automated VC portfolio dashboards is treating unsubmitted or missing founder updates as zero revenue or poor performance. MeridianVC enforces strict two-axis status separation on every `PortfolioMonitoringRecordV3`:

- **Axis 1 — `reportingStatus`:** `'up_to_date' | 'reporting_missing' | 'stale_report'`
- **Axis 2 — `performanceStatus`:** `'on_track' | 'operating_variance' | 'thesis_drift' | 'unassessed_missing_report'`

When `latestReportSubmittedAt` is `null` OR `latestSubmittedMetrics` contains no finite numeric metric:
- `reportingStatus` is set to `'reporting_missing'`.
- `performanceStatus` is set to `'unassessed_missing_report'`.
- `driftAlerts` logs an operational reminder (`Founder reporting pending: no submitted financial metrics on file. Performance is NOT marked drifting — send monthly reporting reminder.`).
- Zero thesis-drift breaches or negative performance interventions are triggered (proven in `meridian-vc-v3.test.mjs` M10–M12: `reportingMissingCount = 1`, `thesisDriftCount = 0`).

## 2. Portfolio Holding Schema (`PortfolioMonitoringRecordV3`)
Stored per tenant in `domain_records` (`record_type = 'vc_portfolio_holding'`), starting 100% empty for new funds (`SEEDED_PORTFOLIO = []`):
- **Capital & Valuation Fields:** `initialInvestedM`, `followOnInvestedM`, `realisedProceedsM`, `reportedUnrealisedNavM`, `independentlyVerifiedNavM`, `valuationBasis` (`independently_verified | company_reported | cost_basis | written_down`), `ownershipPct`.
- **Entry Underwriting Guardrails:** `targetGrossMarginPct`, `targetMonthlyGrowthPct`, `targetBurnMultiple`, `targetMinRunwayMonths` (default `12`).
- **Latest Submitted Founder Actuals:** `latestReportSubmittedAt`, `latestSubmittedPeriod`, `latestSubmittedMetrics` (`revenueM`, `grossMarginPct`, `monthlyGrowthPct`, `monthlyBurnM`, `cashOnHandM`, `runwayMonths`, `nrrPct`, `burnMultiple`), `latestUpdateNotes`.

## 3. Deterministic Drift Evaluation Rules (`vc.check_portfolio_drift`)
Executed via `POST /api/portfolio` (`action: 'check_drift'`) or background Control Plane Loop F runs:

| Check | Condition Evaluated (Actual Submitted Metrics Only) | Classification |
|---|---|---|
| Missing Report | `!latestReportSubmittedAt` or no finite numeric metrics | `reportingStatus: 'reporting_missing'`, `performanceStatus: 'unassessed_missing_report'` |
| Stale Report | Report age `> 90` days (`STALE_DAYS = 90`) | `reportingStatus: 'stale_report'` (evaluated on last known actuals with staleness flag) |
| Gross Margin Breach | `submitted.grossMarginPct - targetGrossMarginPct <= -10pp` | **Severe Breach** -> `thesis_drift` |
| Gross Margin Variance | `-10pp < delta <= -4pp` | **Minor Variance** -> `operating_variance` |
| Burn Multiple Breach | `submitted.burnMultiple >= targetBurnMultiple * 1.6` | **Severe Breach** -> `thesis_drift` |
| Burn Multiple Variance | `target * 1.15 < submitted.burnMultiple < target * 1.6` | **Minor Variance** -> `operating_variance` |
| Runway Liquidity Watch | `submitted.runwayMonths < targetMinRunwayMonths` | **Severe Breach** -> `thesis_drift` |
| Falsified Underwriting Hypothesis | Any `HypothesisRecord` for company has `status === 'falsified'` | **Severe Breach** -> `thesis_drift` |

- **Intervention Generation:** Any holding with `severeBreaches > 0` automatically creates a planned `PortfolioIntervention` (`category: 'runway_extension' | 'margin_recovery'`, `severity: 'high'`, `driftVsVariance: 'thesis_drift'`, 21-day target date) and logs a `verified_fact` summary into `evidence_ledger`.
- **External Founder Communications Gate:** Per `appConfig.ts`, `vc_portfolio_monitor` requires explicit human approval for `external_founder_comms` — automated reminders are never emailed without authorisation.

## 4. Companion Portfolio Engines
- **Founder Update NLP (`src/lib/vc/portfolio.ts`):** Parses pasted founder emails to extract KPIs, hidden risk cues (bridge rounds, ICP pivots, delayed receivables), and missing burn/cash disclosure traps (`meridian.test.mjs` #9–10).
- **Hypothesis & Anti-Hindsight Retrospective Ledger (`/api/hypotheses`):** Tracks entry assumptions, falsification conditions, and separates decision process quality from realized outcome (`ASC-08`, `ASC-09`).
- **Follow-On Reserve Optimizer (`runPortfolioAnalysis`):** Models fund TVPI sensitivity across winner-allocation weights (`30% -> 95%`, verified monotonic in `meridian.test.mjs` #12).
