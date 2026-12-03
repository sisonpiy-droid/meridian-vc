// MeridianVC — Project Ascension V4 Comprehensive Verification Suite (Section 36)
// Proves every MeridianVC V4 architectural, epistemic, security, and intelligence invariant:
//   V4-1. Zero hardcoded FX defaults + native currency/unit preservation + explicit FX reconciliation policy
//   V4-2. Audit Finding #6: strict separation of extraction accuracy from independent verification
//   V4-3. 20-Check Institutional Financial Forensics Engine + 8-Dimension Quality Assessment + /api/forensics
//   V4-4. Investment Decision Graph (11 roles) + incremental propagation preserving historical reasoning + /api/decision-graph
//   V4-5. Secure Founder Portal (HMAC expiring tokens, upload validation, strict IC visibility isolation, targeted triggers)
//   V4-6. 17-Capability Dynamic Autonomous Diligence Engine (pause on missing docs, incremental resume without re-running completed work)
//   V4-7. Deterministic Fund Return & Portfolio Construction Lab (client-safe, scenario-labeled, probability validation)
//   V4-8. Institutional Memory 2.0 (6-type Knowledge Graph, ACL, anti-hindsight Q&A, insufficient-data guard)
//   V4-9. Portfolio Interventions Workflow (proposed -> approved -> completed -> observed_outcome) + Thesis Drift timeline
//   V4-10. Strict Empty-Workspace Integrity + Client-Safety (zero node:* imports in client-safe modules) + Normalized V4 SQL tables

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import ExcelJS from 'exceljs';
import { NextRequest } from 'next/server';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-vc-v4-'));
process.env.ASCENSION_DATA_DIR = tmpDir;
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;

import {
  getSessionCookieName,
  inviteOrgMember,
  loginWithPassword,
  registerUserAndOrg,
} from '../src/lib/platform/auth.ts';
import { getRelationalDb, resetDbConnectionForTest } from '../src/lib/platform/db.ts';

import {
  buildNativeMonetaryAmount,
  compareMonetaryAmountsWithPolicy,
  createExplicitFxRate,
  createFxPolicy,
  reconcilePeriodValues,
} from '../src/lib/vc/currencyPolicy.ts';
import { ingestDocumentBuffer } from '../src/lib/vc/documentIngestor.ts';
import { runContradictionEngine } from '../src/lib/vc/contradictionEngine.ts';
import { reconcileDealDocuments } from '../src/lib/vc/intakeReconciler.ts';
import { extractDealMetricsFromPitch } from '../src/lib/vc/pitchParser.ts';
import { buildMeridianArtifactsFromHandoff, SAMPLE_THESISRADAR_PACKET } from '../src/lib/vc/handoff.ts';
import { createDealRoom, saveDealRoom } from '../src/lib/vc/dealRoomStore.ts';
import { runFinancialForensicsV4 } from '../src/lib/vc/financialForensicsV4.ts';
import {
  DECISION_GRAPH_ROLES,
  addDecisionGraphNode,
  getDecisionGraphView,
  linkDecisionGraphNodes,
  supersedeAndPropagateDecisionImpact,
} from '../src/lib/vc/decisionGraphV4.ts';
import {
  createDiligenceRequest,
  issueFounderPortalInvite,
  revokeFounderPortalInvite,
  verifyFounderPortalToken,
} from '../src/lib/vc/founderPortalV4.ts';
import { DILIGENCE_CAPABILITIES } from '../src/lib/vc/autonomousDiligenceV4.ts';
import { runFundConstructionLab } from '../src/lib/vc/fundConstructionLab.ts';
import { importInstitutionalMemoryEntry } from '../src/lib/vc/institutionalMemory.ts';
import { SEEDED_PORTFOLIO, STARTER_DEALS } from '../src/lib/vc/presets.ts';

// V4 API Route Handlers
import { POST as forensicsPost } from '../src/app/api/forensics/route.ts';
import { GET as decisionGraphGet, POST as decisionGraphPost } from '../src/app/api/decision-graph/route.ts';
import { GET as founderPortalAdminGet, POST as founderPortalAdminPost } from '../src/app/api/founder-portal/route.ts';
import { GET as founderPortalTokenGet, POST as founderPortalTokenPost } from '../src/app/api/founder-portal/[token]/route.ts';
import { POST as fundConstructionPost } from '../src/app/api/fund-construction/route.ts';
import { GET as diligencePlanGet, POST as diligencePlanPost } from '../src/app/api/diligence/plan/route.ts';
import { GET as memoryGraphGet, POST as memoryGraphPost } from '../src/app/api/institutional-memory/graph/route.ts';
import { GET as interventionsGet, POST as interventionsPost } from '../src/app/api/portfolio/interventions/route.ts';

test.after(async () => {
  await resetDbConnectionForTest().catch(() => {});
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Windows best-effort cleanup
  }
});

