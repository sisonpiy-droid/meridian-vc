# MeridianVC — Product Requirements Document (PRD)

**Date:** 2026-12-02

## Functional Requirements & Verification Matrix
| Feature | Business Problem | Impl Status | Backend | Frontend | Integration | Agent Workflow | Test Status | Dependencies | Known Limitations |
|---|---|---|---|---|---|---|---|---|---|
| Multi-Document Intake & Conflict Reconciliation | Catch discrepancies between pitch decks and audited P&Ls before IC | Implemented | POST /api/deals/ingest | AscensionDiligenceStudio (Intake tab) | CSV/text paste + file intake | Loop A + Loop G | Unit + ASC-01/02 PASS | None for text/CSV; OCR service needed for scanned PDFs | Scanned PDF OCR requires external vision/OCR connector |
| Sector-Specific Diligence Frameworks (6 Sectors) | Prevent generic SaaS checklists being applied to Marketplaces/D2C/Fintech | Implemented | src/lib/vc/frameworks.ts | AscensionDiligenceStudio (Financial Lab tab) | Internal deterministic rules | Specialist routing | Unit #24 + ASC-06 PASS | None | Custom user-authored sector schemas not yet persisted via UI builder |
| Deterministic Financial, Dilution & 5x5 Sensitivity Lab | Eliminate LLM math errors in ARR/GM/LTV/Burn/MOIC/IRR modeling | Implemented | POST /api/financials/model | Interactive sliders + 5x5 heatmap + formula inspector | Pure TypeScript calculator | ModelGateway deterministic_math | Unit #25 + ASC-03/04/05/07 PASS | None | Complex multi-tranche liquidation preference waterfalls simplified to standard dilution |
| Structured Hypothesis & Closed-Loop Thesis Drift | Track underwriting assumptions post-investment and separate structural drift from variance | Implemented | GET/POST/PATCH /api/hypotheses | Hypothesis Ledger & Portfolio OS | Persisted in org store + Memory | Loop E + Loop F | Unit #27 + ASC-08 PASS | None | Automated Gmail/Outlook founder-update polling requires OAuth credentials |
| 6-Lens AI Virtual IC + Section-by-Section Memo Studio (8 Exports) | Stress-test investments without risking autonomous AI deal approval | Implemented | POST /api/ic-studio | Virtual IC & Memo Studio (8 export formats) | 1-click section regenerate + Markdown/HTML export | Loop B (Adversarial) | Unit #27 + ASC-10 PASS | Optional BYOK LLM for richer prose | DOCX/PPTX native binary export not included (Markdown/HTML/print PDF supported) |
| Restricted Deal-Room ACL & Multi-Tenant Isolation | Prevent analysts or other funds seeing confidential secondary/IC rooms | Implemented | src/lib/platform/auth.ts & store.ts | AscensionPlatformDock (Org & RBAC drawer) | HttpOnly HMAC session cookies + PostgreSQL schema | Enforced across all loops | Unit #18-20 + ASC-11/12 PASS | Set AUTH_SECRET & DATABASE_URL in prod | SSO/SAML IdP not configured; email+password scrypt active |
| ThesisRadar <-> MeridianVC Bidirectional Handoff | Eliminate duplicate research from sourcing to IC and return precision feedback | Implemented | POST /api/handoff/import & /feedback | Handoff Inbox & Feedback Sync tab | Signed JSON contract + SSRF-safe webhook forwarding | Loop D + Loop E | Unit #28 + ASC-16 PASS | Target URL env/input for cross-host sync | Cross-deployment sync requires user-supplied target URL + token |


## Progressive Disclosure UX Requirements (Implemented)
1. **Executive Layer (`executive`):** Verdicts, key risks, discrepancy banners, and high-level impact KPIs.
2. **Operator Layer (`operator`):** Full editing, document intake, comparison matrices, hypothesis/experiment/prevention management, and team collaboration.
3. **Advanced Intelligence Layer (`advanced`):** Agent Control Plane runs, OpenTelemetry spans, 4-layer memory graph search, evidence integrity audits, and unseen evaluation diagnostics.

## Non-Functional Requirements
- **Strict Tenant Isolation:** Every API route resolves `principal.orgId` server-side and filters all reads/writes/searches strictly by `orgId` and `restrictedRoomIds`.
- **Bounded Execution:** Every agentic loop enforces `maxIterations`, `maxElapsedMs`, `maxToolCalls`, and `idempotencyKey` deduplication.
- **Deterministic Math:** Zero reliance on LLMs as sole calculators for financial, unit-economics, or operational KPIs.
- **Graceful Honesty:** Missing credentials or upstream HTTP failures surface transparent notices; live data is never replaced silently with fabricated values.
