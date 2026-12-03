// MeridianVC — Project Ascension V3
// Real Binary Institutional Exports (.docx, .pptx, .pdf, .xlsx)
// Uses docx, pptxgenjs, pdf-lib, and exceljs.
// SINGLE SOURCE OF TRUTH: Every export consumes ONE validated DealExportSnapshot or LpExportSnapshot
// so all figures match identically across DOCX, PPTX, PDF, and XLSX deliverables.

import type { DealRoomRecord } from './dealRoomStore';
import type { LpReportResult } from './financialStudio';

export interface ValidatedExportMetric {
  key: string;
  label: string;
  formattedValue: string;
  numericValue: number | null;
  unit: string;
  provenance: string;
  sourceCitation: string;
}

export interface DealExportSnapshot {
  generatedAt: string;
  fundName: string;
  dealRoomId: string;
  companyName: string;
  sector: string;
  stage: string;
  geography: string;
  currency: 'USD' | 'INR';
  validatedMetrics: ValidatedExportMetric[];
  contradictions: Array<{
    metricLabel: string;
    materiality: string;
    claimA: string;
    claimALocation: string;
    claimB: string;
    claimBLocation: string;
    deltaSummary: string;
    status: string;
    investigationPrompt: string;
  }>;
  memoSections: Array<{
    title: string;
    version: number;
    content: string;
    lastEditedBy: string;
  }>;
  humanIcGovernance: {
    stage: string;
    quorumSummary: string;
    finalDecisionLabel: string;
    humanVotes: Array<{
      memberName: string;
      role: string;
      vote: string;
      rationale: string;
    }>;
    aiSimulatedPerspectives: Array<{
      badge: string;
      lensName: string;
      stanceSummary: string;
      keyArguments: string[];
    }>;
  };
  capTableSummary: {
    available: boolean;
    ownershipSumsTo100: boolean;
    postRoundTotalShares: number;
    legalDisclaimer: string;
    stakeholders: Array<{
      stakeholderName: string;
      shareClassName: string;
      postRoundOwnershipPct: number;
      investedM: number;
      liquidationPrefAmountM: number;
    }>;
    validationFlags: string[];
  };
  documentsList: Array<{
    fileName: string;
    version: number;
    format: string;
    extractionStatus: string;
    pageOrSlideCount: number;
  }>;
}

/**
 * Builds ONE canonical validated snapshot from a DealRoomRecord.
 * Every binary export (.docx, .pptx, .pdf, .xlsx) reads exclusively from this snapshot.
 */
