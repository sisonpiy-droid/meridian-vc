# MeridianVC — Native Multi-Format Document Ingestion Specification

**Last Verified:** 2026-12-03  
**Implementation:** `src/lib/vc/documentIngestor.ts`, `src/app/api/deals/[id]/documents/route.ts`  
**Verification:** `test/meridian-vc-v3.test.mjs` (M2–M5 PASS)

## 1. Purpose & Design Guarantees
The Document Ingestion Engine converts real binary and plain-text VC data-room files into versioned `StoredDealDocument` records and separately stored, citation-backed `ExtractedDocumentFact` records without relying on external OCR SaaS or inventing text when pages are unreadable.

### Core Invariants
1. **Separate Document Versions from Extracted Facts:** Uploading a newer file with the same filename increments `version` (`maxVersion + 1`) while retaining prior document versions (`StoredDealDocument[]`) and tagging every `ExtractedDocumentFact` with `documentId` + `documentVersion`.
2. **Exact Source Location Citations:** Every segment and extracted fact preserves pinpoint provenance (`Page N`, `Slide N`, `SheetName!CellRef`, `Table N · Row M`, `Paragraph N`, `Row N`).
3. **Honest Unreadable / Empty Handling:** Zero-byte buffers return `extractionStatus: 'empty'`; scanned image-only PDFs (`<15` readable characters/page) or blank/image-only PPTX slides (`<5` chars) return `scanned_or_unreadable` or `partial` with explicit warnings — text is never fabricated.

## 2. Supported Formats & Binary Parsers

| Format | Extensions / MIME | Parser Library | Extracted Provenance | Special Handling |
|---|---|---|---|---|
| **PDF** | `.pdf`, `application/pdf` | `unpdf` (`extractText(..., { mergePages: false })`) | `Page N` | Detects pages with `<15` chars as unreadable/scanned |
| **XLSX / XLS** | `.xlsx`, `.xls`, `spreadsheetml` | `exceljs` (`workbook.xlsx.load`) | `SheetName!Row N` & exact `SheetName!A1` cell refs | Preserves cell `rawValue`, evaluated `result`, and raw Excel `=FORMULA` strings |
| **PPTX** | `.pptx`, `presentationml` | `jszip` (`ppt/slides/slideN.xml` + `ppt/notesSlides/notesSlideN.xml`) | `Slide N` | Extracts `<a:p>`/`<a:t>` paragraphs plus `[Speaker Notes]` XML |
| **DOCX** | `.docx`, `wordprocessingml` | `jszip` (`word/document.xml`) | `Table N · Row M`, `Paragraph N` | Extracts Word tables (`<w:tbl>`/`<w:tr>`/`<w:tc>`) separately before paragraphs (`<w:p>`) |
| **CSV / TSV** | `.csv`, `.tsv`, `text/csv` | Built-in RFC-4180 quoted CSV/TSV parser | `CSV!Row N` | Respects quoted delimiters and escaped quotes |
| **TXT** | `.txt`, fallback | UTF-8 decoder | `Line N` | Plain-text notes, transcripts, emails |

## 3. Document Categorization & Metric Extraction
- **Document Categories (`DealDocCategory`):** `pitch_deck`, `financial_model`, `management_accounts`, `founder_update`, `cap_table`, `historical_memo`, `diligence_report`, `reference_note`, `other` (inferred from filename + format unless explicitly supplied).
- **Extracted Metric Categories (`FinancialMetricCategory`):** `revenue`, `revenue_growth`, `arr`, `gmv`, `gross_margin`, `cash_burn`, `runway`, `profitability`, `customer_count`, `retention`, `channel_economics`.
- **Currency & Unit Normalization (`normalizeMonetaryAmount`):**
  - Supports `USD`, `INR`, `EUR`, `GBP` (default FX: `DEFAULT_FX_INR_PER_USD = 84.0`, `EUR = 1.08 USD`, `GBP = 1.27 USD`).
  - Converts `B/Bn` (`*1000`), `M/Mn/MM` (`*1`), `Cr/Crore` (`*10M INR`), `L/Lac/Lakh` (`*0.1M INR`), and `K/Thousand` (`/1000`) into canonical `usdMillions` and `inrCrores`.
- **Period Classification (`PeriodKind`):** `fy`, `cy`, `run_rate`, `ltm`, `quarter`, `monthly`, `point_in_time`, `unspecified`.

## 4. API Contract (`GET/POST /api/deals/[id]/documents`)
- **Auth:** `GET` enforces tenant + `restrictedRoomId` access; `POST` requires `analyst` role or higher.
- **Inputs:** Supports both `multipart/form-data` (fields `file`/`files`, optional `docCategory`, `currencyHint`, `periodHint`) and JSON (`fileName` + `contentBase64` or `contentText`, or `files[]` batch).
- **Post-Ingest Side Effects:**
  1. Persists `StoredDealDocument` + `ExtractedDocumentFact[]` into `domain_records` (`vc_deal_room`).
  2. Automatically runs `runContradictionEngine()` across the latest version of each uploaded filename while preserving prior human contradiction resolutions.
  3. Refreshes unedited (`version === 1`) IC memo sections without overwriting human edits (`version > 1`).
  4. Persists verifiable `EvidenceRecord` rows (`verified_fact` for `financial_model`/`management_accounts`, `founder_provided` for decks/notes) into `evidence_ledger` and appends an immutable `audit_logs` record.
