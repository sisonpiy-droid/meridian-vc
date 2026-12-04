import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server';

import { resetDbConnectionForTest } from '../src/lib/platform/db.ts';

const TEST_ASCENSION_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-unit-test-'));
process.env.ASCENSION_DATA_DIR = TEST_ASCENSION_DIR;
test.after(async () => {
  await resetDbConnectionForTest().catch(() => {});
  try {
    fs.rmSync(TEST_ASCENSION_DIR, { recursive: true, force: true });
  } catch {
    // Windows file handle cleanup best-effort
  }
});

import {
  MBA_BUZZWORDS,
  auditBottomUpTam,
  auditUnitEconomicsAndMoat,
  buildFundReturnerModel,
  runIcDiligence,
} from '../src/lib/vc/diligence.ts';
import {
  buildCartaPortfolioCsv,
  buildIcMemoHtml,
  buildLpReportHtml,
} from '../src/lib/vc/exporter.ts';
import { generateLlmCompletion, testModelConnectivity } from '../src/lib/vc/llm.ts';
import {
  parseFounderUpdateEmail,
  parsePortfolioCsv,
  runPortfolioAnalysis,
} from '../src/lib/vc/portfolio.ts';
import {
  extractDealMetricsFromPitch,
  QUICK_PITCH_SAMPLES,
} from '../src/lib/vc/pitchParser.ts';
import {
  DEFAULT_FUND_PROFILE,
  FUND_TEMPLATES,
  SAMPLE_FOUNDER_UPDATE_EMAILS,
  SEEDED_PORTFOLIO,
  STARTER_DEALS,
} from './_legacy_fixtures.ts';
import {
  signWebhookPayload,
  validateExternalUrl,
  verifyWebhookSignature,
} from '../src/lib/vc/security.ts';

// API route handlers
import { POST as diligencePost } from '../src/app/api/diligence/route.ts';
import { GET as healthGet } from '../src/app/api/health/route.ts';
import { POST as portfolioPost } from '../src/app/api/portfolio/route.ts';
import { POST as testModelPost } from '../src/app/api/test-model/route.ts';
import { POST as webhookPost } from '../src/app/api/webhook/route.ts';
import { GET as ingestGet, POST as ingestPost } from '../src/app/api/deals/ingest/route.ts';
import { POST as financialsModelPost } from '../src/app/api/financials/model/route.ts';
import {
  GET as hypothesesGet,
  PATCH as hypothesesPatch,
  POST as hypothesesPost,
} from '../src/app/api/hypotheses/route.ts';
import { POST as icStudioPost } from '../src/app/api/ic-studio/route.ts';
import { GET as handoffImportGet, POST as handoffImportPost } from '../src/app/api/handoff/import/route.ts';
import { POST as handoffFeedbackPost } from '../src/app/api/handoff/feedback/route.ts';

// Ascension Platform & Domain Engines
import {
  getSessionCookieName,
  inviteOrgMember,
  loginWithPassword,
  registerUserAndOrg,
  resolvePrincipal,
} from '../src/lib/platform/auth.ts';
import {
  controlRunLifecycle,
  createControlPlaneRun,
  executeRunWithLease,
  listControlPlaneRuns,
  registerStepHandler,
} from '../src/lib/platform/controlPlane.ts';
import { auditEvidenceIntegrity, listEvidenceForPrincipal, recordEvidence } from '../src/lib/platform/evidence.ts';
import {
  rankMemoriesHybrid,
  searchOrgMemory,
  upsertEntityNode,
  writeOrgMemory,
} from '../src/lib/platform/memory.ts';
import { resetPlatformStoreCacheForTests } from '../src/lib/platform/store.ts';
import {
  computeCapTableDilution,
  computeFinancialMetrics,
  computeMarketSizingComparison,
  runFinancialLab,
} from '../src/lib/vc/financials.ts';
import { evaluateSectorFramework, listSectorFrameworks } from '../src/lib/vc/frameworks.ts';
import { SAMPLE_THESISRADAR_PACKET } from '../src/lib/vc/handoff.ts';
import {
  EXPORT_FORMATS,
  buildExportArtifact,
  classifyDriftVsOperatingVariance,
  classifyRetrospectiveQuadrant,
  generateAllMemoSections,
  generateVirtualIcPanel,
} from '../src/lib/vc/hypotheses.ts';
import { reconcileDealDocuments } from '../src/lib/vc/intakeReconciler.ts';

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

const vericlaim = { ...STARTER_DEALS[0], skipWebFetch: true };
const bazaarkart = { ...STARTER_DEALS[1], skipWebFetch: true };
const kincraft = { ...STARTER_DEALS[2], skipWebFetch: true };
const aurahome = { ...STARTER_DEALS[3], skipWebFetch: true };
const indiaFund = FUND_TEMPLATES[1].profile;

test('1. Bottom-Up TAM Auditor flags INFLATED_VENDOR_TAM when inflationRatio > 5x', () => {
  const audit = auditBottomUpTam(bazaarkart, DEFAULT_FUND_PROFILE);
  assert.equal(audit.bottomUpAddressableTamM, 114);
  assert.ok(audit.inflationRatio > 5, `Expected >5x inflation, got ${audit.inflationRatio}`);
  assert.equal(audit.verdict, 'INFLATED_VENDOR_TAM');

  const clean = auditBottomUpTam(vericlaim, DEFAULT_FUND_PROFILE);
  assert.equal(clean.bottomUpAddressableTamM, 999);
  assert.ok(clean.inflationRatio <= 5, `Expected <=5x inflation for VeriClaim, got ${clean.inflationRatio}`);
  assert.notEqual(clean.verdict, 'INFLATED_VENDOR_TAM');
});

test('2. Emerging-Market Pricing-Wall Auditor flags high-priced India hardware & clears mass-affluent consumables', () => {
  const auraAudit = auditBottomUpTam(aurahome, indiaFund);
  assert.equal(auraAudit.pricingWallFlag, true);
  assert.match(auraAudit.pricingWallNote, /Pricing Wall|US Pivot/i);

  const kinAudit = auditBottomUpTam(kincraft, indiaFund);
  assert.equal(kinAudit.pricingWallFlag, false);
});

test('3. GMV Aggregator Trap Auditor catches thin-margin GMV wholesale deal and forces PASS', async () => {
  const res = await runIcDiligence({
    deal: bazaarkart,
    fundProfile: DEFAULT_FUND_PROFILE,
  });
  assert.equal(res.unitEconomics.aggregatorTrapDetected, true);
  assert.ok(res.unitEconomics.gmvToNetRevRatio > 10);
  assert.equal(res.icDecision, 'PASS');
  assert.ok(res.scores.compositeScore < 55);
});