export function buildDealExportSnapshot(
  room: DealRoomRecord,
  fundName: string
): DealExportSnapshot {
  const validatedMetrics: ValidatedExportMetric[] = [];

  if (room.financialModel) {
    for (const m of room.financialModel.metricList) {
      validatedMetrics.push({
        key: m.key,
        label: m.label,
        formattedValue: m.formatted,
        numericValue: m.value,
        unit: m.unit,
        provenance: m.provenance,
        sourceCitation: m.formula,
      });
    }
  } else {
    // Derive from highest-confidence extracted facts (prefer financial_model / xlsx over pitch_deck)
    const byCat = new Map<string, typeof room.extractedFacts[number]>();
    for (const f of room.extractedFacts) {
      const prev = byCat.get(f.metricCategory);
      if (!prev || f.confidence > prev.confidence) {
        byCat.set(f.metricCategory, f);
      }
    }
    for (const f of byCat.values()) {
      const valStr =
        f.normalizedUnit === 'PCT'
          ? `${f.normalizedValue}%`
          : f.normalizedUnit === 'MONTHS'
            ? `${f.normalizedValue} mo`
            : f.normalizedUnit === 'COUNT'
              ? `${f.normalizedValue}`
              : f.currency === 'INR' && f.inrCrores !== null
                ? `INR ${f.inrCrores} Cr`
                : `$${f.usdMillions ?? f.normalizedValue}M`;
      validatedMetrics.push({
        key: f.metricCategory,
        label: f.metricLabel,
        formattedValue: valStr,
        numericValue: f.normalizedValue,
        unit: f.normalizedUnit,
        provenance: f.extractionMethod,
        sourceCitation: f.sourceLocation,
      });
    }
  }

  const contradictions = room.contradictions.map((c) => ({
    metricLabel: c.metricLabel,
    materiality: c.materiality.toUpperCase(),
    claimA: c.claimA.rawValueFormatted,
    claimALocation: c.claimA.sourceLocation,
    claimB: c.claimB.rawValueFormatted,
    claimBLocation: c.claimB.sourceLocation,
    deltaSummary: c.quantitativeDelta.summary,
    status: c.resolution.status,
    investigationPrompt: c.investigationPrompt,
  }));

  const wf = room.icWorkflow;
  const qs = wf.quorumStatus;

  return {
    generatedAt: new Date().toISOString(),
    fundName,
    dealRoomId: room.id,
    companyName: room.companyName,
    sector: room.sector,
    stage: room.stage,
    geography: room.geography,
    currency: room.currency,
    validatedMetrics,
    contradictions,
    memoSections: wf.memoSections.map((s) => ({
      title: s.title,
      version: s.version,
      content: s.content,
      lastEditedBy: s.lastEditedBy,
    })),
    humanIcGovernance: {
      stage: wf.stage,
      quorumSummary: `${qs.votesCastCount}/${qs.eligibleVotersCount} eligible human votes cast (quorum required: ${qs.quorumRequiredCount}; quorum ${qs.quorumMet ? 'MET' : 'NOT MET'}; weighted approval: ${qs.approveWeightedPct}%)`,
      finalDecisionLabel: wf.finalDecision
        ? `${wf.finalDecision.decision} by ${wf.finalDecision.decidedBy} on ${wf.finalDecision.decidedAt.slice(0, 10)}`
        : 'PENDING HUMAN IC VOTE',
      humanVotes: wf.humanVotes.map((v) => ({
        memberName: v.memberName,
        role: v.memberRole,
        vote: v.vote.toUpperCase(),
        rationale: v.rationale,
      })),
      aiSimulatedPerspectives: wf.aiSimulatedPerspectives.map((p) => ({
        badge: p.badge,
        lensName: p.lensName,
        stanceSummary: p.stanceSummary,
        keyArguments: p.keyArguments,
      })),
    },
    capTableSummary: room.capTable
      ? {
          available: true,
          ownershipSumsTo100: room.capTable.ownershipSumsTo100,
          postRoundTotalShares: room.capTable.postRoundTotalShares,
          legalDisclaimer: room.capTable.legalDisclaimer,
          stakeholders: room.capTable.stakeholders.map((s) => ({
            stakeholderName: s.stakeholderName,
            shareClassName: s.shareClassName,
            postRoundOwnershipPct: s.postRoundOwnershipPct,
            investedM: s.investedM,
            liquidationPrefAmountM: s.liquidationPrefAmountM,
          })),
          validationFlags: room.capTable.validationFlags.map((f) => `[${f.severity.toUpperCase()}] ${f.message}`),
        }
      : {
          available: false,
          ownershipSumsTo100: false,
          postRoundTotalShares: 0,
          legalDisclaimer: 'No cap table uploaded or modelled yet.',
          stakeholders: [],
          validationFlags: [],
        },
    documentsList: room.documents.map((d) => ({
      fileName: d.fileName,
      version: d.version,
      format: d.format.toUpperCase(),
      extractionStatus: d.extractionStatus,
      pageOrSlideCount: d.pageOrSlideCount,
    })),
  };
}

/** Strips non-WinAnsi characters safely for pdf-lib StandardFonts (Helvetica) */
function sanitizePdfText(str: string): string {
  return String(str || '')
    .replace(/₹/g, 'INR ')
    .replace(/—|–/g, '-')
    .replace(/“|”/g, '"')
    .replace(/‘|’/g, "'")
    .replace(/•|·/g, '-')
    .replace(/×/g, 'x')
    .replace(/[^\x20-\x7E\n]/g, ' ');
}

function wrapTextLines(text: string, maxChars: number): string[] {
  const out: string[] = [];
  for (const para of sanitizePdfText(text).split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      out.push('');
      continue;
    }
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > maxChars) {
        if (line) out.push(line);
        line = w;
      } else {
        line = line ? `${line} ${w}` : w;
      }
    }
    if (line) out.push(line);
  }
  return out;
}

// ============================================================================
// 1. REAL .DOCX INVESTMENT MEMO EXPORT (via `docx`)
// ============================================================================

