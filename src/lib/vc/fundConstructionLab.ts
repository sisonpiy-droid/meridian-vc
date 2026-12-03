// MeridianVC — Project Ascension V4
// Deterministic Fund Return & Portfolio Construction Lab
//
// 100% client-safe (ZERO node:* imports) and 100% deterministic TypeScript math.
// Every output is strictly labeled `epistemicClass: 'hypothetical_scenario'` — NEVER an
// arbitrary forecast or guarantee. Preserves fund native currency (INR Cr / USD M / EUR M / GBP M).

import type { SupportedCurrency } from './currencyPolicy';

export interface ChequeDistributionTier {
  tierName: string;
  dealCount: number;
  initialCheckSize: number;
  targetOwnershipPct: number;
}

export interface StageAllocationSlice {
  stage: string;
  allocationPct: number;
  avgEntryPostMoney?: number;
}

export interface SectorAllocationSlice {
  sector: string;
  allocationPct: number;
}

export interface ExitOutcomeScenarioBucket {
  label: string;
  probabilityPct: number;
  /** Multiple on invested capital for this bucket (e.g. 0 for write-off, 1 for capital return, 10 for outlier, 25 for fund returner) */
  grossMultipleOnInvested: number;
  /** Average year of liquidity realization */
  exitYear: number;
  /** Whether follow-on reserves are deployed into companies in this bucket */
  receivesFollowOn: boolean;
}

export interface FundConstructionInputs {
  fundName: string;
  currency: SupportedCurrency;
  unitLabel?: string; // e.g. 'Cr' for INR, 'M' for USD
  /** Total committed LP capital in native fund units */
  fundSize: number;
  /** Target number of initial portfolio investments */
  numberOfDeals: number;
  /** Fund life / investment horizon in years (typically 8-10) */
  investmentHorizonYears: number;
  /** Annual management fee % of committed capital (e.g. 2.0) */
  managementFeeAnnualPct: number;
  /** Optional year after which management fee steps down (e.g. 5) */
  feeStepDownAfterYear?: number;
  /** Optional stepped-down annual management fee % (e.g. 1.5) */
  stepDownFeePct?: number;
  /** GP carried interest % on profits above LP capital + hurdle (e.g. 20) */
  carryPct: number;
  /** Preferred return / hurdle IRR % before carry applies (e.g. 8) */
  hurdleRatePct?: number;
  /** % of investable capital reserved for follow-on investments (0-75) */
  followOnReserveRatioPct: number;
  /** Target entry ownership % per initial check */
  targetEntryOwnershipPct: number;
  /** Expected cumulative dilution % from entry to exit WITHOUT follow-on participation */
  expectedDilutionPct: number;
  /** Fraction of dilution defended by follow-on pro-rata reserve deployment (0-1, default 0.45) */
  proRataDilutionDefenseFactor?: number;
  /** Optional explicit check size tiers; if omitted, defaults evenly across numberOfDeals */
  chequeDistribution?: ChequeDistributionTier[];
  /** Stage allocation breakdown (must sum to 100%) */
  stageAllocation?: StageAllocationSlice[];
  /** Sector allocation breakdown (must sum to 100%) */
  sectorAllocation?: SectorAllocationSlice[];
  /** Probability-weighted exit scenarios (must sum to 100%) */
  exitScenarios: ExitOutcomeScenarioBucket[];
  /** LP opportunity cost benchmark annual IRR % (e.g. 12% public index PME) */
  benchmarkOpportunityCostIrrPct?: number;
}

export interface ReserveSimulationCase {
  strategyLabel: string;
  reserveRatioPct: number;
  initialCheckSize: number;
  followOnPool: number;
  effectiveExitOwnershipPct: number;
  grossTvpi: number;
  netTvpi: number;
  netIrrPct: number;
  tvpiLiftVsZeroReserve: number;
  epistemicClass: 'hypothetical_scenario';
}

export interface PowerLawScenarioOutcome {
  scenarioId: 'bear_no_outlier' | 'base_power_law' | 'one_fund_returner' | 'two_fund_returners';
  label: string;
  epistemicClass: 'hypothetical_scenario';
  description: string;
  grossProceeds: number;
  grossTvpi: number;
  carryAmount: number;
  netProceedsToLp: number;
  netTvpi: number;
  netIrrPct: number;
  top2WinnersShareOfProceedsPct: number;
}

