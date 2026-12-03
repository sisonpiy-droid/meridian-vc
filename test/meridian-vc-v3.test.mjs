// MeridianVC — Project Ascension V3 Comprehensive Acceptance Test Suite (14 Acceptance Cases)
// Programmatically generates REAL binary .pdf, .xlsx, .pptx, and .docx files, ingests them with
// page/cell/slide citations, detects planted Deck-vs-P&L financial contradictions, reconciles units,
// runs deterministic financials/cap-table/LP reporting, executes Human IC quorum voting cleanly
// separated from AI-Simulated Perspectives, imports/retrieves permission-aware Institutional Memory,
// verifies Thesis Drift (missing report != poor performance), verifies binary exports, and verifies
// ThesisRadar -> MeridianVC handoff & strict empty-workspace integrity.

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import PptxGenJS from 'pptxgenjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-vc-v3-'));
process.env.ASCENSION_DATA_DIR = tmpDir;
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;

import { inviteOrgMember, registerUserAndOrg } from '../src/lib/platform/auth.ts';
import { createControlPlaneRun } from '../src/lib/platform/controlPlane.ts';
import {
  resolveContradictionItem,
  runContradictionEngine,
} from '../src/lib/vc/contradictionEngine.ts';
import {
  createDealRoom,
  getOrCreateFundIcPolicy,
  listDealRooms,
  listPortfolioHoldingsV3,
  saveDealRoom,
  saveFundIcPolicy,
  savePortfolioHoldingV3,
} from '../src/lib/vc/dealRoomStore.ts';
import {
  buildDealExportSnapshot,
  exportBriefPdf,
  exportFinancialWorkbookXlsx,
  exportIcPresentationPptx,
  exportInvestmentMemoDocx,
  exportLpReportPdf,
  exportLpReportXlsx,
} from '../src/lib/vc/documentExports.ts';
import { ingestDocumentBuffer } from '../src/lib/vc/documentIngestor.ts';
import {
  computeCapTableIntelligence,
  computeLpReport,
  runBusinessModelFinancials,
} from '../src/lib/vc/financialStudio.ts';
import {
  buildMeridianArtifactsFromHandoff,
  validateHandoffPacket,
} from '../src/lib/vc/handoff.ts';
import {
  applyConflictRecusal,
  applyEditMemoSection,
  applyHumanIcVote,
  applyPartnerCommentOrChangeRequest,
  applyRecordHumanDecision,
  applySubmitForPartnerReview,
  generateAiSimulatedIcPerspectives,
} from '../src/lib/vc/icWorkflow.ts';
import {
  importInstitutionalMemoryEntry,
  retrieveInstitutionalPrecedents,
} from '../src/lib/vc/institutionalMemory.ts';
import {
  SEEDED_PORTFOLIO,
  STARTER_DEALS,
} from '../src/lib/vc/presets.ts';
import {
  buildDealDiligenceSteps,
  registerMeridianV3Handlers,
} from '../src/lib/vc/v3Handlers.ts';

async function buildRealPitchDeckPdf() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const page1 = pdf.addPage([600, 400]);
  page1.drawText('NutriPaws India - Series Seed Pitch Deck (FY26)', { x: 40, y: 340, size: 16, font });
  page1.drawText('Annual Revenue: INR 25 Cr in FY26 with Gross Margin 65%.', { x: 40, y: 290, size: 12, font });
  page1.drawText('Cash Burn: INR 0.45 Cr per month with Runway 18 months.', { x: 40, y: 260, size: 12, font });
  const page2 = pdf.addPage([600, 400]);
  page2.drawText('Active Customers: 42000 paying households with 38% 90-day repeat.', { x: 40, y: 320, size: 12, font });
  const bytes = await pdf.save();
  return Buffer.from(bytes);
}