function authReq(url, method, signedToken, body) {
  const headers = new Headers();
  if (signedToken) {
    headers.set('cookie', `${getSessionCookieName()}=${encodeURIComponent(signedToken)}`);
  }
  if (body !== undefined) headers.set('content-type', 'application/json');
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

async function buildManagementPnlXlsx() {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('P&L');
  ws.addRow(['Line Item', 'FY26 (INR Cr)']);
  ws.addRow(['Net Revenue', 18.0]);
  ws.addRow(['COGS', 7.2]);
  ws.addRow(['Gross Margin %', 60]);
  ws.addRow(['Monthly Cash Burn', 0.6]);
  return Buffer.from(await wb.xlsx.writeBuffer());
}

test('V4-1. Zero Hardcoded FX Defaults: native currency/unit preservation & explicit FX reconciliation policy', async () => {
  // Same-currency unit scaling (INR Lakhs vs INR Crores) requires zero FX!
  const inrLakhs = buildNativeMonetaryAmount({ rawValue: 250, unitRaw: 'lakhs', currency: 'INR' });
  const inrCrores = buildNativeMonetaryAmount({ rawValue: 2.5, unitRaw: 'crores', currency: 'INR' });
  const sameCurCmp = compareMonetaryAmountsWithPolicy(inrLakhs, inrCrores);
  assert.equal(sameCurCmp.status, 'compared_same_currency');
  assert.equal(sameCurCmp.unitReconciled, true);
  assert.equal(sameCurCmp.absDelta, 0);
  assert.equal(sameCurCmp.comparableCurrency, 'INR');

  // Period reconciliation (Monthly ×12 vs Annual)
  const periodRec = reconcilePeriodValues({
    valueA: 1.5,
    periodA: 'monthly',
    valueB: 18,
    periodB: 'annual',
  });
  assert.equal(periodRec.compatible, true);
  assert.equal(periodRec.adjustedValueA, 18);
  assert.equal(periodRec.adjustedValueB, 18);

  // Cross-currency comparison WITHOUT explicit FX policy MUST return fx_reconciliation_required
  const inrAmt = buildNativeMonetaryAmount({ rawValue: 25, unitRaw: 'crores', currency: 'INR' });
  const usdAmt = buildNativeMonetaryAmount({ rawValue: 3.0, unitRaw: 'millions', currency: 'USD' });
  const blockedCmp = compareMonetaryAmountsWithPolicy(inrAmt, usdAmt, null);
  assert.equal(blockedCmp.status, 'fx_reconciliation_required');
  assert.equal(blockedCmp.valueA, null);
  assert.equal(blockedCmp.missingPair, 'USD/INR');

  // Cross-currency comparison WITH dated sourced FX rate succeeds cleanly
  const explicitPolicy = createFxPolicy([
    createExplicitFxRate({
      baseCurrency: 'USD',
      quoteCurrency: 'INR',
      rate: 85.0,
      basis: 'dated_sourced_fx',
      asOfDate: '2026-11-30',
      source: 'RBI FBIL Reference Rate',
    }),
  ]);
  const explicitCmp = compareMonetaryAmountsWithPolicy(inrAmt, usdAmt, explicitPolicy, 'USD');
  assert.equal(explicitCmp.status, 'compared_with_explicit_fx');
  assert.equal(explicitCmp.comparableCurrency, 'USD');
  assert.equal(explicitCmp.fxRateApplied?.source, 'RBI FBIL Reference Rate');

  // Contradiction engine across USD deck vs INR P&L without FX policy -> fx_reconciliation_required (zero silent 84.0 division!)
  const deckUsd = await ingestDocumentBuffer({
    dealRoomId: 'deal_fx_test',
    orgId: 'org_fx',
    fileName: 'Deck_USD.txt',
    buffer: Buffer.from('FY26 Revenue: $3.0M with Gross Margin 65%.'),
    docCategory: 'pitch_deck',
    uploadedBy: 'analyst@fund.test',
    currencyHint: 'USD',
  });
  const pnlInr = await ingestDocumentBuffer({
    dealRoomId: 'deal_fx_test',
    orgId: 'org_fx',
    fileName: 'PnL_INR.txt',
    buffer: Buffer.from('FY26 Net Revenue: INR 25 Cr with Gross Margin 65%.'),
    docCategory: 'management_accounts',
    uploadedBy: 'analyst@fund.test',
    currencyHint: 'INR',
  });
  assert.equal(pnlInr.document.fxInrPerUsd, null);
  assert.equal(pnlInr.facts.find((f) => f.metricCategory === 'revenue')?.usdMillions, null);

  const ctrNoFx = await runContradictionEngine({
    dealRoomId: 'deal_fx_test',
    facts: [...deckUsd.facts, ...pnlInr.facts],
    enableAiEnrichment: false,
  });
  assert.equal(ctrNoFx.fxInrPerUsd, null);
  assert.ok(ctrNoFx.fxReconciliationRequired.length >= 1);
  assert.equal(ctrNoFx.fxReconciliationRequired[0].status, 'fx_reconciliation_required');

  const ctrWithFx = await runContradictionEngine({
    dealRoomId: 'deal_fx_test',
    facts: [...deckUsd.facts, ...pnlInr.facts],
    fxPolicy: explicitPolicy,
    enableAiEnrichment: false,
  });
  assert.equal(ctrWithFx.fxInrPerUsd, 85);
  assert.equal(ctrWithFx.fxReconciliationRequired.length, 0);

  // Pitch parser & Intake Reconciler also require explicit FX for cross-currency INR -> USD
  const parsedInrPitch = extractDealMetricsFromPitch({
    companyName: 'BharatPay',
    rawPitchText: 'BharatPay is raising ₹15 Cr at ₹120 Cr pre-money with ₹24 Cr ARR.',
  });
  assert.ok(parsedInrPitch.fxReconciliationRequired.length >= 1);
  assert.equal(parsedInrPitch.fxReconciliationRequired[0].status, 'fx_reconciliation_required');

  const mixedIntake = reconcileDealDocuments({
    companyName: 'CrossBorder Co',
    sector: 'B2B SaaS',
    documents: [
      { title: 'Deck.pdf', docType: 'pitch_deck', content: 'ARR is $3.0M USD.', currency: 'USD' },
      { title: 'PnL.csv', docType: 'financial_csv', content: 'Line Item,INR Cr\nSubscription ARR,25', currency: 'INR' },
    ],
  });
  assert.ok(mixedIntake.fxReconciliationRequired.length >= 1);
  assert.equal(mixedIntake.fxReconciliationRequired[0].status, 'fx_reconciliation_required');
});

test('V4-2. Audit Finding #6: Management Accounts & Founder Spreadsheets NEVER classified as independently verified', async () => {
  const pnlBuf = await buildManagementPnlXlsx();

  // Management Accounts P&L -> high extraction accuracy, self_reported_unverified, company_reported_information!
  const mgmtRes = await ingestDocumentBuffer({
    dealRoomId: 'deal_audit6',
    orgId: 'org_audit6',
    fileName: 'Management_PnL_FY26.xlsx',
    buffer: pnlBuf,
    docCategory: 'management_accounts',
    uploadedBy: 'analyst@fund.test',
    currencyHint: 'INR',
  });
  assert.ok(mgmtRes.facts.length >= 2);
  for (const f of mgmtRes.facts) {
    assert.equal(f.extractionAccuracy, 'high');
    assert.equal(f.epistemicClass, 'company_reported_information');
    assert.equal(f.verificationStatus, 'self_reported_unverified');
    assert.notEqual(f.epistemicClass, 'independently_verified_fact');
  }

  // Founder financial model spreadsheet -> founder_reported_information + self_reported_unverified
  const modelRes = await ingestDocumentBuffer({
    dealRoomId: 'deal_audit6',
    orgId: 'org_audit6',
    fileName: 'Founder_Model.xlsx',
    buffer: pnlBuf,
    docCategory: 'financial_model',
    uploadedBy: 'founder@co.test',
    currencyHint: 'INR',
  });
  for (const f of modelRes.facts) {
    assert.equal(f.epistemicClass, 'founder_reported_information');
    assert.equal(f.verificationStatus, 'self_reported_unverified');
  }

  // Audited statutory filing explicitly tagged -> ONLY this receives independently_verified_fact!
  const auditedRes = await ingestDocumentBuffer({
    dealRoomId: 'deal_audit6',
    orgId: 'org_audit6',
    fileName: 'Audited_FY26_Statutory_Accounts.xlsx',
    buffer: pnlBuf,
    docCategory: 'management_accounts',
    documentOrigin: 'audited_statutory_filing',
    uploadedBy: 'auditor@firm.test',
    currencyHint: 'INR',
  });
  assert.equal(auditedRes.facts[0].epistemicClass, 'independently_verified_fact');
  assert.equal(auditedRes.facts[0].verificationStatus, 'independently_verified');

  // Intake Reconciler CSV (without audited_statutory_filing) MUST NOT mark evidence as verified_fact
  const rec = reconcileDealDocuments({
    companyName: 'NoFalseVerify Co',
    sector: 'B2B SaaS',
    documents: [
      {
        title: 'Mgmt_PnL.csv',
        docType: 'financial_csv',
        content: 'Line Item,USD\nSubscription ARR,2500000\nCOGS,500000',
      },
    ],
  });
  assert.ok(rec.evidenceDrafts.length >= 2);
  assert.ok(rec.evidenceDrafts.every((d) => d.classification !== 'verified_fact'));
  assert.ok(rec.evidenceDrafts.every((d) => d.verificationStatus === 'self_reported_unverified'));

  // ThesisRadar handoff GitHub signal MUST NOT auto-mark as verified_fact
  const handoff = buildMeridianArtifactsFromHandoff(
    SAMPLE_THESISRADAR_PACKET,
    'org_audit6',
    'ent_1',
    'partner@fund.test'
  );
  assert.ok(handoff.evidencePayloads.every((e) => e.classification !== 'verified_fact'));
});

test('V4-3. 20-Check Institutional Financial Forensics Engine + 8-Dimension Quality Assessment + /api/forensics', async () => {
  const reg = await registerUserAndOrg({
    email: 'forensics@v4-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Forensics Lead',
    orgName: 'Forensics V4 Ventures',
  });
  const room = await createDealRoom(reg.principal, {
    companyName: 'Aarav Consumer Brands',
    sector: 'Consumer / D2C',
    currency: 'INR',
  });

  const payload = {
    dealRoomId: room.id,
    companyName: room.companyName,
    reportingCurrency: 'INR',
    reportingUnit: 'crores',
    documentOrigin: 'management_accounts_pnl',
    gmv: { value: 42, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'MIS_FY26.xlsx' },
    netRevenue: { value: 24, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'MIS_FY26.xlsx' },
    deckHeadlineRevenue: { value: 41, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'Deck_v3.pdf', documentOrigin: 'pitch_deck' },
    reportedBookingsOrBilledRevenue: { value: 28, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'Deck_v3.pdf' },
    recognisedGaapRevenue: { value: 24, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'MIS_FY26.xlsx' },
    cashCollectedFromCustomers: { value: 18, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'Bank_Receipts.csv' },
    priorYearRevenue: { value: 16, unit: 'crores', currency: 'INR', period: 'FY25', sourceDoc: 'MIS_FY26.xlsx' },
    accountsReceivableCurrent: { value: 6.5, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'BS_FY26.xlsx' },
    accountsReceivablePrior: { value: 2.8, unit: 'crores', currency: 'INR', period: 'FY25', sourceDoc: 'BS_FY26.xlsx' },
    deckGrossMarginPct: 64,
    pnlGrossMarginPct: 49,
    reportedEbitda: { value: 2.1, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'MIS_FY26.xlsx' },
    operatingCashFlow: { value: -1.8, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'CFS_FY26.xlsx' },
    netIncomePat: { value: 1.2, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'MIS_FY26.xlsx' },
    freeCashFlow: { value: -3.2, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'CFS_FY26.xlsx' },
    forecastedRevenue: { value: 34, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'Budget_FY26.xlsx' },
    blendedContributionMarginPct: 18,
    channels: [
      { channelName: 'D2C Direct', revenueSharePct: 45, contributionMarginPct: 26 },
      { channelName: 'Quick Commerce', revenueSharePct: 35, contributionMarginPct: -8 },
      { channelName: 'Marketplace', revenueSharePct: 20, contributionMarginPct: 12 },
    ],
    inventoryCurrent: { value: 7.5, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'BS_FY26.xlsx' },
    inventoryPrior: { value: 3.0, unit: 'crores', currency: 'INR', period: 'FY25', sourceDoc: 'BS_FY26.xlsx' },
    dioDays: 112,
    dsoDays: 98,
    dpoDays: 32,
    top1CustomerRevenuePct: 34,
    top3CustomersRevenuePct: 62,
    topSingleChannelPct: 76,
    oneTimeServicesOrGrants: { value: 4.5, unit: 'crores', currency: 'INR', period: 'FY26', sourceDoc: 'MIS_FY26.xlsx' },
    fullyLoadedCac: { value: 1200, unit: 'raw', currency: 'INR', period: 'FY26', sourceDoc: 'UnitEcon.xlsx' },
    contributionLtv: { value: 2200, unit: 'raw', currency: 'INR', period: 'FY26', sourceDoc: 'UnitEcon.xlsx' },
    deckClaimedLtv: { value: 4800, unit: 'raw', currency: 'INR', period: 'FY26', sourceDoc: 'Deck_v3.pdf' },
    reportedRepeatOrderPct: 58,
    cohortGrossRetentionGrrPct: 32,
    latestMonthRevenueOrMrr: { value: 3.4, unit: 'crores', currency: 'INR', period: 'Mar-26', sourceDoc: 'Monthly_MIS.xlsx' },
    capTableStakeholders: [
      { holderName: 'Founders', ownershipPct: 68 },
      { holderName: 'Seed Investors', ownershipPct: 24 },
      { holderName: 'ESOP Pool', ownershipPct: 5 },
    ], // Sums to 97% -> inconsistent!
    cumulativeCapitalRaised: { value: 28, unit: 'crores', currency: 'INR', period: 'To-Date', sourceDoc: 'CapTable.xlsx' },
    currentPreMoneyValuation: { value: 45, unit: 'crores', currency: 'INR', period: 'Series A', sourceDoc: 'TermSheet.pdf' },
    claimedRunwayMonths: 18,
    unrestrictedCashOnHand: { value: 7.2, unit: 'crores', currency: 'INR', period: 'Mar-26', sourceDoc: 'Bank_Stmt.pdf' },
    actualMonthlyTotalCashOutflow: { value: 0.9, unit: 'crores', currency: 'INR', period: 'Q4-FY26', sourceDoc: 'Bank_Stmt.pdf' },
  };

  const apiRes = await forensicsPost(
    authReq('http://localhost/api/forensics', 'POST', reg.signedToken, payload)
  );
  assert.equal(apiRes.status, 201);
  const { report, persistence } = await apiRes.json();

  assert.equal(report.checks.length, 20);
  assert.equal(new Set(report.checks.map((c) => c.checkId)).size, 20);
  assert.equal(report.summary.evaluatedCount, 20);
  assert.equal(report.qualityAssessment.dimensions.length, 8);
  assert.equal(report.epistemicSummary.verificationStatus, 'self_reported_unverified');
  assert.ok(report.summary.unresolvedContradictionsCount >= 3); // GMV headline conflation, GM 15pp gap, CapTable 97%, Runway 18m vs 8m
  assert.ok(report.summary.riskFlagsCount >= 5);
  assert.ok(report.summary.accountingDifferencesCount >= 1);
  assert.ok(report.summary.reportingInconsistenciesCount >= 1);
  assert.ok(persistence.persistedNodeIds.length === 20);
  assert.ok(persistence.persistedObservationCount >= 10);

  // Verify cross-currency check without FX policy triggers fx_reconciliation_required cleanly
  const fxReport = runFinancialForensicsV4({
    dealRoomId: room.id,
    companyName: room.companyName,
    reportingCurrency: 'INR',
    gmv: { value: 42, unit: 'crores', currency: 'INR', sourceDoc: 'MIS.xlsx' },
    netRevenue: { value: 3.0, unit: 'millions', currency: 'USD', sourceDoc: 'US_Deck.pdf' },
  });
  const gmvCheck = fxReport.checks.find((c) => c.checkId === 'gmv_vs_net_revenue');
  assert.equal(gmvCheck?.classification, 'fx_reconciliation_required');
});

test('V4-4. Investment Decision Graph (11 roles) + Incremental Impact Propagation Preserving History + /api/decision-graph', async () => {
  const reg = await registerUserAndOrg({
    email: 'graph@v4-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Decision Graph GP',
    orgName: 'Decision Graph VC',
  });
  const dealRoomId = 'deal_dgraph_01';

  // Populate all 11 connected roles
  const createdByRole = {};
  for (const role of DECISION_GRAPH_ROLES) {
    const node = await addDecisionGraphNode(reg.principal, {
      dealRoomId,
      role,
      label: `Node for ${role}`,
      content: `Initial decision reasoning for ${role} (v1 baseline).`,
      falsificationCondition: role === 'hypothesis' ? 'Falsified if audited GM < 55%.' : undefined,
      decisionValue: role === 'ic_decision' ? 'CONDITIONAL' : undefined,
      underwritingSnapshot: role === 'ic_decision' ? { targetGmPct: 62, entryCheckCr: 8 } : undefined,
    });
    createdByRole[role] = node;
  }

  // Link supporting evidence -> financial assumption -> hypothesis -> investment condition -> ic_decision -> portfolio_milestone -> actual_outcome
  await linkDecisionGraphNodes(reg.principal, {
    fromNodeId: createdByRole.supporting_evidence.id,
    toNodeId: createdByRole.financial_assumption.id,
    edgeType: 'supports',
    rationale: 'P&L supports 62% gross margin assumption',
  });
  await linkDecisionGraphNodes(reg.principal, {
    fromNodeId: createdByRole.financial_assumption.id,
    toNodeId: createdByRole.hypothesis.id,
    edgeType: 'supports',
    rationale: 'Margin assumption underpins core unit-economics hypothesis',
  });
  await linkDecisionGraphNodes(reg.principal, {
    fromNodeId: createdByRole.hypothesis.id,
    toNodeId: createdByRole.investment_condition.id,
    edgeType: 'triggers_condition',
    rationale: 'Requires pre-closing COGS audit',
  });
  await linkDecisionGraphNodes(reg.principal, {
    fromNodeId: createdByRole.investment_condition.id,
    toNodeId: createdByRole.ic_decision.id,
    edgeType: 'supports',
    rationale: 'Conditional IC approval',
  });

  // Supersede supporting_evidence with updated audited figure -> must preserve v1 history & propagate to downstream nodes!
  const propRes = await decisionGraphPost(
    authReq('http://localhost/api/decision-graph', 'POST', reg.signedToken, {
      action: 'supersede_and_propagate',
      dealRoomId,
      supersedesNodeId: createdByRole.supporting_evidence.id,
      role: 'counterevidence',
      label: 'Updated Audited P&L Gross Margin (49%)',
      updatedContent: 'Audited FY26 P&L revealed landed GM is 49%, down 13pp from management accounts.',
      changeDescription: 'Audited P&L revised gross margin from 62% to 49%',
    })
  );
  assert.equal(propRes.status, 201);
  const propJson = await propRes.json();
  assert.equal(propJson.historicalReasoningPreserved, true);
  assert.equal(propJson.newNode.version, 2);
  assert.ok(propJson.proposal.affectedNodeIds.includes(createdByRole.financial_assumption.id));
  assert.ok(propJson.proposal.affectedNodeIds.includes(createdByRole.hypothesis.id));
  assert.ok(propJson.proposal.affectedNodeIds.includes(createdByRole.ic_decision.id));

  // Verify historical v1 node is STILL preserved when querying with includeSuperseded=true
  const getRes = await decisionGraphGet(
    authReq(`http://localhost/api/decision-graph?dealRoomId=${dealRoomId}&includeSuperseded=true`, 'GET', reg.signedToken)
  );
  assert.equal(getRes.status, 200);
  const view = await getRes.json();
  assert.equal(view.stats.totalHistoricalSupersededNodes, 1);
  assert.ok(view.historicalVersionChains.length >= 1);
  assert.equal(view.historicalVersionChains[0].versions.length, 2);
  assert.match(view.historicalVersionChains[0].versions[0].content, /v1 baseline/);

  // Review & accept revision proposal
  const revRes = await decisionGraphPost(
    authReq('http://localhost/api/decision-graph', 'POST', reg.signedToken, {
      action: 'review_proposal',
      proposalId: propJson.proposal.id,
      decision: 'accepted',
    })
  );
  assert.equal(revRes.status, 200);
  assert.equal((await revRes.json()).proposal.status, 'accepted');
});

test('V4-5. Secure Founder Portal: HMAC Expiring Token, Upload Validation, Strict IC Isolation & Targeted Triggers', async () => {
  const reg = await registerUserAndOrg({
    email: 'portal@v4-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Portal Partner',
    orgName: 'Portal Isolation VC',
  });

  const room = await createDealRoom(reg.principal, {
    companyName: 'Veda Robotics',
    sector: 'Deep Tech / Robotics',
    currency: 'INR',
  });
  // Add confidential internal IC memo text & hypothesis so we prove founders NEVER see it!
  room.icWorkflow.memoSections[0].content = 'SECRET_INTERNAL_IC_MEMO_VALUATION_CONCERN_DO_NOT_SHARE';
  await saveDealRoom(reg.principal, room);

  // Create diligence requests via investor API
  const reqCapRes = await founderPortalAdminPost(
    authReq('http://localhost/api/founder-portal', 'POST', reg.signedToken, {
      action: 'create_request',
      dealRoomId: room.id,
      title: 'Upload Fully Diluted Cap Table (XLSX/CSV)',
      category: 'cap_table',
      description: 'Include all SAFEs, CCDs, and unallocated ESOP pool.',
      dueDate: '2026-12-15',
    })
  );
  assert.equal(reqCapRes.status, 201);
  const capReq = (await reqCapRes.json()).request;

  const reqFinRes = await founderPortalAdminPost(
    authReq('http://localhost/api/founder-portal', 'POST', reg.signedToken, {
      action: 'create_request',
      dealRoomId: room.id,
      title: 'Explain Q4 Margin Variance',
      category: 'contradiction_explanation',
      description: 'Bridge 65% deck GM vs 52% P&L GM.',
      dueDate: '2026-12-16',
    })
  );
  assert.equal(reqFinRes.status, 201);
  const finReq = (await reqFinRes.json()).request;

  // Issue HMAC-signed invite scoped ONLY to capReq (NOT finReq!)
  const invRes = await founderPortalAdminPost(
    authReq('http://localhost/api/founder-portal', 'POST', reg.signedToken, {
      action: 'issue_invite',
      dealRoomId: room.id,
      companyName: room.companyName,
      founderEmail: 'ceo@vedarobotics.in',
      allowedRequestIds: [capReq.id],
      expiresInHours: 48,
    })
  );
  assert.equal(invRes.status, 201);
  const { signedToken, invite } = await invRes.json();
  assert.ok(signedToken.split('.').length === 4);

  // 1. Tampered HMAC token rejected (403)
  const tamperedRes = await founderPortalTokenGet(
    new NextRequest(`http://localhost/api/founder-portal/${signedToken}tampered`, { method: 'GET' }),
    { params: Promise.resolve({ token: `${signedToken}tampered` }) }
  );
  assert.equal(tamperedRes.status, 403);

  // 2. Expired token rejected (401 PORTAL_TOKEN_EXPIRED)
  const expiredIssued = await issueFounderPortalInvite(reg.principal, {
    dealRoomId: room.id,
    companyName: room.companyName,
    founderEmail: 'expired@vedarobotics.in',
    expiresAtOverride: new Date(Date.now() - 60_000).toISOString(),
  });
  const expCheck = await verifyFounderPortalToken(expiredIssued.signedToken);
  assert.equal(expCheck.ok, false);
  if (!expCheck.ok) assert.equal(expCheck.code, 'PORTAL_TOKEN_EXPIRED');

  // 3. Valid founder GET view enforces strict visibility isolation!
  const viewRes = await founderPortalTokenGet(
    new NextRequest(`http://localhost/api/founder-portal/${signedToken}`, { method: 'GET' }),
    { params: Promise.resolve({ token: signedToken }) }
  );
  assert.equal(viewRes.status, 200);
  const viewJson = await viewRes.json();
  const serializedView = JSON.stringify(viewJson);
  assert.equal(viewJson.portalScope, 'founder_external_isolated');
  assert.equal(viewJson.requests.length, 1); // Only allowedRequestIds (capReq), NOT finReq!
  assert.equal(viewJson.requests[0].id, capReq.id);
  assert.equal(viewJson.visibilityIsolation.internalIcMemosExposed, false);
  assert.equal(viewJson.visibilityIsolation.internalIcVotesExposed, false);
  assert.equal(viewJson.visibilityIsolation.internalScoresExposed, false);
  assert.equal(viewJson.visibilityIsolation.internalHypothesesExposed, false);
  assert.equal(serializedView.includes('SECRET_INTERNAL_IC_MEMO'), false);
  assert.equal('icWorkflow' in viewJson, false);
  assert.equal('hypotheses' in viewJson, false);

  // 4. Reject disallowed file type (.exe) and out-of-scope requestId (finReq)
  const badExeRes = await founderPortalTokenPost(
    new NextRequest(`http://localhost/api/founder-portal/${signedToken}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId: capReq.id,
        submissionType: 'document_upload',
        filename: 'malware.exe',
        contentText: 'bad',
      }),
    }),
    { params: Promise.resolve({ token: signedToken }) }
  );
  assert.equal(badExeRes.status, 400);

  const outOfScopeRes = await founderPortalTokenPost(
    new NextRequest(`http://localhost/api/founder-portal/${signedToken}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId: finReq.id,
        submissionType: 'questionnaire_answer',
        answerText: 'Trying to submit to out-of-scope request',
      }),
    }),
    { params: Promise.resolve({ token: signedToken }) }
  );
  assert.equal(outOfScopeRes.status, 403);

  // 5. Valid founder upload persists & triggers ONLY affected capabilities (cap_table & valuation — NOT market/product!)
  const uploadRes = await founderPortalTokenPost(
    new NextRequest(`http://localhost/api/founder-portal/${signedToken}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId: capReq.id,
        submissionType: 'document_upload',
        filename: 'Veda_CapTable_2026.csv',
        contentText: 'Stakeholder,Ownership %\nFounders,75%\nSeed Fund,15%\nESOP,10%',
        answerText: 'Uploaded latest fully diluted cap table.',
      }),
    }),
    { params: Promise.resolve({ token: signedToken }) }
  );
  assert.equal(uploadRes.status, 201);
  const upJson = await uploadRes.json();
  assert.equal(upJson.requestStatus, 'submitted');
  assert.ok(upJson.ingestedDocumentId);
  assert.deepEqual(upJson.triggeredCapabilities, ['cap_table', 'valuation']);
  assert.ok(!upJson.triggeredCapabilities.includes('market'));

  // 6. Revoked invite immediately blocked
  await revokeFounderPortalInvite(reg.principal, invite.id);
  const revCheck = await verifyFounderPortalToken(signedToken);
  assert.equal(revCheck.ok, false);
  if (!revCheck.ok) assert.equal(revCheck.code, 'PORTAL_TOKEN_REVOKED');

  // Admin summary shows persisted request, invite, and submission
  const adminSum = await (
    await founderPortalAdminGet(
      authReq(`http://localhost/api/founder-portal?dealRoomId=${room.id}`, 'GET', reg.signedToken)
    )
  ).json();
  assert.equal(adminSum.requests.length, 2);
  assert.equal(adminSum.submissions.length, 1);
});