test('4. Weak Moat Detector rejects first-mover, better UI, high quality, premium materials & synergy', () => {
  const tamAura = auditBottomUpTam(aurahome, DEFAULT_FUND_PROFILE);
  const econAura = auditUnitEconomicsAndMoat(aurahome, DEFAULT_FUND_PROFILE, tamAura);
  assert.equal(econAura.weakMoatDetected, true);
  assert.ok(econAura.weakMoatReasons.length >= 2);

  const tamBazaar = auditBottomUpTam(bazaarkart, DEFAULT_FUND_PROFILE);
  const econBazaar = auditUnitEconomicsAndMoat(bazaarkart, DEFAULT_FUND_PROFILE, tamBazaar);
  assert.equal(econBazaar.weakMoatDetected, true);
  assert.ok(econBazaar.weakMoatReasons.some((r) => /first-mover|UI|synergy/i.test(r)));

  const tamVeri = auditBottomUpTam(vericlaim, DEFAULT_FUND_PROFILE);
  const econVeri = auditUnitEconomicsAndMoat(vericlaim, DEFAULT_FUND_PROFILE, tamVeri);
  assert.equal(econVeri.weakMoatDetected, false);
});

test('5. Negative Thesis Enforcement blocks anti-portfolio hits while clearing clean SaaS lead', async () => {
  const passDeal = await runIcDiligence({
    deal: aurahome,
    fundProfile: DEFAULT_FUND_PROFILE,
  });
  assert.ok(passDeal.unitEconomics.negativeThesisHits.length >= 2);
  assert.equal(passDeal.icDecision, 'PASS');

  const investDeal = await runIcDiligence({
    deal: vericlaim,
    fundProfile: DEFAULT_FUND_PROFILE,
  });
  assert.equal(investDeal.unitEconomics.negativeThesisHits.length, 0);
  assert.equal(investDeal.icDecision, 'STRONG_INVEST');
  assert.ok(investDeal.scores.compositeScore >= 78);
});

test('6. Closed-Loop Portfolio Precedent lessons feed back into Pre-Investment IC screening as E6 evidence', async () => {
  const portResult = await runPortfolioAnalysis({
    fundProfile: DEFAULT_FUND_PROFILE,
    companies: SEEDED_PORTFOLIO,
    winnerWeightPct: 75,
  });
  assert.ok(
    portResult.activePortfolioLessons.length >= 2,
    'Expected active portfolio lessons from SwiftCart & Veloce drift'
  );

  const diligenceRes = await runIcDiligence({
    deal: bazaarkart,
    fundProfile: DEFAULT_FUND_PROFILE,
    activePortfolioLessons: portResult.activePortfolioLessons,
  });

  assert.ok(
    diligenceRes.unitEconomics.portfolioPrecedentWarnings.length >= 1,
    'Expected BazaarKart to trigger closed-loop portfolio precedent warnings'
  );
  assert.ok(
    diligenceRes.evidence.some((e) => e.id === 'E6' && e.source === 'portfolio-precedent'),
    'Expected E6 portfolio-precedent evidence node'
  );

  // Clean high-margin SaaS deal should NOT trigger false-positive commerce/manual-ops warnings
  const cleanRes = await runIcDiligence({
    deal: vericlaim,
    fundProfile: DEFAULT_FUND_PROFILE,
    activePortfolioLessons: portResult.activePortfolioLessons,
  });
  assert.equal(cleanRes.unitEconomics.portfolioPrecedentWarnings.length, 0);
});

test('7. Fund-Returner Power-Law Model computes exact ownership, dilution, 10x & Fund-Returner waterfall', () => {
  const tam = auditBottomUpTam(vericlaim, DEFAULT_FUND_PROFILE);
  const econ = auditUnitEconomicsAndMoat(vericlaim, DEFAULT_FUND_PROFILE, tam);
  const model = buildFundReturnerModel(vericlaim, DEFAULT_FUND_PROFILE, tam, econ);

  assert.equal(model.entryCheckM, 2.0);
  assert.equal(model.entryOwnershipPct, 12.5); // 2 / (14 + 2) = 12.5%
  assert.equal(model.assumedDilutionPct, 38);
  assert.equal(model.exitOwnershipPct, 7.75); // 12.5 * 0.62
  assert.equal(model.exitMultipleType, 'Revenue');
  assert.equal(model.waterfallScenarios.length, 4);
  assert.equal(model.canReturnFund, true);
  assert.ok(model.requiredExitValFor10xM > 200 && model.requiredExitValFor10xM < 300);
  assert.ok(model.requiredExitValToReturnFundM > 600 && model.requiredExitValToReturnFundM < 700);
});

test('8. Bounded Red-Team Critic Loop strips MBA buzzwords and converges >= 85/100', async () => {
  const res = await runIcDiligence({
    deal: {
      ...bazaarkart,
      pitchSummary:
        'A disruptive paradigm shift and game-changer with unmatched synergy across regional commerce.',
    },
    fundProfile: DEFAULT_FUND_PROFILE,
  });

  assert.ok(res.criticPasses.length >= 2 && res.criticPasses.length <= 3);
  assert.ok(
    res.criticPasses[0].buzzwordsStripped.length >= 2,
    'Pass 1 should catch MBA buzzwords in raw draft'
  );
  const finalPass = res.criticPasses[res.criticPasses.length - 1];
  assert.equal(finalPass.passed, true);
  assert.ok(finalPass.score >= 85, `Expected final critic score >= 85, got ${finalPass.score}`);

  // Confirm ZERO banned buzzwords survive into final IC Memo Markdown
  for (const bw of MBA_BUZZWORDS) {
    assert.equal(
      bw.pattern.test(res.icMemoMarkdown),
      false,
      `Banned buzzword "${bw.label}" leaked into final IC memo`
    );
  }
  assert.equal(res.spans.length, 7, 'Expected all 7 OpenTelemetry diligence spans');
});

test('9. Founder Update NLP extracts metrics & hidden risk cues (bridge, ICP pivot, delayed receivables)', () => {
  const swiftEmail = SAMPLE_FOUNDER_UPDATE_EMAILS[0].text;
  const parsed = parseFounderUpdateEmail(swiftEmail, 'SwiftCart Logistics');

  assert.equal(parsed.parsedMrrK, 134);
  assert.equal(parsed.parsedMomGrowthPct, 3.1);
  assert.equal(parsed.parsedGrossMarginPct, 41);
  assert.equal(parsed.parsedBurnK, 245);
  assert.equal(parsed.parsedCashM, 1.1);
  assert.ok(parsed.hiddenRiskCues.some((c) => /bridge/i.test(c)));
  assert.ok(parsed.hiddenRiskCues.some((c) => /pivot/i.test(c)));
  assert.ok(parsed.hiddenRiskCues.some((c) => /receivables/i.test(c)));
  assert.equal(
    parsed.missingDisclosures.some((m) => /burn|cash/i.test(m)),
    false
  );

  const kestrelEmail = SAMPLE_FOUNDER_UPDATE_EMAILS[2].text;
  const parsedKestrel = parseFounderUpdateEmail(kestrelEmail, 'Kestrel Ledger');
  assert.equal(parsedKestrel.parsedMrrK, 485);
  assert.equal(parsedKestrel.parsedNrrPct, 142);
  assert.equal(parsedKestrel.parsedBurnK, 140);
  assert.equal(parsedKestrel.parsedCashM, 6.25);
  assert.equal(parsedKestrel.hiddenRiskCues.length, 0);
});