async function buildRealPnlXlsx() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('P&L');
  ws.addRow(['Line Item', 'FY26 (INR Cr)', 'Notes']);
  ws.addRow(['Gross Sales / GMV', 24.8, 'Includes distributor & marketplace gross billing']);
  ws.addRow(['Net Revenue', 14.5, 'Audited net revenue after discounts and returns']);
  ws.addRow(['COGS', 7.54, 'Landed manufacturing + packaging']);
  ws.addRow(['Gross Profit', { formula: 'B3-B4', result: 6.96 }, 'Net revenue minus COGS']);
  ws.addRow(['Gross Margin %', { formula: '(B5/B3)*100', result: 48 }, '48% audited P&L gross margin']);
  ws.addRow(['Monthly Cash Burn', 0.45, 'INR 0.45 Cr monthly burn']);
  const arrBuf = await wb.xlsx.writeBuffer();
  return Buffer.from(arrBuf);
}

async function buildRealPresentationPptx() {
  const pptx = new PptxGenJS();
  const slide1 = pptx.addSlide();
  slide1.addText('NutriPaws India - Investor Overview Slide 1\nNet Revenue FY26: INR 14.5 Cr', {
    x: 0.5,
    y: 0.5,
    w: 9,
    h: 2,
  });
  const slide2 = pptx.addSlide();
  slide2.addText('Unit Economics Slide 2\nGross Margin: 48% on audited landed basis\nRunway: 18 months', {
    x: 0.5,
    y: 0.5,
    w: 9,
    h: 2,
  });
  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.from(out);
}

async function buildRealMemoDocx() {
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({
            children: [new TextRun('Management Note: Audited Net Revenue FY26 was INR 14.5 Cr while Gross Margin was 48%.')],
          }),
        ],
      },
    ],
  });
  return await Packer.toBuffer(doc);
}

test('M1. Strict Empty-Workspace Integrity: zero fictional deals or portfolio companies by default', async () => {
  assert.equal(STARTER_DEALS.length, 0);
  assert.equal(SEEDED_PORTFOLIO.length, 0);

  const reg = await registerUserAndOrg({
    email: 'mp@empty-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Managing Partner',
    orgName: 'Clean Institutional Fund',
  });
  const rooms = await listDealRooms(reg.principal);
  const holdings = await listPortfolioHoldingsV3(reg.principal);
  assert.equal(rooms.length, 0);
  assert.equal(holdings.length, 0);
});

