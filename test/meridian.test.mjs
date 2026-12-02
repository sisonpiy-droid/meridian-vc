import assert from 'node:assert/strict';
import test from 'node:test';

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
} from '../src/lib/vc/presets.ts';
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