test('10. Missing Burn & Cash Disclosure Trap caught on celebratory NimbusSync founder email', () => {
  const missingEmail = SAMPLE_FOUNDER_UPDATE_EMAILS[1].text;
  const parsed = parseFounderUpdateEmail(missingEmail, 'NimbusSync AI');

  assert.equal(parsed.parsedMrrK, 112);
  assert.equal(parsed.parsedMomGrowthPct, 16.6);
  assert.equal(parsed.parsedBurnK, undefined);
  assert.equal(parsed.parsedCashM, undefined);
  assert.ok(parsed.missingDisclosures.some((m) => /burn/i.test(m)));
  assert.ok(parsed.missingDisclosures.some((m) => /cash/i.test(m)));
  assert.ok(parsed.missingDisclosures.some((m) => /vanity/i.test(m)));
});

test('11. Thesis-Drift Engine accurately diffs portfolio actuals vs underwriting baselines', async () => {
  const res = await runPortfolioAnalysis({
    fundProfile: DEFAULT_FUND_PROFILE,
    companies: SEEDED_PORTFOLIO,
    winnerWeightPct: 75,
  });

  const kestrel = res.assessments.find((a) => a.companyId === 'port-kestrel');
  const swiftcart = res.assessments.find((a) => a.companyId === 'port-swiftcart');
  const veloce = res.assessments.find((a) => a.companyId === 'port-veloce');

  assert.ok(kestrel && swiftcart && veloce);
  assert.equal(kestrel.healthStatus, 'OUTPERFORMER');
  assert.equal(kestrel.defaultAlive, true);
  assert.ok(kestrel.thesisDriftScore <= 10);
  assert.equal(kestrel.recommendation, 'DOUBLE_DOWN_LEAD');

  assert.equal(swiftcart.healthStatus, 'CRITICAL_CLIFF');
  assert.ok(swiftcart.thesisDriftScore >= 75);
  assert.equal(swiftcart.recommendation, 'DO_NOT_FOLLOW_ON');
  assert.equal(swiftcart.recommendedFollowOnM, 0);

  assert.equal(veloce.healthStatus, 'CRITICAL_CLIFF');
  assert.ok(veloce.thesisDriftScore >= 80);
  assert.equal(veloce.recommendation, 'DO_NOT_FOLLOW_ON');
  assert.equal(veloce.recommendedFollowOnM, 0);
});

test('12. Follow-On Reserve Optimizer exhibits strict TVPI monotonicity as winnerWeightPct rises 30 -> 95%', async () => {
  const weights = [30, 50, 75, 95];
  const tvpis = [];
  for (const w of weights) {
    const res = await runPortfolioAnalysis({
      fundProfile: DEFAULT_FUND_PROFILE,
      companies: SEEDED_PORTFOLIO,
      winnerWeightPct: w,
    });
    tvpis.push(res.reservePlan.optimizedTvpi);
  }

  for (let i = 1; i < tvpis.length; i++) {
    assert.ok(
      tvpis[i] > tvpis[i - 1],
      `Expected strictly monotonic TVPI increase: ${JSON.stringify(tvpis)}`
    );
  }
  const highRes = await runPortfolioAnalysis({
    fundProfile: DEFAULT_FUND_PROFILE,
    companies: SEEDED_PORTFOLIO,
    winnerWeightPct: 80,
  });
  assert.ok(highRes.reservePlan.optimizedTvpi > highRes.reservePlan.baselineTvpi);
  assert.ok(highRes.reservePlan.powerLawConcentrationPct > 50);
});

test('13. SSRF Guard blocks loopback, RFC1918, metadata, IPv6, and non-HTTP schemes + HMAC webhook verify', () => {
  const blockedUrls = [
    'http://127.0.0.1:3000/admin',
    'http://localhost/internal',
    'http://169.254.169.254/latest/meta-data/',
    'http://metadata.google.internal/computeMetadata/v1/',
    'http://10.0.0.5/secret',
    'http://192.168.1.1/router',
    'http://172.16.0.10/private',
    'http://[::1]:8080/',
    'file:///etc/passwd',
    'gopher://127.0.0.1:6379/_INFO',
    'https://admin:secret@hooks.slack.com/services/T1/B1/X1',
  ];

  for (const u of blockedUrls) {
    const check = validateExternalUrl(u);
    assert.equal(check.ok, false, `SSRF guard failed to block: ${u}`);
  }

  const valid = validateExternalUrl('https://hooks.slack.com/services/T000/B000/XXX');
  assert.equal(valid.ok, true);

  const payload = JSON.stringify({ event: 'ic_verdict', company: 'VeriClaim AI' });
  const signed = signWebhookPayload(payload, 'test-secret-key', '1735689600');
  assert.ok(signed.signature.startsWith('sha256='));
  assert.equal(
    verifyWebhookSignature(payload, signed.signature, '1735689600', 'test-secret-key'),
    true
  );
  assert.equal(
    verifyWebhookSignature(payload + 'tampered', signed.signature, '1735689600', 'test-secret-key'),
    false
  );
});

test('14. Printable HTML IC Memo, LP Report HTML (with XSS escaping) & Carta CSV round-trip', async () => {
  const ic = await runIcDiligence({
    deal: { ...vericlaim, companyName: 'VeriClaim <script>alert(1)</script> AI' },
    fundProfile: DEFAULT_FUND_PROFILE,
  });
  const icHtml = buildIcMemoHtml(ic);
  assert.ok(icHtml.includes('<!DOCTYPE html>'));
  assert.ok(icHtml.includes('@media print'));
  assert.equal(icHtml.includes('<script>alert(1)</script>'), false, 'HTML must escape XSS payloads');
  assert.ok(icHtml.includes('&lt;script&gt;'));

  const port = await runPortfolioAnalysis({
    fundProfile: DEFAULT_FUND_PROFILE,
    companies: SEEDED_PORTFOLIO,
    winnerWeightPct: 75,
  });
  const lpHtml = buildLpReportHtml(port);
  assert.ok(lpHtml.includes('Limited Partner Quarterly Report'));
  assert.ok(lpHtml.includes('Kestrel Ledger'));

  const csv = buildCartaPortfolioCsv(SEEDED_PORTFOLIO, port.assessments);
  const imported = parsePortfolioCsv(csv);
  assert.equal(imported.length, SEEDED_PORTFOLIO.length);
  assert.equal(imported[0].companyName, 'Kestrel Ledger');
});

