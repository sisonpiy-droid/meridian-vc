// MeridianVC — Project Ascension V3
// Native Multi-Format Document Ingestion Engine
// Real binary parsing via unpdf (PDF), exceljs (XLSX), jszip (PPTX & DOCX), CSV, and TXT.
// Preserves exact page / slide / cell (e.g. P&L!C12) citations, separates versioned documents
// from extracted facts, and reports scanned/unreadable/empty content honestly without inventing text.

import { dropUnprovenExpenses, keepGroupAccounts, readPdfPage, untrustedColumns, type PdfText } from './pdfAccounts';
import { slideText, wordsToBlocks, type Block } from './slideLayout';
import { LABELS, fiscalYearOf, quarterOf, pairSlideLines, readFigures, readPeriodColumns, type ReadFigure } from './figureReader';
import { hexId, sha256Hex } from '@/lib/ids';
import {
  classifyExtractedDocumentEvidence,
  type EpistemicClassV4,
  type ExtractionAccuracy,
  type VerificationStatus,
} from '@/lib/platform/evidenceClass';
import {
  buildNativeMonetaryAmount,
  convertCurrencyWithPolicy,
  resolveExplicitFxMultiplier,
  type CurrencyConversionStatus,
  type FxPolicy,
  type NativeMonetaryAmount,
} from './currencyPolicy';

export type DocumentFormat = 'pdf' | 'xlsx' | 'pptx' | 'docx' | 'csv' | 'txt';

export type DocumentOrigin =
  | 'audited_statutory_filing'
  | 'bank_statement_or_tax_registry'
  | 'third_party_customer_evidence'
  | 'management_accounts_pnl'
  | 'founder_spreadsheet'
  | 'pitch_deck'
  | 'market_research_report'
  | 'user_assumption';

export type DealDocCategory =
  | 'pitch_deck'
  | 'financial_model'
  | 'management_accounts'
  | 'founder_update'
  | 'cap_table'
  | 'historical_memo'
  | 'diligence_report'
  | 'reference_note'
  | 'other';

export type ExtractionStatus =
  | 'extracted'
  | 'partial'
  | 'scanned_or_unreadable'
  | 'empty'
  | 'error';

export type SupportedDocCurrency = 'USD' | 'INR' | 'EUR' | 'GBP' | 'SGD' | 'AED' | 'JPY';

export type FinancialMetricCategory =
  | 'revenue'
  | 'revenue_growth'
  | 'arr'
  | 'gmv'
  | 'gross_margin'
  | 'cash_burn'
  | 'runway'
  | 'profitability'
  | 'customer_count'
  | 'retention'
  | 'channel_economics';

export type PeriodKind =
  | 'fy'
  | 'cy'
  | 'run_rate'
  | 'ltm'
  | 'quarter'
  | 'monthly'
  | 'point_in_time'
  | 'unspecified';

export interface ExtractedCell {
  sheet: string;
  address: string;
  cellRef: string; // e.g. "P&L!C12"
  row: number;
  col: number;
  rawValue: string | number | boolean | null;
  formula?: string;
  displayText: string;
}

export interface ExtractedDocumentSegment {
  segmentIndex: number;
  kind: 'page' | 'slide' | 'sheet_row' | 'paragraph' | 'table_row' | 'csv_row' | 'line';
  location: string; // e.g. "Page 4", "Slide 6", "P&L!Row 12", "Paragraph 8"
  text: string;
  sheetName?: string;
  cells?: ExtractedCell[];
  formulas?: Array<{ cellRef: string; formula: string; value: string | number | null }>;
  isUnreadableOrEmpty?: boolean;
  /** Read from a picture, so digits may be wrong. */
  fromImage?: boolean;
}

export interface ExtractedDocumentFact {
  id: string;
  documentId: string;
  documentName: string;
  documentVersion: number;
  docCategory: DealDocCategory;
  documentOrigin: DocumentOrigin;
  metricCategory: FinancialMetricCategory;
  metricLabel: string;
  sourceLocation: string; // e.g. "PitchDeck.pdf · Page 4" or "Financials.xlsx · P&L!C12"
  rawQuote: string;
  rawValue: number;
  rawUnit: string;
  currency: SupportedDocCurrency;
  nativeAmount: NativeMonetaryAmount | null;
  normalizedValue: number;
  normalizedUnit: 'USD_M' | 'INR_CR' | 'NATIVE_M' | 'PCT' | 'MONTHS' | 'COUNT' | 'USD' | 'NATIVE_UNIT' | 'RATIO';
  usdMillions: number | null;
  inrCrores: number | null;
  fxStatus: CurrencyConversionStatus | 'not_applicable';
  period: string;
  periodKind: PeriodKind;
  /** False when the page mentions several periods and the figure does not say which one it is for. */
  periodStated?: boolean;
  /** Set on EBITDA worked out from the accounts: the other income left out of it. */
  otherIncomeCrores?: number;
  /** True when the page breaks the company into segments, so the figure may cover only one. */
  onePart?: boolean;
  accountingBasis: string;
  formula?: string;
  confidence: number;
  epistemicClass: EpistemicClassV4;
  extractionAccuracy: ExtractionAccuracy;
  verificationStatus: VerificationStatus;
  verificationExplanation: string;
  extractionMethod: string;
  extractedAt: string;
}

export interface StoredDealDocument {
  id: string;
  dealRoomId: string;
  orgId: string;
  fileName: string;
  mimeType: string;
  format: DocumentFormat;
  docCategory: DealDocCategory;
  documentOrigin: DocumentOrigin;
  version: number;
  sha256: string;
  byteSize: number;
  uploadedBy: string;
  uploadedAt: string;
  extractionStatus: ExtractionStatus;
  pageOrSlideCount: number;
  sheetNames: string[];
  warnings: string[];
  rawTextPreview: string;
  totalCharacters: number;
  segmentCount: number;
  segments: ExtractedDocumentSegment[];
  detectedCurrency: SupportedDocCurrency;
  detectedPeriod: string;
  /** Null unless an explicit dated sourced FX rate or user-approved FX assumption was supplied. */
  fxInrPerUsd: number | null;
  fxPolicyApplied: FxPolicy | null;
}

export interface DocumentIngestionResult {
  document: StoredDealDocument;
  facts: ExtractedDocumentFact[];
}

export function mapDocCategoryToOrigin(
  docCategory: DealDocCategory,
  explicitOrigin?: DocumentOrigin
): DocumentOrigin {
  if (explicitOrigin) return explicitOrigin;
  switch (docCategory) {
    case 'management_accounts':
    case 'diligence_report':
    case 'historical_memo':
      return 'management_accounts_pnl';
    case 'financial_model':
    case 'cap_table':
    case 'founder_update':
      return 'founder_spreadsheet';
    case 'reference_note':
      return 'third_party_customer_evidence';
    case 'pitch_deck':
    case 'other':
    default:
      return 'pitch_deck';
  }
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function r4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

export function detectFileFormat(fileName: string, mimeType?: string): DocumentFormat {
  const lower = (fileName || '').toLowerCase().trim();
  const mime = (mimeType || '').toLowerCase().trim();
  if (lower.endsWith('.pdf') || mime.includes('pdf')) return 'pdf';
  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    mime.includes('spreadsheetml') ||
    mime.includes('ms-excel')
  ) {
    return 'xlsx';
  }
  if (lower.endsWith('.pptx') || mime.includes('presentationml') || mime.includes('powerpoint')) {
    return 'pptx';
  }
  if (lower.endsWith('.docx') || mime.includes('wordprocessingml') || mime.includes('msword')) {
    return 'docx';
  }
  if (lower.endsWith('.csv') || lower.endsWith('.tsv') || mime.includes('text/csv')) return 'csv';
  return 'txt';
}

export function inferDocCategory(fileName: string, format: DocumentFormat, explicit?: DealDocCategory): DealDocCategory {
  if (explicit) return explicit;
  const lower = fileName.toLowerCase();
  if (/cap[\s_-]?table|sha|ownership|equity/.test(lower)) return 'cap_table';
  if (/p&l|pnl|financial|mis|model|trial|balance|accounts|statement|budget/.test(lower)) {
    return format === 'xlsx' || format === 'csv' ? 'financial_model' : 'management_accounts';
  }
  if (/update|monthly|investor[\s_-]?letter|newsletter/.test(lower)) return 'founder_update';
  if (/memo|ic[\s_-]?note|committee|investment[\s_-]?thesis/.test(lower)) return 'historical_memo';
  if (/diligence|dd[\s_-]?report|audit/.test(lower)) return 'diligence_report';
  if (/deck|pitch|presentation|teaser|overview/.test(lower) || format === 'pptx') return 'pitch_deck';
  if (format === 'xlsx' || format === 'csv') return 'financial_model';
  return 'other';
}

function detectCurrency(text: string, hint?: SupportedDocCurrency): SupportedDocCurrency {
  if (hint) return hint;
  if (/₹|\bINR\b|\bRs\.?\b|\bcrore\b|\bcrores\b|\bCr\b|\blakh\b|\blakhs\b/i.test(text)) return 'INR';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  return 'USD';
}

