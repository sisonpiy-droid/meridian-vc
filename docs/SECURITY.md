# MeridianVC — Security, Privacy, Cryptography, Founder Portal Isolation & Tenant ACLs (Ascension V4)

**Last Verified:** 2026-12-03  
**Verified By:** `test/ascension-v3-core.test.mjs` (§2.6, §3.0), `test/meridian.test.mjs` (#13, #14, #18–20), `test/meridian-vc-v3.test.mjs` (M1, M9, M10), `test/meridian-vc-v4.test.mjs` (V4-5, V4-8, V4-9, V4-10)

## 1. Authentication & Session Hardening (`src/lib/platform/auth.ts`)
- **Password Storage:** Per-user random salt with `crypto.scryptSync` and timing-safe verification (`crypto.timingSafeEqual`). Passwords require minimum length `>= 8`.
- **Signed Session Cookies:** `ascension_sid_meridian_vc` signed via HMAC-SHA256 (`AUTH_SECRET`), `HttpOnly`, `SameSite=Lax`, `Secure` in production, 7-day TTL. Only SHA-256 `token_hash` is persisted in `sessions`.
- **Zero Anonymous Privilege Escalation:** Unauthenticated visitors always resolve to `authMode: 'anonymous-guest'`, `role: 'viewer'`, `restrictedRoomIds: []`. All mutating endpoints enforce `assertAuthenticated()` or `assertRole(principal, 'analyst' | 'partner' | 'admin')`.
- **Scheduler Auth:** Cron/worker endpoints (`/api/monitor/tick`, `/api/worker/tick`) verify `Authorization: Bearer <CRON_SECRET>` using `crypto.timingSafeEqual`.

## 2. Multi-Tenant Isolation, Role Hierarchy & Restricted Room ACLs
- **Server-Resolved Tenant Scope:** Every SQL query and API handler filters strictly by server-resolved `principal.orgId` across all 48 normalized tables.
- **Role Hierarchy:** `admin > partner > analyst > viewer`.
  - `analyst`: Create deal rooms, upload documents, run forensics/diligence plans, issue Founder Portal requests/invites, edit IC memo sections, propose portfolio interventions, import institutional memory.
  - `partner`: Invite org members, configure Fund IC policy, cast binding human IC votes (if on `icRoster` and not recused), record binding IC decisions, **approve portfolio interventions** (`proposed -> approved`), approve/reject gated Control Plane runs.
  - `admin`: All partner permissions plus org data export and admin-confirmed purge.
- **Restricted Room ACLs (`restrictedRoomId`):** Confidential deal rooms, evidence claims, and Institutional Memory 2.0 entries/Q&A tagged with e.g. `room_ic_confidential` are strictly withheld from any principal lacking that room ID (verified in `meridian.test.mjs` #20, `M10`, `V4-8`).

## 3. External Founder Portal Security Boundary (`founderPortalV4.ts`, `/founder-portal/[token]`)
- **Expiring HMAC-Signed Tokens:** External founder invite links carry HMAC-SHA256 signed tokens with explicit expiration timestamps (`expiresAt`) and instant server-side revocation (`action: 'revoke_invite'`).
- **Strict Internal-IC Visibility Isolation (Verified in `meridian-vc-v4.test.mjs` V4-5):**
  - `/founder-portal/[token]` renders in a standalone Next.js route completely decoupled from `MeridianApp` and investor cookies.
  - `GET/POST /api/founder-portal/[token]` returns `portalScope: 'founder_external_isolated'` containing **exclusively** open diligence requests, questionnaires, deadlines, and the founder's own submission history.
  - Internal IC memos, partner votes, AI perspectives, contradiction analyses, deal scores, decision-graph hypotheses, and other tenants/deals are NEVER queried into the founder response payload.
- **Submission Validation:** Enforces file type/size checks and treats all uploaded files and written answers strictly as untrusted data (`founder_reported_information` / `self_reported_unverified`).

## 4. Cryptography, CSRF & Webhook Integrity (`src/lib/platform/crypto.ts`)
- **At-Rest Secret Encryption:** `encryptSecretJson()` / `decryptSecretJson()` use **AES-256-GCM** with random 96-bit IVs, 128-bit auth tags, and versioned keys (`ASCENSION_ENCRYPTION_KEY` / `CREDENTIAL_ENCRYPTION_KEY`).
- **Webhook HMAC Signing & Replay Protection:** `signWebhookPayload()` / `verifyWebhookSignature()` enforce `sha256=<hex>` timing-safe signatures; `webhook_deliveries` enforces `UNIQUE (org_id, provider, event_id)`.
- **Same-Origin CSRF Guard:** `verifySameOriginRequest()` blocks cross-origin state-changing requests (`Origin` host must match `Host` header), paired with `SameSite=Lax` cookies and per-session `csrf_token`.

## 5. SSRF Protection, Client Bundle Safety & HTTP Headers
- **DNS-Resolving SSRF Guard (`src/lib/platform/ssrf.ts`):** Permits `http:` / `https:` only; blocks `localhost`, `*.local`, `*.internal`, `169.254.169.254`, `metadata.google.internal`, RFC1918, CGNAT, IPv6 ULA/link-local, and re-validates post-redirect URLs with byte caps and timeouts.
- **Zero Server/Node Leakage into Client Bundles (`V4-10`):** Zero `node:*` imports exist anywhere under `src/components/` or client-safe math modules (`currencyPolicy.ts`, `financialStudio.ts`, `fundConstructionLab.ts`).
- **Output Sanitization & OWASP Headers (`next.config.ts`):** Escaped HTML exports, formula-injection neutralized CSVs, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
- **Auditability & Data Lifecycle:** Every auth, document, forensics, decision-graph, founder-portal, IC vote, intervention, and provider event appends to immutable `audit_logs`. Supports org export (`GET /api/org?export=1`) and confirmed purge (`DELETE /api/org?confirm=PURGE_ORG_DATA`).