test('V4-6. 17-Capability Dynamic Autonomous Diligence Engine: Pause on Missing Docs & Incremental Resume Without Re-Running Completed Work', async () => {
  assert.equal(DILIGENCE_CAPABILITIES.length, 17);

  const reg = await registerUserAndOrg({
    email: 'dil17@v4-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Diligence Lead',
    orgName: 'Autonomous 17 VC',
  });
  const room = await createDealRoom(reg.principal, {
    companyName: 'Kora BioMaterials',
    sector: 'Deep Tech / Sustainable Packaging',
    currency: 'INR',
  });

  // Upload ONLY pitch deck initially -> financial, cap_table, valuation, customer, etc. MUST PAUSE!
  const deckIng = await ingestDocumentBuffer({
    dealRoomId: room.id,
    orgId: reg.principal.orgId,
    fileName: 'Kora_Pitch_Deck.txt',
    buffer: Buffer.from('Kora BioMaterials FY26 Revenue: INR 12 Cr, Gross Margin 58%, Runway 16 months.'),
    docCategory: 'pitch_deck',
    uploadedBy: reg.principal.email,
    currencyHint: 'INR',
  });
  room.documents.push(deckIng.document);
  room.extractedFacts.push(...deckIng.facts);
  await saveDealRoom(reg.principal, room);

  const run1Res = await diligencePlanPost(
    authReq('http://localhost/api/diligence/plan', 'POST', reg.signedToken, {
      action: 'plan_and_run',
      dealRoomId: room.id,
    })
  );
  assert.equal(run1Res.status, 201);
  const run1 = await run1Res.json();
  assert.equal(run1.plan.totalCapabilities, 17);
  assert.equal(run1.plan.status, 'paused_awaiting_documents');
  assert.ok(run1.pausedMissingDocs.includes('financial'));
  assert.ok(run1.pausedMissingDocs.includes('cap_table'));
  assert.ok(run1.pausedMissingDocs.includes('customer'));
  assert.ok(run1.newlyExecuted.includes('market'));
  assert.ok(run1.newlyExecuted.includes('product'));
  assert.ok(run1.newlyExecuted.includes('technical'));

  const marketBefore = run1.plan.capabilities.find((c) => c.capabilityId === 'market');
  const productBefore = run1.plan.capabilities.find((c) => c.capabilityId === 'product');
  assert.equal(marketBefore.executionCount, 1);
  assert.equal(productBefore.executionCount, 1);

  // Now upload the missing Financial Model, Cap Table, and Customer Reference Note!
  const [finIng, capIng, refIng] = await Promise.all([
    ingestDocumentBuffer({
      dealRoomId: room.id,
      orgId: reg.principal.orgId,
      fileName: 'Kora_PnL.csv',
      buffer: Buffer.from('Line Item,FY26 (INR Cr)\nNet Revenue,12.0\nCOGS,5.04\nGross Margin %,58\nMonthly Cash Burn,0.45'),
      docCategory: 'management_accounts',
      uploadedBy: reg.principal.email,
      currencyHint: 'INR',
    }),
    ingestDocumentBuffer({
      dealRoomId: room.id,
      orgId: reg.principal.orgId,
      fileName: 'Kora_CapTable.csv',
      buffer: Buffer.from('Holder,Ownership\nFounders,78%\nSeed,12%\nESOP,10%'),
      docCategory: 'cap_table',
      uploadedBy: reg.principal.email,
      currencyHint: 'INR',
    }),
    ingestDocumentBuffer({
      dealRoomId: room.id,
      orgId: reg.principal.orgId,
      fileName: 'Customer_Reference_Notes.txt',
      buffer: Buffer.from('Enterprise customer reference confirmed 118% NRR and 14-month contract renewal.'),
      docCategory: 'reference_note',
      uploadedBy: reg.principal.email,
      currencyHint: 'INR',
    }),
  ]);
  room.documents.push(finIng.document, capIng.document, refIng.document);
  room.extractedFacts.push(...finIng.facts, ...capIng.facts, ...refIng.facts);
  await saveDealRoom(reg.principal, room);

  // Resume incrementally -> MUST finish all 17 capabilities WITHOUT re-running already-completed market/product/technical!
  const run2Res = await diligencePlanPost(
    authReq('http://localhost/api/diligence/plan', 'POST', reg.signedToken, {
      action: 'resume',
      dealRoomId: room.id,
    })
  );
  assert.equal(run2Res.status, 200);
  const run2 = await run2Res.json();
  assert.equal(run2.plan.status, 'completed');
  assert.equal(run2.plan.completedCount, 17);
  assert.equal(run2.plan.pausedCount, 0);
  assert.ok(run2.skippedAlreadyCompleted.includes('market'));
  assert.ok(run2.skippedAlreadyCompleted.includes('product'));
  assert.ok(run2.skippedAlreadyCompleted.includes('technical'));
  assert.ok(run2.newlyExecuted.includes('financial'));
  assert.ok(run2.newlyExecuted.includes('cap_table'));
  assert.ok(run2.newlyExecuted.includes('customer'));
  assert.ok(run2.newlyExecuted.includes('lead_investment'));

  // Proof that completed investigations were NOT re-run!
  assert.equal(run2.plan.capabilities.find((c) => c.capabilityId === 'market').executionCount, 1);
  assert.equal(run2.plan.capabilities.find((c) => c.capabilityId === 'product').executionCount, 1);
  assert.equal(run2.plan.capabilities.find((c) => c.capabilityId === 'technical').executionCount, 1);

  const getPlanRes = await diligencePlanGet(
    authReq(`http://localhost/api/diligence/plan?dealRoomId=${room.id}`, 'GET', reg.signedToken)
  );
  assert.equal(getPlanRes.status, 200);
  assert.equal((await getPlanRes.json()).plan.completedCount, 17);
});