function detectPeriodInfo(text: string, fallback = 'Unspecified'): { period: string; periodKind: PeriodKind } {
  const fyMatch = text.match(/\b(FY\s*['’]?\d{2,4}(?:[-–]\d{2,4})?)\b/i);
  if (fyMatch) return { period: fyMatch[1].replace(/\s+/g, '').toUpperCase(), periodKind: 'fy' };
  const cyMatch = text.match(/\b(CY\s*['’]?\d{2,4})\b/i);
  if (cyMatch) return { period: cyMatch[1].replace(/\s+/g, '').toUpperCase(), periodKind: 'cy' };
  const qMatch = text.match(/\b(Q[1-4]\s*['’]?(?:FY|CY)?\d{2,4})\b/i);
  if (qMatch) {
    const isRunRate = /\b(annualized|run[\s-]?rate|exit\s+run[\s-]?rate|arr)\b/i.test(text);
    return {
      period: isRunRate ? `${qMatch[1].trim()} Run-Rate` : qMatch[1].trim(),
      periodKind: isRunRate ? 'run_rate' : 'quarter',
    };
  }
  if (/\b(run[\s-]?rate|annualized|exit\s+arr|current\s+arr)\b/i.test(text)) {
    return { period: 'Annualized Run-Rate', periodKind: 'run_rate' };
  }
  if (/\b(ltm|ttm|trailing\s+12)\b/i.test(text)) {
    return { period: 'LTM', periodKind: 'ltm' };
  }
  if (/\b(monthly|per\s+month|\/mo|mrr)\b/i.test(text)) {
    return { period: 'Monthly', periodKind: 'monthly' };
  }
  return { period: fallback, periodKind: fallback === 'Unspecified' ? 'unspecified' : 'point_in_time' };
}

function parseNumericToken(raw: string): number | null {
  const cleaned = raw.replace(/[$,€£₹,\s%()]/g, '').trim();
  if (!cleaned) return null;
  const isNegParen = raw.trim().startsWith('(') && raw.trim().endsWith(')');
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return isNegParen ? -Math.abs(n) : n;
}

export function normalizeMonetaryAmount(
  rawNum: number,
  unitRaw: string | undefined,
  currency: SupportedDocCurrency,
  fxPolicy?: FxPolicy | null
): {
  nativeAmount: NativeMonetaryAmount;
  normalizedValue: number;
  normalizedUnit: 'USD_M' | 'INR_CR' | 'NATIVE_M';
  usdMillions: number | null;
  inrCrores: number | null;
  fxStatus: CurrencyConversionStatus;
  unitLabel: string;
} {
  const nativeAmount = buildNativeMonetaryAmount({
    rawValue: rawNum,
    unitRaw,
    currency,
    defaultUnitWhenUnspecified: currency === 'INR' ? 'crores' : 'millions',
  });

  const usdConv = convertCurrencyWithPolicy(nativeAmount, 'USD', fxPolicy);
  const inrConv = convertCurrencyWithPolicy(nativeAmount, 'INR', fxPolicy);

  const usdMillions = usdConv.convertedMillions;
  const inrCrores = inrConv.convertedCrores;

  if (currency === 'INR') {
    const val = nativeAmount.nativeCrores ?? r4(nativeAmount.baseAmount / 10_000_000);
    return {
      nativeAmount,
      normalizedValue: val,
      normalizedUnit: 'INR_CR',
      usdMillions,
      inrCrores: val,
      fxStatus: usdConv.status === 'converted_with_explicit_fx' ? 'converted_with_explicit_fx' : 'same_currency',
      unitLabel: unitRaw || 'Cr',
    };
  }

  if (currency === 'USD') {
    const val = nativeAmount.nativeMillions;
    return {
      nativeAmount,
      normalizedValue: val,
      normalizedUnit: 'USD_M',
      usdMillions: val,
      inrCrores,
      fxStatus: inrConv.status === 'converted_with_explicit_fx' ? 'converted_with_explicit_fx' : 'same_currency',
      unitLabel: unitRaw || 'M',
    };
  }

  return {
    nativeAmount,
    normalizedValue: nativeAmount.nativeMillions,
    normalizedUnit: 'NATIVE_M',
    usdMillions,
    inrCrores,
    fxStatus: usdConv.status === 'converted_with_explicit_fx' ? 'converted_with_explicit_fx' : 'same_currency',
    unitLabel: unitRaw || currency,
  };
}

function splitCsvLine(line: string, delimiter: ',' | '\t'): string[] {
  const cells: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur.trim());
  return cells;
}

async function parsePdfBinary(buffer: Uint8Array): Promise<{
  segments: ExtractedDocumentSegment[];
  warnings: string[];
  pageCount: number;
  extractionStatus: ExtractionStatus;
}> {
  const warnings: string[] = [];
  try {
    const { extractText } = await import('unpdf');
    const parsed = await extractText(new Uint8Array(buffer), { mergePages: false });
    const rawPages = Array.isArray(parsed.text)
      ? parsed.text.map((p) => String(p ?? ''))
      : [String(parsed.text ?? '')];
    const pageCount = parsed.totalPages || rawPages.length;

    if (pageCount === 0 || rawPages.length === 0) {
      warnings.push('PDF contains zero readable pages.');
      return { segments: [], warnings, pageCount: 0, extractionStatus: 'empty' };
    }

    let unreadablePages = 0;
    const segments: ExtractedDocumentSegment[] = rawPages.map((pageText, idx) => {
      const cleaned = pageText.replace(/\s+/g, ' ').trim();
      const isEmpty = cleaned.length < 15;
      if (isEmpty) {
        unreadablePages += 1;
        warnings.push(
          `Page ${idx + 1} has no extractable text layer (likely scanned image or graphic-only slide). No text was fabricated.`
        );
      }
      return {
        segmentIndex: idx + 1,
        kind: 'page',
        location: `Page ${idx + 1}`,
        text: pageText.trim(),
        isUnreadableOrEmpty: isEmpty,
      };
    });

    const extractionStatus: ExtractionStatus =
      unreadablePages === segments.length
        ? 'scanned_or_unreadable'
        : unreadablePages > 0
          ? 'partial'
          : 'extracted';

    return { segments, warnings, pageCount, extractionStatus };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'PDF binary decode error';
    warnings.push(`PDF extraction failed honestly: ${msg}`);
    return { segments: [], warnings, pageCount: 0, extractionStatus: 'error' };
  }
}

/** Profit and loss tables found in an accounts PDF, as spreadsheet-like rows. Empty when there are none. */
async function parsePdfAccounts(buffer: Uint8Array, fromImages: Map<number, PdfText[]>): Promise<{ segments: ExtractedDocumentSegment[]; warnings: string[] }> {
  const warnings: string[] = [];
  const { getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const found = [];
  for (let n = 1; n <= Math.min(pdf.numPages, 120); n++) {
    const content = await (await pdf.getPage(n)).getTextContent();
    const items: PdfText[] = [];
    for (const it of content.items) {
      if ('str' in it) items.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width });
    }
    const table = readPdfPage(n, fromImages.get(n) ?? items);
    if (table) found.push(table);
  }
  const tables = keepGroupAccounts(found).map(dropUnprovenExpenses);
  const segments: ExtractedDocumentSegment[] = [];
  for (const t of tables) {
    const sheet = `Page ${t.page}`;
    const bad = new Set(untrustedColumns(t));
    for (const i of bad) {
      if (t.columns[i]) warnings.push(`The ${t.columns[i]} figures on page ${t.page} could not be read reliably: revenue and other income do not add up to total income. They were not used.`);
    }
    const unnamed = t.columns.filter((c) => !c).length;
    if (unnamed > 0) warnings.push(`${unnamed} column${unnamed > 1 ? 's' : ''} on page ${t.page} could not be read reliably because the date heading is unclear. Not used.`);
    const keep = t.columns.map((name, i) => ({ name, i })).filter((c) => c.name && !bad.has(c.i));
    if (keep.length === 0) continue;
    const push = (row: number, label: string, values: Array<{ col: number; v: number | string | null }>) => {
      const cells: ExtractedCell[] = [{ sheet, address: `A${row}`, cellRef: sheet, row, col: 1, rawValue: label, displayText: label }];
      for (const { col, v } of values) {
        if (v !== null) cells.push({ sheet, address: `R${row}C${col}`, cellRef: `${sheet}, “${label}”`, row, col, rawValue: v, displayText: String(v) });
      }
      segments.push({ segmentIndex: segments.length + 1, kind: 'table_row', location: sheet, sheetName: sheet, text: cells.map((c) => c.displayText).join(' | '), cells });
    };
    push(1, t.unit || 'Amounts', keep.map((c, k) => ({ col: k + 2, v: c.name })));
    t.rows.forEach((r, k) => push(k + 2, r.label, keep.map((c, j) => ({ col: j + 2, v: r.values[c.i] }))));
  }
  return { segments, warnings };
}

function extractExcelCellValue(val: unknown): {
  rawValue: string | number | boolean | null;
  formula?: string;
  displayText: string;
} {
  if (val === null || val === undefined) {
    return { rawValue: null, displayText: '' };
  }
  if (typeof val === 'number' || typeof val === 'string' || typeof val === 'boolean') {
    return { rawValue: val, displayText: String(val) };
  }
  if (val instanceof Date) {
    const iso = val.toISOString().slice(0, 10);
    return { rawValue: iso, displayText: iso };
  }
  if (typeof val === 'object') {
    const obj = val as Record<string, unknown>;
    if ('formula' in obj || 'sharedFormula' in obj) {
      const formula = typeof obj.formula === 'string' ? `=${obj.formula}` : String(obj.sharedFormula || '');
      const res = obj.result;
      if (typeof res === 'number' || typeof res === 'string' || typeof res === 'boolean') {
        return { rawValue: res, formula, displayText: String(res) };
      }
      return { rawValue: null, formula, displayText: formula };
    }
    if (Array.isArray(obj.richText)) {
      const joined = (obj.richText as Array<{ text?: string }>).map((r) => r.text ?? '').join('');
      return { rawValue: joined, displayText: joined };
    }
    if (typeof obj.text === 'string') {
      return { rawValue: obj.text, displayText: obj.text };
    }
    if (typeof obj.hyperlink === 'string') {
      const t = typeof obj.text === 'string' ? obj.text : obj.hyperlink;
      return { rawValue: t, displayText: t };
    }
  }
  return { rawValue: String(val), displayText: String(val) };
}

async function parseXlsxBinary(buffer: Uint8Array): Promise<{
  segments: ExtractedDocumentSegment[];
  sheetNames: string[];
  warnings: string[];
  extractionStatus: ExtractionStatus;
}> {
  const warnings: string[] = [];
  try {
    const ExcelJS = (await import('exceljs')).default;
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(new Uint8Array(buffer).buffer as ArrayBuffer);

    const sheetNames: string[] = [];
    const segments: ExtractedDocumentSegment[] = [];
    let segIdx = 0;

    workbook.eachSheet((ws) => {
      sheetNames.push(ws.name);
      let sheetRowCount = 0;
      ws.eachRow({ includeEmpty: false }, (row, rowNumber) => {
        const cells: ExtractedCell[] = [];
        const formulas: Array<{ cellRef: string; formula: string; value: string | number | null }> = [];
        row.eachCell({ includeEmpty: false }, (cell, colNumber) => {
          const extracted = extractExcelCellValue(cell.value);
          const cellRef = `${ws.name}!${cell.address}`;
          cells.push({
            sheet: ws.name,
            address: cell.address,
            cellRef,
            row: rowNumber,
            col: colNumber,
            rawValue: extracted.rawValue,
            formula: extracted.formula,
            displayText: extracted.displayText,
          });
          if (extracted.formula) {
            formulas.push({
              cellRef,
              formula: extracted.formula,
              value:
                typeof extracted.rawValue === 'number' || typeof extracted.rawValue === 'string'
                  ? extracted.rawValue
                  : null,
            });
          }
        });
        if (cells.length === 0) return;
        sheetRowCount += 1;
        segIdx += 1;
        const rowSummary = cells
          .map((c) => (c.formula ? `${c.displayText} [${c.cellRef} ${c.formula}]` : c.displayText))
          .join(' | ');
        segments.push({
          segmentIndex: segIdx,
          kind: 'sheet_row',
          location: `${ws.name}!Row ${rowNumber}`,
          sheetName: ws.name,
          text: rowSummary,
          cells,
          formulas: formulas.length > 0 ? formulas : undefined,
        });
      });

      if (sheetRowCount === 0) {
        warnings.push(`Worksheet "${ws.name}" is empty (0 populated rows).`);
      }
    });

    if (segments.length === 0) {
      warnings.push('Workbook contains no populated rows across any worksheet.');
      return { segments, sheetNames, warnings, extractionStatus: 'empty' };
    }

    return { segments, sheetNames, warnings, extractionStatus: 'extracted' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'XLSX parse error';
    warnings.push(`XLSX extraction failed honestly: ${msg}`);
    return { segments: [], sheetNames: [], warnings, extractionStatus: 'error' };
  }
}

/** One block per line of text in each shape, or null when positions are inherited or grouped and cannot be trusted. */
function shapeBlocks(xml: string): Block[] | null {
  if (/<p:grpSp>/.test(xml)) return null;
  const blocks: Block[] = [];
  for (const [shape] of xml.matchAll(/<p:sp>[\s\S]*?<\/p:sp>/g)) {
    const texts = (shape.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) ?? [])
      .map((par) => [...par.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)].map((m) => decodeXmlEntities(m[1])).join('').trim())
      .filter(Boolean);
    if (texts.length === 0) continue;
    const at = shape.match(/<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"\/>/);
    if (!at) return null;
    const [x, y, w, h] = at.slice(1).map((v) => Number(v) / 12700);
    texts.forEach((s, i) => blocks.push({ s, x, y: y + (h / texts.length) * i, w, h: h / texts.length }));
  }
  return blocks;
}

async function parsePptxBinary(buffer: Uint8Array): Promise<{
  segments: ExtractedDocumentSegment[];
  warnings: string[];
  slideCount: number;
  extractionStatus: ExtractionStatus;
}> {
  const warnings: string[] = [];
  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);
    const slideEntries = Object.keys(zip.files)
      .map((name) => {
        const m = name.match(/^ppt\/slides\/slide(\d+)\.xml$/i);
        return m ? { name, slideNum: Number(m[1]) } : null;
      })
      .filter((x): x is { name: string; slideNum: number } => Boolean(x))
      .sort((a, b) => a.slideNum - b.slideNum);

    if (slideEntries.length === 0) {
      warnings.push('PPTX archive contains no slide XML files under ppt/slides/.');
      return { segments: [], warnings, slideCount: 0, extractionStatus: 'empty' };
    }

    let emptySlides = 0;
    const segments: ExtractedDocumentSegment[] = [];

    for (const entry of slideEntries) {
      const xml = await zip.files[entry.name].async('string');
      const paragraphMatches = xml.match(/<a:p\b[^>]*>[\s\S]*?<\/a:p>/g) ?? [];
      const lines: string[] = [];
      for (const pXml of paragraphMatches) {
        const tMatches = [...pXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)];
        const lineText = tMatches.map((m) => decodeXmlEntities(m[1])).join('').trim();
        if (lineText) lines.push(lineText);
      }

      const notesPath = `ppt/notesSlides/notesSlide${entry.slideNum}.xml`;
      if (zip.files[notesPath]) {
        const notesXml = await zip.files[notesPath].async('string');
        const notesTokens = [...notesXml.matchAll(/<a:t\b[^>]*>([\s\S]*?)<\/a:t>/g)]
          .map((m) => decodeXmlEntities(m[1]).trim())
          .filter(Boolean);
        if (notesTokens.length > 0) {
          lines.push(`[Speaker Notes] ${notesTokens.join(' ')}`);
        }
      }

      const placed = shapeBlocks(xml);
      const combined = (placed ? slideText(placed, lines.join('\n')) : lines.join('\n')).trim();
      const isEmpty = combined.length < 5;
      if (isEmpty) {
        emptySlides += 1;
        warnings.push(
          `Slide ${entry.slideNum} contains no extractable text XML (likely image-only chart or blank slide).`
        );
      }

      segments.push({
        segmentIndex: entry.slideNum,
        kind: 'slide',
        location: `Slide ${entry.slideNum}`,
        text: combined,
        isUnreadableOrEmpty: isEmpty,
      });
    }

    const extractionStatus: ExtractionStatus =
      emptySlides === segments.length
        ? 'scanned_or_unreadable'
        : emptySlides > 0
          ? 'partial'
          : 'extracted';

    return { segments, warnings, slideCount: slideEntries.length, extractionStatus };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'PPTX parse error';
    warnings.push(`PPTX extraction failed honestly: ${msg}`);
    return { segments: [], warnings, slideCount: 0, extractionStatus: 'error' };
  }
}

async function parseDocxBinary(buffer: Uint8Array): Promise<{
  segments: ExtractedDocumentSegment[];
  warnings: string[];
  extractionStatus: ExtractionStatus;
}> {
  const warnings: string[] = [];
  try {
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(buffer);
    const docEntry = zip.files['word/document.xml'];
    if (!docEntry) {
      warnings.push('DOCX archive is missing word/document.xml.');
      return { segments: [], warnings, extractionStatus: 'error' };
    }
    const xml = await docEntry.async('string');
    const segments: ExtractedDocumentSegment[] = [];
    let segIdx = 0;

    const tableBlocks = xml.match(/<w:tbl\b[^>]*>[\s\S]*?<\/w:tbl>/g) ?? [];
    let xmlWithoutTables = xml;
    tableBlocks.forEach((tbl, tIdx) => {
      xmlWithoutTables = xmlWithoutTables.replace(tbl, '');
      const rowMatches = tbl.match(/<w:tr\b[^>]*>[\s\S]*?<\/w:tr>/g) ?? [];
      rowMatches.forEach((tr, rIdx) => {
        const cellMatches = tr.match(/<w:tc\b[^>]*>[\s\S]*?<\/w:tc>/g) ?? [];
        const cellTexts = cellMatches.map((tc) =>
          [...tc.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
            .map((m) => decodeXmlEntities(m[1]))
            .join('')
            .trim()
        );
        const rowLine = cellTexts.filter(Boolean).join(' | ');
        if (!rowLine) return;
        segIdx += 1;
        segments.push({
          segmentIndex: segIdx,
          kind: 'table_row',
          location: `Table ${tIdx + 1} · Row ${rIdx + 1}`,
          text: rowLine,
        });
      });
    });

    const paraMatches = xmlWithoutTables.match(/<w:p\b[^>]*>[\s\S]*?<\/w:p>/g) ?? [];
    let paraNum = 0;
    for (const pXml of paraMatches) {
      const text = [...pXml.matchAll(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g)]
        .map((m) => decodeXmlEntities(m[1]))
        .join('')
        .trim();
      if (!text) continue;
      paraNum += 1;
      segIdx += 1;
      segments.push({
        segmentIndex: segIdx,
        kind: 'paragraph',
        location: `Paragraph ${paraNum}`,
        text,
      });
    }

    if (segments.length === 0) {
      warnings.push('DOCX contains zero readable text paragraphs or tables.');
      return { segments: [], warnings, extractionStatus: 'empty' };
    }

    return { segments, warnings, extractionStatus: 'extracted' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'DOCX parse error';
    warnings.push(`DOCX extraction failed honestly: ${msg}`);
    return { segments: [], warnings, extractionStatus: 'error' };
  }
}

function parseCsvBuffer(buffer: Uint8Array): {
  segments: ExtractedDocumentSegment[];
  warnings: string[];
  extractionStatus: ExtractionStatus;
} {
  const warnings: string[] = [];
  const text = new TextDecoder().decode(buffer).replace(/^\uFEFF/, '');
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    warnings.push('CSV file is empty.');
    return { segments: [], warnings, extractionStatus: 'empty' };
  }
  const delimiter: ',' | '\t' = lines[0].includes('\t') ? '\t' : ',';
  const segments: ExtractedDocumentSegment[] = lines.map((line, idx) => {
    const cols = splitCsvLine(line, delimiter);
    const cells: ExtractedCell[] = cols.map((val, cIdx) => {
      const colLetter = String.fromCharCode(65 + (cIdx % 26));
      const address = `${colLetter}${idx + 1}`;
      const num = parseNumericToken(val);
      return {
        sheet: 'CSV',
        address,
        cellRef: `CSV!${address}`,
        row: idx + 1,
        col: cIdx + 1,
        rawValue: num !== null && !/[a-zA-Z]{2,}/.test(val) ? num : val,
        displayText: val,
      };
    });
    return {
      segmentIndex: idx + 1,
      kind: 'csv_row',
      location: `CSV!Row ${idx + 1}`,
      sheetName: 'CSV',
      text: cols.join(' | '),
      cells,
    };
  });
  return { segments, warnings, extractionStatus: 'extracted' };
}

function parseTextBuffer(buffer: Uint8Array): {
  segments: ExtractedDocumentSegment[];
  warnings: string[];
  extractionStatus: ExtractionStatus;
} {
  const warnings: string[] = [];
  const raw = new TextDecoder().decode(buffer).trim();
  if (!raw) {
    warnings.push('Text file is empty.');
    return { segments: [], warnings, extractionStatus: 'empty' };
  }
  const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const segments: ExtractedDocumentSegment[] = lines.map((line, idx) => ({
    segmentIndex: idx + 1,
    kind: 'line',
    location: `Line ${idx + 1}`,
    text: line.trim(),
  }));
  return { segments, warnings, extractionStatus: 'extracted' };
}

function detectHeaderUnitFromSheet(segments: ExtractedDocumentSegment[], sheetName?: string): {
  unit: string;
  currency?: SupportedDocCurrency;
  period?: string;
} {
  const headerSegs = segments
    .filter((s) => !sheetName || s.sheetName === sheetName)
    .slice(0, 3);
  const joined = headerSegs.map((s) => s.text).join(' ');
  const lower = joined.toLowerCase();
  const currency = /₹|\binr\b|\bcr\b|crore|lakh/i.test(joined)
    ? 'INR'
    : /\$|\busd\b/i.test(joined)
      ? 'USD'
      : undefined;
  const unit = /\b(inr\s*cr|₹\s*cr|\bcr\b|crore|crores)\b/i.test(lower)
    ? 'cr'
    : /\b(lakh|lakhs|lac|lacs)\b/i.test(lower)
      ? 'lakh'
      : /\(\$m|\bmillions?\b|\bmn\b|\b\$m\b|\busd\s*m\b/i.test(lower)
        ? 'm'
        : /\(\$k|\bin\s+thousands|\b\$k\b|\busd\s*k\b/i.test(lower)
          ? 'k'
          : '';
  const periodInfo = detectPeriodInfo(joined, '');
  return { unit, currency, period: periodInfo.period || undefined };
}

function classifySpreadsheetRow(labelRaw: string): {
  metricCategory: FinancialMetricCategory;
  metricLabel: string;
  accountingBasis: string;
  valueKind: 'money' | 'pct' | 'months' | 'count' | 'money_unit';
} | null {
  const label = labelRaw.toLowerCase().trim();
  if (!label || label.length > 90) return null;

  if (/\b(gmv|gross\s+merchandise\s+value|gross\s+order\s+value|tpv|total\s+payment\s+volume)\b/.test(label)) {
    return {
      metricCategory: 'gmv',
      metricLabel: 'Gross Merchandise Value (GMV)',
      accountingBasis: 'GMV / Gross Transaction Volume',
      valueKind: 'money',
    };
  }
  if (/\b(subscription\s+arr|recurring\s+arr|recognized\s+arr|saas\s+arr|^arr$|annual\s+recurring\s+revenue|annualized\s+recurring)\b/.test(label)) {
    return {
      metricCategory: 'arr',
      metricLabel: 'Annual Recurring Revenue (ARR)',
      accountingBasis: 'Subscription Recurring ARR',
      valueKind: 'money',
    };
  }
  if (/\b(revenue\s+growth|arr\s+growth|yoy\s+growth|mom\s+growth|growth\s+rate)\b/.test(label)) {
    return {
      metricCategory: 'revenue_growth',
      metricLabel: 'Revenue Growth %',
      accountingBasis: /mom/i.test(label) ? 'MoM Growth %' : 'YoY Revenue Growth %',
      valueKind: 'pct',
    };
  }
  if (/\b(net\s+revenue|total\s+revenue|recognized\s+revenue|annual\s+revenue|operating\s+revenue|revenue\s+from\s+operations|^revenue$|^sales$|net\s+sales|^turnover$|^total\s+sales$)\b/.test(label) && !/retention|per\s|%/.test(label)) {
    return {
      metricCategory: 'revenue',
      metricLabel: 'Net Revenue',
      accountingBasis: /net/i.test(label) ? 'Net Recognized Revenue' : 'Recognized Revenue',
      valueKind: 'money',
    };
  }
  if (/\b(gross\s+margins?|gm\s*%|product\s+gross\s+margin|cm1\s*%)\b/.test(label)) {
    return {
      metricCategory: 'gross_margin',
      metricLabel: 'Gross Margin %',
      accountingBasis: /cm1|product/i.test(label) ? 'Product / CM1 Gross Margin' : 'P&L Gross Margin',
      valueKind: 'pct',
    };
  }
  if (/\b(contribution\s+margin|cm2|cm3|take\s+rate|net\s+take\s+rate)\b/.test(label)) {
    return {
      metricCategory: 'channel_economics',
      metricLabel: /take\s+rate/i.test(label) ? 'Net Take Rate %' : 'Contribution Margin %',
      accountingBasis: /cm3/i.test(label)
        ? 'CM3 (Post-Marketing Contribution)'
        : /cm2/i.test(label)
          ? 'CM2 (Post-Logistics Contribution)'
          : /take\s+rate/i.test(label)
            ? 'Marketplace Net Take Rate'
            : 'Contribution Margin',
      valueKind: 'pct',
    };
  }
  if (/\b(ebitda\s+margin|pat\s+margin|net\s+profit\s+margin|operating\s+margin)\b/.test(label)) {
    return {
      metricCategory: 'profitability',
      metricLabel: 'EBITDA / Operating Margin %',
      accountingBasis: /pat|net\s+profit/i.test(label) ? 'PAT Margin %' : 'EBITDA Margin %',
      valueKind: 'pct',
    };
  }
  if (/\b(ebitda|adjusted\s+ebitda|pat|net\s+income|net\s+profit|net\s+loss|operating\s+profit)\b/.test(label)) {
    return {
      metricCategory: 'profitability',
      metricLabel: /pat|net\s+(income|profit|loss)/i.test(label) ? 'Net Profit / (Loss)' : 'EBITDA',
      accountingBasis: /adjusted/i.test(label) ? 'Adjusted EBITDA' : /pat|net/i.test(label) ? 'PAT / Net Income' : 'GAAP/IndAS EBITDA',
      valueKind: 'money',
    };
  }
  if (/\b(monthly\s+burn|net\s+burn|monthly\s+net\s+burn|cash\s+burn|burn\s+rate)\b/.test(label)) {
    return {
      metricCategory: 'cash_burn',
      metricLabel: 'Monthly Net Cash Burn',
      accountingBasis: 'Monthly Cash Net Burn',
      valueKind: 'money',
    };
  }
  if (/\b(runway|cash\s+runway)\b/.test(label)) {
    return {
      metricCategory: 'runway',
      metricLabel: 'Cash Runway',
      accountingBasis: 'Cash Runway (Months)',
      valueKind: 'months',
    };
  }
  if (/\b(cash\s+on\s+hand|cash\s+balance|ending\s+cash|unrestricted\s+cash|cash\s+&\s+equivalents)\b/.test(label)) {
    return {
      metricCategory: 'runway',
      metricLabel: 'Cash on Hand',
      accountingBasis: 'Ending Cash & Equivalents',
      valueKind: 'money',
    };
  }
  if (/\b(nrr|net\s+revenue\s+retention|ndr|grr|gross\s+revenue\s+retention|repeat\s+rate|90[\s-]?day\s+repeat|12[\s-]?month\s+repeat)\b/.test(label)) {
    return {
      metricCategory: 'retention',
      metricLabel: /grr/i.test(label)
        ? 'Gross Revenue Retention (GRR)'
        : /repeat/i.test(label)
          ? 'Customer Repeat Rate'
          : 'Net Revenue Retention (NRR)',
      accountingBasis: /grr/i.test(label) ? 'GRR %' : /repeat/i.test(label) ? 'Cohort Repeat Rate %' : 'NRR %',
      valueKind: 'pct',
    };
  }
  if (/\b(active\s+customers|paying\s+customers|total\s+customers|enterprise\s+logos|customer\s+count|active\s+users)\b/.test(label)) {
    return {
      metricCategory: 'customer_count',
      metricLabel: 'Active / Paying Customers',
      accountingBasis: 'Reported Customer Count',
      valueKind: 'count',
    };
  }
  if (/\b(cac|customer\s+acquisition\s+cost)\b/.test(label) && !/payback|ltv/.test(label)) {
    return {
      metricCategory: 'channel_economics',
      metricLabel: 'Customer Acquisition Cost (CAC)',
      accountingBasis: 'CAC per Customer',
      valueKind: 'money_unit',
    };
  }
  if (/\b(ltv|lifetime\s+value)\b/.test(label) && !/cac|ratio/.test(label)) {
    return {
      metricCategory: 'channel_economics',
      metricLabel: 'Customer Lifetime Value (LTV)',
      accountingBasis: 'Customer LTV',
      valueKind: 'money_unit',
    };
  }
  return null;
}

function dedupeFacts(facts: ExtractedDocumentFact[]): ExtractedDocumentFact[] {
  const seen = new Set<string>();
  return facts.filter((f) => {
    const key = [f.metricCategory, f.metricLabel, f.normalizedValue, f.normalizedUnit, f.period, f.sourceLocation].join('|');
    return !seen.has(key) && Boolean(seen.add(key));
  });
}

function extractFactsFromTabularSegments(doc: StoredDealDocument): ExtractedDocumentFact[] {
  const facts: ExtractedDocumentFact[] = [];
  const now = new Date().toISOString();
  const sheetHeaders = new Map<string, { unit: string; currency?: SupportedDocCurrency; period?: string }>();
  const sheetColumnPeriods = new Map<string, Map<number, string>>();

  for (const seg of doc.segments) {
    const sName = seg.sheetName || 'Sheet';
    if (!sheetHeaders.has(sName)) {
      sheetHeaders.set(sName, detectHeaderUnitFromSheet(doc.segments, sName));
    }
    if (seg.cells && !sheetColumnPeriods.has(sName)) {
      const colMap = new Map<number, string>();
      for (const c of seg.cells) {
        if (c.col >= 2 && c.displayText) {
          colMap.set(c.col, c.displayText);
        }
      }
      if (colMap.size > 0) sheetColumnPeriods.set(sName, colMap);
    }
  }

  const sheetLayouts = new Map<string, ReturnType<typeof readPeriodColumns>>();
  for (const name of sheetHeaders.keys()) {
    const rows = doc.segments
      .filter((g) => (g.sheetName || 'Sheet') === name)
      .map((g) => (g.cells ?? []).map((c) => ({ col: c.col, text: c.displayText })));
    sheetLayouts.set(name, readPeriodColumns(rows));
  }

  const sheetProfit = new Map<string, { beforeTax?: number; totalIncome?: number; totalExpenses?: number; finance?: number; depreciation?: number; otherIncome?: number }>();
  const sheetRev = new Map<
    string,
    { baseAmount: number; currency: SupportedDocCurrency; formatted: string; cellRef: string; period: string; periodKind: PeriodKind }
  >();
  const sheetCogs = new Map<string, { baseAmount: number; currency: SupportedDocCurrency; cellRef: string; isTotal: boolean }>();

  const epistemicMeta = (confidencePct: number) => {
    const cls = classifyExtractedDocumentEvidence({
      documentOrigin: doc.documentOrigin,
      extractionConfidence: confidencePct / 100,
    });
    return {
      documentOrigin: doc.documentOrigin,
      epistemicClass: cls.epistemicClass,
      extractionAccuracy: cls.extractionAccuracy,
      verificationStatus: cls.verificationStatus,
      verificationExplanation: cls.explanation,
    };
  };

  for (const seg of doc.segments) {
    if (!seg.cells || seg.cells.length < 2) continue;
    const sName = seg.sheetName || 'Sheet';
    const hdr = sheetHeaders.get(sName) ?? { unit: '' };
    const colHeaders = sheetColumnPeriods.get(sName);
    const labelCell = seg.cells[0];
    const labelText = labelCell.displayText.trim();
    if (!labelText) continue;

    const layout = sheetLayouts.get(sName)!;
    const numberIn = (cell: ExtractedCell): number | null => {
      if (typeof cell.rawValue === 'number') return Number.isFinite(cell.rawValue) ? cell.rawValue : null;
      if (/^(FY|CY|Q[1-4]|20\d{2})/i.test(cell.displayText.trim())) return null;
      return parseNumericToken(cell.displayText);
    };
    const usable = seg.cells
      .slice(1)
      .filter((c) => !layout.skip.has(c.col))
      .map((cell) => ({ cell, value: numberIn(cell), column: layout.cols.find((c) => c.col === cell.col) }))
      .filter((c): c is typeof c & { value: number } => c.value !== null);
    // One figure per financial year, newest first. Without year columns: a total, else the last number.
    let picks = usable
      .filter((c) => c.column && c.column.fy !== null && !c.column.part)
      .sort((a, b) => b.column!.fy! - a.column!.fy!);
    picks = [...picks, ...usable.filter((c) => c.column?.quarter)];
    let partYear = false;
    if (picks.length === 0) picks = usable.filter((c) => c.column?.total).slice(-1);
    if (picks.length === 0 && usable.length > 0) {
      const last = usable[usable.length - 1];
      picks = [last];
      if (last.column?.part && !/burn|runway|cash|customers|users/i.test(labelText)) {
        const months = usable.filter((c) => layout.months.includes(c.cell.col));
        if (months.length === 12 && !/%|margin|rate|growth|retention/i.test(labelText)) {
          picks = [{ ...last, value: r4(months.reduce((t, c) => t + c.value, 0)) }];
        } else {
          partYear = true;
        }
      }
    }

    for (const pick of picks) {
    const targetCell = pick.cell;
    const numVal = pick.value;
    const fy = pick.column?.fy ?? null;
    const quarter = pick.column?.quarter ?? null;
    const colHeaderText = colHeaders?.get(targetCell.col) || '';
    const currency = detectCurrency(`${labelText} ${colHeaderText} ${targetCell.displayText}`, hdr.currency || doc.detectedCurrency);
    const cellUnitMatch = `${labelText} ${colHeaderText} ${targetCell.displayText}`.match(
      /\b(cr|crore|crores|lakh|lakhs|lac|lacs|mn|mm|million|bn|billion|k|m)\b/i
    );
    const unitRaw = cellUnitMatch ? cellUnitMatch[1].toLowerCase() : hdr.unit;
    const periodMeta: { period: string; periodKind: PeriodKind } =
      quarter
        ? { period: quarter, periodKind: 'quarter' }
        : fy !== null
        ? { period: `FY${String(fy).padStart(2, '0')}`, periodKind: 'fy' }
        : partYear
          ? { period: colHeaderText || 'Part year', periodKind: 'monthly' }
          : detectPeriodInfo(`${colHeaderText} ${labelText} ${hdr.period || ''}`, doc.detectedPeriod);
    const yearKey = `${sName}|${quarter ?? fy ?? ''}`;

    const isCogsTotal = /\b(cogs|cost\s+of\s+goods|cost\s+of\s+revenue|cost\s+of\s+sales|inference\s+cogs|gpu\s+inference)\b/i.test(labelText);
    // Indian statutory P&Ls split cost of goods into these lines; stock changes carry their own sign.
    const isCogsPart = /\b(direct\s+costs?|cost\s+of\s+materials?\s+consumed|purchases?\s+of\s+(?:stock|traded)|changes?\s+in\s+inventor)/i.test(labelText);
    if ((isCogsTotal || isCogsPart) && !/margin|%/i.test(labelText)) {
      const signed = /changes?\s+in\s+inventor/i.test(labelText) ? numVal : Math.abs(numVal);
      const amount = normalizeMonetaryAmount(signed, unitRaw, currency, doc.fxPolicyApplied).nativeAmount.baseAmount;
      const prev = sheetCogs.get(yearKey);
      if (!prev || (isCogsTotal && !prev.isTotal)) {
        sheetCogs.set(yearKey, { baseAmount: amount, currency, cellRef: targetCell.cellRef, isTotal: isCogsTotal });
      } else if (prev.isTotal === isCogsTotal) {
        prev.baseAmount = r4(prev.baseAmount + amount);
        prev.cellRef = `${prev.cellRef}+${targetCell.cellRef}`;
      }
    }

    const part = /^profit.*before.*(?:exc|tax)/i.test(labelText)
      ? 'beforeTax'
      : /^finance\s+co/i.test(labelText)
        ? 'finance'
        : /^depreciation/i.test(labelText)
          ? 'depreciation'
          : /^other\s+income/i.test(labelText)
            ? 'otherIncome'
            : /^total\s+income/i.test(labelText)
              ? 'totalIncome'
              : /^total\s+expen/i.test(labelText)
                ? 'totalExpenses'
                : null;
    if (part) {
      const parts = sheetProfit.get(yearKey) ?? {};
      // The first "profit before" line is before exceptional items.
      parts[part] ??= normalizeMonetaryAmount(numVal, unitRaw, currency, doc.fxPolicyApplied).nativeAmount.baseAmount;
      sheetProfit.set(yearKey, parts);
    }

    const spec = classifySpreadsheetRow(labelText);
    if (!spec) continue;

    if (spec.valueKind === 'pct') {
      let pctVal = numVal;
      if (
        Math.abs(pctVal) > 0 &&
        Math.abs(pctVal) <= 2.0 &&
        !targetCell.displayText.includes('%') &&
        (spec.metricCategory === 'gross_margin' ||
          spec.metricCategory === 'channel_economics' ||
          spec.metricCategory === 'profitability')
      ) {
        pctVal = pctVal * 100;
      } else if (
        Math.abs(pctVal) > 0 &&
        Math.abs(pctVal) <= 2.5 &&
        !targetCell.displayText.includes('%') &&
        spec.metricCategory === 'retention' &&
        pctVal > 0.3
      ) {
        pctVal = pctVal * 100;
      }
      pctVal = r1(pctVal);

      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory: spec.metricCategory,
        metricLabel: spec.metricLabel,
        sourceLocation: `${doc.fileName} · ${targetCell.cellRef}`,
        rawQuote: `${labelText}: ${targetCell.displayText}${targetCell.formula ? ` (${targetCell.formula})` : ''}`,
        rawValue: pctVal,
        rawUnit: '%',
        currency,
        nativeAmount: null,
        normalizedValue: pctVal,
        normalizedUnit: 'PCT',
        usdMillions: null,
        inrCrores: null,
        fxStatus: 'not_applicable',
        period: periodMeta.period,
        periodKind: periodMeta.periodKind,
        accountingBasis: spec.accountingBasis,
        formula: targetCell.formula,
        confidence: 95,
        ...epistemicMeta(95),
        extractionMethod: `${doc.format}-cell-parser`,
        extractedAt: now,
      });
    } else if (spec.valueKind === 'months') {
      const months = r1(numVal);
      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory: 'runway',
        metricLabel: 'Cash Runway (Months)',
        sourceLocation: `${doc.fileName} · ${targetCell.cellRef}`,
        rawQuote: `${labelText}: ${targetCell.displayText}`,
        rawValue: months,
        rawUnit: 'months',
        currency,
        nativeAmount: null,
        normalizedValue: months,
        normalizedUnit: 'MONTHS',
        usdMillions: null,
        inrCrores: null,
        fxStatus: 'not_applicable',
        period: periodMeta.period,
        periodKind: periodMeta.periodKind,
        accountingBasis: spec.accountingBasis,
        formula: targetCell.formula,
        confidence: 94,
        ...epistemicMeta(94),
        extractionMethod: `${doc.format}-cell-parser`,
        extractedAt: now,
      });
    } else if (spec.valueKind === 'count') {
      const cnt = Math.round(numVal);
      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory: 'customer_count',
        metricLabel: spec.metricLabel,
        sourceLocation: `${doc.fileName} · ${targetCell.cellRef}`,
        rawQuote: `${labelText}: ${targetCell.displayText}`,
        rawValue: cnt,
        rawUnit: 'customers',
        currency,
        nativeAmount: null,
        normalizedValue: cnt,
        normalizedUnit: 'COUNT',
        usdMillions: null,
        inrCrores: null,
        fxStatus: 'not_applicable',
        period: periodMeta.period,
        periodKind: periodMeta.periodKind,
        accountingBasis: spec.accountingBasis,
        formula: targetCell.formula,
        confidence: 94,
        ...epistemicMeta(94),
        extractionMethod: `${doc.format}-cell-parser`,
        extractedAt: now,
      });
    } else if (spec.valueKind === 'money_unit') {
      const nativeAmt = buildNativeMonetaryAmount({
        rawValue: numVal,
        unitRaw: 'raw',
        currency,
        defaultUnitWhenUnspecified: 'raw',
      });
      const usdConv = convertCurrencyWithPolicy(nativeAmt, 'USD', doc.fxPolicyApplied);
      const isUsdOrConverted = usdConv.convertedBaseAmount !== null;
      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory: spec.metricCategory,
        metricLabel: spec.metricLabel,
        sourceLocation: `${doc.fileName} · ${targetCell.cellRef}`,
        rawQuote: `${labelText}: ${targetCell.displayText}`,
        rawValue: numVal,
        rawUnit: currency,
        currency,
        nativeAmount: nativeAmt,
        normalizedValue: isUsdOrConverted ? r2(usdConv.convertedBaseAmount!) : r2(numVal),
        normalizedUnit: isUsdOrConverted ? 'USD' : 'NATIVE_UNIT',
        usdMillions: null,
        inrCrores: null,
        fxStatus: usdConv.status,
        period: periodMeta.period,
        periodKind: periodMeta.periodKind,
        accountingBasis: spec.accountingBasis,
        formula: targetCell.formula,
        confidence: 92,
        ...epistemicMeta(92),
        extractionMethod: `${doc.format}-cell-parser`,
        extractedAt: now,
      });
    } else {
      const effectiveUnit =
        spec.metricCategory === 'cash_burn' && !unitRaw && Math.abs(numVal) < 5000 && currency === 'USD'
          ? 'k'
          : unitRaw;
      const norm = normalizeMonetaryAmount(numVal, effectiveUnit, currency, doc.fxPolicyApplied);
      if (
        (spec.metricCategory === 'revenue' || spec.metricCategory === 'arr') &&
        (!sheetRev.has(yearKey) || /operations|net/i.test(labelText))
      ) {
        sheetRev.set(yearKey, {
          baseAmount: norm.nativeAmount.baseAmount,
          currency,
          formatted: norm.nativeAmount.formattedNative,
          cellRef: targetCell.cellRef,
          period: periodMeta.period,
          periodKind: periodMeta.periodKind,
        });
      }
      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory: spec.metricCategory,
        metricLabel: spec.metricLabel,
        sourceLocation: `${doc.fileName} · ${targetCell.cellRef}`,
        rawQuote: `${labelText}: ${targetCell.displayText}${targetCell.formula ? ` (${targetCell.formula})` : ''}`,
        rawValue: numVal,
        rawUnit: effectiveUnit || currency,
        currency,
        nativeAmount: norm.nativeAmount,
        normalizedValue: norm.normalizedValue,
        normalizedUnit: norm.normalizedUnit,
        usdMillions: norm.usdMillions,
        inrCrores: norm.inrCrores,
        fxStatus: norm.fxStatus,
        period: periodMeta.period,
        periodKind: periodMeta.periodKind,
        accountingBasis: spec.accountingBasis,
        formula: targetCell.formula,
        confidence: 96,
        ...epistemicMeta(96),
        extractionMethod: `${doc.format}-cell-parser`,
        extractedAt: now,
      });
    }
  }

  }

  const derived = (metric: 'revenue_growth' | 'profitability', label: string, basis: string, value: number, at: { period: string; periodKind: PeriodKind }, where: string, quote: string) =>
    facts.push({
      id: `fact_${hexId(4)}`, documentId: doc.id, documentName: doc.fileName, documentVersion: doc.version, docCategory: doc.docCategory,
      metricCategory: metric, metricLabel: label, sourceLocation: `${doc.fileName} · ${where}`, rawQuote: quote, rawValue: r1(value), rawUnit: '%',
      currency: doc.detectedCurrency, nativeAmount: null, normalizedValue: r1(value), normalizedUnit: 'PCT', usdMillions: null, inrCrores: null, fxStatus: 'not_applicable',
      period: at.period, periodKind: at.periodKind, accountingBasis: basis, confidence: 90, ...epistemicMeta(90), extractionMethod: `${doc.format}-pnl-derived`, extractedAt: now,
    });
  if (doc.docCategory !== 'pitch_deck') {
    for (const [key, rev] of sheetRev.entries()) {
      const [sheet, when] = key.split('|');
      const year = Number(when.match(/(\d{2})$/)?.[1] ?? Number.NaN);
      const before = Number.isNaN(year) ? undefined : sheetRev.get(`${sheet}|${when.replace(/\d{2}$/, String(year - 1).padStart(2, '0'))}`);
      if (before && before.baseAmount > 0 && !facts.some((f) => f.metricCategory === 'revenue_growth' && f.period === rev.period)) {
        derived('revenue_growth', 'Revenue Growth %', 'YoY Growth %', (rev.baseAmount / before.baseAmount - 1) * 100, rev, `${sheet}, worked out from revenue`, 'Revenue against the same period a year earlier');
      }
    }
  }

  // Indian statutory accounts rarely print EBITDA, so work it out where every part is present.
  for (const [yearKey, rev] of sheetRev.entries()) {
    const parts = sheetProfit.get(yearKey);
    // A deck is only held to what it says, so nothing is worked out for it.
    if (!parts || doc.docCategory === 'pitch_deck') continue;
    if (parts.beforeTax === undefined || parts.finance === undefined || parts.depreciation === undefined) continue;
    if (facts.some((f) => /EBITDA/.test(f.accountingBasis) && f.nativeAmount && f.period === rev.period)) continue;
    // The profit line must fit the totals. Some filings list finance costs and depreciation inside total expenses, some below.
    if (parts.totalIncome !== undefined && parts.totalExpenses !== undefined) {
      const operating = parts.totalIncome - parts.totalExpenses;
      const slack = Math.abs(parts.totalIncome) * 0.005;
      const profit = parts.beforeTax;
      if (![operating, operating - parts.finance - parts.depreciation].some((x) => Math.abs(x - profit) <= slack)) continue;
    }
    const amount = parts.beforeTax + parts.finance + parts.depreciation - (parts.otherIncome ?? 0);
    const norm = normalizeMonetaryAmount(r4(amount / 10_000_000), 'cr', 'INR', doc.fxPolicyApplied);
    if (rev.currency !== 'INR') continue;
    if (rev.baseAmount > 0) {
      derived('profitability', 'EBITDA Margin %', 'EBITDA Margin %', (amount / rev.baseAmount) * 100, rev, `${yearKey.split('|')[0]}, worked out from profit before tax`, 'EBITDA divided by revenue');
    }
    facts.push({
      id: `fact_${hexId(4)}`,
      documentId: doc.id,
      documentName: doc.fileName,
      documentVersion: doc.version,
      docCategory: doc.docCategory,
      metricCategory: 'profitability',
      metricLabel: 'EBITDA',
      sourceLocation: `${doc.fileName} · ${yearKey.split('|')[0]}, worked out from profit before tax`,
      rawQuote: 'Profit before exceptional items and tax + finance costs + depreciation - other income',
      rawValue: r2(amount / 10_000_000),
      rawUnit: 'cr',
      currency: 'INR',
      nativeAmount: norm.nativeAmount,
      normalizedValue: norm.normalizedValue,
      normalizedUnit: norm.normalizedUnit,
      usdMillions: norm.usdMillions,
      inrCrores: norm.inrCrores,
      fxStatus: norm.fxStatus,
      period: rev.period,
      periodKind: rev.periodKind,
      accountingBasis: 'EBITDA worked out from the accounts',
      otherIncomeCrores: r2((parts.otherIncome ?? 0) / 10_000_000),
      confidence: 90,
      ...epistemicMeta(90),
      extractionMethod: `${doc.format}-pnl-derived`,
      extractedAt: now,
    });
  }

  for (const [yearKey, rev] of sheetRev.entries()) {
    const sName = yearKey.split('|')[0];
    const cogs = sheetCogs.get(yearKey);
    const hasExplicitGm = facts.some(
      (f) => f.metricCategory === 'gross_margin' && f.sourceLocation.includes(`${sName}!`)
    );
    if (cogs && rev.baseAmount > 0 && cogs.currency === rev.currency && !hasExplicitGm) {
      const gmPct = r1(((rev.baseAmount - cogs.baseAmount) / rev.baseAmount) * 100);
      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory: 'gross_margin',
        metricLabel: 'Gross Margin % (Calculated from P&L COGS)',
        sourceLocation: `${doc.fileName} · ${rev.cellRef} & ${cogs.cellRef}`,
        rawQuote: `Calculated GM = (${rev.formatted} rev - COGS) / ${rev.formatted} = ${gmPct}%`,
        rawValue: gmPct,
        rawUnit: '%',
        currency: rev.currency,
        nativeAmount: null,
        normalizedValue: gmPct,
        normalizedUnit: 'PCT',
        usdMillions: null,
        inrCrores: null,
        fxStatus: 'not_applicable',
        period: rev.period,
        periodKind: rev.periodKind,
        accountingBasis: 'P&L Computed Gross Margin',
        formula: `=(${rev.cellRef}-${cogs.cellRef})/${rev.cellRef}`,
        confidence: 97,
        ...epistemicMeta(97),
        extractionMethod: `${doc.format}-pnl-derived`,
        extractedAt: now,
      });
    }
  }

  return dedupeFacts(facts);
}