export interface FundConstructionResult {
  epistemicClass: 'hypothetical_scenario';
  scenarioLabel: 'Deterministic Scenario Simulation (Not a Forecast)';
  disclaimer: string;
  fundName: string;
  currency: SupportedCurrency;
  unitLabel: string;
  validation: {
    valid: boolean;
    errors: string[];
    warnings: string[];
    exitProbabilitiesSumPct: number;
    stageAllocationSumPct: number | null;
    sectorAllocationSumPct: number | null;
  };
  capitalDeployment: {
    committedCapital: number;
    totalManagementFees: number;
    feeDragPctOfCommitted: number;
    investableCapital: number;
    initialDeploymentPool: number;
    followOnReservePool: number;
    effectiveReserveRatioOfCommittedPct: number;
    averageInitialCheck: number;
    impliedAverageEntryPostMoney: number;
  };
  chequeDistributionSummary: Array<{
    tierName: string;
    dealCount: number;
    initialCheckSize: number;
    totalInitialCapital: number;
    shareOfInitialPoolPct: number;
    targetOwnershipPct: number;
    impliedPostMoney: number;
  }>;
  fundReturnerRequirements: {
    targetEntryOwnershipPct: number;
    dilutedExitOwnershipNoFollowOnPct: number;
    dilutedExitOwnershipWithProRataPct: number;
    requiredExitValFor1xFundNoFollowOn: number;
    requiredExitValFor1xFundWithProRata: number;
    requiredExitValFor3xFundWithProRata: number;
    impliedOwnershipMultipleToReturnFund: number;
  };
  baseScenarioMetrics: {
    epistemicClass: 'hypothetical_scenario';
    failureRatePct: number;
    expectedWriteOffDeals: number;
    expectedLossOfInvestedCapitalPct: number;
    grossProceeds: number;
    grossTvpi: number;
    grossIrrPct: number;
    hurdleThresholdAmount: number;
    carryEarned: number;
    netProceedsToLp: number;
    netTvpi: number;
    netDpiAtHorizon: number;
    netIrrPct: number;
    bucketBreakdown: Array<{
      label: string;
      probabilityPct: number;
      expectedDeals: number;
      capitalAllocated: number;
      grossMultiple: number;
      grossProceeds: number;
      shareOfTotalProceedsPct: number;
    }>;
  };
  powerLawScenarios: PowerLawScenarioOutcome[];
  reserveSimulations: ReserveSimulationCase[];
  opportunityCostAnalysis: {
    benchmarkAnnualIrrPct: number;
    investmentHorizonYears: number;
    publicMarketEquivalentValue: number;
    publicMarketEquivalentMultiple: number;
    fundNetProceedsToLp: number;
    excessAlphaIrrPct: number;
    opportunityCostSurplusOrDeficit: number;
    beatsBenchmark: boolean;
    note: string;
  };
  stageSectorExposure: {
    byStage: Array<{ stage: string; allocationPct: number; capitalAllocated: number; estimatedDeals: number; avgEntryPostMoney?: number }>;
    bySector: Array<{ sector: string; allocationPct: number; capitalAllocated: number; estimatedDeals: number }>;
  };
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

function computeTotalManagementFees(
  fundSize: number,
  horizonYears: number,
  feePct: number,
  stepDownAfterYear?: number,
  stepDownFeePct?: number
): number {
  const years = Math.max(1, Math.round(horizonYears));
  let total = 0;
  for (let y = 1; y <= years; y += 1) {
    const activeRate =
      stepDownAfterYear && stepDownFeePct != null && y > stepDownAfterYear
        ? stepDownFeePct
        : feePct;
    total += fundSize * (activeRate / 100);
  }
  return r2(total);
}

function computeLpWaterfall(params: {
  committedCapital: number;
  grossProceeds: number;
  carryPct: number;
  hurdleRatePct: number;
  weightedAvgExitYear: number;
}): { carryEarned: number; netProceedsToLp: number; hurdleThresholdAmount: number; netTvpi: number; netIrrPct: number } {
  const { committedCapital, grossProceeds, carryPct, hurdleRatePct, weightedAvgExitYear } = params;
  const effectiveYears = Math.max(1, weightedAvgExitYear);
  const hurdleThresholdAmount =
    hurdleRatePct > 0
      ? r2(committedCapital * Math.pow(1 + hurdleRatePct / 100, effectiveYears))
      : committedCapital;

  const grossProfitAboveCommitted = Math.max(0, grossProceeds - committedCapital);
  // European whole-fund waterfall: carry applies once LP receives committed capital + preferred hurdle
  let carryEarned = 0;
  if (grossProceeds > hurdleThresholdAmount && grossProfitAboveCommitted > 0) {
    const excessOverHurdle = grossProceeds - hurdleThresholdAmount;
    const targetCarry = grossProfitAboveCommitted * (carryPct / 100);
    // Catch-up bounded by available excess over hurdle
    carryEarned = r2(Math.min(targetCarry, excessOverHurdle));
  }

  const netProceedsToLp = r2(Math.max(0, grossProceeds - carryEarned));
  const netTvpi = committedCapital > 0 ? r2(netProceedsToLp / committedCapital) : 0;
  const netIrrPct =
    netTvpi > 0 ? r1((Math.pow(netTvpi, 1 / effectiveYears) - 1) * 100) : -100;

  return { carryEarned, netProceedsToLp, hurdleThresholdAmount, netTvpi, netIrrPct };
}

export function runFundConstructionLab(inputs: FundConstructionInputs): FundConstructionResult {
  const unitLabel = inputs.unitLabel || (inputs.currency === 'INR' ? 'Cr' : 'M');
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Number.isFinite(inputs.fundSize) || inputs.fundSize <= 0) {
    errors.push('fundSize must be a positive number.');
  }
  if (!Number.isFinite(inputs.numberOfDeals) || inputs.numberOfDeals < 1) {
    errors.push('numberOfDeals must be >= 1.');
  }
  if (!Number.isFinite(inputs.investmentHorizonYears) || inputs.investmentHorizonYears < 1 || inputs.investmentHorizonYears > 20) {
    errors.push('investmentHorizonYears must be between 1 and 20.');
  }
  if (inputs.followOnReserveRatioPct < 0 || inputs.followOnReserveRatioPct > 80) {
    errors.push('followOnReserveRatioPct must be between 0% and 80%.');
  }
  if (inputs.targetEntryOwnershipPct <= 0 || inputs.targetEntryOwnershipPct > 60) {
    errors.push('targetEntryOwnershipPct must be between 0.1% and 60%.');
  }

