# MeridianVC — Integrations, Encrypted Vault & External Credentials Matrix

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/platform/integrations.ts`, `src/lib/platform/openrouter.ts`, `src/lib/platform/crypto.ts`, `src/lib/vc/handoff.ts`, `/api/integrations`, `/api/webhook`, `/api/handoff/*`

## 1. Honest Connection Status Policy
MeridianVC's per-organisation integration vault (`integrations` table) **never** shows a green `connected` status without passing a live server-side HTTP verification probe via `safeFetchExternal()`. Every provider defaults to `unconnected` until valid customer credentials are supplied and verified (`ascension-v3-core.test.mjs` §2.6). Stored secrets are encrypted at rest with **AES-256-GCM** (`v1:<iv>:<tag>:<ciphertext>`) using `CREDENTIAL_ENCRYPTION_KEY` (or `AUTH_SECRET`).

## 2. Active Built-In Integrations (Verified Working Locally)
- **Native Binary Data-Room File Upload (`POST /api/deals/[id]/documents`):** Direct multipart upload and binary extraction of `.pdf`, `.xlsx`, `.pptx`, `.docx`, `.csv`, `.txt` — serves as an immediate zero-credential fallback for DocSend, Google Drive, Box, and Carta exports.
- **Native Binary Institutional Exports (`/api/deals/[id]/export`, `/api/lp-reports/export`):** Generates real `.docx`, `.pptx`, `.pdf`, and `.xlsx` files locally via `docx`, `pptxgenjs`, `pdf-lib`, and `exceljs`.
- **ThesisRadar <-> MeridianVC Cross-Product Handoff (`ascension-handoff-1.0`):** Idempotent packet ingestion (`POST /api/handoff/import`) and SSRF-hardened feedback forwarding (`POST /api/handoff/feedback`).
- **Outbound Signed Webhooks (`POST /api/webhook`):** HMAC-SHA256 signed payloads (`sha256=<hex>`), DNS-resolving SSRF guard, replay/idempotency tracking (`webhook_deliveries`), and dry-run mode.
- **Scheduled External URL Monitoring (`/api/monitor/tick` + `vercel.json`):** Daily cron (`0 6 * * *`) authenticated via `CRON_SECRET` Bearer token; captures canonical text snapshots and line diffs with honest `blocked_waf` reporting on HTTP 403/429 or Cloudflare/CAPTCHA challenges.

## 3. External Provider Catalog (`src/lib/platform/integrations.ts`)

| Provider | Category | Auth Type | Live Verification Endpoint | Current Status Without Customer Keys | Native Fallback Available |
|---|---|---|---|---|---|
| `docsend` | Data Room | `manual_import` | Enterprise API token required | `unconnected` (manual upload fallback) | Native `.pdf` / `.pptx` upload |
| `google_drive` | Data Room | `oauth2` | OAuth2 Drive token required | `unconnected` (manual upload fallback) | Native multi-file upload |
| `box` *(VDR)* | Data Room | `oauth2` / manual | Customer Box OAuth required | `unconnected` (manual upload fallback) | Native multi-file upload |
| `carta` | Cap Table / VDR | `manual_import` | Enterprise partnership required | `unconnected` (manual import fallback) | Native CSV/XLSX cap-table import |
| `affinity` | CRM | `api_key` (Basic) | `https://api.affinity.co/auth/whoami` | `unconnected` | Deal-room manual creation & ThesisRadar handoff |
| `attio` | CRM | `api_key` (Bearer) | `https://api.attio.com/v2/self` | `unconnected` | Deal-room manual creation & ThesisRadar handoff |
| `hubspot` | CRM | `api_key` (Bearer) | `https://api.hubapi.com/crm/v3/objects/companies?limit=1` | `unconnected` | Webhook export + CSV |
| `salesforce` | CRM | `oauth2` | Instance URL + Bearer token | `unconnected` | Webhook export + CSV |
| `slack` | Messaging | `webhook` | Incoming Webhook URL `HEAD` check | `unconnected` | Outbound signed webhooks (`/api/webhook`) |
| `google_calendar` | Calendar | `oauth2` | OAuth2 Calendar token required | `unconnected` | Manual IC meeting brief generation |
| `gong` | Analytics | `api_key` | `https://api.gong.io/v2/users` | `unconnected` | Upload `.docx`/`.txt` call transcripts |
| `zendesk` / `freshdesk` / `intercom` / `pagerduty` | Helpdesk / Ops | `api_key` | Vendor `/me` or `/abilities` probes | `unconnected` | Manual intake / webhook delivery |

## 4. LLM Gateway Integration (`OPENROUTER_API_KEY`)
- **Gateway Endpoint:** `https://openrouter.ai/api/v1/chat/completions` (`src/lib/platform/openrouter.ts`).
- **Enforced Policy:** Strictly `google/*` models pinned via `provider: { only: ["google-vertex", "google-ai-studio"], allow_fallbacks: false }`.
- **Verified External Blocker:** Current environment `OPENROUTER_API_KEY` returned **HTTP 401** on OpenRouter. Supplying a valid OpenRouter key immediately activates live Google Gemini narrative enrichment (`google/gemini-3.7-flash`, `google/gemini-3.1-pro-preview`, `google/gemini-3.5-flash-lite`); without it, all deterministic parsing, contradiction checks, financial math, cap tables, LP reports, and binary exports execute 100% locally.
