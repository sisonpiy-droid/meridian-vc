// MeridianVC — Project Ascension V5 Institutional Backend Verification Suite
// Verifies all 4 V5 superpowers + non-negotiable constraints:
//   V5-1. Term Sheet Engine: Delaware Post-Money & Pre-Money SAFEs + India CCPS conversion math, ownership=100%, client-safety
//   V5-2. Option Pool Shuffle Calculator: pre-money vs post-money ESOP expansion founder dilution delta
//   V5-3. Liquidation Preference Waterfall: 1x non-participating, 1x participating, 1x participating capped, 2x senior
//         across target exit & 8-point exit curve (0.5x..25x), exact sum-of-proceeds === exitValuation & monotonicity
//   V5-4. Down-Round Anti-Dilution Simulator (broad-based, narrow-based, full ratchet) & Red-Flag Market-Standardness Auditor
//   V5-5. /api/term-sheet: anonymous simulation (no login), org-scoped save/GET/DELETE, strict cross-tenant isolation & CSRF
//   V5-6. /api/pipeline: Strict Empty Workspace, full CRUD, stage movement, SLA aging alerts (>14d), native-currency capital
//         aggregation (zero hardcoded FX), anti-portfolio pass breakdown, RBAC & cross-tenant isolation
//   V5-7. Global + Indian Multi-Currency Founder Update NLP: INR (₹ Cr / ₹ Lakhs / ₹85L / INR Cr), USD ($K/$M/raw), EUR & GBP
//   V5-8. /api/health: Honest V4/V5 schemaVersion (0003_ascension_v4_intelligence) & new verified capabilities

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { NextRequest } from 'next/server';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-vc-v5-'));
process.env.ASCENSION_DATA_DIR = tmpDir;
delete process.env.DATABASE_URL;
delete process.env.OPENROUTER_API_KEY;

import {
  getSessionCookieName,
  inviteOrgMember,
  loginWithPassword,
  registerUserAndOrg,
} from '../src/lib/platform/auth.ts';
import { resetDbConnectionForTest } from '../src/lib/platform/db.ts';
import { evaluateTermSheet } from '../src/lib/vc/termSheetEngine.ts';
import { parseFounderUpdateEmail } from '../src/lib/vc/portfolio.ts';
import {
  DELETE as termSheetDelete,
  GET as termSheetGet,
  POST as termSheetPost,
} from '../src/app/api/term-sheet/route.ts';
import {
  DELETE as pipelineDelete,
  GET as pipelineGet,
  PATCH as pipelinePatch,
  POST as pipelinePost,
} from '../src/app/api/pipeline/route.ts';
import { GET as healthGet } from '../src/app/api/health/route.ts';

test.after(async () => {
  await resetDbConnectionForTest().catch(() => {});
  try {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  } catch {
    // Windows best-effort cleanup
  }
});

