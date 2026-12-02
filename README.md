# MeridianVC — Project Ascension Autonomous B2B AI SaaS

**Live Production Deployment:** https://meridian-vc.vercel.app  
**Repository:** https://github.com/sisonpiy-droid/meridian-vc  
**Portfolio Priority Allocation:** 30% (Flagship Two — Institutional VC Operating System)  
**Last Verified:** 2026-12-02

## Overview
An institutional venture capital operating system spanning inbound deal intake, multi-document conflict reconciliation, sector-calibrated diligence, deterministic financial/dilution/sensitivity modeling, 6-perspective adversarial IC review, structured hypothesis tracking, post-investment portfolio thesis-drift monitoring, portfolio interventions, anti-hindsight decision retrospectives, and permission-aware institutional memory.

## Verified Engineering Status (2026-12-02)
- **Unit & Security Test Suite:** 28/28 PASS (test/meridian.test.mjs)
- **Core Ablation Benchmark (`npm run eval`):** 28/28 (100%) — Arm 1 Baseline 7.1% -> Arm 2 Rule-Only 21.4% -> Arm 3 MeridianVC Closed-Loop 100%
- **Unseen Adversarial Evaluation (`npm run eval:ascension`):** 16/16 (100%) | Avg case latency: 151.72ms
- **Database Migrations (`npm run db:migrate`):** `db/migrations/0001_ascension_core.sql` verified (PostgreSQL 15+ when `DATABASE_URL` is set; atomic durable local JSON-WAL fallback otherwise).
- **API Endpoints Implemented:** 23 server-side App Router endpoints.

## Quickstart
```bash
npm install
npm run db:migrate        # Applies PostgreSQL migrations if DATABASE_URL set
npm test                  # Runs full unit, RBAC, tenant-isolation & domain tests
npm run eval              # Runs reproducible 3-arm ablation benchmark
npm run eval:ascension    # Runs independent unseen adversarial evaluation suite
npm run build             # Production Next.js 15 build
npm run dev               # Local development server on http://localhost:3000
```

## Architecture Snapshot
```mermaid
flowchart LR
  UI["Next.js 15 Workspace + AscensionPlatformDock (Exec / Ops / Adv)"] --> API["App Router API Layer (23 Routes)"]
  API --> Auth["HMAC HttpOnly Auth + RBAC + Restricted Rooms"]
  API --> CP["Agent Control Plane (Bounded Loops A-G, Pause/Approve/DLQ)"]
  API --> Domain["MeridianVC Domain Engines (Deterministic Math + Specialist Agents)"]
  CP --> Mem["4-Layer Org Memory + Hybrid TF-IDF Entity Graph"]
  Domain --> Ev["Evidence & Provenance Ledger (9 Epistemic Classes)"]
  Mem --> Store["Dual-Mode Store: PostgreSQL (DATABASE_URL) / Atomic JSON-WAL"]
  Ev --> Store
```

## Capability Matrix
| Feature | Business Problem | Impl Status | Backend | Frontend | Integration | Agent Workflow | Test Status | Dependencies | Known Limitations |
|---|---|---|---|---|---|---|---|---|---|
| Multi-Document Intake & Conflict Reconciliation | Catch discrepancies between pitch decks and audited P&Ls before IC | Implemented | POST /api/deals/ingest | AscensionDiligenceStudio (Intake tab) | CSV/text paste + file intake | Loop A + Loop G | Unit + ASC-01/02 PASS | None for text/CSV; OCR service needed for scanned PDFs | Scanned PDF OCR requires external vision/OCR connector |
| Sector-Specific Diligence Frameworks (6 Sectors) | Prevent generic SaaS checklists being applied to Marketplaces/D2C/Fintech | Implemented | src/lib/vc/frameworks.ts | AscensionDiligenceStudio (Financial Lab tab) | Internal deterministic rules | Specialist routing | Unit #24 + ASC-06 PASS | None | Custom user-authored sector schemas not yet persisted via UI builder |
| Deterministic Financial, Dilution & 5x5 Sensitivity Lab | Eliminate LLM math errors in ARR/GM/LTV/Burn/MOIC/IRR modeling | Implemented | POST /api/financials/model | Interactive sliders + 5x5 heatmap + formula inspector | Pure TypeScript calculator | ModelGateway deterministic_math | Unit #25 + ASC-03/04/05/07 PASS | None | Complex multi-tranche liquidation preference waterfalls simplified to standard dilution |
| Structured Hypothesis & Closed-Loop Thesis Drift | Track underwriting assumptions post-investment and separate structural drift from variance | Implemented | GET/POST/PATCH /api/hypotheses | Hypothesis Ledger & Portfolio OS | Persisted in org store + Memory | Loop E + Loop F | Unit #27 + ASC-08 PASS | None | Automated Gmail/Outlook founder-update polling requires OAuth credentials |
| 6-Lens AI Virtual IC + Section-by-Section Memo Studio (8 Exports) | Stress-test investments without risking autonomous AI deal approval | Implemented | POST /api/ic-studio | Virtual IC & Memo Studio (8 export formats) | 1-click section regenerate + Markdown/HTML export | Loop B (Adversarial) | Unit #27 + ASC-10 PASS | Optional BYOK LLM for richer prose | DOCX/PPTX native binary export not included (Markdown/HTML/print PDF supported) |
| Restricted Deal-Room ACL & Multi-Tenant Isolation | Prevent analysts or other funds seeing confidential secondary/IC rooms | Implemented | src/lib/platform/auth.ts & store.ts | AscensionPlatformDock (Org & RBAC drawer) | HttpOnly HMAC session cookies + PostgreSQL schema | Enforced across all loops | Unit #18-20 + ASC-11/12 PASS | Set AUTH_SECRET & DATABASE_URL in prod | SSO/SAML IdP not configured; email+password scrypt active |
| ThesisRadar <-> MeridianVC Bidirectional Handoff | Eliminate duplicate research from sourcing to IC and return precision feedback | Implemented | POST /api/handoff/import & /feedback | Handoff Inbox & Feedback Sync tab | Signed JSON contract + SSRF-safe webhook forwarding | Loop D + Loop E | Unit #28 + ASC-16 PASS | Target URL env/input for cross-host sync | Cross-deployment sync requires user-supplied target URL + token |


## Documentation Index (`docs/`)
See [`docs/PRODUCT_VISION.md`](docs/PRODUCT_VISION.md), [`docs/COMPETITIVE_RESEARCH.md`](docs/COMPETITIVE_RESEARCH.md), [`docs/CURRENT_STATE_AUDIT.md`](docs/CURRENT_STATE_AUDIT.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/AGENT_ARCHITECTURE.md`](docs/AGENT_ARCHITECTURE.md), [`docs/AGENTIC_LOOPS.md`](docs/AGENTIC_LOOPS.md), [`docs/MEMORY_ARCHITECTURE.md`](docs/MEMORY_ARCHITECTURE.md), [`docs/API_REFERENCE.md`](docs/API_REFERENCE.md), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/EVALUATION_REPORT.md`](docs/EVALUATION_REPORT.md), and [`docs/KNOWN_LIMITATIONS.md`](docs/KNOWN_LIMITATIONS.md).
