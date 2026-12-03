# MeridianVC — Known Limitations & Honest External Blockers (Ascension V4)

**Last Verified:** 2026-12-03

## 1. Verified External Infrastructure & Credential Blockers
These items are external provisioning/credential dependencies — never silent mocks. MeridianVC surfaces each honestly across `GET /api/health`, `GET/POST /api/providers`, and **Provider Center** (`ProviderCenterV4View.tsx`).

1. **OpenRouter API Key (`OPENROUTER_API_KEY` returned HTTP 401):**
   - Live OpenRouter inference probes returned HTTP 401 in this environment.
   - Default Google-only routing (`google/*` models pinned to `google-vertex` / `google-ai-studio`, `allow_fallbacks: false`) is enforced in `src/lib/platform/openrouter.ts`.
   - **Impact:** Optional LLM narrative enrichment (Deal AI Assistant prose, Gemini follow-up commentary in Contradiction/Forensics, AI-Simulated IC commentary, Control Plane `core.synthesize` prose) falls back transparently to deterministic local outputs. All 20-check forensics, multi-format parsing, 11-role decision graph propagation, 17-capability pause/resume diligence, Fund Construction Lab, cap-table waterfalls, LP reporting, IC quorum voting, Institutional Memory 2.0, and binary DOCX/PPTX/PDF/XLSX exports operate 100% locally.
2. **Unprovisioned Production Neon PostgreSQL (`DATABASE_URL` not set):**
   - No live Neon PostgreSQL instance is provisioned yet (`docs/NEON_SETUP.md`).
   - All 48 normalized tables (`0002_ascension_v3_normalized.sql` + `0003_ascension_v4_intelligence.sql`), TLS `pg.Pool`, and `ASCENSION_STRICT_DB=1` fail-closed mode are implemented and tested (`ascension-v3-core.test.mjs` §2.4, `meridian-vc-v4.test.mjs` V4-10).
   - **Impact:** Local dev/test persists durably on normalized `node:sqlite` (`.ascension-data/meridian-vc.v3.sqlite`). Serverless production deployments without `DATABASE_URL` report `engine: "unconfigured-ephemeral-preview"` and `durableProduction: false`.
3. **Unconnected External VDR, Research, Market Data, Email & CRM Providers:**
   - Tavily, Exa, Firecrawl, Browserless, Harmonic, Tracxn, PitchBook, Dealroom, DocSend, Google Drive, Box, Carta, Affinity, Attio, HubSpot, Salesforce, Resend, Slack, Gong, and Google Calendar default honestly to `not_configured` / `unconnected` / `manual_upload_only` until customer keys pass live probes.
   - **Mitigation:** Native binary uploads (`.pdf`, `.xlsx`, `.pptx`, `.docx`, `.csv`, `.txt`) and copyable expiring HMAC `/founder-portal/[token]` URLs work immediately with zero external keys.

## 2. Functional & Technical Scope Boundaries
- **Scanned / Image-Only PDFs & Image-Only Slides:** `unpdf` and `jszip` extract embedded text and XML layers. Pages with `<15` characters or slides with `<5` characters report `scanned_or_unreadable` or `partial` honestly; no OCR engine is bundled and no text is ever fabricated.
- **No Silent FX Defaults:** Cross-currency comparisons refuse conversion and return `fx_reconciliation_required` unless an operator explicitly supplies a dated, approved FX assumption (`currencyPolicy.ts`).
- **Scenarios vs Forecasts:** Fund Construction Lab (`fundConstructionLab.ts`) generates strictly deterministic `hypothetical_scenario` models — never statistical Monte Carlo return forecasts or LP return guarantees.
- **Cap-Table Legal Scope:** Models share classes, ESOP top-ups, pre/post-money SAFEs, convertible notes, and non-participating/participating preferred waterfalls. Bespoke multi-tranche senior/junior stacking, full-ratchet anti-dilution, or side letters require legal charter verification (disclaimed in every output and export).
- **Authentication Method:** Uses salted `scrypt` email/password + HMAC-SHA256 `HttpOnly` cookies (plus expiring HMAC tokens for `/founder-portal/[token]`). Enterprise SSO/SAML (Okta, Azure AD, Google Workspace SSO) is not yet wired.
- **WAF / Bot-Protected Monitor Targets:** Loop F external monitors never attempt to bypass Cloudflare, CAPTCHAs, or HTTP 403/429 walls; blocked targets are logged honestly as `blocked_waf`.
- **Single-Host Vercel Cron Cadence:** `vercel.json` is pinned to daily `0 6 * * *`; higher-frequency polling requires Vercel Pro or running `scripts/worker.mjs --poll=5000` on a persistent worker host.
- **In-Memory Gateway Response Cache:** `modelGateway.ts` caches responses per Node worker instance (not shared across serverless instances via Redis).
