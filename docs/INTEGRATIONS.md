# MeridianVC — Integrations & External Credentials Matrix

**Date:** 2026-12-02

## Active Built-In Integrations (Verified Live Without Paid Keys)
- **Outbound Signed Webhooks (`/api/webhook`):** HMAC-SHA256 signed payloads with strict SSRF protection and dry-run preview (Slack / CRM / PagerDuty / Linear formats).
- **BYOK LLM Providers (`/api/test-model` & `modelGateway.ts`):** OpenAI, Google Gemini, Anthropic, and built-in deterministic local engine.
- **Scheduled Monitoring (`vercel.json`):** 6-hour cron trigger wired to `/api/monitor/tick`.
- **Structured Data Import/Export:** CSV, JSON, printable HTML, and Markdown exports (formula-injection & XSS hardened).
- **Cross-Product Handoff Bridge:** Live `ascension-handoff-1.0` packet contract connecting ThesisRadar and MeridianVC.

## Required External Credentials for Full Enterprise Production
- `DATABASE_URL`: Managed PostgreSQL 15+ connection string (Neon/Supabase/RDS) to switch from `durable-local-fs` to relational PostgreSQL.
- `AUTH_SECRET`: >=32-byte random secret for persistent HMAC session signing across serverless cold starts.
- `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` (optional): BYOK LLM enhancement; deterministic engines run cleanly without them.
- External OAuth/VDR connectors (Gmail/Outlook founder updates, Carta API, Affinity CRM, DocSend/Box VDR): integration contracts ready; live pulls blocked pending enterprise customer OAuth keys.