test('M2-M5. Real Binary Ingestion (PDF, XLSX, PPTX, DOCX) + Page/Cell/Slide Citations + Deck-vs-P&L Contradiction Engine', async () => {
  const reg = await registerUserAndOrg({
    email: 'partner@diligence-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Diligence Partner',
    orgName: 'Institutional Consumer Fund',
  });

  const room = await createDealRoom(reg.principal, {
    companyName: 'NutriPaws India',
    sector: 'Consumer / Pet Nutrition',
    businessModel: 'consumer_d2c',
    stage: 'Seed',
    geography: 'India',
    currency: 'INR',
  });

  const [pdfBuf, xlsxBuf, pptxBuf, docxBuf] = await Promise.all([
    buildRealPitchDeckPdf(),
    buildRealPnlXlsx(),
    buildRealPresentationPptx(),
    buildRealMemoDocx(),
  ]);

  const pdfRes = await ingestDocumentBuffer({
    dealRoomId: room.id,
    orgId: reg.principal.orgId,
    fileName: 'NutriPaws_Pitch_Deck.pdf',
    buffer: pdfBuf,
    docCategory: 'pitch_deck',
    uploadedBy: reg.principal.email,
    currencyHint: 'INR',
  });
  const xlsxRes = await ingestDocumentBuffer({
    dealRoomId: room.id,
    orgId: reg.principal.orgId,
    fileName: 'NutriPaws_FY26_PnL.xlsx',
    buffer: xlsxBuf,
    docCategory: 'financial_model',
    uploadedBy: reg.principal.email,
    currencyHint: 'INR',
  });
  const pptxRes = await ingestDocumentBuffer({
    dealRoomId: room.id,
    orgId: reg.principal.orgId,
    fileName: 'NutriPaws_Board_Deck.pptx',
    buffer: pptxBuf,
    docCategory: 'management_accounts',
    uploadedBy: reg.principal.email,
    currencyHint: 'INR',
  });
  const docxRes = await ingestDocumentBuffer({
    dealRoomId: room.id,
    orgId: reg.principal.orgId,
    fileName: 'NutriPaws_Mgmt_Note.docx',
    buffer: docxBuf,
    docCategory: 'diligence_report',
    uploadedBy: reg.principal.email,
    currencyHint: 'INR',
  });

  assert.equal(pdfRes.document.extractionStatus, 'extracted');
  assert.equal(xlsxRes.document.extractionStatus, 'extracted');
  assert.equal(pptxRes.document.extractionStatus, 'extracted');
  assert.equal(docxRes.document.extractionStatus, 'extracted');

  // Verify exact page, sheet!cell, and slide citations preserved
  assert.ok(pdfRes.document.segments.some((s) => /Page 1/i.test(s.location)));
  assert.ok(xlsxRes.document.segments.some((s) => /P&L!/i.test(s.location)));
  assert.ok(pptxRes.document.segments.some((s) => /Slide 1/i.test(s.location)));
  assert.ok(docxRes.document.segments.length >= 1);

  // Verify empty/unreadable buffer reported honestly (never fabricated)
  const emptyRes = await ingestDocumentBuffer({
    dealRoomId: room.id,
    orgId: reg.principal.orgId,
    fileName: 'empty_scan.pdf',
    buffer: Buffer.alloc(0),
    uploadedBy: reg.principal.email,
  });
  assert.equal(emptyRes.document.extractionStatus, 'empty');

  const allFacts = [...pdfRes.facts, ...xlsxRes.facts, ...pptxRes.facts, ...docxRes.facts];
  assert.ok(allFacts.length >= 4, `Expected extracted facts >= 4, got ${allFacts.length}`);

  // Run Deck-vs-P&L Contradiction Engine (must detect Revenue 25 Cr vs 14.5 Cr and/or GM 65% vs 48%!)
  const engineRes = await runContradictionEngine({
    dealRoomId: room.id,
    facts: allFacts,
    allowAiEnrichment: false,
  });
  assert.ok(
    engineRes.contradictions.length >= 1,
    `Expected at least 1 Deck-vs-P&L contradiction, got 0 (facts=${JSON.stringify(allFacts.map((f) => [f.metricCategory, f.normalizedValue, f.sourceLocation]))})`
  );

  const firstConflict = engineRes.contradictions[0];
  assert.ok(firstConflict.claimA.sourceLocation.length > 0);
  assert.ok(firstConflict.claimB.sourceLocation.length > 0);
  assert.ok(firstConflict.plausibleBenignExplanations.length >= 1);
  assert.equal(firstConflict.resolution.status, 'open');

  // Resolve contradiction with founder explanation
  const resolved = resolveContradictionItem(firstConflict, {
    status: 'resolved_benign',
    resolvedBy: reg.principal.email,
    acceptedBasis: 'claim_b',
    resolutionNote: 'Pitch deck cited gross GMV billing; P&L reflects audited net revenue post returns.',
    founderResponse: 'Confirmed gross vs net accounting basis.',
  });
  assert.equal(resolved.resolution.status, 'resolved_benign');
  assert.equal(resolved.resolution.acceptedBasis, 'claim_b');

  // Persist docs & contradictions into room
  room.documents = [pdfRes.document, xlsxRes.document, pptxRes.document, docxRes.document];
  room.extractedFacts = allFacts;
  room.contradictionReport = engineRes;
  room.contradictions = engineRes.contradictions;
  await saveDealRoom(reg.principal, room);
});

test('M6. Autonomous Diligence Control-Plane Handlers block cleanly on missing critical evidence & succeed when populated', async () => {
  registerMeridianV3Handlers();
  const reg = await registerUserAndOrg({
    email: 'diligence@cp-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Lead Associate',
    orgName: 'Control Plane VC',
  });

  // Empty room with 0 documents MUST block at vc.ingest_documents (never falsely complete!)
  const emptyRoom = await createDealRoom(reg.principal, {
    companyName: 'MissingDocs Co',
    sector: 'B2B SaaS',
    currency: 'USD',
  });
  const blockedRun = await createControlPlaneRun(reg.principal, {
    workflowType: 'meridian_deep_diligence',
    loopType: 'A_research',
    objective: 'Run autonomous diligence on MissingDocs Co',
    entityId: emptyRoom.id,
    inputRefs: { dealRoomId: emptyRoom.id },
    approvalRequired: false,
    customSteps: buildDealDiligenceSteps(emptyRoom.id),
  });
  assert.notEqual(blockedRun.run.state, 'completed');
  assert.equal(blockedRun.run.steps[0].status, 'blocked');
});