  const exitProbSum = r2(inputs.exitScenarios.reduce((acc, s) => acc + s.probabilityPct, 0));
  if (inputs.exitScenarios.length === 0) {
    errors.push('At least one exit scenario bucket is required.');
  } else if (Math.abs(exitProbSum - 100) > 0.1) {
    errors.push(`Exit scenario probabilities must sum to exactly 100% (currently ${exitProbSum}%).`);
  }

  const stageSum =
    inputs.stageAllocation && inputs.stageAllocation.length > 0
      ? r2(inputs.stageAllocation.reduce((acc, s) => acc + s.allocationPct, 0))
      : null;
  if (stageSum !== null && Math.abs(stageSum - 100) > 0.1) {
    errors.push(`Stage allocation percentages must sum to 100% (currently ${stageSum}%).`);
  }

  const sectorSum =
    inputs.sectorAllocation && inputs.sectorAllocation.length > 0
      ? r2(inputs.sectorAllocation.reduce((acc, s) => acc + s.allocationPct, 0))
      : null;
  if (sectorSum !== null && Math.abs(sectorSum - 100) > 0.1) {
    errors.push(`Sector allocation percentages must sum to 100% (currently ${sectorSum}%).`);
  }

  const fundSize = Math.max(0.01, inputs.fundSize || 0.01);
  const numberOfDeals = Math.max(1, Math.round(inputs.numberOfDeals || 1));
  const horizonYears = Math.max(1, inputs.investmentHorizonYears || 8);
  const totalManagementFees = computeTotalManagementFees(
    fundSize,
    horizonYears,
    inputs.managementFeeAnnualPct,
    inputs.feeStepDownAfterYear,
    inputs.stepDownFeePct
  );
  const investableCapital = r2(Math.max(0, fundSize - totalManagementFees));
  if (investableCapital <= 0) {
    errors.push('Total management fees exceed committed fund size.');
  }