test('V4-7. Deterministic Fund Return & Portfolio Construction Lab + /api/fund-construction', async () => {
  // Invalid exit probability sum (!= 100%) MUST be rejected with 400
  const badRes = await fundConstructionPost(
    new NextRequest('http://localhost/api/fund-construction', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        fundName: 'Bad Prob Fund',
        currency: 'INR',
        fundSize: 300,
        numberOfDeals: 20,
        investmentHorizonYears: 8,
        managementFeeAnnualPct: 2,
        carryPct: 20,
        followOnReserveRatioPct: 40,
        targetEntryOwnershipPct: 12,
        expectedDilutionPct: 35,
        exitScenarios: [
          { label: 'Write-Off', probabilityPct: 50, grossMultipleOnInvested: 0, exitYear: 4, receivesFollowOn: false },
          { label: 'Winner', probabilityPct: 30, grossMultipleOnInvested: 10, exitYear: 8, receivesFollowOn: true },
        ],
      }),
    })
  );
  assert.equal(badRes.status, 400);

  // Valid deterministic INR Cr fund simulation
  const validInput = {
    fundName: 'Ascension India Consumer Fund I',
    currency: 'INR',
    unitLabel: 'Cr',
    fundSize: 300,
    numberOfDeals: 20,
    investmentHorizonYears: 8,
    managementFeeAnnualPct: 2.0,
    feeStepDownAfterYear: 5,
    stepDownFeePct: 1.5,
    carryPct: 20,
    hurdleRatePct: 8,
    followOnReserveRatioPct: 40,
    targetEntryOwnershipPct: 12,
    expectedDilutionPct: 35,
    stageAllocation: [
      { stage: 'Pre-Seed', allocationPct: 25, avgEntryPostMoney: 40 },
      { stage: 'Seed', allocationPct: 55, avgEntryPostMoney: 75 },
      { stage: 'Pre-Series A', allocationPct: 20, avgEntryPostMoney: 130 },
    ],
    sectorAllocation: [
      { sector: 'Consumer Brands', allocationPct: 60 },
      { sector: 'Consumer Health & Nutrition', allocationPct: 40 },
    ],
    exitScenarios: [
      { label: 'Write-Off (0x)', probabilityPct: 45, grossMultipleOnInvested: 0, exitYear: 4, receivesFollowOn: false },
      { label: 'Capital Return (1x)', probabilityPct: 25, grossMultipleOnInvested: 1, exitYear: 6, receivesFollowOn: false },
      { label: 'Solid Exit (3.5x)', probabilityPct: 18, grossMultipleOnInvested: 3.5, exitYear: 7, receivesFollowOn: true },
      { label: 'Category Leader (12x)', probabilityPct: 8, grossMultipleOnInvested: 12, exitYear: 8, receivesFollowOn: true },
      { label: 'Fund Returner (28x)', probabilityPct: 4, grossMultipleOnInvested: 28, exitYear: 9, receivesFollowOn: true },
    ],
    benchmarkOpportunityCostIrrPct: 12,
  };

  const okRes = await fundConstructionPost(
    new NextRequest('http://localhost/api/fund-construction', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(validInput),
    })
  );
  assert.equal(okRes.status, 200);
  const { result } = await okRes.json();

  assert.equal(result.epistemicClass, 'hypothetical_scenario');
  assert.equal(result.validation.valid, true);
  assert.equal(result.currency, 'INR');
  assert.equal(result.capitalDeployment.totalManagementFees, 43.5); // 5*6 + 3*4.5 = 43.5 Cr
  assert.equal(result.capitalDeployment.investableCapital, 256.5);
  assert.ok(result.fundReturnerRequirements.requiredExitValFor1xFundWithProRata < result.fundReturnerRequirements.requiredExitValFor1xFundNoFollowOn);
  assert.equal(result.powerLawScenarios.length, 4);
  assert.ok(result.powerLawScenarios.every((s) => s.epistemicClass === 'hypothetical_scenario'));
  assert.ok(result.reserveSimulations.length >= 3);
  assert.equal(typeof result.opportunityCostAnalysis.beatsBenchmark, 'boolean');

  // Determinism check: identical inputs -> byte-identical outputs
  const runAgain = runFundConstructionLab(validInput);
  assert.deepEqual(runAgain, result);
});