test('15. BYOK LLM client supports local mode and cleanly falls back when live key absent', async () => {
  const localPing = await testModelConnectivity({ provider: 'local' });
  assert.equal(localPing.ok, true);
  assert.equal(localPing.mode, 'local-quant-engine');

  const missingKeyPing = await testModelConnectivity({ provider: 'openai', apiKey: '' });
  assert.equal(missingKeyPing.ok, false);
  assert.match(missingKeyPing.message, /API key required/i);

  const fallbackCompletion = await generateLlmCompletion({
    config: { provider: 'gemini', apiKey: '' },
    systemPrompt: 'Test',
    userPrompt: 'Test',
  });
  assert.equal(fallbackCompletion.ok, false);
  assert.equal(fallbackCompletion.mode, 'local-quant-engine');
});

test('16. Next.js API Route Handlers execute cleanly (health, diligence, portfolio, webhook SSRF, test-model)', async () => {
  const hRes = await healthGet();
  assert.equal(hRes.status, 200);
  const hJson = await hRes.json();
  assert.equal(hJson.status, 'ok');
  assert.equal(hJson.service, 'meridian-vc');

  const dRes = await diligencePost(
    new Request('http://localhost/api/diligence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ deal: vericlaim, fundProfile: DEFAULT_FUND_PROFILE }),
    })
  );
  assert.equal(dRes.status, 200);
  const dJson = await dRes.json();
  assert.equal(dJson.icDecision, 'STRONG_INVEST');

  const pRes = await portfolioPost(
    new Request('http://localhost/api/portfolio', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fundProfile: DEFAULT_FUND_PROFILE,
        companies: SEEDED_PORTFOLIO,
        winnerWeightPct: 80,
        rawUpdateEmail: SAMPLE_FOUNDER_UPDATE_EMAILS[0].text,
        targetCompanyId: 'port-swiftcart',
      }),
    })
  );
  assert.equal(pRes.status, 200);
  const pJson = await pRes.json();
  assert.ok(pJson.updatedCompany);
  assert.equal(pJson.updatedCompany.mrrK, 134);

  // Webhook SSRF block -> 400
  const ssrfRes = await webhookPost(
    new Request('http://localhost/api/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'http://169.254.169.254/latest/meta-data/',
        format: 'slack',
        payload: { title: 'Test' },
        dryRun: true,
      }),
    })
  );
  assert.equal(ssrfRes.status, 400);
  const ssrfJson = await ssrfRes.json();
  assert.equal(ssrfJson.ok, false);

  // Webhook valid dryRun -> 200 signed
  const okWhRes = await webhookPost(
    new Request('http://localhost/api/webhook', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        url: 'https://hooks.slack.com/services/T00/B00/XXX',
        format: 'slack',
        payload: { title: 'VeriClaim IC Brief', icDecision: 'STRONG_INVEST', compositeScore: 88 },
        dryRun: true,
      }),
    })
  );
  assert.equal(okWhRes.status, 200);
  const okWhJson = await okWhRes.json();
  assert.equal(okWhJson.ok, true);
  assert.ok(okWhJson.signedHeaders['X-Meridian-Signature'].startsWith('sha256='));

  const tmRes = await testModelPost(
    new Request('http://localhost/api/test-model', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'local' }),
    })
  );
  assert.equal(tmRes.status, 200);
  const tmJson = await tmRes.json();
  assert.equal(tmJson.ok, true);
});

test('17. Quick Mode pitch-note parser auto-extracts ARR, valuation, ask, margin, burn & TAM + server-side enrichment', async () => {
  const saasSample = QUICK_PITCH_SAMPLES[0];
  const parsedSaas = extractDealMetricsFromPitch({
    companyName: saasSample.companyName,
    companyUrl: saasSample.companyUrl,
    rawPitchText: saasSample.rawPitch,
    fundProfile: DEFAULT_FUND_PROFILE,
  });

  assert.equal(parsedSaas.deal.companyName, 'LedgerPulse AI');
  assert.equal(parsedSaas.deal.askAmountM, 2.5);
  assert.equal(parsedSaas.deal.preMoneyValuationM, 16);
  assert.equal(parsedSaas.deal.arrM, 1.85);
  assert.equal(parsedSaas.deal.grossMarginPct, 83);
  assert.equal(parsedSaas.deal.netContributionMarginPct, 68);
  assert.equal(parsedSaas.deal.monthlyBurnK, 115);
  assert.equal(parsedSaas.deal.cashOnHandM, 2.4);
  assert.equal(parsedSaas.deal.claimedTamB, 6.5);
  assert.ok(parsedSaas.extractedFields.length >= 7);

  // Aggregator pitch sample auto-extracts GMV + weak moat -> server /api/diligence triggers PASS
  const trapSample = QUICK_PITCH_SAMPLES[1];
  const parsedTrap = extractDealMetricsFromPitch({
    companyName: trapSample.companyName,
    companyUrl: trapSample.companyUrl,
    rawPitchText: trapSample.rawPitch,
    fundProfile: DEFAULT_FUND_PROFILE,
  });
  assert.equal(parsedTrap.deal.gmvM, 20);
  assert.equal(parsedTrap.deal.grossMarginPct, 15);
  assert.equal(parsedTrap.deal.netContributionMarginPct, -5);

  const apiRes = await diligencePost(
    new Request('http://localhost/api/diligence', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        deal: { ...parsedTrap.deal, skipWebFetch: true },
        rawPitchNotes: trapSample.rawPitch,
        fundProfile: DEFAULT_FUND_PROFILE,
      }),
    })
  );
  assert.equal(apiRes.status, 200);
  const apiJson = await apiRes.json();
  assert.equal(apiJson.unitEconomics.aggregatorTrapDetected, true);
  assert.equal(apiJson.icDecision, 'PASS');
});

// ============================================================================
// PROJECT ASCENSION — PLATFORM SECURITY, MULTI-TENANCY & VC DOMAIN LAB TESTS
// ============================================================================

