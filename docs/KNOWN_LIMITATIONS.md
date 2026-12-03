# MeridianVC — Known Limitations & Honest External Blockers

**Last Verified:** 2026-12-03

## 1. Verified External Infrastructure & Credential Blockers
These items are external provisioning/credential dependencies — not silent fallbacks or unimplemented stubs. The platform surfaces each one honestly in API responses and UI status panels.

1. **OpenRouter API Key (`OPENROUTER_API_KEY` returned HTTP 401):**
   - Live OpenRouter inference requests returned HTTP 401 in this environment.
   - Strict Google-only routing (`google/*` models pinned to `google-vertex` / `google-ai-studio` with `allow_fallbacks: false`) is enforced in `src/lib/platform/openrouter.ts`.
   - **Impact:** Optional LLM narrative enrichment (additional Gemini auditor follow-up questions in Contradiction Engine, LLM bear commentary in AI-Simulated IC Perspectives, Control Plane `core.synthesize` prose) falls back transparently to deterministic local outputs with explicit notices. All native binary parsing, contradiction detection, financial modeling, cap-table waterfalls, LP reporting, IC governance, institutional memory, and binary DOCX/PPTX/PDF/XLSX exports function 100% locally.
2. **Unprovisioned Production PostgreSQL (`DATABASE_URL` not set):**
   - No managed PostgreSQL instance is provisioned yet.
   - The 19-table normalized operational schema (`db/migrations/0002_ascension_v3_normalized.sql`), `pg.Pool` transaction adapter, and `ASCENSION_STRICT_DB=1` fail-closed mode are implemented and tested (`ascension-v3-core.test.mjs` §2.4).
   - **Impact:** Local dev/test persists durably to normalized `node:sqlite` (`.ascension-data/meridian-vc.v3.sqlite`). Serverless production deployments without `DATABASE_URL` use `/tmp/ascension-v3` and explicitly report `engine: "unconfigured-ephemeral-preview"` and `durableProduction: false` via `GET /api/health`.
3. **Unconnected External Data-Room, Cap-Table & CRM APIs:**
   - DocSend, Google Drive, Box, Carta, Affinity, Attio, HubSpot, Salesforce, Slack, Gong, and Google Calendar default to honest `unconnected` / `manual_import` status until customer OAuth/API credentials are entered and verified via live HTTP probes.
   - **Mitigation:** Native binary file uploads (`.pdf`, `.xlsx`, `.pptx`, `.docx`, `.csv`, `.txt`) work immediately as manual upload fallbacks.

## 2. Functional & Technical Scope Boundaries
- **Scanned / Image-Only PDFs & Image-Only Slides:** `unpdf` and `jszip` extract real embedded text and XML layers. Pages with `<15` extractable characters or slides with `<5` characters are honestly flagged as `scanned_or_unreadable` or `partial` with explicit warnings; no OCR engine is bundled and no text is ever fabricated.
- **Cap-Table Legal Scope:** `computeCapTableIntelligence()` models share classes, ESOP top-ups, post/pre-money SAFEs, convertible notes with simple accrued interest, non-participating vs participating preferred liquidation preferences, and pari-passu downside pro-rata waterfalls. Complex multi-tranche senior/junior stacking, full-ratchet anti-dilution, or bespoke side-letter clauses require legal charter verification (explicitly disclaimed in every output and export).
- **Authentication Method:** Uses salted `scrypt` email/password + HMAC-SHA256 `HttpOnly` cookies. Enterprise SSO/SAML (Okta, Azure AD, Google Workspace SSO) is not yet wired.
- **WAF / Bot-Protected Monitor Targets:** Loop F external monitors never attempt to bypass Cloudflare, CAPTCHAs, or HTTP 403/429 walls; blocked targets are logged honestly as `blocked_waf`.
- **Single-Host Vercel Cron Cadence:** `vercel.json` is pinned to daily `0 6 * * *` to remain compatible with Vercel Hobby cron constraints; higher-frequency polling requires Vercel Pro or running `scripts/worker.mjs --poll=5000` on a persistent container/VM.
- **In-Memory Gateway Response Cache:** `modelGateway.ts` caches responses in-process per Node worker instance (not shared across serverless instances via Redis).