  const followOnReservePool = r2(investableCapital * (inputs.followOnReserveRatioPct / 100));
  const initialDeploymentPool = r2(investableCapital - followOnReservePool);
  const averageInitialCheck = r2(initialDeploymentPool / numberOfDeals);
  const impliedAverageEntryPostMoney = r2(averageInitialCheck / (Math.max(0.5, inputs.targetEntryOwnershipPct) / 100));

  if (inputs.followOnReserveRatioPct < 20 && inputs.expectedDilutionPct > 40) {
    warnings.push('Low follow-on reserve (<20%) combined with high dilution (>40%) risks severe winner ownership erosion.');
  }
  if (numberOfDeals < 12) {
    warnings.push('Concentrated portfolio (<12 deals) increases binary variance relative to venture power-law hit rates.');
  }

  // Cheque distribution tiers
  const rawTiers: ChequeDistributionTier[] =
    inputs.chequeDistribution && inputs.chequeDistribution.length > 0
      ? inputs.chequeDistribution
      : [
          {
            tierName: 'Core Initial Check',
            dealCount: numberOfDeals,
            initialCheckSize: averageInitialCheck,
            targetOwnershipPct: inputs.targetEntryOwnershipPct,
          },
        ];

  const chequeDistributionSummary = rawTiers.map((t) => {
    const totalCap = r2(t.dealCount * t.initialCheckSize);
    return {
      tierName: t.tierName,
      dealCount: t.dealCount,
      initialCheckSize: r2(t.initialCheckSize),
      totalInitialCapital: totalCap,
      shareOfInitialPoolPct: initialDeploymentPool > 0 ? r1((totalCap / initialDeploymentPool) * 100) : 0,
      targetOwnershipPct: r2(t.targetOwnershipPct),
      impliedPostMoney: t.targetOwnershipPct > 0 ? r2(t.initialCheckSize / (t.targetOwnershipPct / 100)) : 0,
    };
  });

  // Dilution & Fund-Returner Math
  const defenseFactor = Math.max(0, Math.min(1, inputs.proRataDilutionDefenseFactor ?? 0.45));
  const effectiveReserveStrength = Math.min(1, inputs.followOnReserveRatioPct / 50);
  const dilutedExitOwnershipNoFollowOnPct = r2(
    inputs.targetEntryOwnershipPct * (1 - Math.min(0.9, inputs.expectedDilutionPct / 100))
  );
  const effectiveDilutionWithProRata =
    inputs.expectedDilutionPct * (1 - defenseFactor * effectiveReserveStrength);
  const dilutedExitOwnershipWithProRataPct = r2(
    inputs.targetEntryOwnershipPct * (1 - Math.min(0.9, effectiveDilutionWithProRata / 100))
  );

  const requiredExitValFor1xFundNoFollowOn =
    dilutedExitOwnershipNoFollowOnPct > 0
      ? r2(fundSize / (dilutedExitOwnershipNoFollowOnPct / 100))
      : 0;
  const requiredExitValFor1xFundWithProRata =
    dilutedExitOwnershipWithProRataPct > 0
      ? r2(fundSize / (dilutedExitOwnershipWithProRataPct / 100))
      : 0;
  const requiredExitValFor3xFundWithProRata = r2(requiredExitValFor1xFundWithProRata * 3);

  // Base scenario probability-weighted computation
  const followOnEligibleProb = inputs.exitScenarios
    .filter((s) => s.receivesFollowOn)
    .reduce((acc, s) => acc + s.probabilityPct, 0);

  const rawBuckets = inputs.exitScenarios.map((s) => {
    const weight = s.probabilityPct / 100;
    const expectedDeals = r2(numberOfDeals * weight);
    const initialCapitalForBucket = initialDeploymentPool * weight;
    const followOnShare =
      s.receivesFollowOn && followOnEligibleProb > 0
        ? followOnReservePool * (s.probabilityPct / followOnEligibleProb)
        : 0;
    const totalCap = r2(initialCapitalForBucket + followOnShare);
    // Follow-on checks enter at later higher valuations (~0.55x of initial check multiple on average)
    const initialProceeds = initialCapitalForBucket * s.grossMultipleOnInvested;
    const followOnProceeds = followOnShare * Math.max(0, s.grossMultipleOnInvested * 0.55);
    const grossProceeds = r2(initialProceeds + followOnProceeds);

    return {
      label: s.label,
      probabilityPct: s.probabilityPct,
      expectedDeals,
      capitalAllocated: totalCap,
      grossMultiple: s.grossMultipleOnInvested,
      grossProceeds,
      exitYear: s.exitYear,
    };
  });