test('18. Auth, Signed Session Cookies, Invalid Password Guard & RBAC Invite Enforcement', async () => {
  resetPlatformStoreCacheForTests();
  const orgAdmin = await registerUserAndOrg({
    email: 'managing.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
    displayName: 'Test Managing Partner',
    orgName: 'Meridian Unit Test Fund',
  });
  await inviteOrgMember(orgAdmin.principal, {
    email: 'ic.partner@meridianvc.io',
    displayName: 'IC Partner',
    role: 'partner',
    restrictedRoomIds: ['room_ic_confidential'],
    temporaryPassword: 'TestSuitePass#2026',
  });
  await inviteOrgMember(orgAdmin.principal, {
    email: 'associate@meridianvc.io',
    displayName: 'Deal Associate',
    role: 'analyst',
    restrictedRoomIds: [],
    temporaryPassword: 'TestSuitePass#2026',
  });

  const partnerLogin = await loginWithPassword({
    email: 'ic.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
  });
  assert.equal(partnerLogin.principal.authenticated, true);
  assert.equal(partnerLogin.principal.role, 'partner');

  const resolved = await resolvePrincipal(
    authReq('http://localhost/api/auth/me', 'GET', partnerLogin.signedToken)
  );
  assert.equal(resolved.authenticated, true);
  assert.equal(resolved.email, 'ic.partner@meridianvc.io');

  await assert.rejects(
    () => loginWithPassword({ email: 'ic.partner@meridianvc.io', password: 'WrongPassword!' }),
    /Invalid email or password/i
  );

  const analystLogin = await loginWithPassword({
    email: 'associate@meridianvc.io',
    password: 'TestSuitePass#2026',
  });
  await assert.rejects(
    () =>
      inviteOrgMember(analystLogin.principal, {
        email: 'new.hire@meridianvc.io',
        displayName: 'New Hire',
        role: 'analyst',
      }),
    /FORBIDDEN/i
  );

  const invited = await inviteOrgMember(partnerLogin.principal, {
    email: 'vp.ops@meridianvc.io',
    displayName: 'VP Ops',
    role: 'viewer',
  });
  assert.equal(invited.role, 'viewer');
});

test('19. Strict Cross-Tenant Isolation across Org Memory, Evidence, Runs, Hypotheses & Handoff', async () => {
  const orgOne = await registerUserAndOrg({
    email: 'founder@tenant-one-vc.io',
    password: 'TenantOne#2026',
    displayName: 'Tenant One GP',
    orgName: 'Tenant One Capital',
  });
  const orgTwo = await registerUserAndOrg({
    email: 'founder@tenant-two-vc.io',
    password: 'TenantTwo#2026',
    displayName: 'Tenant Two GP',
    orgName: 'Tenant Two Ventures',
  });

  await writeOrgMemory(orgOne.principal, {
    layer: 'procedural',
    title: 'TenantOne Secret Sourcing Rule',
    content: 'Never back unverified hardware without BOM audit.',
    sourceRef: 'tenant-one-ic',
  });
  await createControlPlaneRun(orgOne.principal, {
    workflowType: 'tenant_one_run',
    loopType: 'A_research',
    objective: 'TenantOne confidential diligence run',
  });

  const ingestRes = await ingestPost(
    authReq('http://localhost/api/deals/ingest', 'POST', orgOne.signedToken, {
      companyName: 'TenantOneBio',
      sector: 'Deep Tech / Healthcare',
      documents: [{ title: 'T1Deck.pdf', docType: 'pitch_deck', content: '$4.5M ARR and 70% GM.' }],
    })
  );
  assert.equal(ingestRes.status, 201);

  // Tenant Two MUST see zero items from Tenant One
  const t2Mem = await searchOrgMemory(orgTwo.principal, { query: 'TenantOne' });
  const t2Ev = await listEvidenceForPrincipal(orgTwo.principal, { query: 'TenantOneBio' });
  const t2Runs = await listControlPlaneRuns(orgTwo.principal);
  const t2Intakes = await (
    await ingestGet(authReq('http://localhost/api/deals/ingest', 'GET', orgTwo.signedToken))
  ).json();

  assert.equal(t2Mem.memories.length, 0);
  assert.equal(t2Ev.items.length, 0);
  assert.equal(t2Runs.runs.length, 0);
  assert.equal(t2Intakes.intakes.length, 0);
});

test('20. Restricted Deal-Room ACL (room_ic_confidential) Enforced for Analyst vs Partner/Admin', async () => {
  const analyst = await loginWithPassword({
    email: 'associate@meridianvc.io',
    password: 'TestSuitePass#2026',
  });
  const admin = await loginWithPassword({
    email: 'managing.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
  });

  await recordEvidence(admin.principal, {
    claim: 'Project Amber confidential IC term sheet valuation cap INR 80 Cr',
    classification: 'verified_fact',
    documentRef: 'ic_confidential_memo.pdf',
    excerpt: 'Restricted IC room term sheet figure.',
    sourceType: 'manual_upload',
    sourceReliability: 95,
    extractionMethod: 'manual-upload',
    restrictedRoomId: 'room_ic_confidential',
  });

  const analystEv = await listEvidenceForPrincipal(analyst.principal);
  const adminEv = await listEvidenceForPrincipal(admin.principal);
  assert.equal(
    analystEv.items.some((e) => e.restrictedRoomId === 'room_ic_confidential'),
    false,
    'Analyst must not see restricted deal room evidence'
  );
  assert.equal(
    adminEv.items.some((e) => e.restrictedRoomId === 'room_ic_confidential'),
    true,
    'Admin must see restricted deal room evidence'
  );

  const analystMem = await searchOrgMemory(analyst.principal, { query: 'Project Amber' });
  assert.equal(analystMem.memories.some((m) => m.id === 'mem_mer_restricted'), false);
  assert.equal(analystMem.entities.some((e) => e.id === 'ent_project_amber_restricted'), false);

  const forbiddenPost = await ingestPost(
    authReq('http://localhost/api/deals/ingest', 'POST', analyst.signedToken, {
      companyName: 'AmberLeak',
      sector: 'AI Infra / Applied AI',
      restrictedRoomId: 'room_ic_confidential',
      documents: [{ title: 'leak.txt', docType: 'pitch_deck', content: '$10M ARR' }],
    })
  );
  assert.equal(forbiddenPost.status, 403);
});

test('21. Control Plane Lifecycle: Pause, Resume, Approval Gate RBAC, Idempotency & DLQ Retry', async () => {
  const partner = await loginWithPassword({
    email: 'ic.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
  });
  const analyst = await loginWithPassword({
    email: 'associate@meridianvc.io',
    password: 'TestSuitePass#2026',
  });

  // Approval gate + idempotency
  const gated = await createControlPlaneRun(partner.principal, {
    workflowType: 'ic_term_sheet_gate',
    loopType: 'C_decision',
    objective: 'Issue Series A term sheet pending partner sign-off',
    idempotencyKey: 'unit_idem_key_1',
    approvalRequired: true,
  });
  assert.equal(gated.run.state, 'awaiting_approval');

  const dup = await createControlPlaneRun(partner.principal, {
    workflowType: 'ic_term_sheet_gate',
    loopType: 'C_decision',
    objective: 'Issue Series A term sheet pending partner sign-off',
    idempotencyKey: 'unit_idem_key_1',
    approvalRequired: true,
  });
  assert.equal(dup.deduplicated, true);
  assert.equal(dup.run.id, gated.run.id);

  // Pause & Resume
  const paused = await controlRunLifecycle(partner.principal, gated.run.id, 'pause');
  assert.equal(paused.state, 'paused');
  const resumed = await controlRunLifecycle(partner.principal, gated.run.id, 'resume');
  assert.ok(['awaiting_approval', 'running'].includes(resumed.state));

  // Analyst cannot approve
  await assert.rejects(
    () => controlRunLifecycle(analyst.principal, gated.run.id, 'approve'),
    /FORBIDDEN/i
  );

  // Partner approves -> completes
  const approved = await controlRunLifecycle(partner.principal, gated.run.id, 'approve', 'Quorum verified');
  assert.equal(approved.state, 'completed');
  assert.equal(approved.approvedBy, 'ic.partner@meridianvc.io');

  // Real handler transient failure -> dead_letter -> retry_dlq -> completed
  let failAttempts = 0;
  registerStepHandler('test.meridian_transient_dlq', async () => {
    failAttempts += 1;
    if (failAttempts <= 1) throw new Error('TRANSIENT_UPSTREAM_TIMEOUT');
    return {
      status: 'completed',
      summary: 'Recovered after DLQ retry',
      output: { recovered: true },
      claimsProduced: 1,
      claimsSupported: 1,
      toolCallsExecuted: 1,
    };
  });
  const dlq = await createControlPlaneRun(partner.principal, {
    workflowType: 'transient_failure_test',
    loopType: 'A_research',
    objective: 'Test real transient handler failure and dead-letter recovery',
    approvalRequired: false,
    budget: { maxRetries: 1 },
    customSteps: [
      {
        stepId: 's_flaky',
        handlerKey: 'test.meridian_transient_dlq',
        name: 'Transient Step',
        dependsOn: [],
        input: {},
      },
    ],
  });
  assert.ok(['failed', 'dead_letter'].includes(dlq.run.state));
  const retried = await controlRunLifecycle(partner.principal, dlq.run.id, 'retry_dlq');
  assert.equal(retried.state, 'completed');
});