export async function exportInvestmentMemoDocx(snapshot: DealExportSnapshot): Promise<Buffer> {
  const {
    Document,
    HeadingLevel,
    Packer,
    Paragraph,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
  } = await import('docx');

  const children: Array<InstanceType<typeof Paragraph> | InstanceType<typeof Table>> = [
    new Paragraph({
      text: `${snapshot.fundName} — Institutional Investment Committee Memo`,
      heading: HeadingLevel.TITLE,
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `Company: ${snapshot.companyName}  |  `, bold: true }),
        new TextRun({ text: `Sector: ${snapshot.sector}  |  Stage: ${snapshot.stage}  |  Currency: ${snapshot.currency}` }),
      ],
    }),
    new Paragraph({
      children: [
        new TextRun({ text: `Human IC Decision Status: ${snapshot.humanIcGovernance.finalDecisionLabel}`, bold: true }),
        new TextRun({ text: `  |  Generated: ${snapshot.generatedAt.slice(0, 10)}` }),
      ],
    }),
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Validated Key Financial & Operational Figures', heading: HeadingLevel.HEADING_1 }),
  ];

  if (snapshot.validatedMetrics.length > 0) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: ['Metric', 'Validated Value', 'Provenance', 'Citation / Formula'].map(
              (h) =>
                new TableCell({
                  children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })],
                })
            ),
          }),
          ...snapshot.validatedMetrics.map(
            (m) =>
              new TableRow({
                children: [m.label, m.formattedValue, m.provenance, m.sourceCitation].map(
                  (cell) => new TableCell({ children: [new Paragraph(cell)] })
                ),
              })
          ),
        ],
      })
    );
  } else {
    children.push(new Paragraph('No financial metrics extracted yet.'));
  }

  children.push(
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Deck-vs-P&L Contradiction Reconciliation Audit', heading: HeadingLevel.HEADING_1 })
  );

  if (snapshot.contradictions.length > 0) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({
            children: ['Metric', 'Materiality', 'Claim A (Source)', 'Claim B (Source)', 'Delta & Status'].map(
              (h) =>
                new TableCell({
                  children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })],
                })
            ),
          }),
          ...snapshot.contradictions.map(
            (c) =>
              new TableRow({
                children: [
                  c.metricLabel,
                  c.materiality,
                  `${c.claimA} (${c.claimALocation})`,
                  `${c.claimB} (${c.claimBLocation})`,
                  `${c.deltaSummary} [${c.status}]`,
                ].map((txt) => new TableCell({ children: [new Paragraph(txt)] })),
              })
          ),
        ],
      })
    );
  } else {
    children.push(new Paragraph('No open cross-document contradictions detected.'));
  }

  children.push(
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Investment Memo Sections (Editable Studio)', heading: HeadingLevel.HEADING_1 })
  );

  for (const sec of snapshot.memoSections) {
    children.push(
      new Paragraph({ text: `${sec.title} (v${sec.version})`, heading: HeadingLevel.HEADING_2 })
    );
    for (const line of sec.content.split(/\r?\n/)) {
      if (line.trim()) children.push(new Paragraph(line));
    }
  }

  children.push(
    new Paragraph({ text: '' }),
    new Paragraph({ text: 'Human Investment Committee Governance & Voting Record', heading: HeadingLevel.HEADING_1 }),
    new Paragraph(`Quorum Status: ${snapshot.humanIcGovernance.quorumSummary}`),
    new Paragraph(`Recorded Decision: ${snapshot.humanIcGovernance.finalDecisionLabel}`)
  );

  for (const v of snapshot.humanIcGovernance.humanVotes) {
    children.push(
      new Paragraph({
        children: [
          new TextRun({ text: `${v.memberName} (${v.role}) — ${v.vote}: `, bold: true }),
          new TextRun(v.rationale),
        ],
      })
    );
  }

  if (snapshot.humanIcGovernance.aiSimulatedPerspectives.length > 0) {
    children.push(
      new Paragraph({ text: '' }),
      new Paragraph({
        text: 'AI-Simulated IC Perspectives (NON-BINDING — Cannot Vote or Approve)',
        heading: HeadingLevel.HEADING_2,
      })
    );
    for (const p of snapshot.humanIcGovernance.aiSimulatedPerspectives) {
      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: `[${p.badge}] ${p.lensName}: `, bold: true }),
            new TextRun(p.stanceSummary),
          ],
        })
      );
    }
  }

  if (snapshot.capTableSummary.available) {
    children.push(
      new Paragraph({ text: '' }),
      new Paragraph({ text: 'Cap Table Summary', heading: HeadingLevel.HEADING_1 }),
      new Paragraph(
        `Ownership Totals Validated (=100%): ${snapshot.capTableSummary.ownershipSumsTo100 ? 'YES' : 'FLAGGED'} | Post-Round Shares: ${snapshot.capTableSummary.postRoundTotalShares.toLocaleString('en-US')}`
      ),
      new Paragraph(snapshot.capTableSummary.legalDisclaimer)
    );
  }

  const doc = new Document({
    creator: 'MeridianVC Ascension V3',
    title: `${snapshot.companyName} — IC Investment Memo`,
    sections: [{ children }],
  });

  const buf = await Packer.toBuffer(doc);
  return Buffer.from(buf);
}

// ============================================================================
// 2. REAL .PPTX IC PRESENTATION EXPORT (via `pptxgenjs`)
// ============================================================================