  const baseGrossProceeds = r2(rawBuckets.reduce((acc, b) => acc + b.grossProceeds, 0));
  const baseGrossTvpi = r2(baseGrossProceeds / fundSize);
  const weightedExitYear =
    baseGrossProceeds > 0
      ? rawBuckets.reduce((acc, b) => acc + b.exitYear * (b.grossProceeds / baseGrossProceeds), 0)
      : horizonYears * 0.7;
  const baseGrossIrrPct =
    baseGrossTvpi > 0 ? r1((Math.pow(baseGrossTvpi, 1 / Math.max(1, weightedExitYear)) - 1) * 100) : -100;

  const hurdleRatePct = inputs.hurdleRatePct ?? 8;
  const baseWaterfall = computeLpWaterfall({
    committedCapital: fundSize,
    grossProceeds: baseGrossProceeds,
    carryPct: inputs.carryPct,
    hurdleRatePct,
    weightedAvgExitYear: weightedExitYear,
  });

  const failureBuckets = rawBuckets.filter((b) => b.grossMultiple < 1);
  const failureRatePct = r1(failureBuckets.reduce((acc, b) => acc + b.probabilityPct, 0));
  const expectedWriteOffDeals = r2(failureBuckets.reduce((acc, b) => acc + b.expectedDeals, 0));
  const lostCap = failureBuckets.reduce((acc, b) => acc + Math.max(0, b.capitalAllocated - b.grossProceeds), 0);
  const expectedLossOfInvestedCapitalPct =
    investableCapital > 0 ? r1((lostCap / investableCapital) * 100) : 0;

  const bucketBreakdown = rawBuckets.map((b) => ({
    label: b.label,
    probabilityPct: b.probabilityPct,
    expectedDeals: b.expectedDeals,
    capitalAllocated: b.capitalAllocated,
    grossMultiple: b.grossMultiple,
    grossProceeds: b.grossProceeds,
    shareOfTotalProceedsPct: baseGrossProceeds > 0 ? r1((b.grossProceeds / baseGrossProceeds) * 100) : 0,
  }));

  // Power-Law Scenarios (4 deterministic scenarios strictly tagged hypothetical_scenario)
  const makePowerLaw = (
    scenarioId: PowerLawScenarioOutcome['scenarioId'],
    label: string,
    description: string,
    grossProceeds: number,
    top2Proceeds: number,
    exitYr: number
  ): PowerLawScenarioOutcome => {
    const gProc = r2(Math.max(0, grossProceeds));
    const wf = computeLpWaterfall({
      committedCapital: fundSize,
      grossProceeds: gProc,
      carryPct: inputs.carryPct,
      hurdleRatePct,
      weightedAvgExitYear: exitYr,
    });
    return {
      scenarioId,
      label,
      epistemicClass: 'hypothetical_scenario',
      description,
      grossProceeds: gProc,
      grossTvpi: r2(gProc / fundSize),
      carryAmount: wf.carryEarned,
      netProceedsToLp: wf.netProceedsToLp,
      netTvpi: wf.netTvpi,
      netIrrPct: wf.netIrrPct,
      top2WinnersShareOfProceedsPct: gProc > 0 ? r1(Math.min(100, (top2Proceeds / gProc) * 100)) : 0,
    };
  };

  const nonOutlierProceeds = rawBuckets
    .filter((b) => b.grossMultiple < 10)
    .reduce((acc, b) => acc + b.grossProceeds, 0);
  const top2BaseProceeds = rawBuckets
    .filter((b) => b.grossMultiple >= 10)
    .reduce((acc, b) => acc + b.grossProceeds, 0);

  const singleFundReturnerGross = r2(nonOutlierProceeds + fundSize * 1.25);
  const twoFundReturnersGross = r2(nonOutlierProceeds + fundSize * 2.65);