test('22. Hybrid Memory Search, Entity Canonical Deduplication & Immutable Supersession', async () => {
  const partner = await loginWithPassword({
    email: 'ic.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
  });

  const m1 = await writeOrgMemory(partner.principal, {
    layer: 'procedural',
    title: 'Inference COGS Accounting Standard v1',
    content: 'Require explicit GPU token cost schedule in AI SaaS COGS.',
    tags: ['gpu', 'cogs'],
    sourceRef: 'ic-policy-v1',
  });
  const m2 = await writeOrgMemory(partner.principal, {
    layer: 'procedural',
    title: 'Inference COGS Accounting Standard v2',
    content: 'Require GPU token cost and human-in-the-loop QA labor inside AI SaaS COGS.',
    tags: ['gpu', 'cogs', 'hitl'],
    sourceRef: 'ic-policy-v2',
    supersedesMemoryId: m1.id,
  });

  const ranked = rankMemoriesHybrid('GPU token cost human-in-the-loop QA COGS', [m1, m2], 5);
  assert.equal(ranked[0].id, m2.id);

  // Entity canonical deduplication merges domain & company name cleanly
  const e1 = await upsertEntityNode(partner.principal, {
    entityType: 'deal_company',
    name: 'Cobalt Cloud Labs Inc.',
    domainOrAlias: 'https://www.cobaltcloud.ai/',
    sourceRef: 'deck-v1',
    attributes: { arrM: 2.1 },
  });
  const e2 = await upsertEntityNode(partner.principal, {
    entityType: 'deal_company',
    name: 'Cobalt Cloud',
    domainOrAlias: 'cobaltcloud.ai',
    sourceRef: 'pnl-v2',
    attributes: { arrM: 2.0 },
  });
  assert.equal(e2.deduplicated, true);
  assert.equal(e2.entity.id, e1.entity.id);
  assert.equal(e2.entity.snapshots.length, 2);
});

test('23. Evidence Integrity Auditor Catches Circular Citations, Stale (>90d), Duplicates & Unsupported Inferences', () => {
  const now = new Date().toISOString();
  const stale = new Date(Date.now() - 120 * 86_400_000).toISOString();
  const audit = auditEvidenceIntegrity([
    {
      id: 'E1',
      orgId: 'org1',
      claim: 'Circular A',
      classification: 'reported_claim',
      documentRef: 'DocA',
      excerpt: 'Same excerpt',
      sourceType: 'uploaded_document',
      sourceReliability: 70,
      extractionMethod: 'unit',
      evidenceVersion: 1,
      retrievedAt: now,
      citedEvidenceIds: ['E2'],
      contradictsEvidenceIds: ['E3'],
      contentHash: 'dup_hash',
    },
    {
      id: 'E2',
      orgId: 'org1',
      claim: 'Circular B',
      classification: 'reported_claim',
      documentRef: 'DocB',
      excerpt: 'Same excerpt',
      sourceType: 'uploaded_document',
      sourceReliability: 70,
      extractionMethod: 'unit',
      evidenceVersion: 1,
      retrievedAt: now,
      citedEvidenceIds: ['E1'],
      contradictsEvidenceIds: [],
      contentHash: 'dup_hash',
    },
    {
      id: 'E3',
      orgId: 'org1',
      claim: 'Stale unbacked forecast',
      classification: 'forecast',
      documentRef: 'OldForecast',
      excerpt: '10x growth guaranteed',
      sourceType: 'user_input',
      sourceReliability: 40,
      extractionMethod: 'unit',
      evidenceVersion: 1,
      publishedAt: stale,
      retrievedAt: stale,
      citedEvidenceIds: [],
      contradictsEvidenceIds: ['E1'],
      contentHash: 'uniq_hash',
    },
  ]);

  assert.ok(audit.circularCitationChains.length >= 1);
  assert.deepEqual(audit.staleIds, ['E3']);
  assert.deepEqual(audit.unsupportedIds, ['E3']);
  assert.equal(audit.duplicateGroups.length, 1);
  assert.equal(audit.contradictionPairs.length, 1);
});

test('24. Six Sector-Specific Diligence Frameworks Deliver Distinct KPIs, Red Flags & Questions', () => {
  const all = listSectorFrameworks();
  assert.equal(all.length, 6);

  const saasAudit = evaluateSectorFramework('B2B SaaS', { grossMarginPct: 60, nrrPct: 90 });
  const mktAudit = evaluateSectorFramework('Marketplace', { takeRatePct: 3.5, gmvToNetRevRatio: 19 });
  const d2cAudit = evaluateSectorFramework('Consumer/D2C', { contributionMarginPct: 5, repeatPurchase12mPct: 12 });
  const finAudit = evaluateSectorFramework('Fintech', { lossProvisionRatePct: 7.5, contributionMarginPct: 15 });
  const aiAudit = evaluateSectorFramework('AI Infra / Applied AI', { grossMarginPct: 48, inferenceCogsSharePct: 44 });
  const dtAudit = evaluateSectorFramework('Deep Tech / Healthcare', { runwayMonths: 8, grossMarginPct: 38 });

  assert.equal(
    new Set([
      saasAudit.frameworkId,
      mktAudit.frameworkId,
      d2cAudit.frameworkId,
      finAudit.frameworkId,
      aiAudit.frameworkId,
      dtAudit.frameworkId,
    ]).size,
    6
  );
  assert.ok(saasAudit.triggeredRedFlags.length >= 2);
  assert.ok(mktAudit.triggeredRedFlags.length >= 1);
  assert.ok(d2cAudit.triggeredRedFlags.length >= 2);
  assert.ok(finAudit.triggeredRedFlags.length >= 1);
  assert.ok(aiAudit.triggeredRedFlags.length >= 1);
  assert.ok(dtAudit.triggeredRedFlags.length >= 2);
});