test('V4-8. Institutional Memory 2.0: 6-Type Knowledge Graph, Restricted ACL, Anti-Hindsight Q&A & Insufficient-Data Guard', async () => {
  const reg = await registerUserAndOrg({
    email: 'memgp@v4-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Memory GP',
    orgName: 'Institutional Memory 2.0 VC',
  });
  await inviteOrgMember(reg.principal, {
    email: 'memanalyst@v4-vc.test',
    displayName: 'Memory Analyst',
    role: 'analyst',
    restrictedRoomIds: [],
    temporaryPassword: 'StrongPassword#2026',
  });
  const analystLogin = await loginWithPassword({
    email: 'memanalyst@v4-vc.test',
    password: 'StrongPassword#2026',
  });

  // Import 1 accessible record + 1 restricted record
  await importInstitutionalMemoryEntry(reg.principal, {
    artifactType: 'rejected_deal',
    companyName: 'QuickBite Snacks',
    sector: 'Consumer / Packaged Food',
    stage: 'Seed',
    decisionDate: '2025-02-14',
    originalDecisionVerbatim: 'PASSED: Quick-commerce ad spend deducted off-invoice compressed CM3 to -9%.',
    outcomeTag: 'passed',
    title: 'QuickBite Pass Memo',
    fullText: 'Assumed 55% gross margin held after quick-commerce promo spend. Blind spot: off-invoice ad deductions.',
    keyAssumptionsAtEntry: ['Assumed 55% gross margin held post quick-commerce promos'],
    diligenceBlindSpots: ['Off-invoice quick-commerce ad spend deductions'],
  });
  await importInstitutionalMemoryEntry(reg.principal, {
    artifactType: 'ic_decision',
    companyName: 'Project Obsidian Secret',
    sector: 'Consumer / Packaged Food',
    stage: 'Series A',
    decisionDate: '2025-06-20',
    originalDecisionVerbatim: 'CONFIDENTIAL PASS: Promoter related-party distributor margin leakage.',
    outcomeTag: 'passed',
    title: 'Project Obsidian Confidential IC Note',
    fullText: 'Restricted partner-only governance audit.',
    restrictedRoomId: 'room_ic_confidential',
  });

  // 1. Insufficient-Data Guard (only 1 accessible deal for analyst -> MUST refuse pattern generalization!)
  const qaSmallRes = await memoryGraphPost(
    authReq('http://localhost/api/institutional-memory/graph', 'POST', analystLogin.signedToken, {
      question: 'Why do Consumer Packaged Food deals always fail on quick-commerce margins?',
      sector: 'Consumer',
    })
  );
  assert.equal(qaSmallRes.status, 200);
  const qaSmall = await qaSmallRes.json();
  assert.equal(qaSmall.sufficiencyStatus, 'insufficient_sample_for_pattern');
  assert.equal(qaSmall.canGeneralizePattern, false);
  assert.match(qaSmall.generalizationGuardNote, /INSUFFICIENT_DATA_GUARD/);
  assert.equal(qaSmall.citedRecords.length, 1);
  // Restricted memo MUST NOT leak to analyst!
  assert.ok(!qaSmall.citedRecords.some((c) => c.companyName === 'Project Obsidian Secret'));

  // 2. Add 2 more accessible consumer deals -> now N >= 3 -> sufficient_for_synthesis with cited patterns & anti-hindsight snapshot!
  await importInstitutionalMemoryEntry(reg.principal, {
    artifactType: 'historical_memo',
    companyName: 'FreshSip Tonics',
    sector: 'Consumer / Packaged Food',
    stage: 'Seed',
    decisionDate: '2025-05-01',
    originalDecisionVerbatim: 'INVESTED: Strong repeat cohort; monitor quick-commerce discounting and CM3.',
    outcomeTag: 'invested',
    title: 'FreshSip IC Memo',
    fullText: 'Underwrote 58% gross margin. Watched quick-commerce promo discounting.',
    keyAssumptionsAtEntry: ['Underwrote 58% gross margin and 42% 90-day repeat'],
    diligenceBlindSpots: ['Seasonal discounting spikes on marketplace promos'],
  });
  await importInstitutionalMemoryEntry(reg.principal, {
    artifactType: 'rejected_deal',
    companyName: 'CrunchBox D2C',
    sector: 'Consumer / Packaged Food',
    stage: 'Seed',
    decisionDate: '2025-08-11',
    originalDecisionVerbatim: 'PASSED: Heavy marketplace discounting and off-invoice ad spend eroded CM3.',
    outcomeTag: 'passed',
    title: 'CrunchBox Pass Memo',
    fullText: 'Gross margin looked high before marketplace ad spend and promo deductions.',
    keyAssumptionsAtEntry: ['Deck assumed 60% gross margin before marketplace ad spend'],
    diligenceBlindSpots: ['Marketplace promo deductions booked below gross profit'],
  });

  const qaFullRes = await memoryGraphPost(
    authReq('http://localhost/api/institutional-memory/graph', 'POST', analystLogin.signedToken, {
      question: 'What common patterns show up in Consumer Packaged Food quick-commerce margins?',
      sector: 'Consumer',
    })
  );
  assert.equal(qaFullRes.status, 200);
  const qaFull = await qaFullRes.json();
  assert.equal(qaFull.sufficiencyStatus, 'sufficient_for_synthesis');
  assert.equal(qaFull.canGeneralizePattern, true);
  assert.equal(qaFull.citedRecords.length, 3);
  assert.ok(qaFull.recurringPatterns.length >= 1);
  assert.ok(qaFull.citedRecords[0].decisionTimeSnapshot.originalDecisionVerbatim.length > 0);
  assert.match(qaFull.hindsightBiasGuardNote, /ANTI-HINDSIGHT/);

  // 3. Fund Knowledge Graph contains all 6 node types & enforces ACL
  const graphRes = await memoryGraphGet(
    authReq('http://localhost/api/institutional-memory/graph', 'GET', reg.signedToken)
  );
  assert.equal(graphRes.status, 200);
  const graph = await graphRes.json();
  for (const t of ['sector', 'company', 'assumption', 'decision', 'person', 'outcome']) {
    assert.ok(graph.countsByType[t] >= 1, `Expected knowledge graph node count >= 1 for type ${t}`);
  }
  const analystGraph = await (
    await memoryGraphGet(
      authReq('http://localhost/api/institutional-memory/graph', 'GET', analystLogin.signedToken)
    )
  ).json();
  assert.ok(!analystGraph.nodes.some((n) => /Project Obsidian/i.test(n.label)));
});