export async function exportIcPresentationPptx(snapshot: DealExportSnapshot): Promise<Buffer> {
  const PptxGenJS = (await import('pptxgenjs')).default;
  const pptx = new PptxGenJS();
  pptx.author = 'MeridianVC Ascension V3';
  pptx.company = snapshot.fundName;
  pptx.title = `${snapshot.companyName} — IC Presentation`;
  pptx.layout = 'LAYOUT_WIDE';

  const FOREST = '0B251F';
  const PARCHMENT = 'FAF8F3';
  const GOLD = 'B68D40';
  const INK = '10211B';
  const MUTED = '4F615A';

  // Slide 1: Cover
  const s1 = pptx.addSlide();
  s1.background = { color: FOREST };
  s1.addText(snapshot.fundName.toUpperCase(), {
    x: 0.7, y: 0.8, w: 11.5, h: 0.4,
    fontSize: 12, bold: true, color: GOLD, fontFace: 'Georgia',
  });
  s1.addText(`${snapshot.companyName}\nInvestment Committee Presentation`, {
    x: 0.7, y: 1.7, w: 11.5, h: 1.8,
    fontSize: 34, bold: true, color: PARCHMENT, fontFace: 'Georgia',
  });
  s1.addText(
    `${snapshot.sector}  |  ${snapshot.stage}  |  ${snapshot.geography}  |  Currency: ${snapshot.currency}`,
    { x: 0.7, y: 3.8, w: 11.5, h: 0.5, fontSize: 14, color: 'D3DED9' }
  );
  s1.addText(`Human IC Status: ${snapshot.humanIcGovernance.finalDecisionLabel}  |  ${snapshot.generatedAt.slice(0, 10)}`, {
    x: 0.7, y: 6.4, w: 11.5, h: 0.4, fontSize: 11, color: GOLD,
  });

  // Slide 2: Validated Financial & Operating Metrics
  const s2 = pptx.addSlide();
  s2.background = { color: PARCHMENT };
  s2.addText('Validated Financial & Unit-Economics Snapshot', {
    x: 0.6, y: 0.4, w: 12, h: 0.5, fontSize: 22, bold: true, color: FOREST, fontFace: 'Georgia',
  });
  const metricRows: Array<Array<{ text: string; options?: Record<string, unknown> }>> = [
    [
      { text: 'Metric', options: { bold: true, fill: { color: FOREST }, color: PARCHMENT } },
      { text: 'Validated Value', options: { bold: true, fill: { color: FOREST }, color: PARCHMENT } },
      { text: 'Provenance', options: { bold: true, fill: { color: FOREST }, color: PARCHMENT } },
      { text: 'Citation / Formula', options: { bold: true, fill: { color: FOREST }, color: PARCHMENT } },
    ],
    ...snapshot.validatedMetrics.slice(0, 10).map((m) => [
      { text: m.label },
      { text: m.formattedValue, options: { bold: true } },
      { text: m.provenance },
      { text: m.sourceCitation.slice(0, 75) },
    ]),
  ];
  s2.addTable(metricRows, {
    x: 0.6, y: 1.15, w: 12.1, fontSize: 10, border: { pt: 0.5, color: 'DFD9CC' },
  });

  // Slide 3: Deck-vs-P&L Contradiction Reconciliation
  const s3 = pptx.addSlide();
  s3.background = { color: PARCHMENT };
  s3.addText('Deck-vs-P&L Cross-Document Contradiction Audit', {
    x: 0.6, y: 0.4, w: 12, h: 0.5, fontSize: 22, bold: true, color: FOREST, fontFace: 'Georgia',
  });
  if (snapshot.contradictions.length > 0) {
    const cRows: Array<Array<{ text: string; options?: Record<string, unknown> }>> = [
      [
        { text: 'Metric & Severity', options: { bold: true, fill: { color: '8B1E1E' }, color: 'FFFFFF' } },
        { text: 'Claim A', options: { bold: true, fill: { color: '8B1E1E' }, color: 'FFFFFF' } },
        { text: 'Claim B', options: { bold: true, fill: { color: '8B1E1E' }, color: 'FFFFFF' } },
        { text: 'Delta & Status', options: { bold: true, fill: { color: '8B1E1E' }, color: 'FFFFFF' } },
      ],
      ...snapshot.contradictions.slice(0, 6).map((c) => [
        { text: `${c.metricLabel} [${c.materiality}]`, options: { bold: true } },
        { text: `${c.claimA}\n(${c.claimALocation})` },
        { text: `${c.claimB}\n(${c.claimBLocation})` },
        { text: `${c.deltaSummary}\nStatus: ${c.status}` },
      ]),
    ];
    s3.addTable(cRows, {
      x: 0.6, y: 1.15, w: 12.1, fontSize: 9.5, border: { pt: 0.5, color: 'DFD9CC' },
    });
  } else {
    s3.addText('Zero unresolved cross-document contradictions detected across current files.', {
      x: 0.6, y: 1.5, w: 11.5, h: 0.6, fontSize: 14, color: '0F766E',
    });
  }

  // Slides 4..6: Key Memo Sections
  for (const sec of snapshot.memoSections.slice(0, 4)) {
    const s = pptx.addSlide();
    s.background = { color: PARCHMENT };
    s.addText(`${sec.title} (v${sec.version})`, {
      x: 0.6, y: 0.4, w: 12, h: 0.5, fontSize: 20, bold: true, color: FOREST, fontFace: 'Georgia',
    });
    s.addText(sec.content.slice(0, 1400), {
      x: 0.6, y: 1.15, w: 12, h: 5.5, fontSize: 12, color: INK, valign: 'top',
    });
    s.addText(`Last edited by ${sec.lastEditedBy}  |  ${snapshot.companyName}`, {
      x: 0.6, y: 6.85, w: 12, h: 0.3, fontSize: 9, color: MUTED,
    });
  }

  // Final Slide: Human IC Governance & Non-Binding AI-Simulated Perspectives
  const sLast = pptx.addSlide();
  sLast.background = { color: PARCHMENT };
  sLast.addText('Human IC Governance & Non-Binding AI-Simulated Perspectives', {
    x: 0.6, y: 0.4, w: 12, h: 0.5, fontSize: 20, bold: true, color: FOREST, fontFace: 'Georgia',
  });
  sLast.addText(
    `Binding Human IC Quorum: ${snapshot.humanIcGovernance.quorumSummary}\nDecision: ${snapshot.humanIcGovernance.finalDecisionLabel}`,
    { x: 0.6, y: 1.1, w: 12, h: 0.9, fontSize: 12, bold: true, color: INK }
  );
  const voteLines =
    snapshot.humanIcGovernance.humanVotes.length > 0
      ? snapshot.humanIcGovernance.humanVotes
          .map((v) => `• ${v.memberName} (${v.role}): ${v.vote} — ${v.rationale}`)
          .join('\n')
      : '• No binding human votes cast yet.';
  sLast.addText(`Human IC Votes:\n${voteLines}`, {
    x: 0.6, y: 2.1, w: 12, h: 1.8, fontSize: 11, color: INK, valign: 'top',
  });
  const simLines =
    snapshot.humanIcGovernance.aiSimulatedPerspectives.length > 0
      ? snapshot.humanIcGovernance.aiSimulatedPerspectives
          .map((p) => `[NON-BINDING SIMULATED] ${p.lensName}: ${p.stanceSummary}`)
          .join('\n')
      : 'No AI-Simulated IC Perspectives generated yet.';
  sLast.addText(`AI-Simulated IC Perspectives (NON-BINDING — Cannot Vote or Approve):\n${simLines}`, {
    x: 0.6, y: 4.2, w: 12, h: 2.4, fontSize: 10, color: MUTED, valign: 'top',
  });

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as Uint8Array);
}

