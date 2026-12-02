# MeridianVC — Enterprise Pilot Readiness Checklist

**Date:** 2026-12-02

## Pilot-Ready Today (Verified)
- [x] Multi-tenant organisation onboarding, password auth, RBAC, and restricted room ACLs.
- [x] End-to-end core domain workflows with deterministic math and zero fabricated fallbacks.
- [x] Durable Agent Control Plane (pause, resume, cancel, approve, reject, DLQ retry, idempotency).
- [x] 4-layer Organisational Memory with hybrid semantic + keyword retrieval and immutable provenance.
- [x] Evidence Inspector detecting stale (>90d), circular, duplicate, contradictory, and unsupported claims.
- [x] Scheduled monitoring contract (`/api/monitor/tick` + `vercel.json`) and Loop E outcome ledger.
- [x] Automated tests (28/28 PASS (test/meridian.test.mjs)), ablations (28/28 (100%) — Arm 1 Baseline 7.1% -> Arm 2 Rule-Only 21.4% -> Arm 3 MeridianVC Closed-Loop 100%), and unseen evals (16/16 (100%) | Avg case latency: 151.72ms).

## Required Before Multi-User Production Pilot Launch
- `DATABASE_URL`: Managed PostgreSQL 15+ connection string (Neon/Supabase/RDS) to switch from `durable-local-fs` to relational PostgreSQL.
- `AUTH_SECRET`: >=32-byte random secret for persistent HMAC session signing across serverless cold starts.
- `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` (optional): BYOK LLM enhancement; deterministic engines run cleanly without them.
- External OAuth/VDR connectors (Gmail/Outlook founder updates, Carta API, Affinity CRM, DocSend/Box VDR): integration contracts ready; live pulls blocked pending enterprise customer OAuth keys.