test('V4-9. Portfolio Interventions Workflow (proposed -> approved -> completed -> observed_outcome) + Thesis Drift Timeline', async () => {
  const reg = await registerUserAndOrg({
    email: 'portgp@v4-vc.test',
    password: 'StrongPassword#2026',
    displayName: 'Portfolio GP',
    orgName: 'Portfolio Interventions VC',
  });
  await inviteOrgMember(reg.principal, {
    email: 'portanalyst@v4-vc.test',
    displayName: 'Portfolio Analyst',
    role: 'analyst',
    temporaryPassword: 'StrongPassword#2026',
  });
  const analyst = await loginWithPassword({
    email: 'portanalyst@v4-vc.test',
    password: 'StrongPassword#2026',
  });

  // 1. Register portfolio company in normalized `portfolio_companies`
  const coRes = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', reg.signedToken, {
      action: 'upsert_company',
      companyName: 'OrbitFleet AI',
      sector: 'Logistics SaaS',
      stage: 'Series A',
      currency: 'USD',
      investedAmount: 3.5,
      ownershipPct: 12.5,
      underwriting: {
        targetGrossMarginPct: 78,
        targetNrrPct: 120,
        targetBurnMultiple: 1.4,
        coreThesisSummary: 'Pure SaaS fleet dispatch software at >=78% GM without managed brokerage drag.',
      },
    })
  );
  assert.equal(coRes.status, 201);
  const company = (await coRes.json()).company;

  // 2. Missing founder report MUST NOT trigger thesis_drift!
  const missRes = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', reg.signedToken, {
      action: 'record_metric',
      portfolioCompanyId: company.id,
      periodLabel: '2026-Q2',
      reportingStatus: 'reporting_missing',
      metrics: {},
    })
  );
  assert.equal(missRes.status, 201);
  assert.equal((await missRes.json()).driftStatus, 'reporting_missing');

  // 3. Actual submitted margin collapse -> triggers genuine thesis_drift timeline event!
  const driftRes = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', reg.signedToken, {
      action: 'record_metric',
      portfolioCompanyId: company.id,
      periodLabel: '2026-Q3',
      metrics: {
        grossMarginPct: 54,
        burnMultiple: 2.7,
        qualitativeNotes: 'Expanded low-margin managed freight brokerage services.',
      },
    })
  );
  assert.equal(driftRes.status, 201);
  const driftJson = await driftRes.json();
  assert.equal(driftJson.driftStatus, 'thesis_drift');
  assert.ok(driftJson.timelineEventsCreated.length >= 1);

  // 4. Strict Intervention Workflow: proposed -> approved (Partner+ ONLY) -> completed -> observed_outcome
  const propRes = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', analyst.signedToken, {
      action: 'propose',
      portfolioCompanyId: company.id,
      title: 'Ring-fence managed brokerage & restore SaaS-only pricing',
      category: 'margin_recovery',
      rationale: 'GM fell from 78% underwritten to 54% due to brokerage mix shift.',
      responsiblePartner: 'Portfolio GP',
    })
  );
  assert.equal(propRes.status, 201);
  const intervention = (await propRes.json()).intervention;
  assert.equal(intervention.status, 'proposed');

  // Analyst CANNOT approve (403 FORBIDDEN)
  const forbiddenApp = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', analyst.signedToken, {
      action: 'approve',
      interventionId: intervention.id,
    })
  );
  assert.equal(forbiddenApp.status, 403);

  // Cannot skip straight from proposed -> completed (400 INVALID_STATE_TRANSITION)
  const skipErr = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', reg.signedToken, {
      action: 'complete',
      interventionId: intervention.id,
    })
  );
  assert.equal(skipErr.status, 400);

  // Partner approves -> proposed -> approved
  const appRes = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', reg.signedToken, {
      action: 'approve',
      interventionId: intervention.id,
    })
  );
  assert.equal(appRes.status, 200);
  const appInt = (await appRes.json()).intervention;
  assert.equal(appInt.status, 'approved');
  assert.equal(appInt.approvedBy, 'portgp@v4-vc.test');

  // Complete -> approved -> completed
  const compRes = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', reg.signedToken, {
      action: 'complete',
      interventionId: intervention.id,
    })
  );
  assert.equal(compRes.status, 200);
  assert.equal((await compRes.json()).intervention.status, 'completed');

  // Record Observed Outcome -> completed -> observed_outcome
  const outRes = await interventionsPost(
    authReq('http://localhost/api/portfolio/interventions', 'POST', reg.signedToken, {
      action: 'record_outcome',
      interventionId: intervention.id,
      observedOutcome: 'Q4 gross margin recovered from 54% to 71% and burn multiple improved to 1.5x.',
    })
  );
  assert.equal(outRes.status, 200);
  const outJson = await outRes.json();
  assert.equal(outJson.intervention.status, 'observed_outcome');
  assert.match(outJson.intervention.observedOutcome, /71%/);

  // Verify persisted in normalized SQL table & returned on GET timeline
  const getTlRes = await interventionsGet(
    authReq(`http://localhost/api/portfolio/interventions?portfolioCompanyId=${company.id}`, 'GET', reg.signedToken)
  );
  assert.equal(getTlRes.status, 200);
  const tlJson = await getTlRes.json();
  assert.equal(tlJson.interventions.length, 1);
  assert.equal(tlJson.interventions[0].status, 'observed_outcome');
  assert.ok(tlJson.timeline.length >= 3);
});

