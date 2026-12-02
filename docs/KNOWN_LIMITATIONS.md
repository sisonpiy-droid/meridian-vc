# MeridianVC — Known Limitations & Honest Gaps

**Date:** 2026-12-02

## Current Technical & Operational Limitations
- Serverless Vercel deployments without `DATABASE_URL` persist state in `/tmp/ascension-data/`, which is ephemeral across cold starts. Setting `DATABASE_URL` activates durable PostgreSQL persistence.
- Binary PDF/XLSX OCR parsing requires an external extraction worker (text/CSV/TSV/copy-pasted decks work natively today).
- SSO/SAML (Okta/Google Workspace) is not yet wired; authentication currently uses salted scrypt email/password + signed HttpOnly session cookies.
- AI Virtual IC critiques operate deterministically when no BYOK LLM key is provided; adding a frontier reasoning model key enriches narrative depth while deterministic math remains strictly code-executed.

## External Credentials / Dependencies Still Required for Full Enterprise Integration
- `DATABASE_URL`: Managed PostgreSQL 15+ connection string (Neon/Supabase/RDS) to switch from `durable-local-fs` to relational PostgreSQL.
- `AUTH_SECRET`: >=32-byte random secret for persistent HMAC session signing across serverless cold starts.
- `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY` (optional): BYOK LLM enhancement; deterministic engines run cleanly without them.
- External OAuth/VDR connectors (Gmail/Outlook founder updates, Carta API, Affinity CRM, DocSend/Box VDR): integration contracts ready; live pulls blocked pending enterprise customer OAuth keys.