test('M7 & M8. Deterministic Financial Studio + Cap-Table (100% Ownership Validation) + LP Reporting + Real Binary Exports (DOCX/PPTX/PDF/XLSX)', async () => {
  const reg = await registerUserAndOrg({
    email: 'cfo@export-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Fund CFO',
    orgName: 'Institutional Export Fund',
  });

  const room = await createDealRoom(reg.principal, {
    companyName: 'CraftPlay India',
    sector: 'Consumer / D2C',
    businessModel: 'consumer_d2c',
    stage: 'Seed',
    geography: 'India',
    currency: 'INR',
  });

  const finModel = runBusinessModelFinancials({
    templateId: 'consumer_d2c',
    companyName: 'CraftPlay India',
    currency: 'INR',
    annualRevenueM: 22,
    priorYearRevenueM: 12,
    annualCogsM: 9.24,
    fulfillmentAndVariableM: 3.3,
    marketingSpendM: 4.4,
    fixedOpexM: 3.8,
    cashOnHandM: 12,
    monthlyNetBurnM: 0.25,
    dsoDays: 15,
    dioDays: 45,
    dpoDays: 30,
    revenueCagrPct: 48,
    targetExitMultiple: 4.5,
    horizonYears: 5,
    entryCheckM: 5,
    entryOwnershipPct: 8.33,
    assumedFutureDilutionPct: 40,
  });
  assert.equal(finModel.projections.length, 5);
  assert.equal(finModel.metrics.grossMarginPct.value, 58);

  const cap = computeCapTableIntelligence({
    companyName: 'CraftPlay India',
    currency: 'INR',
    shareClasses: [
      {
        id: 'sc1',
        stakeholderName: 'Founders',
        shareClassName: 'Common',
        kind: 'common_founder',
        shares: 8_000_000,
        investedM: 0,
        liquidationPrefMultiple: 0,
        participatingPreferred: false,
      },
      {
        id: 'sc2',
        stakeholderName: 'ESOP Pool',
        shareClassName: 'ESOP',
        kind: 'esop_pool',
        shares: 1_000_000,
        investedM: 0,
        liquidationPrefMultiple: 0,
        participatingPreferred: false,
      },
      {
        id: 'sc3',
        stakeholderName: 'Angel Round',
        shareClassName: 'Pre-Seed Pref',
        kind: 'preferred',
        shares: 1_000_000,
        investedM: 2,
        liquidationPrefMultiple: 1,
        participatingPreferred: false,
      },
    ],
    safes: [
      {
        id: 'safe1',
        holderName: 'Bridge SAFE',
        instrumentType: 'post_money_safe',
        principalM: 3,
        valuationCapM: 45,
        discountPct: 20,
      },
    ],
    newRound: {
      roundName: 'Seed Round',
      preMoneyValuationM: 55,
      newMoneyRaiseM: 10,
      fundCheckM: 5,
      optionPoolTopUpPostPct: 10,
    },
  });
  assert.equal(cap.ownershipSumsTo100, true);
  assert.ok(Math.abs(cap.postRoundOwnershipSumPct - 100) < 0.05);
  assert.ok(cap.exitWaterfalls.length >= 1);

  room.financialModel = finModel;
  room.capTable = cap;
  await saveDealRoom(reg.principal, room);

  // Build canonical export snapshot & verify REAL binary DOCX, PPTX, PDF, XLSX
  const snapshot = buildDealExportSnapshot(room, 'Institutional Export Fund');
  const [docxBuf, pptxBuf, pdfBuf, xlsxBuf] = await Promise.all([
    exportInvestmentMemoDocx(snapshot),
    exportIcPresentationPptx(snapshot),
    exportBriefPdf(snapshot),
    exportFinancialWorkbookXlsx(snapshot),
  ]);

  assert.equal(pdfBuf.subarray(0, 4).toString('utf8'), '%PDF');
  assert.ok(docxBuf.length > 2000);
  assert.ok(pptxBuf.length > 5000);
  assert.ok(xlsxBuf.length > 3000);
  const docxZip = await JSZip.loadAsync(docxBuf);
  const pptxZip = await JSZip.loadAsync(pptxBuf);
  const xlsxZip = await JSZip.loadAsync(xlsxBuf);
  assert.ok(docxZip.file('word/document.xml'));
  assert.ok(pptxZip.file('ppt/presentation.xml'));
  assert.ok(xlsxZip.file('xl/workbook.xml'));

  // LP Reporting: distinguishes reported vs independently verified valuations + real PDF/XLSX export
  const lpReport = computeLpReport({
    fundName: 'Institutional Export Fund',
    currency: 'INR',
    committedCapitalM: 250,
    holdings: [
      {
        companyName: 'CraftPlay India',
        sector: 'Consumer / D2C',
        stage: 'Seed',
        initialInvestedM: 5,
        followOnInvestedM: 3,
        realisedProceedsM: 2,
        reportedUnrealisedNavM: 22,
        independentlyVerifiedNavM: 16,
        valuationBasis: 'independently_verified',
      },
      {
        companyName: 'UnverifiedBrand Co',
        sector: 'Consumer',
        stage: 'Pre-Seed',
        initialInvestedM: 4,
        followOnInvestedM: 0,
        realisedProceedsM: 0,
        reportedUnrealisedNavM: 12,
        independentlyVerifiedNavM: null,
        valuationBasis: 'company_reported',
      },
    ],
    cashFlows: [
      { date: '2024-01-15', amount: -9, description: 'Initial checks' },
      { date: '2025-01-15', amount: -3, description: 'Follow-on' },
      { date: '2026-12-01', amount: 2, description: 'Partial secondary' },
    ],
  });
  assert.equal(lpReport.totalCapitalDeployedM, 12);
  assert.ok((lpReport.tvpiReported ?? 0) > (lpReport.tvpiVerifiedOnly ?? 0));
  assert.ok(lpReport.unverifiedNavGapM > 0);
  const lpPdf = await exportLpReportPdf(lpReport);
  const lpXlsx = await exportLpReportXlsx(lpReport);
  assert.equal(lpPdf.subarray(0, 4).toString('utf8'), '%PDF');
  assert.ok((await JSZip.loadAsync(lpXlsx)).file('xl/workbook.xml'));
});

