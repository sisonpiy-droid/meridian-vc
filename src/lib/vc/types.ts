// Shared TypeScript contract for MeridianVC — Unified Institutional VC Operating System

export type CurrencyCode = 'USD' | 'INR';
export type FundStage = 'Pre-Seed' | 'Seed' | 'Series A' | 'Growth';
export type LlmProvider = 'local' | 'gemini' | 'openai' | 'anthropic';

export interface LlmConfig {
  provider: LlmProvider;
  apiKey?: string;
  model?: string;
}

export interface FundProfile {
  fundName: string;
  currency: CurrencyCode;
  fundSizeM: number; // In Millions of currency (USD $M or INR Cr when currency=INR -> treated in $M equiv for math + display formatter)
  deployedCapitalM: number;
  reserveRatioPct: number; // e.g., 45 means 45% reserved for follow-ons
  stageFocus: FundStage;
  targetCheckM: number;
  targetOwnershipPct: number; // e.g., 12%
  targetTvpi: number; // e.g., 3.5x
  targetSectors: string[];
  investmentThesis: string;
  negativeThesis: string[]; // Hard anti-portfolio exclusions
  maxPricingWallRatio: number; // Emerging-market willingness-to-pay guardrail
}

export interface DealInput {
  id?: string;
  companyName: string;
  companyUrl: string;
  sector: string;
  stage: FundStage;
  geography: string;
  askAmountM: number;
  preMoneyValuationM: number;
  arrM: number; // Annualized net revenue ($M)
  gmvM?: number; // Optional GMV if marketplace/commerce
  grossMarginPct: number;
  netContributionMarginPct: number;
  cacUsd: number;
  ltvUsd: number;
  monthlyBurnK: number; // Monthly net burn ($K)
  cashOnHandM: number;
  claimedTamB: number; // Founder-claimed top-down TAM ($B)
  targetBuyersCount: number; // For bottom-up TAM calculation
  acvUsd: number; // Average annual spend per customer ($)
  retentionModel: 'saas-recurring' | 'consumable-repeat' | 'marketplace-habit' | 'one-off-hardware';
  claimedMoat: string;
  pitchSummary: string;
  skipWebFetch?: boolean;
}

export interface LiveSiteSignal {
  fetched: boolean;
  url: string;
  httpStatus?: number;
  title?: string;
  metaDescription?: string;
  headings: string[];
  detectedSignals: string[];
  latencyMs: number;
  note: string;
}

export interface EvidenceNode {
  id: string; // e.g., E1, E2...
  source: 'live-web' | 'financial-model' | 'tam-audit' | 'moat-audit' | 'portfolio-precedent';
  label: string;
  quote: string;
  severity?: 'positive' | 'neutral' | 'warning' | 'critical';
}

export interface TamAuditResult {
  claimedTopDownTamB: number;
  bottomUpAddressableTamM: number;
  inflationRatio: number; // claimed / bottomUp
  pricingWallFlag: boolean;
  pricingWallNote: string;
  verdict: 'REALISTIC' | 'STRETCHED' | 'INFLATED_VENDOR_TAM';
}

export interface UnitEconomicsAudit {
  gmvToNetRevRatio: number;
  grossMarginPct: number;
  netContributionMarginPct: number;
  ltvCacRatio: number;
  cacPaybackMonths: number;
  burnMultiple: number;
  runwayMonths: number;
  aggregatorTrapDetected: boolean;
  weakMoatDetected: boolean;
  weakMoatReasons: string[];
  negativeThesisHits: string[];
  portfolioPrecedentWarnings: string[];
  bridgeSteps: Array<{ label: string; valuePct: number; tone: 'positive' | 'deduct' | 'net' }>;
}

export interface FundReturnerModel {
  entryCheckM: number;
  entryOwnershipPct: number;
  assumedDilutionPct: number;
  exitOwnershipPct: number;
  exitMultipleType: 'Revenue' | 'EBITDA';
  exitMultiple: number;
  requiredExitValFor10xM: number;
  requiredExitValToReturnFundM: number;
  projectedExitValM: number;
  projectedMoic: number;
  canReturnFund: boolean;
  waterfallScenarios: Array<{
    label: string;
    exitValuationM: number;
    fundProceedsM: number;
    moic: number;
    fundReturnedPct: number;
  }>;
}

export interface PartnerVoice {
  role: 'lead-champion' | 'skeptical-bear' | 'fund-economist';
  name: string;
  stance: 'INVEST' | 'DILIGENCE_CONDITIONAL' | 'PASS';
  headline: string;
  arguments: string[];
  rebuttal: string;
  citedEvidenceIds: string[];
}