test('V4-10. Client-Safety (Zero node:* in client helpers), Zero Hardcoded FX Constants, Empty Workspace & V4 Normalized Tables', async () => {
  assert.equal(STARTER_DEALS.length, 0);
  assert.equal(SEEDED_PORTFOLIO.length, 0);

  // Client-safe modules MUST have zero node:* imports
  for (const relPath of [
    'src/lib/vc/currencyPolicy.ts',
    'src/lib/vc/fundConstructionLab.ts',
    'src/lib/vc/pitchParser.ts',
  ]) {
    const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf-8');
    assert.equal(/\bfrom\s+['"]node:/.test(content), false, `${relPath} must remain client-safe (zero node:* imports)`);
  }

  // Zero hardcoded FX constants (84.0 / 83.5 / 83.3 / 83.33) in active code of src/lib/vc/
  for (const relPath of [
    'src/lib/vc/documentIngestor.ts',
    'src/lib/vc/contradictionEngine.ts',
    'src/lib/vc/intakeReconciler.ts',
    'src/lib/vc/diligence.ts',
    'src/lib/vc/pitchParser.ts',
    'src/components/formatters.ts',
  ]) {
    const content = fs.readFileSync(path.join(process.cwd(), relPath), 'utf-8');
    assert.equal(/\b(84\.0|83\.5|83\.33|83\.3)\b/.test(content), false, `Hardcoded FX rate leaked in ${relPath}`);
  }

  // Verify V4 normalized tables exist and were actively populated by this test suite
  const db = await getRelationalDb();
  const v4Tables = [
    'evidence_graph_nodes',
    'evidence_graph_edges',
    'revision_proposals',
    'financial_observations',
    'investment_hypotheses',
    'investment_decisions',
    'diligence_requests',
    'founder_portal_invites',
    'founder_submissions',
    'portfolio_companies',
    'portfolio_metrics',
    'portfolio_interventions',
    'thesis_monitoring_events',
  ];
  for (const tbl of v4Tables) {
    const cntRes = await db.query(`SELECT COUNT(*) AS cnt FROM ${tbl}`);
    assert.ok(Number(cntRes.rows[0]?.cnt ?? 0) >= 1, `Expected normalized V4 table "${tbl}" to contain >= 1 persisted row`);
  }
});
