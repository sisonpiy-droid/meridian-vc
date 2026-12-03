# MeridianVC — Permission-Aware Institutional Investment Memory Specification

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/vc/institutionalMemory.ts`, `src/lib/platform/memory.ts`, `src/app/api/institutional-memory/route.ts`, `src/app/api/memory/route.ts`  
**Verification:** `test/meridian-vc-v3.test.mjs` (M10–M12 PASS), `test/meridian.test.mjs` (#19–20, #22 PASS), `ASC-11`–`ASC-13` PASS

## 1. Institutional Purpose & Anti-Hindsight Immutability
Venture funds lose compounding judgment when past pass memos, IC debates, diligence blind spots, and post-mortems live in disconnected folders or get rewritten with hindsight bias. MeridianVC provides a dual-indexed institutional memory system combining:
1. **VC Institutional Investment Archive (`src/lib/vc/institutionalMemory.ts`):** Purpose-built archive for historical memos, rejected deals, IC decisions, diligence reports, and founder notes (`domain_records`, `record_type = 'institutional_memory_entry'`).
2. **4-Layer Platform Memory & Entity Graph (`src/lib/platform/memory.ts`):** Cross-workflow `working`, `episodic`, `semantic`, and `procedural` layers (`memory_items`, `entities`, `entity_edges`) with canonical entity deduplication and TF-IDF hybrid retrieval.

### Non-Negotiable Immutability Rule
- Every `InstitutionalMemoryEntry` stores `originalDecisionVerbatim` and `immutableOriginal: true`.
- `appendMemoryAnnotation()` appends dated `InstitutionalMemoryAnnotation` entries (`addedBy`, `addedAt`, `outcomeUpdate`, `lessonLearned`) **without ever mutating or paraphrasing `originalDecisionVerbatim`**.
- Platform `memory_items` mirror the same immutability model via `superseded_by` lineage links.

## 2. Historical Artifact Import (`POST /api/institutional-memory`)
Supports both **multipart file upload** (reusing `ingestDocumentBuffer()` to parse historical `.docx`, `.pdf`, `.pptx`, `.xlsx`, `.csv`, `.txt` memos) and **structured JSON import** (`analyst+` role required):
- **Artifact Types (`HistoricalArtifactType`):** `historical_memo`, `rejected_deal`, `ic_decision`, `diligence_report`, `founder_note`.
- **Outcome Tags:** `invested | passed | deferred | exited | written_off | unknown`.
- **Automatic Structured Signal Extraction (`extractStructuredSignalsFromText`):** If explicit arrays are not supplied, deterministically extracts up to 5 entries each for:
  - `keyAssumptionsAtEntry` (lines matching underwrote/assumed/projected/thesis)
  - `diligenceBlindSpots` (lines matching blind spot/missed/overlooked/failed to verify/omitted)
  - `underestimatedRisks` (lines matching risk/underestimated/erosion/churn/burn/fraud/concentration/regulatory)
  - `sectorLearnings` (lines matching lesson/learning/takeaway/playbook/always verify)
- **Dual Persistence & Audit:** Writes to `domain_records`, mirrors an `episodic` or `procedural` record into `memory_items` with the identical `restrictedRoomId`, and appends an `institutional_memory.imported` audit log entry.

## 3. Strict Tenant & Restricted-Room ACL Enforcement
- Every read (`listInstitutionalMemory`, `retrieveInstitutionalPrecedents`) and annotation (`appendMemoryAnnotation`) executes through `listDomainRecords()` / `getDomainRecord()`, which enforces `canPrincipalAccessRecord(principal, record)`:
  1. `record.orgId === principal.orgId` (0% cross-tenant leakage).
  2. If `record.restrictedRoomId` is set (e.g., `room_ic_confidential`), `principal.restrictedRoomIds` MUST contain that room ID.
- Import itself checks room access up front and rejects unauthorized room tagging with HTTP `403 FORBIDDEN`.
- Verified in `meridian-vc-v3.test.mjs` M10: an org owner holding `room_ic_confidential` retrieves both public-to-org and confidential IC pass records (`totalAccessibleEntries = 2`), while a junior analyst without that room sees only non-restricted records (`totalAccessibleEntries = 1`) and never sees the confidential entry in `similarPastDeals`.

## 4. Precedent Retrieval Contract (`GET /api/institutional-memory?query=...&sector=...`)
`retrieveInstitutionalPrecedents()` tokenizes query + sector (filtering stop words), scores accessible entries by matched keyword count (`+14/term`), sector match (`+25`), company name match (`+35`), and presence of recorded blind spots/risks (`+5`), capped at `100`, and returns:
- `totalAccessibleEntries`
- `similarPastDeals[]` (`entry`, `relevanceScore`, `matchedTerms`, `matchReason`)
- Aggregated `historicalAssumptions[]`, `commonDiligenceBlindSpots[]`, `underestimatedRisks[]`, and `sectorLearnings[]` (including `[Post-Decision Annotation]` lessons).
- Automatically invoked by `vc.run_deep_diligence`, `vc.prepare_ic_memo`, and `generate_ai_perspectives` so historical lessons surface directly inside new deal diligence.