export interface CriticAuditPass {
  iteration: number;
  score: number; // 0-100
  passed: boolean;
  buzzwordsStripped: string[];
  unverifiedClaimsCaught: string[];
  requiredFixes: string[];
  memoExcerpt: string;
}

export interface IcScores {
  mandateFit: number; // 0-100
  bottomUpTam: number;
  unitEconomics: number;
  architectedRepeat: number;
  structuralMoat: number;
  exitPath: number;
  compositeScore: number;
}

export interface TraceSpan {
  spanId: string;
  nodeName: string;
  agent: string;
  startOffsetMs: number;
  durationMs: number;
  tokensEstimate: number;
  costUsd: number;
  status: 'ok' | 'retry' | 'warn';
  summary: string;
  payloadPreview: Record<string, unknown>;
}

export interface UnderwritingBaseline {
  committedAt: string;
  checkSizeM: number;
  entryOwnershipPct: number;
  entryValuationM: number;
  targetGrossMarginPct: number;
  targetNetContributionPct: number;
  targetBurnMultiple: number;
  targetArrGrowthMoMPct: number;
  targetExitValuationM: number;
  keyThesisDrivers: string[];
  watchedRisks: string[];
}

export interface DiligenceResult {
  runId: string;
  traceId: string;
  engineVersion: string;
  mode: 'local-quant-engine' | 'live-llm';
  providerUsed: string;
  createdAt: string;
  deal: DealInput;
  fundSnapshot: FundProfile;
  liveSite: LiveSiteSignal;
  evidence: EvidenceNode[];
  tamAudit: TamAuditResult;
  unitEconomics: UnitEconomicsAudit;
  fundReturner: FundReturnerModel;
  scores: IcScores;
  icDecision: 'STRONG_INVEST' | 'CONDITIONAL_DILIGENCE' | 'PASS';
  partnerDebate: PartnerVoice[];
  criticPasses: CriticAuditPass[];
  scoreProgression: number[];
  icMemoMarkdown: string;
  icMemoHtml: string;
  diligenceQuestions: string[];
  slackBriefMarkdown: string;
  affinityDealJson: Record<string, unknown>;
  proposedBaseline: UnderwritingBaseline;
  spans: TraceSpan[];
  totalLatencyMs: number;
  totalTokensEstimate: number;
  totalCostUsd: number;
}

// ============================================================
// POST-INVESTMENT: PORTFOLIO HEALTH, THESIS DRIFT & RESERVES
// ============================================================

export interface PortfolioCompany {
  id: string;
  companyName: string;
  sector: string;
  stage: FundStage;
  websiteUrl?: string;
  investedM: number;
  currentValuationM: number;
  ownershipPct: number;
  mrrK: number; // Current MRR ($K)
  momGrowthPct: number; // Monthly growth %
  grossMarginPct: number;
  netContributionMarginPct: number;
  monthlyBurnK: number;
  cashOnHandM: number;
  nrrPct: number;
  headcount: number;
  latestUpdateText: string;
  lastUpdatedAt: string;
  underwriting: UnderwritingBaseline;
  source?: 'seeded' | 'ic-committed' | 'csv-imported' | 'manual';
  partnerLeadId?: string;
  partnerLeadName?: string;
}

export interface ExtractedUpdateNativeMetric {
  rawValue: number;
  unit: string;
  formatted: string;
  inCrores?: number;
  inLakhs?: number;
}

export interface ExtractedUpdateMetrics {
  companyName: string;
  detectedCurrency?: 'USD' | 'INR' | 'EUR' | 'GBP';
  nativeUnitSummary?: {
    currency: 'USD' | 'INR' | 'EUR' | 'GBP';
    mrr?: ExtractedUpdateNativeMetric;
    burn?: ExtractedUpdateNativeMetric;
    cash?: ExtractedUpdateNativeMetric;
  };
  parsedMrrK?: number;
  parsedMomGrowthPct?: number;
  parsedBurnK?: number;
  parsedCashM?: number;
  parsedNrrPct?: number;
  parsedGrossMarginPct?: number;
  hiddenRiskCues: string[];
  missingDisclosures: string[];
  rawSnippet: string;
}

export interface ThesisDriftFinding {
  metric: string;
  underwritten: string;
  actual: string;
  deltaLabel: string;
  severity: 'aligned' | 'watch' | 'drift' | 'critical';
  explanation: string;
}

export type ReserveRecommendation =
  | 'DOUBLE_DOWN_LEAD'
  | 'PRO_RATA_ONLY'
  | 'MILESTONE_BRIDGE'
  | 'DO_NOT_FOLLOW_ON';