  const powerLawScenarios: PowerLawScenarioOutcome[] = [
    makePowerLaw(
      'bear_no_outlier',
      'Bear Case (Zero >=10x Outliers)',
      'Models fund returns if all >=10x outlier exits fail to materialize and portfolio relies solely on 1x-5x outcomes.',
      nonOutlierProceeds,
      nonOutlierProceeds * 0.45,
      Math.max(4, horizonYears - 1)
    ),
    makePowerLaw(
      'base_power_law',
      'Base Probability-Weighted Power-Law Case',
      'Exact probability-weighted expected value across user-configured exit buckets.',
      baseGrossProceeds,
      top2BaseProceeds > 0 ? top2BaseProceeds : baseGrossProceeds * 0.6,
      weightedExitYear
    ),
    makePowerLaw(
      'one_fund_returner',
      'Concentrated Power-Law (1 Fund-Returner Outlier)',
      'Models one breakout winner returning 1.25x total fund size plus baseline non-outlier realizations.',
      singleFundReturnerGross,
      fundSize * 1.25 + nonOutlierProceeds * 0.25,
      horizonYears
    ),
    makePowerLaw(
      'two_fund_returners',
      'Top-Decile Vintage (2 Fund-Returner Outliers)',
      'Models two breakout winners combining for 2.65x total fund size plus baseline realizations.',
      twoFundReturnersGross,
      fundSize * 2.65,
      horizonYears
    ),
  ];

  // Reserve Allocation Simulations (0%, 25%, User-Configured, 50%)
  const reserveCandidates = Array.from(
    new Set([0, 25, Math.round(inputs.followOnReserveRatioPct), 50])
  ).sort((a, b) => a - b);

  const simulateReserve = (resPct: number) => {
    const resPool = investableCapital * (resPct / 100);
    const initPool = investableCapital - resPool;
    const avgCheck = r2(initPool / numberOfDeals);
    const effResStrength = Math.min(1, resPct / 50);
    const effDil = inputs.expectedDilutionPct * (1 - defenseFactor * effResStrength);
    const exitOwn = r2(inputs.targetEntryOwnershipPct * (1 - Math.min(0.9, effDil / 100)));

    let gross = 0;
    for (const s of inputs.exitScenarios) {
      const w = s.probabilityPct / 100;
      const initAmt = initPool * w;
      const foAmt =
        s.receivesFollowOn && followOnEligibleProb > 0
          ? resPool * (s.probabilityPct / followOnEligibleProb)
          : 0;
      gross += initAmt * s.grossMultipleOnInvested + foAmt * Math.max(0, s.grossMultipleOnInvested * 0.55);
    }
    const wf = computeLpWaterfall({
      committedCapital: fundSize,
      grossProceeds: gross,
      carryPct: inputs.carryPct,
      hurdleRatePct,
      weightedAvgExitYear: weightedExitYear,
    });
    return {
      strategyLabel:
        resPct === Math.round(inputs.followOnReserveRatioPct)
          ? `${resPct}% Reserve (Selected Policy)`
          : resPct === 0
            ? '0% Reserve (Initial-Only Deployment)'
            : `${resPct}% Reserve Simulation`,
      reserveRatioPct: resPct,
      initialCheckSize: avgCheck,
      followOnPool: r2(resPool),
      effectiveExitOwnershipPct: exitOwn,
      grossTvpi: r2(gross / fundSize),
      netTvpi: wf.netTvpi,
      netIrrPct: wf.netIrrPct,
    };
  };

  const simRaw = reserveCandidates.map(simulateReserve);
  const zeroReserveNetTvpi = simRaw.find((s) => s.reserveRatioPct === 0)?.netTvpi ?? simRaw[0].netTvpi;
  const reserveSimulations: ReserveSimulationCase[] = simRaw.map((s) => ({
    ...s,
    tvpiLiftVsZeroReserve: r2(s.netTvpi - zeroReserveNetTvpi),
    epistemicClass: 'hypothetical_scenario',
  }));

  // Opportunity Cost / PME Comparison
  const benchIrr = inputs.benchmarkOpportunityCostIrrPct ?? 12;
  const pmeMultiple = r2(Math.pow(1 + benchIrr / 100, weightedExitYear));
  const pmeValue = r2(fundSize * pmeMultiple);
  const surplus = r2(baseWaterfall.netProceedsToLp - pmeValue);
  const excessAlphaIrrPct = r1(baseWaterfall.netIrrPct - benchIrr);

  // Stage & Sector Exposure
  const byStage = (inputs.stageAllocation ?? []).map((s) => ({
    stage: s.stage,
    allocationPct: s.allocationPct,
    capitalAllocated: r2(investableCapital * (s.allocationPct / 100)),
    estimatedDeals: r1(numberOfDeals * (s.allocationPct / 100)),
    avgEntryPostMoney: s.avgEntryPostMoney,
  }));

