# MeridianVC — Institutional Venture Deal Room, Forensics & IC OS

[![Live Production](https://img.shields.io/badge/Live_Production-meridian--vc.vercel.app-6D28D9?style=for-the-badge)](https://meridian-vc.vercel.app)
[![Tests](https://img.shields.io/badge/Tests-71_Passing-0F766E?style=for-the-badge)](#verification--test-suite)
[![API Routes](https://img.shields.io/badge/API_Routes-45_Endpoints-1E3A8A?style=for-the-badge)](#api-surface)
[![Database](https://img.shields.io/badge/Database-Neon_PostgreSQL-7C3AED?style=for-the-badge)](#system-architecture)
[![Governance](https://img.shields.io/badge/AI_Autonomous_Approval-FALSE_(Hard_Invariant)-BE123C?style=for-the-badge)](#governance--security-invariants)

## Does the pitch deck match the accounts?

Upload a startup's pitch deck (PowerPoint or PDF) and its accounts (Excel, CSV or PDF). MeridianVC lists the numbers that disagree, where each one appears, and what to ask the founder. No sign-in. The check runs in the browser, so the files are never uploaded. The comparison is plain code; no AI model does the reading or the arithmetic.

- **Made-up deals the check had not seen:** 7 of 8 planted mismatches caught, 1 false alarm (10 deals). An earlier batch of 12 scored 7 of 10 with 1 false alarm, before fixes. All 28 deals now pass and run as a regression test: `npm run eval:deck`. The deals were written by the author, so this is not an independent evaluation.
- **One real filing:** Eternal (Zomato's parent), January to March 2026. The letter's adjusted EBITDA of Rs 429 Cr against Rs 486 Cr worked out from the results table, a gap the company explains by its own definition. Revenue agreed within 3%.
- **Nine listed Indian companies, FY26 investor documents against their filed results:** the first version did badly. On the first seven it flagged 5 mismatches and all 5 were wrong. The causes were fixed. On two more companies kept aside for a blind run, it then raised 2 wrong flags on one and compared nothing on the other. After fixing those too, it agrees on 51 figures and flags 5. Each of the 5 was checked against the page and is a real difference, usually one the company explains. One company still gives nothing to compare. All nine have now been used for tuning, so this is not a blind score.
- **The deck against itself:** flags a figure that two pages give differently. On the nine company decks it found four such figures in one deck, each checked against the page, and none in the other eight.
- **The accounts against GST returns and bank statements (optional):** adds up GSTR-3B sales and customer receipts for the same months as the accounts. Loans, refunds and own transfers are left out, and a statement whose balances do not follow is reported. Tested only on made-up files laid out like the real ones: `test/proof-and-changes.test.mjs`.
- **Limits:** files up to 60 MB each. Picture-only PDF pages are read in the browser (Tesseract) and shown for a person to confirm; charts without printed numbers are not read. Scanned accounts are used only where revenue and other income add up to total income.

The rest of the workspace is below.

> **From ThesisRadar handoff to partner IC vote, cap-table structuring, and quarterly LP reporting.**  
> MeridianVC is a full-lifecycle institutional venture capital operating system covering signed inbound deal handoffs, multi-document financial forensics, falsifiable diligence hypotheses, deterministic cap-table & waterfall modeling, term-sheet redline studio, 4-stage Investment Committee workflows with Decision Graphs, scoped Founder Data-Room Portals, and LP report generation.

---

## System Architecture

![MeridianVC System Architecture Blueprint](docs/architecture.png)

*(Interactive HTML source: [`docs/architecture.html`](docs/architecture.html))*

---

## Core Engineering Pillars

### 1. Closed-Loop Institutional Diligence & IC Workflow
```mermaid
sequenceDiagram
  autonumber
  participant TR as ThesisRadar (Upstream Sourcing)
  participant API as MeridianVC API (45 Routes)
  participant FOR as Forensics & Hypothesis Engine
  participant FIN as Deterministic Cap Table & Waterfall
  participant IC as 4-Stage IC Studio + Decision Graph
  participant FP as Founder Portal (/founder-portal/[token])
  participant DB as Neon PostgreSQL (meridian-vc-db)

  TR->>API: POST /api/handoff/import (Signed HMAC Packet)
  API->>DB: Create Restricted Deal Room + ACL
  API->>FOR: Reconcile deck vs P&L anomalies + diligence plan
  FP-->>API: Scoped founder uploads & Q&A responses
  API->>FIN: Model dilution, pref stack, term sheet & fund reserve
  FIN->>IC: Convene 6-lens adversarial IC review (human vote required)
  IC-->>TR: POST /api/handoff/feedback (closed-loop precision signal)
```

### 2. Deal Structuring, Forensics & Portfolio OS
- **Financial Forensics (`/api/forensics`)**: Reconciles pitch-deck claims against audited financial statements and surfaces cohort/margin discrepancies before partner review.
- **Cap Table & Liquidation Waterfall (`/api/captable`, `/api/financials/model`)**: Pure TypeScript dilution, option-pool shuffle, preference stack, and 5×5 exit sensitivity matrix with zero LLM math.
- **Term Sheet Redline Studio (`/api/term-sheet`)**: Clause-by-clause investor-vs-founder structuring benchmarks.
- **4-Stage IC Studio & Decision Graph (`/api/ic-workflow`, `/api/ic-studio`, `/api/decision-graph`)**: Captures partner scorecards, explicit dissent records, and anti-hindsight decision lineage.
- **Scoped Founder Portal (`/api/founder-portal/[token]`)**: Tokenized external workspace for founders to upload diligence artifacts and answer open questions without exposing internal IC debate.
- **Portfolio Interventions & LP Reports (`/api/portfolio`, `/api/fund-construction`, `/api/lp-reports/export`)**: Tracks post-investment thesis drift, follow-on reserve pacing, and exportable quarterly LP updates.

### 3. Governance & Security Invariants
- **`aiAutonomousApprovalPermitted: false`**: Hardcoded invariant — AI can critique, score, and surface anomalies, but can never approve a deal or wire capital.
- **Restricted Deal-Room ACL & Multi-Tenant Isolation**: Enforced at the database and API layers (`src/lib/platform/auth.ts`, `store.ts`) so analysts or external orgs cannot read confidential secondary/IC rooms.
- **Neon PostgreSQL Cold-Start Optimization**: Schema version check (`SELECT version FROM ascension_schema_migrations`) skips redundant DDL execution on serverless cold starts.

---

## API Surface (`45` App Router Endpoints)
| Domain | Key Endpoints |
|---|---|
| **Pipeline, Rooms & Handoff** | `/api/pipeline`, `/api/deals/rooms`, `/api/deals/ingest`, `/api/deals/[id]/documents`, `/api/deals/[id]/export`, `/api/handoff/import`, `/api/handoff/feedback` |
| **Forensics & Diligence** | `/api/forensics`, `/api/diligence`, `/api/diligence/plan`, `/api/hypotheses`, `/api/evidence`, `/api/evidence-graph`, `/api/founder-portal`, `/api/founder-portal/[token]` |
| **Structuring, IC & LP OS** | `/api/financials/model`, `/api/captable`, `/api/term-sheet`, `/api/ic-workflow`, `/api/ic-studio`, `/api/decision-graph`, `/api/portfolio`, `/api/portfolio/interventions`, `/api/fund-construction`, `/api/lp-reports`, `/api/lp-reports/export` |
| **Memory, Control Plane & Auth** | `/api/institutional-memory`, `/api/institutional-memory/graph`, `/api/memory`, `/api/control-plane/runs`, `/api/assistant`, `/api/health`, `/api/providers`, `/api/auth/{register,login,logout,me}`, `/api/org` |

---

## Verification & Test Suite
```bash
npm install
npm run db:migrate      # Applies Neon PostgreSQL migrations (with cold-start skip)
npx tsc --noEmit        # Strict TypeScript check (0 errors)
npm test                # 71 PASS (deck check, quick screen, forensics, cap table, RBAC, restricted-room ACL, handoff)
npm run eval            # Closed-loop diligence ablation benchmark
npm run eval:ascension  # 16/16 unseen adversarial evaluation suite
npm run build           # Production Next.js 15 build
```

## Documentation Index
- [`docs/architecture.html`](docs/architecture.html) & [`docs/architecture.png`](docs/architecture.png) — Interactive & Retina system architecture blueprint
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/AGENT_ARCHITECTURE.md`](docs/AGENT_ARCHITECTURE.md), [`docs/MEMORY_ARCHITECTURE.md`](docs/MEMORY_ARCHITECTURE.md)
- [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/EVALUATION_REPORT.md`](docs/EVALUATION_REPORT.md)