function authReq(url, method, signedToken, body, extraHeaders = {}) {
  const headers = new Headers(extraHeaders);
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

test('V5-1. Term Sheet Engine: SAFE (Post-Money vs Pre-Money) & India CCPS Conversion Math + Client-Safety', () => {
  // 1. Client-safety & zero hardcoded FX check on termSheetEngine.ts
  const src = fs.readFileSync(
    path.join(process.cwd(), 'src/lib/vc/termSheetEngine.ts'),
    'utf-8'
  );
  assert.equal(/\bfrom\s+['"]node:/.test(src), false, 'termSheetEngine.ts must have ZERO node:* imports');
  assert.equal(/\b(84\.0|83\.5|83\.33|83\.3)\b/.test(src), false, 'termSheetEngine.ts must have ZERO hardcoded FX constants');

  // 2. Delaware C-Corp with BOTH cap-driven Post-Money SAFE and discount-driven Pre-Money SAFE
  const delawarePostSafe = evaluateTermSheet({
    companyName: 'Helios Infra Inc.',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'preferred_equity',
    currency: 'USD',
    preMoneyValuation: 16,
    newMoneyInvestment: 4,
    leadVcCheck: 3,
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'pre_money',
    safes: [
      {
        label: 'YC Post-Money SAFE (Cap Wins)',
        principal: 1.5,
        valuationCap: 10,
        discountPct: 20,
        postMoney: true,
      },
      {
        label: 'Angel Uncapped Discount Note (Discount Wins)',
        principal: 0.5,
        valuationCap: null,
        discountPct: 20,
        postMoney: false,
        interestRatePct: 6,
        accrualMonths: 12,
      },
    ],
    liquidationPreference: '1x_non_participating',
    antiDilution: 'broad_based_weighted_average',
    exitHorizonYears: 5,
    targetExitValuation: 120,
  });

  assert.equal(delawarePostSafe.validation.valid, true);
  assert.equal(delawarePostSafe.epistemicClass, 'hypothetical_scenario');
  assert.equal(delawarePostSafe.aiAutonomousApprovalPermitted, false);
  assert.match(delawarePostSafe.legalDisclaimer, /NOT LEGAL/i);
  assert.equal(delawarePostSafe.currency, 'USD');
  assert.equal(delawarePostSafe.unitLabel, 'M');
  assert.equal(delawarePostSafe.roundSummary.postMoneyValuation, 20);
  assert.equal(delawarePostSafe.roundSummary.ownershipSumPct, 100);

  // Verify cap-driven vs discount-driven SAFE conversion prices
  const capSafe = delawarePostSafe.safeConversions[0];
  const discNote = delawarePostSafe.safeConversions[1];
  assert.equal(capSafe.conversionDriver, 'valuation_cap');
  assert.ok(capSafe.capPrice !== null && capSafe.effectiveConversionPrice === capSafe.capPrice);
  assert.ok(capSafe.effectiveConversionPrice < capSafe.discountPrice);
  assert.equal(discNote.conversionDriver, 'discount');
  assert.equal(discNote.accruedPrincipal, 0.53); // 0.5 * 1.06
  assert.ok(Math.abs(discNote.effectiveConversionPrice - discNote.discountPrice) < 1e-5);

  // 3. Post-Money SAFE causes strictly MORE founder dilution than equal-cap Pre-Money SAFE
  const postMoneyCompare = evaluateTermSheet({
    companyName: 'SafeCompare Corp',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'post_money_safe',
    currency: 'USD',
    preMoneyValuation: 20,
    newMoneyInvestment: 5,
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'pre_money',
    safes: [{ label: 'Seed SAFE', principal: 2, valuationCap: 10, discountPct: 0, postMoney: true }],
    liquidationPreference: '1x_non_participating',
    antiDilution: 'broad_based_weighted_average',
    targetExitValuation: 100,
  });
  const preMoneyCompare = evaluateTermSheet({
    companyName: 'SafeCompare Corp',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'pre_money_safe',
    currency: 'USD',
    preMoneyValuation: 20,
    newMoneyInvestment: 5,
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'pre_money',
    safes: [{ label: 'Seed SAFE', principal: 2, valuationCap: 10, discountPct: 0, postMoney: false }],
    liquidationPreference: '1x_non_participating',
    antiDilution: 'broad_based_weighted_average',
    targetExitValuation: 100,
  });
  const founderPostSafe = postMoneyCompare.capTable.find((r) => r.bucket === 'founders').postMoneyOwnershipPct;
  const founderPreSafe = preMoneyCompare.capTable.find((r) => r.bucket === 'founders').postMoneyOwnershipPct;
  assert.ok(
    founderPostSafe < founderPreSafe,
    `Post-money SAFE should dilute founders more (${founderPostSafe}% vs ${founderPreSafe}%)`
  );

  // 4. India Private Limited CCPS in native INR Cr (zero FX conversion)
  const indiaCcps = evaluateTermSheet({
    companyName: 'Kaveri Foods Pvt Ltd',
    jurisdiction: 'india_pvt_ltd',
    instrumentType: 'ccps',
    currency: 'INR',
    preMoneyValuation: 80, // ₹80 Cr
    newMoneyInvestment: 20, // ₹20 Cr
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'pre_money',
    safes: [
      {
        label: 'Pre-Seed iSAFE',
        principal: 5,
        valuationCap: 50,
        discountPct: 20,
        postMoney: true,
      },
    ],
    liquidationPreference: '1x_non_participating',
    antiDilution: 'broad_based_weighted_average',
    exitHorizonYears: 6,
    targetExitValuation: 600, // ₹600 Cr
  });
  assert.equal(indiaCcps.validation.valid, true);
  assert.equal(indiaCcps.currency, 'INR');
  assert.equal(indiaCcps.unitLabel, 'Cr');
  assert.equal(indiaCcps.roundSummary.postMoneyValuation, 100);
  assert.equal(indiaCcps.roundSummary.ownershipSumPct, 100);
  assert.ok(indiaCcps.marketAudit.jurisdictionNotes.some((n) => /CCPS|FEMA/i.test(n)));

  // 5. EUR & GBP native currencies supported cleanly
  const eurRes = evaluateTermSheet({
    companyName: 'NordicGrid GmbH',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'preferred_equity',
    currency: 'EUR',
    preMoneyValuation: 12,
    newMoneyInvestment: 3,
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'post_money',
    liquidationPreference: '1x_non_participating',
    antiDilution: 'broad_based_weighted_average',
    targetExitValuation: 75,
  });
  assert.equal(eurRes.currency, 'EUR');
  assert.equal(eurRes.unitLabel, 'M');
  assert.equal(eurRes.roundSummary.ownershipSumPct, 100);
});

test('V5-2. Option Pool Shuffle Calculator: exact pre-money vs post-money ESOP founder dilution delta', () => {
  const base = {
    companyName: 'PoolShuffle Co',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'preferred_equity',
    currency: 'USD',
    preMoneyValuation: 16,
    newMoneyInvestment: 4,
    targetUnallocatedEsopPct: 15,
    liquidationPreference: '1x_non_participating',
    antiDilution: 'broad_based_weighted_average',
    targetExitValuation: 100,
  };

  const preRes = evaluateTermSheet({ ...base, optionPoolTiming: 'pre_money' });
  const postRes = evaluateTermSheet({ ...base, optionPoolTiming: 'post_money' });

  // Under pre-money shuffle (16 pre + 4 new = 20 post):
  // Lead VC gets exact 4/20 = 20.00%, ESOP = 15.00%, Founders = 65.00%
  assert.equal(preRes.capTable.find((r) => r.bucket === 'lead_vc').postMoneyOwnershipPct, 20);
  assert.equal(preRes.capTable.find((r) => r.bucket === 'esop_pool').postMoneyOwnershipPct, 15);
  assert.equal(preRes.capTable.find((r) => r.bucket === 'founders').postMoneyOwnershipPct, 65);

  // Under post-money pool sizing:
  // Prior to ESOP, Founders=80%, Lead VC=20%. Post 15% ESOP dilution (×0.85):
  // Founders = 68.00%, Lead VC = 17.00%, ESOP = 15.00% -> Founder dilution delta = +3.00 pp!
  assert.equal(postRes.capTable.find((r) => r.bucket === 'founders').postMoneyOwnershipPct, 68);
  assert.equal(postRes.capTable.find((r) => r.bucket === 'lead_vc').postMoneyOwnershipPct, 17);
  assert.equal(postRes.capTable.find((r) => r.bucket === 'esop_pool').postMoneyOwnershipPct, 15);

  assert.equal(preRes.optionPoolShuffle.founderDilutionDeltaPct, 3);
  assert.equal(preRes.optionPoolShuffle.leadVcOwnershipBenefitFromPreMoneyShufflePct, 3);
  assert.equal(preRes.optionPoolShuffle.effectiveFounderPreMoneyValuation, 13); // 16 - 3M pool carve-out
});

test('V5-3. Liquidation Preference Waterfall: 1x Non-Part vs 1x Part vs 1x Part Capped vs 2x Senior — Exact Conservation & Monotonicity', () => {
  const base = {
    companyName: 'WaterfallVerify Labs',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'preferred_equity',
    currency: 'USD',
    preMoneyValuation: 16,
    newMoneyInvestment: 4, // 20% Lead VC ownership, 70% Founders, 10% ESOP (pre-money)
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'pre_money',
    safes: [],
    antiDilution: 'broad_based_weighted_average',
    exitHorizonYears: 5,
    targetExitValuation: 40, // 2x post-money ($20M)
  };

  const nonPart = evaluateTermSheet({ ...base, liquidationPreference: '1x_non_participating' });
  const partUncapped = evaluateTermSheet({ ...base, liquidationPreference: '1x_participating' });
  const partCapped2x = evaluateTermSheet({
    ...base,
    liquidationPreference: '1x_participating_capped',
    participationCapMultiple: 2,
  });
  const partCapped3x = evaluateTermSheet({
    ...base,
    liquidationPreference: '1x_participating_capped',
    participationCapMultiple: 3,
  });
  const senior2x = evaluateTermSheet({ ...base, liquidationPreference: '2x_senior_non_participating' });

  // Verify 8-point exit curve multiples [0.5, 1, 2, 3, 5, 10, 15, 25]
  assert.deepEqual(
    nonPart.exitCurve.map((p) => p.exitMultipleOfPostMoney),
    [0.5, 1, 2, 3, 5, 10, 15, 25]
  );

  // Exact conservation (sum of all 4 buckets === exitValuation) & monotonicity across ALL 4 preference variants
  for (const sim of [nonPart, partUncapped, partCapped2x, partCapped3x, senior2x]) {
    const allPoints = [sim.targetExitWaterfall, ...sim.exitCurve];
    for (const pt of allPoints) {
      const sum =
        pt.leadVc.proceeds +
        pt.convertedSafesAndCoInvestors.proceeds +
        pt.founders.proceeds +
        pt.esopPool.proceeds;
      assert.ok(
        Math.abs(sum - pt.exitValuation) < 0.001,
        `Sum of proceeds (${sum}) !== exitValuation (${pt.exitValuation}) at ${pt.label}`
      );
      assert.equal(pt.conservationDelta, 0);
    }

    // Strict monotonicity along 8-point exit curve (0.5x -> 25x)
    for (let i = 1; i < sim.exitCurve.length; i++) {
      assert.ok(
        sim.exitCurve[i].leadVc.proceeds >= sim.exitCurve[i - 1].leadVc.proceeds,
        `Lead VC proceeds must be non-decreasing at ${sim.exitCurve[i].label}`
      );
      assert.ok(
        sim.exitCurve[i].founders.proceeds >= sim.exitCurve[i - 1].founders.proceeds,
        `Founder proceeds must be non-decreasing at ${sim.exitCurve[i].label}`
      );
    }
  }

  // Exact hand-verified checkpoints at 0.5x ($10M exit):
  // - 1x non-part: Lead VC takes $4M pref (1.0x MOIC, 0% IRR); Founders = 7/8 * 6 = $5.25M; ESOP = $0.75M
  assert.equal(nonPart.exitCurve[0].leadVc.proceeds, 4);
  assert.equal(nonPart.exitCurve[0].leadVc.moic, 1);
  assert.equal(nonPart.exitCurve[0].leadVc.annualizedIrrPct, 0);
  assert.equal(nonPart.exitCurve[0].founders.proceeds, 5.25);
  assert.equal(nonPart.exitCurve[0].esopPool.proceeds, 0.75);

  // - 1x participating at 0.5x ($10M): Lead VC = $4M + 20%*$6M = $5.2M (1.3x MOIC)
  assert.equal(partUncapped.exitCurve[0].leadVc.proceeds, 5.2);
  assert.equal(partUncapped.exitCurve[0].founders.proceeds, 4.2);

  // - 2x senior at 0.5x ($10M): Lead VC = $8M (2.0x MOIC); Founders = 7/8 * 2 = $1.75M
  assert.equal(senior2x.exitCurve[0].leadVc.proceeds, 8);
  assert.equal(senior2x.exitCurve[0].leadVc.moic, 2);
  assert.equal(senior2x.exitCurve[0].founders.proceeds, 1.75);

  // At 2x post-money ($40M target exit):
  // - 1x non-part: Lead VC converts -> $8M (2.0x MOIC)
  // - 1x participating (uncapped): $4M + 20%*$36M = $11.2M
  // - 1x participating (3x cap = $12M): $11.2M (below $12M cap, beats $8M conversion)
  // - 1x participating (2x cap = $8M): capped at $8M
  assert.equal(nonPart.targetExitWaterfall.leadVc.proceeds, 8);
  assert.equal(partUncapped.targetExitWaterfall.leadVc.proceeds, 11.2);
  assert.equal(partCapped3x.targetExitWaterfall.leadVc.proceeds, 11.2);
  assert.equal(partCapped2x.targetExitWaterfall.leadVc.proceeds, 8);

  // At 5x post-money ($100M, index 4):
  // - 1x participating (3x cap = $12M): Lead VC rationally CONVERTS to common ($20M > $12M cap)!
  assert.equal(partCapped3x.exitCurve[4].leadVc.proceeds, 20);
  assert.equal(partCapped3x.exitCurve[4].leadVc.convertedToCommon, true);
  assert.equal(partCapped3x.exitCurve[4].leadVc.moic, 5);
  // 5^(1/5) - 1 = 37.97% IRR
  assert.ok(Math.abs(partCapped3x.exitCurve[4].leadVc.annualizedIrrPct - 37.97) < 0.05);

  // Dominance invariant across all 8 exit points:
  // 1x_participating >= 1x_participating_capped >= 1x_non_participating AND 2x_senior >= 1x_non_participating
  for (let i = 0; i < 8; i++) {
    assert.ok(partUncapped.exitCurve[i].leadVc.proceeds >= partCapped3x.exitCurve[i].leadVc.proceeds);
    assert.ok(partCapped3x.exitCurve[i].leadVc.proceeds >= nonPart.exitCurve[i].leadVc.proceeds);
    assert.ok(senior2x.exitCurve[i].leadVc.proceeds >= nonPart.exitCurve[i].leadVc.proceeds);
  }
});

test('V5-4. Down-Round Anti-Dilution Simulator & Term Sheet Market-Standardness Red-Flag Auditor', () => {
  const hostile = evaluateTermSheet({
    companyName: 'HostileTerms Co',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'preferred_equity',
    currency: 'USD',
    preMoneyValuation: 16,
    newMoneyInvestment: 4,
    targetUnallocatedEsopPct: 18, // >15% pre-money shuffle red flag!
    optionPoolTiming: 'pre_money',
    safes: [{ label: 'Prior SAFE', principal: 1, valuationCap: 12, discountPct: 20, postMoney: true }],
    liquidationPreference: '2x_senior_non_participating',
    liquidationSeniority: 'senior_stacked',
    antiDilution: 'full_ratchet',
    cumulativeDividendPct: 8,
    targetExitValuation: 80,
    downRoundScenario: {
      newMoneyRaise: 5,
      downRoundPreMoneyValuation: 10, // 50% down round vs $20M post-money!
    },
  });

  // Anti-dilution ordering: CP_full_ratchet <= CP_narrow <= CP_broad < CP_original
  const sim = hostile.antiDilutionSimulation;
  assert.equal(sim.downRoundTriggered, true);
  assert.equal(sim.downRoundPriceDropPct, 50);

  const broad = sim.comparison.find((c) => c.mechanism === 'broad_based_weighted_average');
  const narrow = sim.comparison.find((c) => c.mechanism === 'narrow_based_weighted_average');
  const ratchet = sim.comparison.find((c) => c.mechanism === 'full_ratchet');
  const none = sim.comparison.find((c) => c.mechanism === 'none');

  assert.ok(ratchet.adjustedConversionPrice < narrow.adjustedConversionPrice);
  assert.ok(narrow.adjustedConversionPrice < broad.adjustedConversionPrice);
  assert.ok(broad.adjustedConversionPrice < broad.originalConversionPrice);
  assert.equal(none.adjustedConversionPrice, none.originalConversionPrice);
  assert.equal(none.dilutionProtectionDeltaPct, 0);

  assert.ok(ratchet.dilutionProtectionDeltaPct > narrow.dilutionProtectionDeltaPct);
  assert.ok(narrow.dilutionProtectionDeltaPct > broad.dilutionProtectionDeltaPct);
  assert.ok(broad.dilutionProtectionDeltaPct > 0);
  assert.equal(ratchet.conversionRatio, 2); // 50% price drop -> 2x shares!

  // Market-Standardness Red-Flag Auditor catches every hostile clause
  const flagIds = hostile.marketAudit.flags.map((f) => f.id);
  assert.ok(flagIds.includes('flag_2x_liquidation_pref'));
  assert.ok(flagIds.includes('flag_senior_stacked_pref'));
  assert.ok(flagIds.includes('flag_full_ratchet'));
  assert.ok(flagIds.includes('flag_pre_money_esop_gt_15'));
  assert.ok(flagIds.includes('flag_cumulative_dividends'));
  assert.equal(hostile.marketAudit.overallVerdict, 'founder_hostile_non_standard');
  assert.ok(hostile.marketAudit.criticalCount >= 2);
  assert.ok(hostile.marketAudit.marketStandardnessScore < 40);

  // Clean market-standard term sheet scores high with 0 critical/high red flags
  const clean = evaluateTermSheet({
    companyName: 'CleanStandard AI',
    jurisdiction: 'delaware_c_corp',
    instrumentType: 'preferred_equity',
    currency: 'USD',
    preMoneyValuation: 16,
    newMoneyInvestment: 4,
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'post_money',
    liquidationPreference: '1x_non_participating',
    liquidationSeniority: 'pari_passu',
    antiDilution: 'broad_based_weighted_average',
    cumulativeDividendPct: 0,
    targetExitValuation: 100,
  });
  assert.equal(clean.marketAudit.overallVerdict, 'market_standard');
  assert.equal(clean.marketAudit.criticalCount, 0);
  assert.equal(clean.marketAudit.highCount, 0);
  assert.equal(clean.marketAudit.marketStandardnessScore, 100);
});

test('V5-5. /api/term-sheet: Unauthenticated Simulation + Org-Scoped Persistence, Cross-Tenant Isolation & DELETE', async () => {
  const samplePayload = {
    scenarioName: 'Series Seed Clean CCPS',
    companyName: 'PranaBio India',
    jurisdiction: 'india_pvt_ltd',
    instrumentType: 'ccps',
    currency: 'INR',
    preMoneyValuation: 60,
    newMoneyInvestment: 15,
    targetUnallocatedEsopPct: 10,
    optionPoolTiming: 'pre_money',
    safes: [{ label: 'iSAFE', principal: 3, valuationCap: 40, discountPct: 20, postMoney: true }],
    liquidationPreference: '1x_non_participating',
    antiDilution: 'broad_based_weighted_average',
    targetExitValuation: 450,
  };

  // 1. Anonymous visitor can simulate immediately (save omitted / false) -> 200
  const anonSimRes = await termSheetPost(
    authReq('http://localhost/api/term-sheet', 'POST', null, samplePayload)
  );
  assert.equal(anonSimRes.status, 200);
  const anonSimJson = await anonSimRes.json();
  assert.equal(anonSimJson.saved, false);
  assert.equal(anonSimJson.result.epistemicClass, 'hypothetical_scenario');
  assert.equal(anonSimJson.result.roundSummary.postMoneyValuation, 75);

  // 2. Anonymous visitor cannot persist (save: true) -> 401
  const anonSaveRes = await termSheetPost(
    authReq('http://localhost/api/term-sheet', 'POST', null, { ...samplePayload, save: true })
  );
  assert.equal(anonSaveRes.status, 401);

  // 3. Cross-origin CSRF blocked -> 403
  const csrfRes = await termSheetPost(
    authReq('http://localhost/api/term-sheet', 'POST', null, samplePayload, {
      host: 'localhost',
      origin: 'https://evil-attacker.example',
    })
  );
  assert.equal(csrfRes.status, 403);

  // 4. Register two isolated orgs -> Strict Empty Workspace (0 scenarios)
  const orgA = await registerUserAndOrg({
    email: 'gp@ts-org-a.test',
    password: 'StrongPassword#2026',
    displayName: 'Org A GP',
    orgName: 'Alpha TermSheet Ventures',
  });
  const orgB = await registerUserAndOrg({
    email: 'gp@ts-org-b.test',
    password: 'StrongPassword#2026',
    displayName: 'Org B GP',
    orgName: 'Beta TermSheet Ventures',
  });

  const initA = await (await termSheetGet(authReq('http://localhost/api/term-sheet', 'GET', orgA.signedToken))).json();
  assert.deepEqual(initA.scenarios, []);

  // 5. Org A saves scenario -> 201, visible to Org A, invisible to Org B!
  const saveRes = await termSheetPost(
    authReq('http://localhost/api/term-sheet', 'POST', orgA.signedToken, {
      ...samplePayload,
      save: true,
    })
  );
  assert.equal(saveRes.status, 201);
  const saveJson = await saveRes.json();
  assert.equal(saveJson.saved, true);
  assert.ok(saveJson.scenario.id);

  const listA = await (await termSheetGet(authReq('http://localhost/api/term-sheet', 'GET', orgA.signedToken))).json();
  const listB = await (await termSheetGet(authReq('http://localhost/api/term-sheet', 'GET', orgB.signedToken))).json();
  assert.equal(listA.scenarios.length, 1);
  assert.equal(listA.scenarios[0].id, saveJson.scenario.id);
  assert.equal(listB.scenarios.length, 0);

  // 6. Org B cannot delete Org A's scenario -> 404
  const crossDel = await termSheetDelete(
    authReq(`http://localhost/api/term-sheet?id=${saveJson.scenario.id}`, 'DELETE', orgB.signedToken)
  );
  assert.equal(crossDel.status, 404);

  // 7. Org A deletes own scenario -> 200, then empty
  const ownDel = await termSheetDelete(
    authReq(`http://localhost/api/term-sheet?id=${saveJson.scenario.id}`, 'DELETE', orgA.signedToken)
  );
  assert.equal(ownDel.status, 200);
  const afterDelA = await (await termSheetGet(authReq('http://localhost/api/term-sheet', 'GET', orgA.signedToken))).json();
  assert.equal(afterDelA.scenarios.length, 0);
});

test('V5-6. /api/pipeline: Strict Empty Workspace, Full CRUD, SLA Aging Alerts (>14d), Anti-Portfolio & Tenant Isolation', async () => {
  const orgA = await registerUserAndOrg({
    email: 'gp@pipe-org-a.test',
    password: 'StrongPassword#2026',
    displayName: 'Priya Nair',
    orgName: 'Monday IC Capital',
  });
  const orgB = await registerUserAndOrg({
    email: 'gp@pipe-org-b.test',
    password: 'StrongPassword#2026',
    displayName: 'Other Fund GP',
    orgName: 'Isolated Peer VC',
  });
  await inviteOrgMember(orgA.principal, {
    email: 'viewer@pipe-org-a.test',
    displayName: 'LP Observer',
    role: 'viewer',
    temporaryPassword: 'StrongPassword#2026',
  });
  const viewerLogin = await loginWithPassword({
    email: 'viewer@pipe-org-a.test',
    password: 'StrongPassword#2026',
  });

  // 1. Strict Empty Workspace: brand new org has 0 deals & 0 alerts
  const emptyRes = await pipelineGet(authReq('http://localhost/api/pipeline', 'GET', orgA.signedToken));
  assert.equal(emptyRes.status, 200);
  const emptyJson = await emptyRes.json();
  assert.equal(emptyJson.deals.length, 0);
  assert.equal(emptyJson.analytics.totalDeals, 0);
  assert.equal(emptyJson.analytics.slaAgingAlerts.length, 0);
  assert.equal(emptyJson.analytics.averageConvictionScore, null);

  // 2. Unauthenticated & Viewer RBAC enforcement
  const unauthPost = await pipelinePost(
    authReq('http://localhost/api/pipeline', 'POST', null, { companyName: 'NoAuth Co' })
  );
  assert.equal(unauthPost.status, 401);
  const viewerPost = await pipelinePost(
    authReq('http://localhost/api/pipeline', 'POST', viewerLogin.signedToken, { companyName: 'Viewer Co' })
  );
  assert.equal(viewerPost.status, 403);

  // 3. Create multi-currency deals (INR + USD) with aging timestamps
  const daysAgoIso = (days) => new Date(Date.now() - days * 86_400_000).toISOString();

  const d1Res = await pipelinePost(
    authReq('http://localhost/api/pipeline', 'POST', orgA.signedToken, {
      fundName: 'India Consumer Fund II',
      companyName: 'Swasthya Bites',
      sector: 'Consumable Nutrition',
      stage: 'first_meeting',
      currency: 'INR',
      askingCheck: 12, // ₹12 Cr
      proposedValuation: 75,
      partnerOwner: 'Priya Nair',
      sourceChannel: 'founder_referral',
      convictionScore: 4,
      keyThesis: 'High-repeat protein staples with 62% gross margin across quick-commerce.',
      openRisks: ['Blinkit ad-spend off-invoice reconciliation'],
      stageEnteredAt: daysAgoIso(19), // >14d -> SLA warning!
    })
  );
  assert.equal(d1Res.status, 201);
  const d1 = (await d1Res.json()).deal;

  const d2Res = await pipelinePost(
    authReq('http://localhost/api/pipeline', 'POST', orgA.signedToken, {
      fundName: 'Global AI Seed I',
      companyName: 'VeriMesh Systems',
      sector: 'AI Infrastructure',
      stage: 'deep_diligence',
      currency: 'USD',
      askingCheck: 3.5, // $3.5M
      proposedValuation: 22,
      partnerOwner: 'Arjun Mehta',
      sourceChannel: 'thesis_radar',
      convictionScore: 5,
      keyThesis: 'Deterministic kernel verification for enterprise inference clusters.',
      openRisks: ['Enterprise procurement cycle length'],
      stageEnteredAt: daysAgoIso(32), // >28d -> SLA critical!
    })
  );
  assert.equal(d2Res.status, 201);
  const d2 = (await d2Res.json()).deal;

  const d3Res = await pipelinePost(
    authReq('http://localhost/api/pipeline', 'POST', orgA.signedToken, {
      fundName: 'India Consumer Fund II',
      companyName: 'QuickFlip Commerce',
      sector: 'B2B Marketplace',
      stage: 'passed',
      currency: 'INR',
      askingCheck: 18,
      proposedValuation: 140,
      partnerOwner: 'Priya Nair',
      sourceChannel: 'inbound',
      convictionScore: 2,
      keyThesis: 'Regional B2B wholesale marketplace.',
      openRisks: ['Negative CM3'],
      passReasonCategory: 'unit_economics',
      passRationale: 'Subsidized freight resulted in -7% net contribution margin.',
      stageEnteredAt: daysAgoIso(25), // Passed deals must NOT trigger SLA aging alerts!
    })
  );
  assert.equal(d3Res.status, 201);

  const d4Res = await pipelinePost(
    authReq('http://localhost/api/pipeline', 'POST', orgA.signedToken, {
      fundName: 'Global AI Seed I',
      companyName: 'Atlas Ledger',
      sector: 'FinTech Infra',
      stage: 'ic_prep',
      currency: 'USD',
      askingCheck: 2.5,
      proposedValuation: 18,
      partnerOwner: 'Elena Vance',
      sourceChannel: 'co_investor',
      convictionScore: 4,
      keyThesis: 'Automated treasury reconciliation.',
      openRisks: ['Bank API integration lead time'],
      stageEnteredAt: daysAgoIso(20), // ic_prep is NOT in first_meeting/deep_diligence SLA scope
    })
  );
  assert.equal(d4Res.status, 201);

  // 4. Verify GET /api/pipeline analytics: stage counts, native-currency capital buckets (NO FX!), SLA alerts & anti-portfolio
  const getRes = await pipelineGet(authReq('http://localhost/api/pipeline', 'GET', orgA.signedToken));
  assert.equal(getRes.status, 200);
  const { deals, analytics } = await getRes.json();
  assert.equal(deals.length, 4);
  assert.equal(analytics.totalDeals, 4);
  assert.equal(analytics.activeDealsCount, 3);
  assert.equal(analytics.stageCounts.first_meeting, 1);
  assert.equal(analytics.stageCounts.deep_diligence, 1);
  assert.equal(analytics.stageCounts.ic_prep, 1);
  assert.equal(analytics.stageCounts.passed, 1);

  // Native currency buckets kept strictly separate (ZERO hardcoded FX!)
  assert.equal(analytics.activeCapitalRequestedByCurrency.INR.totalAskingCheck, 12);
  assert.equal(analytics.activeCapitalRequestedByCurrency.INR.dealCount, 1);
  assert.equal(analytics.activeCapitalRequestedByCurrency.USD.totalAskingCheck, 6); // 3.5 + 2.5
  assert.equal(analytics.activeCapitalRequestedByCurrency.USD.dealCount, 2);

  // Average conviction score: (4 + 5 + 2 + 4) / 4 = 3.75
  assert.equal(analytics.averageConvictionScore, 3.75);

  // SLA Aging Alerts: ONLY d2 (32d critical) and d1 (19d warning), sorted oldest first!
  assert.equal(analytics.slaAgingAlerts.length, 2);
  assert.equal(analytics.slaAgingAlerts[0].dealId, d2.id);
  assert.equal(analytics.slaAgingAlerts[0].severity, 'critical');
  assert.equal(analytics.slaAgingAlerts[1].dealId, d1.id);
  assert.equal(analytics.slaAgingAlerts[1].severity, 'warning');

  // Anti-portfolio pass breakdown
  assert.equal(analytics.antiPortfolioBreakdown.totalPassed, 1);
  assert.equal(analytics.antiPortfolioBreakdown.byCategory.unit_economics.count, 1);
  assert.equal(analytics.antiPortfolioBreakdown.topPassReason, 'unit_economics');

  // 5. PATCH: Move d1 from first_meeting -> deep_diligence, bump conviction, link dealRoomId
  const patchMoveRes = await pipelinePatch(
    authReq('http://localhost/api/pipeline', 'PATCH', orgA.signedToken, {
      id: d1.id,
      stage: 'deep_diligence',
      convictionScore: 5,
      dealRoomId: 'deal_swasthya_01',
    })
  );
  assert.equal(patchMoveRes.status, 200);
  const patchMoveJson = await patchMoveRes.json();
  assert.equal(patchMoveJson.deal.stage, 'deep_diligence');
  assert.equal(patchMoveJson.deal.convictionScore, 5);
  assert.equal(patchMoveJson.deal.dealRoomId, 'deal_swasthya_01');
  // Stage change refreshed stageEnteredAt -> d1 is no longer stale (>14d)!
  assert.equal(patchMoveJson.analytics.slaAgingAlerts.length, 1);
  assert.equal(patchMoveJson.analytics.slaAgingAlerts[0].dealId, d2.id);

  // PATCH: Move d2 -> passed with passReasonCategory='valuation'
  const patchPassRes = await pipelinePatch(
    authReq('http://localhost/api/pipeline', 'PATCH', orgA.signedToken, {
      id: d2.id,
      stage: 'passed',
      passReasonCategory: 'valuation',
      passRationale: 'Valuation cap stretched above 25x forward ARR.',
    })
  );
  assert.equal(patchPassRes.status, 200);
  const patchPassJson = await patchPassRes.json();
  assert.equal(patchPassJson.analytics.antiPortfolioBreakdown.totalPassed, 2);
  assert.equal(patchPassJson.analytics.antiPortfolioBreakdown.byCategory.valuation.count, 1);
  assert.equal(patchPassJson.analytics.slaAgingAlerts.length, 0);

  // 6. Strict cross-tenant isolation: Org B sees 0 deals & cannot PATCH or DELETE Org A deals
  const orgBGet = await (await pipelineGet(authReq('http://localhost/api/pipeline', 'GET', orgB.signedToken))).json();
  assert.equal(orgBGet.deals.length, 0);
  const orgBPatch = await pipelinePatch(
    authReq('http://localhost/api/pipeline', 'PATCH', orgB.signedToken, { id: d1.id, stage: 'closed' })
  );
  assert.equal(orgBPatch.status, 404);
  const orgBDel = await pipelineDelete(
    authReq(`http://localhost/api/pipeline?id=${d1.id}`, 'DELETE', orgB.signedToken)
  );
  assert.equal(orgBDel.status, 404);

  // 7. DELETE by owner removes deal cleanly
  const delRes = await pipelineDelete(
    authReq(`http://localhost/api/pipeline?id=${d1.id}`, 'DELETE', orgA.signedToken)
  );
  assert.equal(delRes.status, 200);
  const delJson = await delRes.json();
  assert.equal(delJson.deleted, true);
  assert.equal(delJson.analytics.totalDeals, 3);
});

test('V5-7. Global + Indian Multi-Currency Founder Update NLP (INR Cr/Lakhs/L, USD $K/$M/raw, EUR & GBP)', () => {
  // 1. Indian INR update with ₹ Cr, ₹ Lakhs, and INR Cr
  const inrUpdate = `Subject: Prana Nutrition — November Investor Update
Team,
Strong festive quarter! Monthly revenue crossed ₹1.8 Cr (+14.2% MoM) with Gross Margin at 64% and NRR 128%.
Monthly net burn was ₹24 Lakhs and cash on hand is INR 12.5 Cr (~52 months runway).
Best, Ananya`;
  const parsedInr = parseFounderUpdateEmail(inrUpdate);
  assert.equal(parsedInr.detectedCurrency, 'INR');
  assert.equal(parsedInr.parsedMrrK, 18000); // 1.8 Cr = 18,000,000 INR = 18,000 K
  assert.equal(parsedInr.parsedMomGrowthPct, 14.2);
  assert.equal(parsedInr.parsedGrossMarginPct, 64);
  assert.equal(parsedInr.parsedNrrPct, 128);
  assert.equal(parsedInr.parsedBurnK, 2400); // 24 Lakhs = 2,400,000 INR = 2,400 K
  assert.equal(parsedInr.parsedCashM, 125); // 12.5 Cr = 125,000,000 INR = 125 M
  assert.equal(parsedInr.nativeUnitSummary?.mrr?.inCrores, 1.8);
  assert.equal(parsedInr.nativeUnitSummary?.burn?.inLakhs, 24);
  assert.equal(parsedInr.nativeUnitSummary?.cash?.inCrores, 12.5);
  // Runway scale-invariance proof: (125 * 1000) / 2400 === 12.5 / 0.24 === 52.08 months!
  const runway = (parsedInr.parsedCashM * 1000) / parsedInr.parsedBurnK;
  assert.ok(Math.abs(runway - 12.5 / 0.24) < 0.01);
  assert.equal(parsedInr.missingDisclosures.length, 0);

  // 2. Indian INR short "₹85L" + "Rs. 18L" format
  const inrShort = `MRR hit ₹85L (+9.5% MoM), net burn Rs. 18L, cash balance ₹4.2 Cr.`;
  const parsedShort = parseFounderUpdateEmail(inrShort, 'KalaCraft');
  assert.equal(parsedShort.detectedCurrency, 'INR');
  assert.equal(parsedShort.parsedMrrK, 8500); // 85 Lakhs = 8,500 K
  assert.equal(parsedShort.parsedBurnK, 1800); // 18 Lakhs = 1,800 K
  assert.equal(parsedShort.parsedCashM, 42); // 4.2 Cr = 42 M

  // 3. USD raw dollar formatting ($45,000 monthly — must NOT falsely parse 'm' in 'monthly'!) + $120K / $1.4M
  const usdRaw = `MRR reached $45,000 (+8% MoM), $38,500 monthly burn, and $1.4M cash in the bank.`;
  const parsedUsdRaw = parseFounderUpdateEmail(usdRaw, 'SignalGrid');
  assert.equal(parsedUsdRaw.detectedCurrency, 'USD');
  assert.equal(parsedUsdRaw.parsedMrrK, 45);
  assert.equal(parsedUsdRaw.parsedBurnK, 38.5);
  assert.equal(parsedUsdRaw.parsedCashM, 1.4);

  const usdKM = `We hit $120K MRR (+11% MoM). Net burn $95K with $2.2M cash on hand.`;
  const parsedUsdKM = parseFounderUpdateEmail(usdKM, 'CloudOps');
  assert.equal(parsedUsdKM.detectedCurrency, 'USD');
  assert.equal(parsedUsdKM.parsedMrrK, 120);
  assert.equal(parsedUsdKM.parsedBurnK, 95);
  assert.equal(parsedUsdKM.parsedCashM, 2.2);

  // 4. EUR and GBP formats
  const eurEmail = `MRR grew to €250K (+7.5% MoM). Monthly net burn €110K with €3.2M cash on hand.`;
  const parsedEur = parseFounderUpdateEmail(eurEmail, 'NordicAI');
  assert.equal(parsedEur.detectedCurrency, 'EUR');
  assert.equal(parsedEur.parsedMrrK, 250);
  assert.equal(parsedEur.parsedBurnK, 110);
  assert.equal(parsedEur.parsedCashM, 3.2);

  const gbpEmail = `MRR £180K (+6% MoM), net burn £95K, cash on hand GBP 1.9M.`;
  const parsedGbp = parseFounderUpdateEmail(gbpEmail, 'ThamesPay');
  assert.equal(parsedGbp.detectedCurrency, 'GBP');
  assert.equal(parsedGbp.parsedMrrK, 180);
  assert.equal(parsedGbp.parsedBurnK, 95);
  assert.equal(parsedGbp.parsedCashM, 1.9);

  // 5. INR vanity update omitting burn & cash catches missing liquidity disclosure
  const inrVanity = `Exciting month! Monthly revenue hit ₹1.2 Cr (+18% MoM) and we won an industry award with 15,000 signups!`;
  const parsedVanity = parseFounderUpdateEmail(inrVanity, 'VanityD2C');
  assert.equal(parsedVanity.detectedCurrency, 'INR');
  assert.equal(parsedVanity.parsedMrrK, 12000);
  assert.equal(parsedVanity.parsedBurnK, undefined);
  assert.equal(parsedVanity.parsedCashM, undefined);
  assert.ok(parsedVanity.missingDisclosures.some((m) => /burn/i.test(m)));
  assert.ok(parsedVanity.missingDisclosures.some((m) => /cash/i.test(m)));
  assert.ok(parsedVanity.missingDisclosures.some((m) => /vanity/i.test(m)));
});

test('V5-8. /api/health reports honest V4/V5 schemaVersion (0003_ascension_v4_intelligence) & new verified capabilities', async () => {
  const res = await healthGet();
  assert.equal(res.status, 200);
  const health = await res.json();

  assert.equal(health.status, 'ok');
  assert.equal(health.service, 'meridian-vc');
  assert.equal(health.schemaVersion, '0003_ascension_v4_intelligence');
  assert.equal(health.databaseStatus.schemaVersion, '0003_ascension_v4_intelligence');
  assert.ok(health.capabilities.includes('term-sheet-safe-ccps-liquidation-waterfall-simulator'));
  assert.ok(health.capabilities.includes('monday-partner-meeting-deal-pipeline-and-sla-aging'));
  assert.ok(health.capabilities.includes('global-and-india-inr-founder-update-nlp'));
});