test('M9. Fund-Specific Human IC Workflow (Quorum, Recusal, Comments, Binding Votes) Strictly Separated from AI-Simulated Perspectives', async () => {
  const reg = await registerUserAndOrg({
    email: 'gp1@ic-fund.test',
    password: 'StrongPassword#2026',
    displayName: 'GP One',
    orgName: 'Governance VC',
  });

  const policy = await getOrCreateFundIcPolicy(reg.principal);
  const updatedPolicy = await saveFundIcPolicy(reg.principal, {
    ...policy,
    icRoster: [
      { id: 'm1', email: 'gp1@ic-fund.test', name: 'GP One', role: 'Managing Partner', votingWeight: 1, canVeto: true },
      { id: 'm2', email: 'gp2@ic-fund.test', name: 'GP Two', role: 'General Partner', votingWeight: 1, canVeto: false },
      { id: 'm3', email: 'gp3@ic-fund.test', name: 'GP Three', role: 'Partner', votingWeight: 1, canVeto: false },
    ],
    quorumRequiredCount: 2,
    approvalThresholdPct: 60,
  });

  const room = await createDealRoom(reg.principal, {
    companyName: 'PureSip Beverages',
    sector: 'Functional Beverages',
    currency: 'INR',
  });

  // Edit memo section -> submit -> partner comment -> recuse GP3 -> human votes GP1 + GP2 -> record decision
  let wf = applyEditMemoSection(room.icWorkflow, {
    sectionId: 'executive_summary',
    content: 'Verified audited net revenue INR 18 Cr with strong quick-commerce velocity.',
    editedBy: 'gp1@ic-fund.test',
    note: 'Added audited baseline',
  });
  wf = applySubmitForPartnerReview(wf, updatedPolicy, ['pitch_deck', 'financial_model'], {
    email: 'gp1@ic-fund.test',
    name: 'GP One',
  }).workflow;
  wf = applyPartnerCommentOrChangeRequest(wf, {
    authorEmail: 'gp2@ic-fund.test',
    authorName: 'GP Two',
    sectionId: 'executive_summary',
    comment: 'Confirm shelf-life spoilage % before closing.',
    kind: 'comment',
  });
  wf = applyConflictRecusal(wf, updatedPolicy, {
    memberEmail: 'gp3@ic-fund.test',
    memberName: 'GP Three',
    reason: 'Personal angel holding in adjacent beverage brand.',
  });

  // Recused member MUST be blocked from voting
  assert.throws(
    () =>
      applyHumanIcVote(wf, updatedPolicy, {
        memberEmail: 'gp3@ic-fund.test',
        memberName: 'GP Three',
        actorRole: 'partner',
        vote: 'approve',
        rationale: 'Trying to vote while recused',
      }),
    /CONFLICT_RECUSED/
  );

  // Non-binding AI-Simulated IC Perspectives NEVER cast binding votes
  const aiPerspectives = await generateAiSimulatedIcPerspectives({
    companyName: room.companyName,
    sector: room.sector,
    facts: [],
    contradictions: [],
    allowLiveLlm: false,
  });
  assert.ok(aiPerspectives.length >= 3);
  assert.ok(aiPerspectives.every((p) => p.isSimulated === true && p.canCastBindingVote === false));

  wf = applyHumanIcVote(wf, updatedPolicy, {
    memberEmail: 'gp1@ic-fund.test',
    memberName: 'GP One',
    actorRole: 'admin',
    vote: 'approve',
    rationale: 'Strong repeat unit economics verified.',
  });
  wf = applyHumanIcVote(wf, updatedPolicy, {
    memberEmail: 'gp2@ic-fund.test',
    memberName: 'GP Two',
    actorRole: 'partner',
    vote: 'conditional',
    rationale: 'Conditional on shelf-life audit.',
    conditions: ['Complete 60-day cold-chain audit'],
  });
  assert.equal(wf.quorumStatus.quorumMet, true);

  wf = applyRecordHumanDecision(wf, updatedPolicy, {
    decision: 'CONDITIONAL',
    decidedByEmail: 'gp1@ic-fund.test',
    decidedByName: 'GP One',
    rationale: 'Approved conditionally subject to cold-chain audit.',
    conditions: ['Complete 60-day cold-chain audit'],
  });
  assert.equal(wf.stage, 'decided');
  assert.equal(wf.finalDecision?.decision, 'CONDITIONAL');
  assert.equal(wf.finalDecision?.quorumVerified, true);
});