export interface CompanyHealthAssessment {
  companyId: string;
  companyName: string;
  sector: string;
  runwayMonths: number;
  cashOutDate: string;
  arrM: number;
  annualizedGrowthPct: number;
  burnMultiple: number;
  bessemerEfficiency: number;
  defaultAlive: boolean;
  healthStatus: 'OUTPERFORMER' | 'ON_TRACK' | 'WATCHLIST' | 'CRITICAL_CLIFF';
  thesisDriftScore: number; // 0 (aligned) -> 100 (severe drift)
  driftFindings: ThesisDriftFinding[];
  silentKillerAlerts: string[];
  missingDisclosures: string[];
  recommendation: ReserveRecommendation;
  recommendedFollowOnM: number;
  projectedExitMoic: number;
  interventionAgenda: string[];
  portfolioLessonTag?: string; // Feeds back into IC screening!
}

export interface ReserveAllocationPlan {
  totalFundSizeM: number;
  totalDeployedM: number;
  totalReservePoolM: number;
  allocatedToWinnersM: number;
  allocatedToBridgesM: number;
  unallocatedDryPowderM: number;
  winnerWeightPct: number; // Controlled by interactive slider (30–95%)
  baselineTvpi: number;
  optimizedTvpi: number;
  tvpiLiftDelta: number;
  projectedDpi: number;
  projectedNetIrrPct: number;
  powerLawConcentrationPct: number; // % of total returns from top 2 winners
}

export interface PortfolioAnalysisResult {
  runId: string;
  traceId: string;
  engineVersion: string;
  mode: 'local-quant-engine' | 'live-llm';
  createdAt: string;
  fund: FundProfile;
  assessments: CompanyHealthAssessment[];
  reservePlan: ReserveAllocationPlan;
  extractedUpdate?: ExtractedUpdateMetrics;
  activePortfolioLessons: string[]; // Closed-loop signals fed back into IC screening!
  lpReportMarkdown: string;
  lpReportHtml: string;
  partnerWatchlistSlack: string;
  cartaExportCsv: string;
  spans: TraceSpan[];
  totalLatencyMs: number;
}

// ============================================================
// RESEARCH & 3-ARM ABLATION BENCHMARK TYPES
// ============================================================

export interface AblationArm {
  id: string;
  label: string;
  subtitle: string;
  casesEvaluated: number;
  overallPassRatePct: number;
  tamInflationCatchPct: number;
  aggregatorTrapCatchPct: number;
  weakMoatRejectionPct: number;
  thesisDriftCatchPct: number;
  missingDisclosureCatchPct: number;
  avgLatencyMs: number;
}

export interface EvalCaseOutcome {
  id: string;
  name: string;
  domain: 'ic-diligence' | 'portfolio-drift' | 'guardrail-security';
  passed: boolean;
  expectedSignal: string;
  observedSignal: string;
  latencyMs: number;
}

export interface EvalReport {
  generatedAt: string;
  engineVersion: string;
  totalCases: number;
  passedCases: number;
  passRatePct: number;
  ablationStudy: AblationArm[];
  cases: EvalCaseOutcome[];
}

export interface WebhookConfig {
  url: string;
  format: 'slack' | 'affinity' | 'notion';
  label: string;
}

export interface WebhookDeliveryLog {
  id: string;
  timestamp: string;
  url: string;
  format: 'slack' | 'affinity' | 'notion';
  dryRun: boolean;
  ok: boolean;
  httpStatus: number;
  message: string;
}

// ============================================================
// MULTI-FUND SAAS WORKSPACE, FIRM TEAM ROSTER & IC VOTING
// ============================================================

export type TeamMemberRole =
  | 'Managing Partner'
  | 'General Partner'
  | 'Principal'
  | 'Associate'
  | 'VP Finance / CFO';

export interface TeamMember {
  id: string;
  name: string;
  role: TeamMemberRole;
  initials: string;
  email: string;
}

export interface FirmIdentity {
  firmName: string;
  monogram: string; // 2-3 char white-label badge e.g. "MV"
  planBadge: string; // e.g. "Firm OS · Multi-Fund"
  icQuorumRequired: number; // minimum Strong Yes partner votes for IC quorum
}

export type PartnerVoteChoice = 'STRONG_YES' | 'CONDITIONAL' | 'PASS';

export interface PartnerIcVote {
  partnerId: string;
  partnerName: string;
  partnerRole: TeamMemberRole;
  partnerInitials: string;
  vote: PartnerVoteChoice;
  note: string;
  updatedAt: string;
}

export interface FundWorkspace {
  id: string;
  createdAt: string;
  fundProfile: FundProfile;
  portfolio: PortfolioCompany[];
  diligenceHistory: DiligenceResult[];
  icVotes: Record<string, PartnerIcVote[]>; // keyed by normalized company key
  winnerWeightPct: number;
}

export interface OnboardingProgressMeta {
  brandedFund: boolean;
  invitedTeamOrSlack: boolean;
}