test('25. Deterministic Financial Lab: Verified Math, Unknown Honesty, Dilution, 5x5 Matrix & API Route', async () => {
  // Exact math verification
  const full = runFinancialLab({
    inputs: {
      currentArrM: 4.0,
      priorArrM: 2.0, // 100% YoY growth
      annualRevenueM: 4.0,
      annualCogsM: 0.8, // 80% GM
      annualVariableOpexM: 0.4, // 70% CM
      annualFixedOpexM: 3.5, // Break-even ARR = 3.5 / 0.7 = $5.0M
      annualSalesMarketingM: 1.2,
      annualRnDM: 1.5,
      annualGnAM: 0.8, // Total OpEx = 3.5 -> EBITDA = 3.2 - 3.5 = -0.3M
      cashOnHandM: 3.6,
      reportedMonthlyBurnK: 150, // Runway = 24mo; Annual Burn = 1.8M / 2.0M net new ARR = 0.9x Burn Multiple
      newCustomersAnnual: 60, // CAC = $20,000
      arpaAnnualUsd: 40000,
      annualLogoChurnPct: 10, // LTV = (40000 * 0.8) / 0.10 = $320,000 -> LTV:CAC = 16x; Payback = 20000 / ((40000/12)*0.8) = 7.5mo
      startingCohortArrM: 2.0,
      expansionArrM: 0.6,
      contractionArrM: 0.1,
      churnedArrM: 0.1, // NRR = 120%, GRR = 90%
      dsoDays: 45,
      dioDays: 0,
      dpoDays: 30, // CCC = 15 days
      reportedGrossMarginPct: 86, // Contradicts 80% calculated GM!
    },
    capTable: {
      entryCheckM: 2.0,
      preMoneyValuationM: 18.0, // 10% entry
      followOnRounds: [
        { name: 'Series B', raiseM: 20, preMoneyM: 80, optionPoolRefreshPct: 0, participateProRata: false }, // 10% * 0.8 = 8%
      ],
    },
    horizonYears: 5,
    baseArrCagrPct: 60,
    baseExitMultiple: 10,
    marketSizing: {
      claimedTopDownTamB: 50,
      targetBuyersCount: 10000,
      annualAcvUsd: 40000, // $400M bottom-up -> 125x inflation!
    },
  });

  assert.equal(full.metrics.revenueGrowthPct.value, 100);
  assert.equal(full.metrics.grossMarginPct.value, 80);
  assert.equal(full.metrics.grossMarginPct.provenance, 'independently_calculated');
  assert.equal(full.metrics.contributionMarginPct.value, 70);
  assert.equal(full.metrics.ebitdaM.value, -0.3);
  assert.equal(full.metrics.runwayMonths.value, 24);
  assert.equal(full.metrics.burnMultiple.value, 0.9);
  assert.equal(full.metrics.cacUsd.value, 20000);
  assert.equal(full.metrics.ltvUsd.value, 320000);
  assert.equal(full.metrics.ltvCacRatio.value, 16);
  assert.equal(full.metrics.cacPaybackMonths.value, 7.5);
  assert.equal(full.metrics.nrrPct.value, 120);
  assert.equal(full.metrics.grrPct.value, 90);
  assert.equal(full.metrics.workingCapitalDays.value, 15);
  assert.equal(full.metrics.breakEvenArrM.value, 5);
  assert.equal(full.variances.length, 1);
  assert.equal(full.capTable.entryOwnershipPct, 10);
  assert.equal(full.capTable.finalOwnershipPct, 8);
  assert.equal(full.sensitivityMatrix.rows.length, 5);
  assert.equal(full.marketSizing.verdict, 'UNSUPPORTED_TOP_DOWN_TAM');

  // Missing inputs MUST return unknown & null
  const missing = computeFinancialMetrics({ currentArrM: 2.0 });
  assert.equal(missing.metrics.grossMarginPct.provenance, 'unknown');
  assert.equal(missing.metrics.grossMarginPct.value, null);
  assert.equal(missing.metrics.runwayMonths.provenance, 'unknown');

  // API route test
  const finRes = await financialsModelPost(
    authReq('http://localhost/api/financials/model', 'POST', null, {
      companyName: 'UnitTestSaaS',
      sector: 'B2B SaaS',
      inputs: { currentArrM: 3.0, priorArrM: 1.5, annualRevenueM: 3.0, annualCogsM: 0.6 },
      capTable: { entryCheckM: 2.0, preMoneyValuationM: 18.0 },
    })
  );
  assert.equal(finRes.status, 200);
  const finJson = await finRes.json();
  assert.equal(finJson.model.metrics.grossMarginPct.value, 80);
});

test('26. Multi-Document Intake Reconciler Detects Deck vs CSV Conflicts & Persists Contradicting Evidence', async () => {
  const partner = await loginWithPassword({
    email: 'ic.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
  });

  const rec = reconcileDealDocuments({
    companyName: 'ReconTest AI',
    sector: 'AI Infra / Applied AI',
    documents: [
      {
        title: 'Deck_v1.pdf',
        docType: 'pitch_deck',
        content: 'Traction: $3.6M ARR and 81% software gross margin.',
      },
      {
        title: 'Audited_PnL.csv',
        docType: 'financial_csv',
        content: 'Line Item,USD\nSubscription ARR,3400000\nOne-time Services,200000\nInference COGS,816000',
      },
    ],
  });

  assert.equal(rec.conflicts.length, 2);
  assert.equal(rec.normalizedMetrics.arrM.value, 3.4);
  assert.equal(rec.normalizedMetrics.grossMarginPct.value, 76);
  assert.equal(rec.normalizedMetrics.cashOnHandM.provenance, 'unknown');

  const apiRes = await ingestPost(
    authReq('http://localhost/api/deals/ingest', 'POST', partner.signedToken, {
      companyName: 'ReconTest AI',
      sector: 'AI Infra / Applied AI',
      documents: [
        { title: 'Deck_v1.pdf', docType: 'pitch_deck', content: 'Traction: $3.6M ARR and 81% gross margin.' },
        {
          title: 'Audited_PnL.csv',
          docType: 'financial_csv',
          content: 'Line Item,USD\nSubscription ARR,3400000\nOne-time Services,200000\nInference COGS,816000',
        },
      ],
    })
  );
  assert.equal(apiRes.status, 201);
  const apiJson = await apiRes.json();
  assert.equal(apiJson.conflicts.length, 2);
  assert.ok(apiJson.persistedEvidenceIds.length >= 4);

  const evLedger = await listEvidenceForPrincipal(partner.principal, { entityId: apiJson.entity.id });
  assert.ok(evLedger.audit.contradictionPairs.length >= 2);
});