// ============================================================================
// 3. REAL .PDF BRIEF EXPORT (via `pdf-lib`)
// ============================================================================

export async function exportBriefPdf(snapshot: DealExportSnapshot): Promise<Buffer> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([612, 792]);
  let y = 748;

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      page = pdfDoc.addPage([612, 792]);
      y = 748;
    }
  };

  const drawHeading = (text: string, size = 14) => {
    ensureSpace(size + 14);
    y -= 6;
    page.drawText(sanitizePdfText(text), {
      x: 44,
      y,
      size,
      font: fontBold,
      color: rgb(0.043, 0.145, 0.122),
    });
    y -= size + 8;
  };

  const drawBody = (text: string, size = 9.5, indent = 44) => {
    const maxChars = Math.max(40, Math.floor((524 - (indent - 44)) / (size * 0.52)));
    for (const line of wrapTextLines(text, maxChars)) {
      ensureSpace(size + 5);
      page.drawText(line, {
        x: indent,
        y,
        size,
        font: fontRegular,
        color: rgb(0.1, 0.16, 0.14),
      });
      y -= size + 4;
    }
  };

  // Header Banner
  page.drawRectangle({ x: 0, y: 730, width: 612, height: 62, color: rgb(0.043, 0.145, 0.122) });
  page.drawText(sanitizePdfText(`${snapshot.fundName} - INSTITUTIONAL IC BRIEF`), {
    x: 44, y: 766, size: 10, font: fontBold, color: rgb(0.83, 0.69, 0.22),
  });
  page.drawText(sanitizePdfText(`${snapshot.companyName} (${snapshot.sector} | ${snapshot.stage})`), {
    x: 44, y: 744, size: 16, font: fontBold, color: rgb(0.98, 0.97, 0.95),
  });
  y = 708;

  drawBody(`Generated: ${snapshot.generatedAt.slice(0, 10)} | Currency: ${snapshot.currency} | Human IC Decision: ${snapshot.humanIcGovernance.finalDecisionLabel}`);
  drawBody(`Quorum: ${snapshot.humanIcGovernance.quorumSummary}`);

  drawHeading('1. Validated Financial & Unit-Economics Figures');
  if (snapshot.validatedMetrics.length === 0) {
    drawBody('No validated metrics available yet.');
  } else {
    for (const m of snapshot.validatedMetrics) {
      drawBody(`- ${m.label}: ${m.formattedValue} [${m.provenance}] (${m.sourceCitation})`, 9.5, 52);
    }
  }

  drawHeading('2. Deck-vs-P&L Contradiction Reconciliation');
  if (snapshot.contradictions.length === 0) {
    drawBody('Zero unresolved cross-document contradictions detected.');
  } else {
    for (const c of snapshot.contradictions) {
      drawBody(
        `- [${c.materiality}] ${c.metricLabel}: ${c.claimA} (${c.claimALocation}) vs ${c.claimB} (${c.claimBLocation}) | Delta: ${c.deltaSummary} | Status: ${c.status}`,
        9.5,
        52
      );
    }
  }

  drawHeading('3. Investment Memo Highlights');
  for (const sec of snapshot.memoSections) {
    drawHeading(`${sec.title} (v${sec.version})`, 11);
    drawBody(sec.content.slice(0, 900), 9.5, 50);
  }

  drawHeading('4. Human IC Votes & Non-Binding AI-Simulated Perspectives');
  if (snapshot.humanIcGovernance.humanVotes.length === 0) {
    drawBody('No binding human IC votes recorded yet.');
  } else {
    for (const v of snapshot.humanIcGovernance.humanVotes) {
      drawBody(`- HUMAN VOTE: ${v.memberName} (${v.role}) -> ${v.vote}: ${v.rationale}`, 9.5, 52);
    }
  }
  for (const p of snapshot.humanIcGovernance.aiSimulatedPerspectives) {
    drawBody(`- [AI-SIMULATED NON-BINDING] ${p.lensName}: ${p.stanceSummary}`, 9, 52);
  }

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

