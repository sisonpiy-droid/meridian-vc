# MeridianVC — Integrations, Section 32 Provider Center & Encrypted Vault (Ascension V4)

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/platform/providerConfig.ts`, `src/lib/platform/integrations.ts`, `src/lib/platform/openrouter.ts`, `src/lib/platform/crypto.ts`, `src/lib/vc/handoff.ts`, `/api/providers`, `/api/integrations`, `/api/webhook`, `/api/handoff/*`  
**Frontend Surfaces:** `ProviderCenterV4View.tsx` (Knowledge & Administration → Provider Center) & `IntegrationsView.tsx` (Webhooks & Sync)

## 1. Honest Connection Status Policy
MeridianVC's per-organisation Provider Center (`provider_configurations` table) and Integration Vault (`integrations` table) **never** display a green `connected` / `connected_verified` status without passing a live server-side HTTP verification probe via `safeFetchExternal()`. Every external provider defaults honestly to `not_configured` / `unconnected` with an explicit local fallback disclosure until valid customer credentials are supplied and verified (`ascension-v3-core.test.mjs` §2.6). Stored secrets are encrypted at rest with **AES-256-GCM** (`v1:<iv>:<tag>:<ciphertext>`) using `ASCENSION_ENCRYPTION_KEY` / `CREDENTIAL_ENCRYPTION_KEY`.

## 2. Active Zero-Credential Built-In Integrations (Verified Working Locally)
- **Native Binary Data-Room File Upload (`POST /api/deals/[id]/documents`):** Direct multipart upload and binary extraction of `.pdf`, `.xlsx`, `.pptx`, `.docx`, `.csv`, `.txt` — immediate fallback for DocSend, Google Drive, Box, and Carta exports.
- **Isolated External Founder Portal (`/founder-portal/[token]`):** Expiring HMAC invite links let founders upload requested files and answer diligence questionnaires securely without requiring Resend email or external VDR credentials.
- **Native Binary Institutional Exports (`/api/deals/[id]/export`, `/api/lp-reports/export`):** Generates verified `.docx`, `.pptx`, `.pdf`, and `.xlsx` files locally via `docx`, `pptxgenjs`, `pdf-lib`, and `exceljs`.
- **ThesisRadar <-> MeridianVC Cross-Product Handoff (`ascension-handoff-1.0`):** Idempotent packet ingestion (`POST /api/handoff/import`) and SSRF-hardened feedback forwarding (`POST /api/handoff/feedback`).
- **Outbound Signed Webhooks (`POST /api/webhook`):** HMAC-SHA256 signed payloads (`sha256=<hex>`), DNS-resolving SSRF guard, replay/idempotency tracking (`webhook_deliveries`), and dry-run mode.
- **Scheduled External URL Monitoring (`/api/monitor/tick` + `vercel.json`):** Daily cron (`0 6 * * *`) authenticated via `CRON_SECRET`; captures canonical text snapshots and line diffs with honest `blocked_waf` reporting on HTTP 403/429.

## 3. Section 32 Provider & Integration Catalog (`providerConfig.ts` & `integrations.ts`)

| Provider | Category | Auth Type | Live Verification Endpoint | Default Status Without Keys | Native Fallback Available |
|---|---|---|---|---|---|
| `openrouter` (Google-only default) | AI / LLM | `api_key` (Bearer) | `https://openrouter.ai/api/v1/key` | `not_configured` / `auth_error` | Deterministic local diligence, forensics, financial, cap-table & export engines |
| `tavily_search` / `exa_search` / `firecrawl` | Web Research | `api_key` | Provider live search/scrape probes | `not_configured` | SSRF-guarded direct HTTP fetch + public OpenAlex/CrossRef |
| `harmonic` / `tracxn` / `pitchbook` / `dealroom` | Market Data | `api_key` / Token | Licensed vendor API probes | `not_configured` | Authorised CSV/XLSX upload into Deal Room |
| `docsend` | Data Room | `manual_import` | No public scraping API | `manual_upload_only` | Native `.pdf`/`.pptx` upload + `/founder-portal/[token]` |
| `google_drive` / `box` | Data Room | `oauth2` | Drive / Box user probe | `unconnected` | Native multi-file binary upload + Founder Portal |
| `carta` | Cap Table | `oauth2` / `manual_import` | Enterprise partnership OAuth | `unconnected` | Native Carta CSV/XLSX cap-table import + 100% reconciler |
| `affinity` / `attio` / `hubspot` / `salesforce` | CRM | `api_key` / `oauth2` | `/auth/whoami`, `/v2/self`, `/crm/v3/objects/companies` | `unconnected` | Deal Room creation, ThesisRadar handoff, formula-safe CSV export |
| `resend` | Transactional Email | `api_key` | `https://api.resend.com/domains` | `not_configured` | Copyable signed expiring `/founder-portal/[token]` links |
| `slack` / `google_calendar` / `gong` | Collaboration | `webhook` / `oauth2` / `api_key` | Vendor `HEAD` / `/users` probes | `unconnected` | Signed outbound webhooks & `.docx`/`.txt` transcript upload |

## 4. LLM Gateway Policy (`OPENROUTER_API_KEY`)
- **Gateway Endpoint:** `https://openrouter.ai/api/v1/chat/completions` (`src/lib/platform/openrouter.ts`).
- **Default Enforced Policy:** Strictly `google/*` models pinned via `provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }`. Optional tenant-configured alternative AI adapters (`openai`, `anthropic`, `gemini_direct`) are explicitly opt-in via Provider Center.
- **Verified External Blocker:** Current environment `OPENROUTER_API_KEY` returned **HTTP 401** on OpenRouter. Supplying a valid OpenRouter key immediately activates live Google Gemini narrative enrichment; without it, all deterministic engines and binary exports execute 100% locally.