function extractFactsFromNarrativeSegments(doc: StoredDealDocument): ExtractedDocumentFact[] {
  const facts: ExtractedDocumentFact[] = [];
  const now = new Date().toISOString();

  const epistemicMeta = (confidencePct: number) => {
    const cls = classifyExtractedDocumentEvidence({
      documentOrigin: doc.documentOrigin,
      extractionConfidence: confidencePct / 100,
    });
    return {
      documentOrigin: doc.documentOrigin,
      epistemicClass: cls.epistemicClass,
      extractionAccuracy: cls.extractionAccuracy,
      verificationStatus: cls.verificationStatus,
      verificationExplanation: cls.explanation,
    };
  };

  const lineSegments = doc.segments
    .filter((seg) => !seg.isUnreadableOrEmpty && seg.text.trim())
    .flatMap((seg) => {
      // A slide's own year covers its lines; a stray "monthly" on one line must not.
      const quarter = seg.text.match(/\bQ[1-4]\s*['’]?\s*FY\s*['’]?\d{2,4}/i);
      const year = seg.text.search(/\bFY\s*['’]?\d{2}/i);
      // The period a page names first is the one it is about.
      const found = quarter && (year < 0 || quarter.index! < year)
        ? { period: quarterOf(quarter[0]) ?? quarter[0], periodKind: 'quarter' as PeriodKind }
        : detectPeriodInfo(seg.text, doc.detectedPeriod);
      const segPeriod =
        found.periodKind === 'fy' || found.periodKind === 'cy' || quarterOf(found.period) !== null
          ? found
          : detectPeriodInfo(doc.detectedPeriod, 'Unspecified');
      const mentioned = new Set(
        [...seg.text.matchAll(/\bQ[1-4]\s*['’]?\s*FY\s*['’]?\s*\d{2,4}|\bFY\s*['’]?\s*\d{2,4}(?:\s*[-–]\s*\d{2})?/gi)].map((m) => quarterOf(m[0]) ?? `FY${fiscalYearOf(m[0])}`)
      );
      const years = [...mentioned].filter((k) => k.startsWith('FY'));
      const quarters = [...mentioned].filter((k) => k.startsWith('Q'));
      const order = (k: string) => Number(k.slice(-2)) * 10 + Number(k[1]); // "Q4 FY26" -> 264
      return pairSlideLines(seg.text).map((text) => {
        // "+3.6% QoQ" is a quarterly figure, and a page about "the quarter" that names none leaves the period open.
        const quarterly = /\bq[\s-]?o[\s-]?q\b/i.test(text);
        const openQuarter = quarters.length === 0 ? /\bquarter|\bq[\s-]?o[\s-]?q\b/i.test(seg.text) : /full[\s-]year/i.test(seg.text);
        const own = quarterOf(text) !== null || (fiscalYearOf(text) !== null && !quarterly);
        // "for the full year" or "this quarter" settles it when the page names just one of them.
        const cue = own ? null : /full[\s-]year|for the year|annual/i.test(text) && years.length === 1 ? years[0] : (quarterly || /quarter/i.test(text)) && quarters.length === 1 ? quarters[0]
          // A page that opens with its quarter and names older ones only to compare: "QoQ" is about the first.
          : quarterly && quarters.length > 1 && quarters.every((k) => order(k) <= order(quarters[0])) ? quarters[0] : null;
        return {
          text,
          stated: own || cue !== null || (mentioned.size <= 1 && !openQuarter && !quarterly),
          // "Ex-KSA" leaves something out, so it is not the whole company either.
          onePart: /segment[\s-]*wise|\bby segment\b|\bcore categor/i.test(seg.text) || /\bEx-[A-Z(]|\bEx-$|EBITDA\s+[–-]\s+[A-Z][a-z]/.test(text),
          segPeriod: cue ? { period: cue, periodKind: (cue.startsWith('Q') ? 'quarter' : 'fy') as PeriodKind } : segPeriod,
          location: seg.fromImage ? `${seg.location} (read from a picture)` : seg.location,
        };
      });
    });

  for (const seg of lineSegments) {
    const text = seg.text;
    const segCurrency = detectCurrency(text, doc.detectedCurrency);
    const linePeriod = detectPeriodInfo(text, '');
    const segPeriod = linePeriod.period ? linePeriod : seg.segPeriod;
    const loc = `${doc.fileName} · ${seg.location}`;

    const pushMoney = (
      metricCategory: FinancialMetricCategory,
      metricLabel: string,
      accountingBasis: string,
      rawNum: number,
      unitStr: string | undefined,
      matchText: string,
      periodOverride?: { period: string; periodKind: PeriodKind }
    ) => {
      const localCur = /₹|\bINR\b|\bRs\.?\b|\bCr\b|\bCrore|\bLakh/i.test(matchText)
        ? 'INR'
        : /\$|\bUSD\b/i.test(matchText)
          ? 'USD'
          : segCurrency;
      const effUnit =
        metricCategory === 'cash_burn' && !unitStr && rawNum < 5000 && localCur === 'USD'
          ? 'k'
          : unitStr || (localCur === 'INR' ? 'cr' : 'm');
      const norm = normalizeMonetaryAmount(rawNum, effUnit, localCur, doc.fxPolicyApplied);
      const conf = doc.docCategory === 'pitch_deck' ? 80 : 86;
      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory,
        metricLabel,
        sourceLocation: loc,
        rawQuote: matchText.trim().slice(0, 220),
        rawValue: rawNum,
        rawUnit: effUnit,
        currency: localCur,
        nativeAmount: norm.nativeAmount,
        normalizedValue: norm.normalizedValue,
        normalizedUnit: norm.normalizedUnit,
        usdMillions: norm.usdMillions,
        inrCrores: norm.inrCrores,
        fxStatus: norm.fxStatus,
        period: periodOverride?.period || segPeriod.period,
        periodKind: periodOverride?.periodKind || segPeriod.periodKind,
        periodStated: seg.stated,
        onePart: seg.onePart,
        accountingBasis,
        confidence: conf,
        ...epistemicMeta(conf),
        extractionMethod: `${doc.format}-narrative-extractor`,
        extractedAt: now,
      });
    };

    const pushSimple = (
      metricCategory: FinancialMetricCategory,
      metricLabel: string,
      accountingBasis: string,
      val: number,
      unit: string,
      normUnit: ExtractedDocumentFact['normalizedUnit'],
      quote: string,
      nativeAmount: NativeMonetaryAmount | null = null,
      fxStatus: ExtractedDocumentFact['fxStatus'] = 'not_applicable',
      periodOverride?: { period: string; periodKind: PeriodKind }
    ) => {
      const conf = doc.docCategory === 'pitch_deck' ? 80 : 86;
      facts.push({
        id: `fact_${hexId(4)}`,
        documentId: doc.id,
        documentName: doc.fileName,
        documentVersion: doc.version,
        docCategory: doc.docCategory,
        metricCategory,
        metricLabel,
        sourceLocation: loc,
        rawQuote: quote.trim().slice(0, 220),
        rawValue: val,
        rawUnit: unit,
        currency: nativeAmount?.currency ?? segCurrency,
        nativeAmount,
        normalizedValue: val,
        normalizedUnit: normUnit,
        usdMillions: null,
        inrCrores: null,
        fxStatus,
        period: periodOverride?.period || segPeriod.period,
        periodKind: periodOverride?.periodKind || segPeriod.periodKind,
        periodStated: seg.stated,
        onePart: seg.onePart,
        accountingBasis,
        confidence: conf,
        ...epistemicMeta(conf),
        extractionMethod: `${doc.format}-narrative-extractor`,
        extractedAt: now,
      });
    };

    const periodOf = (f: ReadFigure): { period: string; periodKind: PeriodKind } | undefined => {
      const base = f.fy !== null ? `FY${String(f.fy).padStart(2, '0')}` : segPeriod.period;
      if (f.runRate) return { period: f.fy !== null ? `${base} (Run-Rate)` : 'Annualized Run-Rate', periodKind: 'run_rate' };
      if (f.partYear) {
        const named = new Set([...f.quote.matchAll(/\bQ[1-4]\s*['’]?\s*FY\s*['’]?\d{2,4}/gi)].map((m) => quarterOf(m[0])));
        const [quarter] = named;
        if (named.size === 1 && quarter) return { period: quarter, periodKind: 'quarter' };
        return {
          period: segPeriod.periodKind === 'fy' ? `Part of ${base}` : segPeriod.period,
          periodKind: /month/i.test(text) ? 'monthly' : 'quarter',
        };
      }
      return f.fy !== null ? { period: base, periodKind: 'fy' } : undefined;
    };
    const pushPct = (category: FinancialMetricCategory, label: string, basis: string, f: ReadFigure) =>
      pushSimple(category, label, basis, r1(f.value), '%', 'PCT', f.quote, null, 'not_applicable', periodOf(f));

    for (const f of readFigures(text, LABELS.gmv, 'money')) {
      if (f.value > 0) {
        pushMoney('gmv', 'Gross Merchandise Value (GMV)', 'GMV / Gross Transaction Volume', f.value, f.unit, f.quote, periodOf(f));
      }
    }
    const arrFigures = readFigures(text, LABELS.arr, 'money');
    for (const f of arrFigures) {
      const exit = f.runRate || /\bexit\b/i.test(text);
      if (f.value > 0) {
        pushMoney(
          'arr',
          'Annual Recurring Revenue (ARR)',
          exit ? 'Annualized Run-Rate ARR' : 'Reported ARR',
          f.value,
          f.unit,
          f.quote,
          exit ? { period: 'Exit Run-Rate', periodKind: 'run_rate' } : periodOf(f)
        );
      }
    }
    for (const f of readFigures(text, LABELS.revenue, 'money')) {
      if (f.value <= 0 || arrFigures.some((a) => a.value === f.value)) continue;
      pushMoney(
        'revenue',
        'Net Revenue',
        /adjusted\s+revenue/i.test(text) ? 'Adjusted Revenue' : /\bnet\b/i.test(text) ? 'Net Recognized Revenue' : f.runRate ? 'Annualized Revenue Run-Rate' : 'Reported Revenue',
        f.value,
        f.unit,
        f.quote,
        periodOf(f)
      );
    }
    for (const clause of text.split(';')) for (const f of readFigures(clause, LABELS.growth, 'pct')) {
      // Growth of orders, users or profit is not revenue growth.
      const aboutRevenue = /\b(?:revenue|sales|arr|turnover|top[\s-]?line)\b/i.test(clause);
      const aboutOther = /margin|retention|repeat|ebitda|\b(?:nov|gmv|gov|ntv|nmv|gtv|orders|users|customers|volume|profit)\b/i.test(clause);
      if (f.value > 0 && f.value <= 2000 && aboutRevenue && !aboutOther) {
        pushPct('revenue_growth', 'Revenue Growth %', /adjusted\s+revenue/i.test(clause) ? 'Adjusted Revenue Growth %' : 'YoY Growth %', f);
      }
    }
    for (const f of readFigures(text, LABELS.grossMargin, 'pct')) {
      if (Math.abs(f.value) <= 100) {
        pushPct('gross_margin', 'Gross Margin %', /product|cm1/i.test(text) ? 'Product / CM1 Gross Margin' : 'Reported Gross Margin', f);
      }
    }
    for (const f of readFigures(text, LABELS.burn, 'money')) {
      if (f.value >= 0) {
        pushMoney('cash_burn', 'Monthly Net Cash Burn', 'Monthly Cash Burn', f.value, f.unit, f.quote, {
          period: 'Monthly',
          periodKind: 'monthly',
        });
      }
    }
    for (const f of readFigures(text, LABELS.runway, 'months')) {
      if (f.value <= 240) {
        pushSimple('runway', 'Cash Runway (Months)', 'Reported Cash Runway', r1(f.value), 'months', 'MONTHS', f.quote);
      }
    }
    const adjusted = /adjusted/i.test(text);
    for (const f of readFigures(text, LABELS.ebitdaMargin, 'pct')) {
      if (f.value >= -500 && f.value <= 100 && !/\b(?:of|on)\s+(?:nov|gmv|gov|nmv|nsv|ntv|gtv|adjusted revenue)\b/i.test(text)) {
        pushPct('profitability', 'EBITDA Margin %', adjusted ? 'Adjusted EBITDA Margin %' : 'EBITDA Margin %', f);
      }
    }
    for (const f of readFigures(text, LABELS.ebitda, 'money')) {
      const isLoss = f.value > 0 && /\b(?:loss|negative)\b/i.test(text);
      pushMoney(
        'profitability',
        'EBITDA',
        adjusted ? 'Adjusted EBITDA' : 'Reported EBITDA',
        isLoss ? -f.value : f.value,
        f.unit,
        f.quote,
        periodOf(f)
      );
    }

    const custMatch =
      text.match(/\b(\d[\d,]*)\+?\s*(?:active\s+|paying\s+|enterprise\s+)?(?:customers|clients|merchants)\b/i) ||
      text.match(/\b(?:active\s+|paying\s+)?customers\s*(?:of|is|:|reached|at)\s*(\d[\d,]*)\b/i);
    if (custMatch) {
      const n = parseNumericToken(custMatch[1]);
      if (n !== null && n > 0) {
        pushSimple('customer_count', 'Active / Paying Customers', 'Reported Customer Count', Math.round(n), 'customers', 'COUNT', custMatch[0]);
      }
    }

    const retMatch =
      text.match(/\b(NRR|net\s+revenue\s+retention|GRR|gross\s+revenue\s+retention|90[\s-]?day\s+repeat|12[\s-]?month\s+repeat|repeat\s+rate)\b[^0-9\n]{0,18}(\d+(?:\.\d+)?)\s*%/i) ||
      text.match(/(\d+(?:\.\d+)?)\s*%\s*(NRR|net\s+revenue\s+retention|GRR|repeat\s+rate|90[\s-]?day\s+repeat)/i);
    if (retMatch) {
      const isNumFirst = /^\d/.test(retMatch[1]);
      const rawN = parseNumericToken(isNumFirst ? retMatch[1] : retMatch[2]);
      const kindLbl = (isNumFirst ? retMatch[2] : retMatch[1]).toLowerCase();
      if (rawN !== null && rawN > 0 && rawN <= 300) {
        pushSimple(
          'retention',
          kindLbl.includes('grr') ? 'Gross Revenue Retention (GRR)' : kindLbl.includes('repeat') ? 'Customer Repeat Rate' : 'Net Revenue Retention (NRR)',
          kindLbl.includes('grr') ? 'GRR %' : kindLbl.includes('repeat') ? 'Cohort Repeat Rate %' : 'NRR %',
          r1(rawN),
          '%',
          'PCT',
          retMatch[0]
        );
      }
    }

    for (const f of readFigures(text, LABELS.contribution, 'pct')) {
      if (Math.abs(f.value) <= 100 && !/\b(?:of|on)\s+(?:nov|gmv|gov|nmv|nsv|ntv|gtv)\b/i.test(text)) pushPct('channel_economics', 'Contribution Margin %', 'Contribution Margin %', f);
    }

    const cacMatch = text.match(/\bCAC\b[^0-9₹$€£\n]{0,16}(?:₹|Rs\.?\s*|INR\s*|\$|USD\s*)?([\d,.]+)\s*(K)?\b/i);
    if (cacMatch) {
      const n = parseNumericToken(cacMatch[1]);
      if (n !== null && n > 0) {
        const mult = cacMatch[2]?.toLowerCase() === 'k' ? 1000 : 1;
        const localCur: SupportedDocCurrency = /₹|Rs|INR/i.test(cacMatch[0]) ? 'INR' : segCurrency;
        const nativeAmt = buildNativeMonetaryAmount({
          rawValue: n * mult,
          unitRaw: 'raw',
          currency: localCur,
          defaultUnitWhenUnspecified: 'raw',
        });
        const usdConv = convertCurrencyWithPolicy(nativeAmt, 'USD', doc.fxPolicyApplied);
        const isUsdOrConverted = usdConv.convertedBaseAmount !== null;
        pushSimple(
          'channel_economics',
          'Customer Acquisition Cost (CAC)',
          'Reported CAC',
          isUsdOrConverted ? r2(usdConv.convertedBaseAmount!) : r2(n * mult),
          isUsdOrConverted ? 'USD' : localCur,
          isUsdOrConverted ? 'USD' : 'NATIVE_UNIT',
          cacMatch[0],
          nativeAmt,
          usdConv.status
        );
      }
    }
  }

  return dedupeFacts(facts);
}

/** Reads pages that are only pictures. Supplied by the browser; without it such pages are reported, not guessed. */
export type ImagePageReader = (pdf: Uint8Array, pages: number[], fileName: string) => Promise<Map<number, PdfText[]>>;

/** PDF text is measured from the bottom of the page; slides are read from the top. */
const toBlocks = (words: PdfText[]): Block[] => words.map((w) => ({ s: w.s, x: w.x, y: -w.y - (w.h ?? 10), w: w.w, h: w.h ?? 10 }));

function picturePageText(words: PdfText[]): string {
  const blocks = wordsToBlocks(toBlocks(words));
  return slideText(blocks, blocks.map((b) => b.s).join('\n'));
}

/** Pair the numbers and labels of a PDF deck by position, page by page. */
async function pdfSlideTexts(buffer: Uint8Array, plain: Map<number, string>): Promise<Map<number, string>> {
  const { getDocumentProxy } = await import('unpdf');
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const out = new Map<number, string>();
  for (const [n, text] of plain) {
    const content = await (await pdf.getPage(n)).getTextContent();
    const words: PdfText[] = [];
    for (const it of content.items) {
      if ('str' in it && it.str.trim()) words.push({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width, h: Math.abs(it.transform[3]) || it.height || 10 });
    }
    out.set(n, slideText(wordsToBlocks(toBlocks(words)), text));
  }
  return out;
}

export async function ingestDocumentBuffer(params: {
  readImagePages?: ImagePageReader;
  dealRoomId: string;
  orgId: string;
  fileName: string;
  buffer: Uint8Array;
  mimeType?: string;
  docCategory?: DealDocCategory;
  documentOrigin?: DocumentOrigin;
  uploadedBy: string;
  existingVersion?: number;
  currencyHint?: SupportedDocCurrency;
  periodHint?: string;
  fxPolicy?: FxPolicy | null;
}): Promise<DocumentIngestionResult> {
  const buf = params.buffer;
  const format = detectFileFormat(params.fileName, params.mimeType);
  const docCategory = inferDocCategory(params.fileName, format, params.docCategory);
  const documentOrigin = mapDocCategoryToOrigin(docCategory, params.documentOrigin);
  const sha256 = await sha256Hex(buf);
  const now = new Date().toISOString();
  const fxPolicyApplied = params.fxPolicy && params.fxPolicy.rates.length > 0 ? params.fxPolicy : null;
  const resolvedUsdToInr = resolveExplicitFxMultiplier('USD', 'INR', fxPolicyApplied);
  const fxInrPerUsd = resolvedUsdToInr ? r4(resolvedUsdToInr.multiplier) : null;

  let segments: ExtractedDocumentSegment[] = [];
  let warnings: string[] = [];
  let sheetNames: string[] = [];
  let pageOrSlideCount = 0;
  let readAsTable = false;
  let deckTables: ExtractedDocumentSegment[] = [];
  let extractionStatus: ExtractionStatus = 'empty';

  if (buf.length === 0) {
    warnings.push('Uploaded file is 0 bytes (empty).');
    extractionStatus = 'empty';
  } else if (format === 'pdf') {
    const res = await parsePdfBinary(buf);
    segments = res.segments;
    warnings = res.warnings;
    pageOrSlideCount = res.pageCount;
    extractionStatus = res.extractionStatus;
    if (docCategory === 'pitch_deck') {
      const texts = await pdfSlideTexts(buf, new Map(segments.filter((g) => !g.isUnreadableOrEmpty).map((g) => [g.segmentIndex, g.text])));
      segments = segments.map((g) => (texts.has(g.segmentIndex) ? { ...g, text: texts.get(g.segmentIndex)! } : g));
    }
    const blank = segments.filter((g) => g.isUnreadableOrEmpty).map((g) => g.segmentIndex);
    const fromImages = params.readImagePages && blank.length > 0 ? await params.readImagePages(buf, blank, params.fileName) : new Map<number, PdfText[]>();
    if (fromImages.size > 0) {
      segments = segments.map((g) => {
        const words = fromImages.get(g.segmentIndex);
        const text = words ? picturePageText(words) : '';
        return text.length >= 15 ? { ...g, text, isUnreadableOrEmpty: false, fromImage: true } : g;
      });
      const left = segments.filter((g) => g.isUnreadableOrEmpty).length;
      extractionStatus = left === segments.length ? 'scanned_or_unreadable' : left > 0 ? 'partial' : 'extracted';
    }
    if (docCategory === 'pitch_deck') {
      const tables = await parsePdfAccounts(buf, fromImages);
      deckTables = tables.segments;
    }
    if (docCategory === 'financial_model' || docCategory === 'management_accounts') {
      const tables = await parsePdfAccounts(buf, fromImages);
      warnings.push(...tables.warnings);
      if (tables.segments.length > 0) {
        segments = tables.segments;
        readAsTable = true;
      }
    }
  } else if (format === 'xlsx') {
    const res = await parseXlsxBinary(buf);
    segments = res.segments;
    sheetNames = res.sheetNames;
    warnings = res.warnings;
    pageOrSlideCount = res.sheetNames.length;
    extractionStatus = res.extractionStatus;
  } else if (format === 'pptx') {
    const res = await parsePptxBinary(buf);
    segments = res.segments;
    warnings = res.warnings;
    pageOrSlideCount = res.slideCount;
    extractionStatus = res.extractionStatus;
  } else if (format === 'docx') {
    const res = await parseDocxBinary(buf);
    segments = res.segments;
    warnings = res.warnings;
    pageOrSlideCount = segments.length;
    extractionStatus = res.extractionStatus;
  } else if (format === 'csv') {
    const res = parseCsvBuffer(buf);
    segments = res.segments;
    sheetNames = ['CSV'];
    warnings = res.warnings;
    pageOrSlideCount = 1;
    extractionStatus = res.extractionStatus;
  } else {
    const res = parseTextBuffer(buf);
    segments = res.segments;
    warnings = res.warnings;
    pageOrSlideCount = 1;
    extractionStatus = res.extractionStatus;
  }

  const combinedText = segments.map((s) => s.text).filter(Boolean).join('\n');
  const detectedCurrency = detectCurrency(combinedText, params.currencyHint);
  const periodMeta = detectPeriodInfo(combinedText, params.periodHint || 'Unspecified');

  const document: StoredDealDocument = {
    id: `doc_${hexId(5)}`,
    dealRoomId: params.dealRoomId,
    orgId: params.orgId,
    fileName: params.fileName,
    mimeType: params.mimeType || 'application/octet-stream',
    format,
    docCategory,
    documentOrigin,
    version: (params.existingVersion ?? 0) + 1,
    sha256,
    byteSize: buf.length,
    uploadedBy: params.uploadedBy,
    uploadedAt: now,
    extractionStatus,
    pageOrSlideCount,
    sheetNames,
    warnings,
    rawTextPreview: combinedText.slice(0, 1200),
    totalCharacters: combinedText.length,
    segmentCount: segments.length,
    segments,
    detectedCurrency,
    detectedPeriod: periodMeta.period,
    fxInrPerUsd,
    fxPolicyApplied,
  };

  const facts =
    format === 'xlsx' || format === 'csv' || readAsTable
      ? extractFactsFromTabularSegments(document)
      : deckTables.length === 0
        ? extractFactsFromNarrativeSegments(document)
        : [
            ...extractFactsFromTabularSegments({ ...document, segments: deckTables }),
            // A page read as a table is not read again as sentences.
            ...extractFactsFromNarrativeSegments({ ...document, segments: segments.filter((g) => !deckTables.some((t) => t.location === g.location)) }),
          ];

  return { document, facts };
}