// ============================================================================
// 4. REAL .XLSX FINANCIAL & DILIGENCE WORKBOOK EXPORT (via `exceljs`)
// ============================================================================

export async function exportFinancialWorkbookXlsx(snapshot: DealExportSnapshot): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MeridianVC Ascension V3';
  wb.created = new Date();

  // Sheet 1: Executive Summary
  const wsSummary = wb.addWorksheet('Executive_Summary');
  wsSummary.columns = [
    { header: 'Field', key: 'field', width: 32 },
    { header: 'Value', key: 'value', width: 48 },
    { header: 'Provenance / Notes', key: 'notes', width: 48 },
  ];
  wsSummary.addRow({ field: 'Fund Name', value: snapshot.fundName, notes: 'Workspace Configuration' });
  wsSummary.addRow({ field: 'Company Name', value: snapshot.companyName, notes: snapshot.dealRoomId });
  wsSummary.addRow({ field: 'Sector & Stage', value: `${snapshot.sector} / ${snapshot.stage}`, notes: snapshot.geography });
  wsSummary.addRow({ field: 'Reporting Currency', value: snapshot.currency, notes: snapshot.generatedAt });
  wsSummary.addRow({ field: 'Human IC Decision', value: snapshot.humanIcGovernance.finalDecisionLabel, notes: snapshot.humanIcGovernance.quorumSummary });
  wsSummary.addRow({ field: 'Open Contradictions', value: snapshot.contradictions.filter((c) => c.status === 'open').length, notes: `Total detected: ${snapshot.contradictions.length}` });
  wsSummary.getRow(1).font = { bold: true };

  // Sheet 2: Validated Financial Model
  const wsModel = wb.addWorksheet('Financial_Model');
  wsModel.columns = [
    { header: 'Metric Key', key: 'key', width: 26 },
    { header: 'Metric Label', key: 'label', width: 34 },
    { header: 'Numeric Value', key: 'num', width: 18 },
    { header: 'Formatted Value', key: 'fmt', width: 22 },
    { header: 'Unit', key: 'unit', width: 14 },
    { header: 'Provenance', key: 'prov', width: 26 },
    { header: 'Source Citation / Formula', key: 'cite', width: 46 },
  ];
  for (const m of snapshot.validatedMetrics) {
    wsModel.addRow({
      key: m.key,
      label: m.label,
      num: m.numericValue,
      fmt: m.formattedValue,
      unit: m.unit,
      prov: m.provenance,
      cite: m.sourceCitation,
    });
  }
  wsModel.getRow(1).font = { bold: true };

  // Sheet 3: Contradictions Audit
  const wsConf = wb.addWorksheet('Contradictions_Audit');
  wsConf.columns = [
    { header: 'Metric', key: 'metric', width: 26 },
    { header: 'Materiality', key: 'mat', width: 14 },
    { header: 'Claim A', key: 'a', width: 24 },
    { header: 'Claim A Location', key: 'aloc', width: 32 },
    { header: 'Claim B', key: 'b', width: 24 },
    { header: 'Claim B Location', key: 'bloc', width: 32 },
    { header: 'Quantitative Delta', key: 'delta', width: 36 },
    { header: 'Resolution Status', key: 'status', width: 20 },
  ];
  for (const c of snapshot.contradictions) {
    wsConf.addRow({
      metric: c.metricLabel,
      mat: c.materiality,
      a: c.claimA,
      aloc: c.claimALocation,
      b: c.claimB,
      bloc: c.claimBLocation,
      delta: c.deltaSummary,
      status: c.status,
    });
  }
  wsConf.getRow(1).font = { bold: true };

  // Sheet 4: Cap Table
  const wsCap = wb.addWorksheet('Cap_Table');
  wsCap.columns = [
    { header: 'Stakeholder', key: 'name', width: 28 },
    { header: 'Share Class', key: 'cls', width: 26 },
    { header: 'Post-Round Ownership %', key: 'own', width: 24 },
    { header: `Invested (${snapshot.currency})`, key: 'inv', width: 20 },
    { header: 'Liquidation Preference', key: 'pref', width: 22 },
  ];
  for (const s of snapshot.capTableSummary.stakeholders) {
    wsCap.addRow({
      name: s.stakeholderName,
      cls: s.shareClassName,
      own: s.postRoundOwnershipPct,
      inv: s.investedM,
      pref: s.liquidationPrefAmountM,
    });
  }
  if (snapshot.capTableSummary.stakeholders.length > 0) {
    const lastRow = snapshot.capTableSummary.stakeholders.length + 1;
    wsCap.addRow({
      name: 'TOTAL OWNERSHIP CHECK',
      cls: snapshot.capTableSummary.ownershipSumsTo100 ? 'VALID (=100%)' : 'FLAGGED',
      own: { formula: `SUM(C2:C${lastRow})`, result: snapshot.capTableSummary.stakeholders.reduce((acc, s) => acc + s.postRoundOwnershipPct, 0) },
      inv: { formula: `SUM(D2:D${lastRow})`, result: snapshot.capTableSummary.stakeholders.reduce((acc, s) => acc + s.investedM, 0) },
      pref: { formula: `SUM(E2:E${lastRow})`, result: snapshot.capTableSummary.stakeholders.reduce((acc, s) => acc + s.liquidationPrefAmountM, 0) },
    });
  }
  wsCap.getRow(1).font = { bold: true };

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}

