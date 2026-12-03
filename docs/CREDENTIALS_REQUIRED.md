# MeridianVC — Credentials & External Services Required (Project Ascension V4)

No API keys or database credentials are hardcoded or committed anywhere in `meridian-vc`. MeridianVC operates deterministically offline on normalized local SQLite (`node:sqlite`, 48 tables) today; supplying the credentials below activates live Neon PostgreSQL cloud durability, live Google Gemini LLM synthesis via OpenRouter, live web research adapters, and optional licensed VC stack integrations without architectural changes.

---

## 1. Essential Credentials (Required for Full Production & Live AI Synthesis)

| Provider | Environment Variable(s) | Required Permission / Scope | Dependent Features | Configuration & Verification |
|---|---|---|---|---|
| **Neon Serverless PostgreSQL** | `DATABASE_URL`, `ASCENSION_STRICT_DB=1`, `PG_POOL_MAX=8` | Read/Write DDL + DML on dedicated Neon DB with SSL | Durable multi-tenant storage across all 48 normalized tables (`0002` + `0003`), persistent worker checkpoints, audit trails | Set in Vercel + worker host, run `npm run db:migrate`, verify `GET /api/health` returns `engine: "postgresql"` & `durableProduction: true`. |
| **Platform Auth & Crypto** | `AUTH_SECRET`, `ASCENSION_ENCRYPTION_KEY`, `CREDENTIAL_ENCRYPTION_KEY`, `CRON_SECRET`, `WORKER_SECRET` | Random >= 32-byte hex strings (`openssl rand -hex 32`) | Signed `HttpOnly` session cookies, AES-256-GCM integration vault, HMAC Founder Portal invite tokens (`/founder-portal/[token]`), authenticated cron/worker ticks | Set in Vercel + worker host; verify `GET /api/auth/me` & `GET /api/health` report configured secrets. |
| **OpenRouter (Google-Only Default)** | `OPENROUTER_API_KEY` | Active OpenRouter key with access to `google/*` models (`google/gemini-3.7-flash`, `google/gemini-3.1-pro-preview`) pinned to `google-vertex` / `google-ai-studio` | Live AI Deal Room assistant synthesis, adversarial IC commentary enrichment, institutional memory Q&A prose | Configure in env or **Provider Center** (`POST /api/providers` with `providerKey: "openrouter"`), verifying `status: "connected_verified"`. |
| **Tavily Web Research API** | `TAVILY_API_KEY` | Web search & content extraction tier | Live external competitor, market, and customer verification during autonomous diligence runs | Configure via env or `POST /api/providers` (`providerKey: "tavily_search"`). |

---

## 2. Optional Credentials (Enhanced Research, Licensed Registries & VC Stack Integrations)

| Provider | Environment Variable(s) | Required Permission / Scope | Dependent Features | Fallback When Unconnected |
|---|---|---|---|---|
| **Exa Neural Search** | `EXA_API_KEY` | Neural search & contents API | Semantic startup/competitor & regulatory discovery | Tavily + public OpenAlex/CrossRef/SEC EDGAR adapters. |
| **Firecrawl** | `FIRECRAWL_API_KEY` | Permitted public URL markdown extraction | Clean pricing-page & product-page text extraction | SSRF-guarded direct HTTP HTML extractor (`safeFetchExternal`). |
| **Browserless** | `BROWSERLESS_URL`, `BROWSERLESS_TOKEN` | Headless Chromium render for permitted public JS pages (never CAPTCHA/paywall bypass) | JS-heavy public storefront extraction | Honest `js_render_required` / `blocked_waf` status disclosure. |
| **GitHub API** | `GITHUB_TOKEN` | Public read-only PAT (5,000 req/hr) | Tech/AI startup engineering velocity (software verticals only) | Unauthenticated 10 req/min tier. |
| **Harmonic** | `HARMONIC_API_KEY` | Enterprise startup & founder graph API | Founder background & stealth hiring diligence enrichment | Public discovery + CSV/JSON upload. |
| **Tracxn** | `TRACXN_API_TOKEN` | Licensed API v2.2 read token | India/global micro-sector comps & financing rounds | Authorised Tracxn CSV/XLSX upload into Deal Room. |
| **PitchBook** | `PITCHBOOK_API_KEY` | Enterprise API / Data Feed license | Private comps, exits, financing histories | Authorised PitchBook XLSX/CSV upload into Deal Room. |
| **Dealroom** | `DEALROOM_API_KEY` | REST API read key | European startup taxonomy & rounds | Structured CSV/JSON upload. |
| **Affinity CRM** | `AFFINITY_API_KEY` | Lists/Organizations/Notes API | Pipeline sync & warm-intro tracking | Formula-hardened Affinity CSV export/import + Deal Room creation. |
| **Attio CRM** | `ATTIO_API_KEY` | Records & Lists read/write | Pipeline & company sync | Structured JSON/CSV export. |
| **HubSpot CRM** | `HUBSPOT_ACCESS_TOKEN` | `crm.objects.companies` & `deals` | CRM sync | HubSpot JSON/CSV export + signed webhooks. |
| **Google Drive / Box** | `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` / `BOX_CLIENT_ID`, `BOX_CLIENT_SECRET` | Read-only scoped to user-selected deal folders | Direct VDR folder ingestion | Native binary upload (`.pdf`, `.xlsx`, `.pptx`, `.docx`, `.csv`) + `/founder-portal/[token]`. |
| **Carta** | `CARTA_CLIENT_ID`, `CARTA_CLIENT_SECRET` | Partner-approved OAuth | Automated portfolio cap-table & SAFE sync | Native Carta CSV/XLSX cap-table upload + 100% ownership reconciler. |
| **Resend (Email)** | `RESEND_API_KEY` | Transactional email send | Automated Founder Portal invite delivery & thesis drift alerts | Copyable signed expiring `/founder-portal/[token]` URLs + downloadable briefs. |
| **Alternative AI Providers** | `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` | Provider model access | Optional tenant-selected alternative LLM adapters in Provider Center | Google-only OpenRouter default + deterministic local fallback. |
| **Cross-Product Handoff** | `THESIS_RADAR_URL`, `MERIDIAN_VC_URL`, `ASCENSION_HANDOFF_SECRET` | Shared HMAC signing secret between ThesisRadar and MeridianVC | Signed bidirectional Ascension Handoff 1.0 sync & feedback loop | JSON packet import (`POST /api/handoff/import`). |

> **Honest Note on DocSend:** DocSend does not expose a general public deck-scraping API. MeridianVC explicitly marks DocSend as authorised document-upload only (upload PDF/PPTX into the Deal Room or via the isolated Founder Data Portal) and never attempts to bypass gated viewer links.
