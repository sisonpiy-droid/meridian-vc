# MeridianVC — Live Acceptance Test Protocol (Project Ascension V4)

This document specifies the exact verification commands and live end-to-end journey to execute **after** supplying external credentials (`DATABASE_URL` on Neon, valid `OPENROUTER_API_KEY`, and optional `TAVILY_API_KEY`). Until those external credentials are provisioned and live runs succeed, Neon cloud durability and live LLM narrative enrichment remain honestly classified as **Implemented, awaiting external credentials**.

---

## 1. Prerequisites

Export the essential credentials locally or in a dedicated staging environment (NEVER commit `.env.local`):

```bash
export DATABASE_URL="postgresql://<user>:***@<neon-host>/meridian_vc_prod?sslmode=require"
export ASCENSION_STRICT_DB=1
export AUTH_SECRET="$(openssl rand -hex 32)"
export ASCENSION_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export CREDENTIAL_ENCRYPTION_KEY="$(openssl rand -hex 32)"
export OPENROUTER_API_KEY="<valid-openrouter-key>"
export TAVILY_API_KEY="<valid-tavily-key>"
```

---

## 2. Step 1 — Neon Migration, Automated Suite & Health Verification

```bash
cd C:/Users/sison/Desktop/coding/meridian-vc
npm run db:migrate
npx tsc --noEmit
npm test
npm run build
```

Verify live endpoints after starting the server:
- `GET /api/health` → `databaseStatus.engine === "postgresql"`, `durableProduction === true`, both `0002_ascension_v3_normalized` and `0003_ascension_v4_intelligence` applied.
- `POST /api/providers` with `{"providerKey": "openrouter"}` → `status === "connected_verified"`.
- `POST /api/providers` with `{"providerKey": "tavily_search"}` → `ok === true`.

---

## 3. Step 2 — End-to-End MeridianVC V4 Institutional User Journey

1. **Empty-Workspace Onboarding:** Open MeridianVC (`/`), register a fresh fund organisation, and confirm `0` active deal rooms, `0` fictional portfolio holdings, `0` fabricated hours-saved, and clean Section 29 4-group navigation (`Deals`, `Research & Decisions`, `Portfolio`, `Knowledge & Administration`).
2. **Deal Room & Handoff Import:** Open **Deals → Deal Rooms**; create a new Deal Room OR paste a ThesisRadar `ascension-handoff-1.0` packet via **ThesisRadar Handoff**. Confirm all 10 tabs render without horizontal overflow.
3. **Multi-Format Upload & Epistemic Verification Discipline:** In **Documents**, upload a real `.pdf` pitch deck and `.xlsx` management P&L. Confirm:
   - Exact `Page N` and `Sheet!Cell` provenance citations appear.
   - Management accounts are labeled `company_reported_information` and `self_reported_unverified` (NEVER `independently_verified`).
   - Native currency (`INR` or `USD`) is preserved with zero hardcoded FX conversion.
4. **20-Check Financial Forensics & Explicit FX Policy:** Open **Contradictions & Forensics** (or **Research & Decisions → Financial Forensics**). Run the 20-check analysis with mismatched reporting currencies and verify `fx_reconciliation_required` surfaces until a dated, user-approved FX assumption is explicitly entered. Inspect the 8-Dimension Financial Quality Assessment and non-accusatory taxonomy badges.
5. **17-Capability Dynamic Autonomous Diligence (Pause & Incremental Resume):** In **Diligence (17-Cap)**, click **Plan & Run 17 Capabilities**. Confirm capabilities with satisfied documents complete while missing-schedule capabilities pause cleanly (`paused_missing_docs`) and generate targeted Founder Portal request drafts.
6. **External Founder Portal Isolation (`/founder-portal/[token]`):** Open **Deals → Founder Data Portal**, create a diligence request, and issue an expiring HMAC invite link. Open `/founder-portal/<token>` in an incognito browser session:
   - Confirm ONLY requested documents, questionnaires, deadlines, and upload controls are visible.
   - Confirm ZERO internal IC memos, scores, hypotheses, contradictions, or partner votes are fetched or rendered.
   - Upload a response file/answer as the founder and confirm `triggeredCapabilities` returns cleanly.
   - Return to the Deal Room **Diligence (17-Cap)** tab and click **Incremental Resume** — verify ONLY newly unblocked capabilities run without re-executing completed ones.
7. **11-Role Investment Decision Graph & Propagation:** Open **Hypotheses & Graph** (or **Research & Decisions → Decision Graph**). Add a hypothesis + supporting observation, then supersede an assumption and inspect the generated downstream `revision_proposals` with historical versions intact.
8. **Editable Memo Studio, Single-Snapshot Exports & Human IC Quorum:** Edit a section in **Memo**, download `.docx`, `.pptx`, `.pdf`, and `.xlsx` from **Overview/Memo** confirming identical figures, then open **IC Governance**:
   - Generate non-binding **AI-Simulated IC Perspectives** (explicitly labeled `NON-BINDING · CANNOT VOTE OR APPROVE`).
   - Cast binding Human Partner votes against the IC Roster, verify recusal blocks voting, verify `aiAutonomousApprovalPermitted: false`, and record a binding quorum decision.
9. **Fund Construction Lab, Institutional Memory 2.0 & Portfolio Interventions:**
   - Open **Portfolio → Fund Construction Lab**, adjust cheque sizes/reserves/power-law scenarios, confirm every output is explicitly labeled `hypothetical_scenario` (not a forecast).
   - Open **Knowledge & Administration → Institutional Memory 2.0**, explore the 6-type knowledge graph, and test anti-hindsight Q&A (confirming `insufficient_data` guard on topics absent from firm memory).
   - Open **Portfolio → Interventions & Drift**, propose an intervention, approve as Partner+, complete, and record an observed outcome while verifying `reporting_missing` is never classified as `thesis_drift`.
10. **Provider Center Honesty Check:** Open **Knowledge & Administration → Provider Center** and verify unconnected providers display honest `not_configured` / fallback states until real credentials pass live HTTP verification.