// ============================================================================
// 5. REAL LP LETTER .PDF & LP WORKBOOK .XLSX EXPORTS
// ============================================================================

export async function exportLpReportPdf(report: LpReportResult): Promise<Buffer> {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  let page = pdfDoc.addPage([612, 792]);
  let y = 748;

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      page = pdfDoc.addPage([612, 792]);
      y = 748;
    }
  };

  const drawHeading = (text: string, size = 13) => {
    ensureSpace(size + 14);
    y -= 6;
    page.drawText(sanitizePdfText(text), {
      x: 44, y, size, font: fontBold, color: rgb(0.043, 0.145, 0.122),
    });
    y -= size + 8;
  };

  const drawLine = (text: string, size = 9.5, indent = 44) => {
    for (const line of wrapTextLines(text, 92)) {
      ensureSpace(size + 5);
      page.drawText(line, { x: indent, y, size, font: fontRegular, color: rgb(0.1, 0.16, 0.14) });
      y -= size + 4;
    }
  };

  page.drawRectangle({ x: 0, y: 730, width: 612, height: 62, color: rgb(0.043, 0.145, 0.122) });
  page.drawText(sanitizePdfText('QUARTERLY LIMITED PARTNER CAPITAL & VALUATION REPORT'), {
    x: 44, y: 766, size: 10, font: fontBold, color: rgb(0.83, 0.69, 0.22),
  });
  page.drawText(sanitizePdfText(`${report.fundName} | As of ${report.asOfDate}`), {
    x: 44, y: 744, size: 15, font: fontBold, color: rgb(0.98, 0.97, 0.95),
  });
  y = 708;

  const u = sanitizePdfText(report.unitLabel);
  drawHeading('1. Fund Capital & Return Multiples (Reported vs Independently Verified)');
  drawLine(`Committed Capital: ${report.committedCapitalM} ${u} | Total Deployed (Paid-In): ${report.totalCapitalDeployedM} ${u} (Initial: ${report.initialCapitalDeployedM}, Follow-On: ${report.followOnCapitalDeployedM})`);
  drawLine(`Dry Powder Remaining: ${report.dryPowderRemainingM} ${u} | Realised Distributions: ${report.realisedProceedsM} ${u}`);
  drawLine(`Unrealised NAV (Reported): ${report.unrealisedReportedNavM} ${u} | Unrealised NAV (Independently Verified Only): ${report.unrealisedVerifiedOnlyNavM} ${u}`);
  drawLine(`DPI: ${report.dpi !== null ? `${report.dpi}x` : 'N/A'} | RVPI (Reported / Verified): ${report.rvpiReported ?? 'N/A'}x / ${report.rvpiVerifiedOnly ?? 'N/A'}x`);
  drawLine(`TVPI (Reported / Verified): ${report.tvpiReported ?? 'N/A'}x / ${report.tvpiVerifiedOnly ?? 'N/A'}x`);
  drawLine(`Cash-Flow XIRR (Reported / Verified): ${report.netXirrReportedPct !== null ? `${report.netXirrReportedPct}%` : 'N/A'} / ${report.netXirrVerifiedOnlyPct !== null ? `${report.netXirrVerifiedOnlyPct}%` : 'N/A'}`);
  drawLine(`XIRR Note: ${report.xirrNote}`);

  drawHeading('2. Portfolio Holdings Schedule');
  if (report.holdingsSchedule.length === 0) {
    drawLine('No portfolio holdings recorded in this fund workspace.');
  } else {
    for (const h of report.holdingsSchedule) {
      drawLine(
        `- ${h.companyName} (${h.sector}): Invested ${h.totalInvestedM} ${u} | Realised ${h.realisedProceedsM} ${u} | Reported NAV ${h.reportedUnrealisedNavM} ${u} (${h.reportedMoic ?? 'N/A'}x) | Verified MOIC ${h.verifiedMoic ?? 'N/A'}x | Basis: ${h.valuationBasis}`,
        9,
        50
      );
    }
  }

  drawHeading('3. Valuation Methodology Disclosure');
  drawLine(report.valuationMethodologyDisclosure, 9);

  const bytes = await pdfDoc.save();
  return Buffer.from(bytes);
}

