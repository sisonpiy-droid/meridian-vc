# MeridianVC — Security, Privacy, Cryptography & Tenant Isolation

**Last Verified:** 2026-12-03  
**Verified By:** `test/ascension-v3-core.test.mjs` (§2.6, §3.0), `test/meridian.test.mjs` (#13, #14, #18–20), `test/meridian-vc-v3.test.mjs` (M1, M9, M10)

## 1. Authentication & Session Hardening (`src/lib/platform/auth.ts`)
- **Password Storage:** Per-user random salt with `crypto.scryptSync` and timing-safe verification (`crypto.timingSafeEqual`). Passwords require minimum length `>= 8`.
- **Signed Session Cookies:** `ascension_sid_meridian_vc` signed via HMAC-SHA256 (`AUTH_SECRET`), `HttpOnly`, `SameSite=Lax`, `Secure` in production, 7-day TTL. Raw tokens are never stored in the database; only SHA-256 `token_hash` is persisted in `sessions`.
- **Zero Anonymous Privilege Escalation:** Unauthenticated requests always resolve to `authMode: 'anonymous-guest'`, `role: 'viewer'`, `restrictedRoomIds: []` (verified in `ascension-v3-core.test.mjs` §2.6). All mutating endpoints enforce `assertAuthenticated()` or `assertRole(principal, 'analyst' | 'partner' | 'admin')`.
- **Scheduler Auth:** Cron/worker endpoints (`/api/monitor/tick`, `/api/worker/tick`) verify `Authorization: Bearer <CRON_SECRET>` using `crypto.timingSafeEqual` (`isAuthorizedSchedulerRequest`).

## 2. Multi-Tenant Isolation & Restricted Room ACLs
- **Server-Resolved Tenant Scope:** Every SQL query and state lookup filters strictly by server-resolved `principal.orgId` (`organisations`, `domain_records`, `agent_runs`, `evidence_ledger`, `memory_items`, `entities`, `integrations`, `audit_logs`).
- **Role Hierarchy:** `admin > partner > analyst > viewer`.
  - `analyst`: Create deal rooms, upload documents, resolve contradictions, edit IC memo sections, import institutional memory, submit portfolio reports, launch control-plane runs.
  - `partner`: Invite org members, configure Fund IC policy, issue memo change requests, cast binding human IC votes (if on `icRoster` and not recused), record binding IC decisions, approve/reject gated control-plane runs.
  - `admin`: All partner permissions plus org data export and admin-confirmed purge.
- **Restricted Room ACLs (`restrictedRoomId`):** Confidential deal rooms, evidence claims, and historical institutional memory entries tagged with e.g. `room_ic_confidential` or `room_board_sensitive` are strictly filtered out of API responses, hybrid memory searches, precedent retrieval, and binary exports for any principal whose `restrictedRoomIds` lacks that room ID (verified in `meridian.test.mjs` #20, `ASC-11`, `meridian-vc-v3.test.mjs` M10).

## 3. Cryptography, CSRF & Webhook Integrity (`src/lib/platform/crypto.ts`)
- **At-Rest Integration Secret Encryption:** `encryptSecretJson()` / `decryptSecretJson()` use **AES-256-GCM** with random 96-bit IVs, 128-bit auth tags, and versioned keys (`v1` / `v2` via `CREDENTIAL_ENCRYPTION_KEY` / `CREDENTIAL_ENCRYPTION_KEY_V2`, falling back to `AUTH_SECRET`).
- **Webhook HMAC Signing & Verification:** `signWebhookPayload()` / `verifyWebhookSignature()` enforce `sha256=<hex>` HMAC signatures with `crypto.timingSafeEqual`; `webhook_deliveries` enforces `UNIQUE (org_id, provider, event_id)` replay protection.
- **Same-Origin CSRF Guard:** `verifySameOriginRequest()` blocks cross-origin state-changing browser requests (`Origin` host must match `Host` header), paired with `SameSite=Lax` cookies and per-session `csrf_token`.

## 4. SSRF Protection (`src/lib/platform/ssrf.ts`)
`assertSafeExternalUrl()` and `safeFetchExternal()` guard every outbound fetch (external monitors, research step handlers, integration verification probes, ThesisRadar feedback webhooks, live scraper):
- Permits `http:` and `https:` only (blocks `file://`, `ftp://`, `gopher://`, etc.).
- Blocks `localhost`, `*.local`, `*.internal`, `*.localhost`, `169.254.169.254`, `metadata.google.internal`, `100.100.100.200`, `0.0.0.0`, `::1`.
- Performs live `dns.lookup(host, { all: true })` before fetching and blocks IPv4 loopback (`127/8`), RFC1918 (`10/8`, `172.16/12`, `192.168/16`), link-local (`169.254/16`), CGNAT (`100.64/10`), multicast/reserved (`>=224`), IPv6 ULA (`fc/fd`), link-local (`fe80:`), and IPv4-mapped IPv6 (`::ffff:`).
- Re-validates the final `res.url` after redirects to stop redirect-to-metadata attacks and enforces a 350KB default byte cap + abort timeout.

## 5. Output Sanitization, Prompt-Injection Isolation & HTTP Headers
- **Untrusted Data Isolation:** Uploaded PDF/XLSX/PPTX/DOCX/CSV payloads and external web pages are parsed as inert data; they cannot invoke tools or override IC governance policies.
- **Export Sanitization:** HTML exports escape XSS payloads; CSV exports neutralize spreadsheet formula injection (`=`, `+`, `-`, `@`); binary PDF/DOCX/PPTX/XLSX serializers sanitize text streams.
- **Security Headers (`next.config.ts`):** `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **Auditability & Data Lifecycle:** Every auth event, document ingest, IC vote/decision, memory import, monitor poll, and run transition appends an immutable row to `audit_logs`. Org export (`GET /api/org?export=1`) and confirmed purge (`DELETE /api/org?confirm=PURGE_ORG_DATA`) are supported.