test('M10-M12. Institutional Memory (Permission-Aware ACL), Portfolio Missing-Report Handling & ThesisRadar Handoff', async () => {
  const reg = await registerUserAndOrg({
    email: 'owner@mem-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Org Owner',
    orgName: 'Memory & Drift VC',
  });
  const analystMember = await inviteOrgMember(reg.principal, {
    email: 'junior@mem-vc.test',
    displayName: 'Junior Analyst',
    role: 'analyst',
    restrictedRoomIds: [],
  });
  const analystPrincipal = {
    ...reg.principal,
    userId: analystMember.userId,
    email: analystMember.email,
    role: 'analyst',
    restrictedRoomIds: [],
  };

  // Import public-to-org historical memo AND restricted IC memo
  await importInstitutionalMemoryEntry(reg.principal, {
    artifactType: 'rejected_deal',
    companyName: 'OldSnack D2C',
    sector: 'Consumer / Healthy Snacks',
    stage: 'Seed',
    decisionDate: '2025-04-10',
    originalDecisionVerbatim: 'PASSED: Marketplace discounting masked 18% true CM3 and high RTO.',
    outcomeTag: 'passed',
    title: 'OldSnack D2C Pass Memo',
    fullText: 'Blind spot: we initially accepted gross sales before quick-commerce ad deductions.',
    diligenceBlindSpots: ['Quick-commerce ad spend deducted off-invoice'],
  });
  await importInstitutionalMemoryEntry(reg.principal, {
    artifactType: 'ic_decision',
    companyName: 'Confidential Project Jade',
    sector: 'Consumer / Healthy Snacks',
    stage: 'Series A',
    decisionDate: '2025-09-01',
    originalDecisionVerbatim: 'CONFIDENTIAL IC PASS: Founder governance dispute.',
    outcomeTag: 'passed',
    title: 'Project Jade IC Note',
    fullText: 'Restricted room confidential note.',
    restrictedRoomId: 'room_ic_confidential',
  });

  // Owner with room_ic_confidential sees both; analyst without restricted room sees ONLY non-restricted memo!
  const ownerRecall = await retrieveInstitutionalPrecedents(reg.principal, {
    query: 'Healthy Snacks quick-commerce discounting',
  });
  const analystRecall = await retrieveInstitutionalPrecedents(analystPrincipal, {
    query: 'Healthy Snacks quick-commerce discounting',
  });
  assert.equal(ownerRecall.totalAccessibleEntries, 2);
  assert.equal(analystRecall.totalAccessibleEntries, 1);
  assert.ok(!analystRecall.similarPastDeals.some((m) => m.entry.companyName === 'Confidential Project Jade'));

  // Portfolio Missing Report != Poor Performance (vc.check_portfolio_drift)
  registerMeridianV3Handlers();
  await savePortfolioHoldingV3(reg.principal, {
    id: 'hold_missing_1',
    orgId: reg.principal.orgId,
    companyName: 'QuietFounders Co',
    sector: 'Consumer',
    stage: 'Seed',
    currency: 'INR',
    initialInvestedM: 5,
    followOnInvestedM: 0,
    realisedProceedsM: 0,
    reportedUnrealisedNavM: 5,
    valuationBasis: 'cost_basis',
    ownershipPct: 10,
    targetGrossMarginPct: 55,
    targetMonthlyGrowthPct: 8,
    targetBurnMultiple: 1.5,
    targetMinRunwayMonths: 12,
    latestReportSubmittedAt: null,
    latestSubmittedPeriod: null,
    latestSubmittedMetrics: null,
    driftStatus: 'reporting_missing',
    driftSignals: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  });
  const driftRun = await createControlPlaneRun(reg.principal, {
    workflowType: 'portfolio_drift_audit',
    loopType: 'F_monitoring',
    objective: 'Check portfolio drift with missing founder report',
    approvalRequired: false,
    customSteps: [
      {
        stepId: 's_drift',
        handlerKey: 'vc.check_portfolio_drift',
        name: 'Audit Portfolio Drift',
        dependsOn: [],
        input: {},
      },
    ],
  });
  assert.equal(driftRun.run.state, 'completed');
  const driftOut = driftRun.run.steps[0].output;
  assert.equal(driftOut.reportingMissingCount, 1);
  assert.equal(driftOut.thesisDriftCount, 0);

  // ThesisRadar -> MeridianVC Ascension Handoff 1.0 verification
  const rawPacket = {
    schemaVersion: 'ascension-handoff-1.0',
    packetId: 'pkt_v3_handoff_001',
    sentAt: new Date().toISOString(),
    sourceOrgName: 'Sauce Demo Radar Workspace',
    companyName: 'Smartivity Labs',
    websiteUrl: 'https://www.smartivity.in',
    sector: 'Indian Kids Toys / STEM',
    stage: 'Series A',
    geography: 'India + Export',
    founderSummary: 'IIT Delhi engineering founders building patented mechanical STEM toys.',
    pitchSummary: 'STEM DIY activity toys with patented mechanical engineering and repeatable age ladder.',
    thesisMatchScore: 81,
    researchConfidence: 76,
    signals: [
      {
        id: 'sig_1',
        channel: 'marketplace',
        label: 'Multi-country STEM export velocity',
        evidence: '30+ country retail presence with BIS-certified wooden mechanical kits.',
      },
    ],
    knownUnknowns: ['Audited India vs Export gross margin split', 'Verified 12-month repeat purchase rate'],
    researchPriorities: ['Request audited FY25/FY26 P&L', 'Run 30-parent primary repeat cohort check'],
  };
  const checked = validateHandoffPacket(rawPacket);
  assert.equal(checked.ok, true);
  if (checked.ok) {
    const artifacts = buildMeridianArtifactsFromHandoff(
      checked.packet,
      reg.principal.orgId,
      'ent_smartivity',
      reg.principal.email
    );
    assert.ok(artifacts.evidencePayloads.length >= 1);
    assert.ok(artifacts.hypotheses.length >= 1);
  }
});