export async function exportLpReportXlsx(report: LpReportResult): Promise<Buffer> {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  wb.creator = 'MeridianVC Ascension V3';

  const wsSum = wb.addWorksheet('Fund_Summary');
  wsSum.columns = [
    { header: 'Metric', key: 'metric', width: 38 },
    { header: 'Reported Basis', key: 'reported', width: 22 },
    { header: 'Independently Verified Basis', key: 'verified', width: 28 },
    { header: 'Unit / Note', key: 'note', width: 32 },
  ];
  wsSum.addRow({ metric: 'Fund Name', reported: report.fundName, verified: report.asOfDate, note: report.unitLabel });
  wsSum.addRow({ metric: 'Committed Capital', reported: report.committedCapitalM, verified: report.committedCapitalM, note: report.unitLabel });
  wsSum.addRow({ metric: 'Initial Capital Deployed', reported: report.initialCapitalDeployedM, verified: report.initialCapitalDeployedM, note: report.unitLabel });
  wsSum.addRow({ metric: 'Follow-On Capital Deployed', reported: report.followOnCapitalDeployedM, verified: report.followOnCapitalDeployedM, note: report.unitLabel });
  wsSum.addRow({ metric: 'Total Paid-In Capital', reported: { formula: 'B4+B5', result: report.totalCapitalDeployedM }, verified: { formula: 'C4+C5', result: report.totalCapitalDeployedM }, note: report.unitLabel });
  wsSum.addRow({ metric: 'Realised Distributions', reported: report.realisedProceedsM, verified: report.realisedProceedsM, note: report.unitLabel });
  wsSum.addRow({ metric: 'Unrealised NAV', reported: report.unrealisedReportedNavM, verified: report.unrealisedVerifiedOnlyNavM, note: `Unverified gap: ${report.unverifiedNavGapM}` });
  wsSum.addRow({ metric: 'DPI', reported: report.dpi, verified: report.dpi, note: 'Realised / Paid-In' });
  wsSum.addRow({ metric: 'RVPI', reported: report.rvpiReported, verified: report.rvpiVerifiedOnly, note: 'Unrealised / Paid-In' });
  wsSum.addRow({ metric: 'TVPI', reported: report.tvpiReported, verified: report.tvpiVerifiedOnly, note: '(Realised + Unrealised) / Paid-In' });
  wsSum.addRow({ metric: 'Cash-Flow XIRR (%)', reported: report.netXirrReportedPct, verified: report.netXirrVerifiedOnlyPct, note: report.xirrNote });
  wsSum.getRow(1).font = { bold: true };

  const wsHold = wb.addWorksheet('Portfolio_Schedule');
  wsHold.columns = [
    { header: 'Company', key: 'company', width: 26 },
    { header: 'Sector', key: 'sector', width: 22 },
    { header: 'Initial Invested', key: 'init', width: 16 },
    { header: 'Follow-On', key: 'fol', width: 14 },
    { header: 'Total Invested', key: 'tot', width: 16 },
    { header: 'Realised', key: 'real', width: 14 },
    { header: 'Reported NAV', key: 'rnav', width: 16 },
    { header: 'Verified NAV', key: 'vnav', width: 16 },
    { header: 'Valuation Basis', key: 'basis', width: 24 },
    { header: 'Reported MOIC', key: 'rmoic', width: 14 },
    { header: 'Verified MOIC', key: 'vmoic', width: 14 },
  ];
  for (const h of report.holdingsSchedule) {
    wsHold.addRow({
      company: h.companyName,
      sector: h.sector,
      init: h.initialInvestedM,
      fol: h.followOnInvestedM,
      tot: h.totalInvestedM,
      real: h.realisedProceedsM,
      rnav: h.reportedUnrealisedNavM,
      vnav: h.independentlyVerifiedNavM ?? (h.valuationBasis === 'independently_verified' ? h.reportedUnrealisedNavM : h.totalInvestedM),
      basis: h.valuationBasis,
      rmoic: h.reportedMoic,
      vmoic: h.verifiedMoic,
    });
  }
  wsHold.getRow(1).font = { bold: true };

  const wsCf = wb.addWorksheet('Cash_Flows_XIRR');
  wsCf.columns = [
    { header: 'Date', key: 'date', width: 16 },
    { header: `Amount (${report.unitLabel})`, key: 'amt', width: 20 },
    { header: 'Description', key: 'desc', width: 42 },
  ];
  for (const cf of report.cashFlowsUsed) {
    wsCf.addRow({ date: cf.date, amt: cf.amountM, desc: cf.description });
  }
  wsCf.getRow(1).font = { bold: true };

  const buf = await wb.xlsx.writeBuffer();
  return Buffer.from(buf);
}