test('27. Hypotheses, Drift vs Variance, Retrospectives, 6-Lens Virtual IC & Memo Studio API', async () => {
  const partner = await loginWithPassword({
    email: 'ic.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
  });

  const drift = classifyDriftVsOperatingVariance({
    metricKey: 'grossMarginPct',
    underwrittenTarget: 80,
    observedActual: 52,
    qualitativeContext: 'Managed services expansion eroded software margin.',
  });
  assert.equal(drift.classification, 'thesis_drift');
  assert.equal(drift.recommendedHypothesisStatus, 'falsified');

  const opsVar = classifyDriftVsOperatingVariance({
    metricKey: 'momGrowthPct',
    underwrittenTarget: 8,
    observedActual: 6,
    qualitativeContext: 'Q1 seasonality timing slip on 2 enterprise renewals.',
  });
  assert.equal(opsVar.classification, 'operating_variance');
  assert.notEqual(opsVar.recommendedHypothesisStatus, 'falsified');

  const retro = classifyRetrospectiveQuadrant(82, 'WRITTEN_OFF');
  assert.match(retro.quadrantLabel, /Unlucky Miss/);

  // Create & update hypothesis via API
  const hPost = await hypothesesPost(
    authReq('http://localhost/api/hypotheses', 'POST', partner.signedToken, {
      kind: 'hypothesis',
      companyName: 'ReconTest AI',
      title: 'Inference GM holds >= 74%',
      statement: 'Inference optimization keeps GM above 74%.',
      falsificationCriteria: 'GM < 70% for two quarters.',
    })
  );
  assert.equal(hPost.status, 201);
  const hCreated = (await hPost.json()).hypothesis;

  const hPatch = await hypothesesPatch(
    authReq('http://localhost/api/hypotheses', 'PATCH', partner.signedToken, {
      kind: 'hypothesis',
      id: hCreated.id,
      status: 'validated',
      rationale: 'Verified by Q3 P&L CSV at 76% GM.',
    })
  );
  assert.equal(hPatch.status, 200);
  assert.equal((await hPatch.json()).hypothesis.status, 'validated');

  // IC Studio API: generate 6 perspectives + 8 sections + regenerate 1 section + export all 8 formats
  const icRes = await icStudioPost(
    authReq('http://localhost/api/ic-studio', 'POST', partner.signedToken, {
      action: 'generate',
      companyName: 'ReconTest AI',
      sector: 'AI Infra / Applied AI',
      stage: 'Series A',
      exportFormat: 'one_page_brief',
    })
  );
  assert.equal(icRes.status, 200);
  const icJson = await icRes.json();
  assert.equal(icJson.virtualIc.perspectives.length, 6);
  assert.equal(icJson.virtualIc.humanApprovalGate.aiAutonomousApprovalPermitted, false);
  assert.equal(icJson.sections.length, 8);
  assert.equal(icJson.availableFormats.length, 8);

  const regenRes = await icStudioPost(
    authReq('http://localhost/api/ic-studio', 'POST', partner.signedToken, {
      action: 'regenerate_section',
      companyName: 'ReconTest AI',
      sector: 'AI Infra / Applied AI',
      sectionId: 'risks_and_conflicts',
      existingSections: icJson.sections,
      existingVirtualIc: icJson.virtualIc,
      customDirective: 'Highlight inference COGS sensitivity',
    })
  );
  assert.equal(regenRes.status, 200);
  const regenJson = await regenRes.json();
  assert.equal(regenJson.section.version, 2);
  assert.match(regenJson.section.content, /inference COGS sensitivity/i);
});

test('28. ThesisRadar Handoff Import, Idempotent Dedup, Feedback Sync & SSRF Protection + Health Metadata', async () => {
  const partner = await loginWithPassword({
    email: 'ic.partner@meridianvc.io',
    password: 'TestSuitePass#2026',
  });

  const imp1 = await handoffImportPost(
    authReq('http://localhost/api/handoff/import', 'POST', partner.signedToken, SAMPLE_THESISRADAR_PACKET)
  );
  assert.equal(imp1.status, 201);
  const imp1Json = await imp1.json();
  assert.equal(imp1Json.deduplicated, false);
  assert.equal(imp1Json.evidenceCreated.length, SAMPLE_THESISRADAR_PACKET.signals.length);
  assert.ok(imp1Json.hypothesesCreated.length >= 2);

  const imp2 = await handoffImportPost(
    authReq('http://localhost/api/handoff/import', 'POST', partner.signedToken, SAMPLE_THESISRADAR_PACKET)
  );
  assert.equal(imp2.status, 200);
  assert.equal((await imp2.json()).deduplicated, true);

  // SSRF block on feedback webhook
  const badFb = await handoffFeedbackPost(
    authReq('http://localhost/api/handoff/feedback', 'POST', partner.signedToken, {
      packetId: SAMPLE_THESISRADAR_PACKET.packetId,
      companyName: SAMPLE_THESISRADAR_PACKET.companyName,
      status: 'missing_evidence',
      reason: 'Need P&L',
      webhookUrl: 'http://127.0.0.1:9000/hook',
      dryRun: true,
    })
  );
  assert.equal(badFb.status, 400);

  // Valid signed dry-run feedback
  const goodFb = await handoffFeedbackPost(
    authReq('http://localhost/api/handoff/feedback', 'POST', partner.signedToken, {
      packetId: SAMPLE_THESISRADAR_PACKET.packetId,
      companyName: SAMPLE_THESISRADAR_PACKET.companyName,
      status: 'progressed',
      reason: 'Moving to full partner diligence.',
      webhookUrl: 'https://thesisradar.example.com/api/feedback',
      dryRun: true,
    })
  );
  assert.equal(goodFb.status, 201);
  const fbJson = await goodFb.json();
  assert.ok(fbJson.signedHeaders['X-Meridian-Signature'].startsWith('sha256='));

  const inbox = await (
    await handoffImportGet(authReq('http://localhost/api/handoff/import', 'GET', partner.signedToken))
  ).json();
  assert.equal(inbox.inbox[0].currentStatus, 'progressed');

  // Health endpoint Ascension metadata
  const health = await (await healthGet()).json();
  assert.equal(health.schemaVersion, '0003_ascension_v4_intelligence');
  assert.equal(health.databaseStatus.schemaVersion, '0003_ascension_v4_intelligence');
  assert.ok(['sqlite-local-dev', 'postgresql', 'unconfigured-ephemeral-preview', 'local-sqlite'].includes(health.storageMode));
  assert.equal(typeof health.authSecretConfigured, 'boolean');
  assert.ok(Array.isArray(health.ascensionFeatures) && health.ascensionFeatures.length >= 10);
});