  const bySector = (inputs.sectorAllocation ?? []).map((s) => ({
    sector: s.sector,
    allocationPct: s.allocationPct,
    capitalAllocated: r2(investableCapital * (s.allocationPct / 100)),
    estimatedDeals: r1(numberOfDeals * (s.allocationPct / 100)),
  }));

  return {
    epistemicClass: 'hypothetical_scenario',
    scenarioLabel: 'Deterministic Scenario Simulation (Not a Forecast)',
    disclaimer:
      'Strictly deterministic scenario math computed from user-supplied fund construction inputs. All outputs are illustrative scenarios (epistemicClass: hypothetical_scenario), NOT forecasts or return guarantees.',
    fundName: inputs.fundName,
    currency: inputs.currency,
    unitLabel,
    validation: {
      valid: errors.length === 0,
      errors,
      warnings,
      exitProbabilitiesSumPct: exitProbSum,
      stageAllocationSumPct: stageSum,
      sectorAllocationSumPct: sectorSum,
    },
    capitalDeployment: {
      committedCapital: r2(fundSize),
      totalManagementFees,
      feeDragPctOfCommitted: r1((totalManagementFees / fundSize) * 100),
      investableCapital,
      initialDeploymentPool,
      followOnReservePool,
      effectiveReserveRatioOfCommittedPct: r1((followOnReservePool / fundSize) * 100),
      averageInitialCheck,
      impliedAverageEntryPostMoney,
    },
    chequeDistributionSummary,
    fundReturnerRequirements: {
      targetEntryOwnershipPct: inputs.targetEntryOwnershipPct,
      dilutedExitOwnershipNoFollowOnPct,
      dilutedExitOwnershipWithProRataPct,
      requiredExitValFor1xFundNoFollowOn,
      requiredExitValFor1xFundWithProRata,
      requiredExitValFor3xFundWithProRata,
      impliedOwnershipMultipleToReturnFund:
        averageInitialCheck > 0 && dilutedExitOwnershipWithProRataPct > 0
          ? r1(fundSize / averageInitialCheck)
          : 0,
    },
    baseScenarioMetrics: {
      epistemicClass: 'hypothetical_scenario',
      failureRatePct,
      expectedWriteOffDeals,
      expectedLossOfInvestedCapitalPct,
      grossProceeds: baseGrossProceeds,
      grossTvpi: baseGrossTvpi,
      grossIrrPct: baseGrossIrrPct,
      hurdleThresholdAmount: baseWaterfall.hurdleThresholdAmount,
      carryEarned: baseWaterfall.carryEarned,
      netProceedsToLp: baseWaterfall.netProceedsToLp,
      netTvpi: baseWaterfall.netTvpi,
      netDpiAtHorizon: baseWaterfall.netTvpi,
      netIrrPct: baseWaterfall.netIrrPct,
      bucketBreakdown,
    },
    powerLawScenarios,
    reserveSimulations,
    opportunityCostAnalysis: {
      benchmarkAnnualIrrPct: benchIrr,
      investmentHorizonYears: r1(weightedExitYear),
      publicMarketEquivalentValue: pmeValue,
      publicMarketEquivalentMultiple: pmeMultiple,
      fundNetProceedsToLp: baseWaterfall.netProceedsToLp,
      excessAlphaIrrPct,
      opportunityCostSurplusOrDeficit: surplus,
      beatsBenchmark: baseWaterfall.netProceedsToLp >= pmeValue,
      note:
        baseWaterfall.netProceedsToLp >= pmeValue
          ? `Base scenario beats ${benchIrr}% LP opportunity-cost benchmark by ${excessAlphaIrrPct >= 0 ? '+' : ''}${excessAlphaIrrPct}% annualized alpha (${surplus >= 0 ? '+' : ''}${surplus} ${inputs.currency} ${unitLabel}).`
          : `Base scenario trails ${benchIrr}% LP opportunity-cost benchmark by ${Math.abs(excessAlphaIrrPct)}% annualized (${surplus} ${inputs.currency} ${unitLabel}); requires stronger outlier capture or ownership.`,
    },
    stageSectorExposure: {
      byStage,
      bySector,
    },
  };
}
