import type {
  DealInput,
  FirmIdentity,
  FundProfile,
  FundWorkspace,
  PortfolioCompany,
  TeamMember,
  WebhookConfig,
} from './types';

export interface FundTemplate {
  id: string;
  label: string;
  badge: string;
  profile: FundProfile;
}

export const FUND_TEMPLATES: FundTemplate[] = [
  {
    id: 'india-consumer-d2c',
    label: 'India Consumer & Omnichannel Fund (INR)',
    badge: 'INR · Consumer / D2C',
    profile: {
      fundName: 'Primary Consumer Fund',
      currency: 'INR',
      fundSizeM: 36,
      deployedCapitalM: 0,
      reserveRatioPct: 40,
      stageFocus: 'Seed',
      targetCheckM: 1.5,
      targetOwnershipPct: 14,
      targetTvpi: 3.5,
      targetSectors: ['Consumer / D2C', 'Consumable Brands', 'Health & Nutrition', 'Specialty Food & Beverage'],
      investmentThesis:
        'Back high-repeat consumer brands with >55% landed gross margin, positive CM3 contribution after performance marketing, disciplined inventory cash conversion, and mass-affluent pricing power.',
      negativeThesis: [
        'Low-margin trading or GMV aggregators with negative net contribution margin',
        'One-off consumer hardware lacking an architected refill or software repeat loop',
        'Generic white-label D2C relying solely on paid acquisition without proprietary formulation or distribution moat',
      ],
      maxPricingWallRatio: 0.06,
    },
  },
  {
    id: 'seed-saas-ai',
    label: 'B2B SaaS & Applied AI Seed Fund (USD)',
    badge: 'USD · Seed',
    profile: {
      fundName: 'Primary Seed Fund',
      currency: 'USD',
      fundSizeM: 50,
      deployedCapitalM: 0,
      reserveRatioPct: 45,
      stageFocus: 'Seed',
      targetCheckM: 2.0,
      targetOwnershipPct: 12.5,
      targetTvpi: 3.5,
      targetSectors: ['B2B SaaS', 'AI Infra / Applied AI', 'FinTech', 'Developer Infrastructure'],
      investmentThesis:
        'Back high-gross-margin (>70%) vertical software and enterprise AI workflows with durable retention, disciplined burn multiple, and verifiable system-of-record switching costs.',
      negativeThesis: [
        'Low-margin trading / GMV aggregators (<30% gross margin)',
        'One-off consumer hardware with no repeat loop',
        'Services-heavy agencies disguised as recurring SaaS',
      ],
      maxPricingWallRatio: 0.08,
    },
  },
  {
    id: 'series-a-enterprise',
    label: 'Series A Enterprise & Marketplace Fund (USD)',
    badge: 'USD · Series A',
    profile: {
      fundName: 'Series A Institutional Fund',
      currency: 'USD',
      fundSizeM: 100,
      deployedCapitalM: 0,
      reserveRatioPct: 50,
      stageFocus: 'Series A',
      targetCheckM: 5.0,
      targetOwnershipPct: 15,
      targetTvpi: 3.2,
      targetSectors: ['Enterprise Software', 'Fintech', 'Marketplace', 'Deep Tech / Healthcare'],
      investmentThesis:
        'Lead Series A rounds in mission-critical platforms exhibiting >120% NRR, audited unit economics, clean cap tables, and clear strategic or public-market exit paths.',
      negativeThesis: [
        'Sub-scale point tools with elevated annual logo churn',
        'Unprofitable subsidized marketplace pass-through volume',
      ],
      maxPricingWallRatio: 0.1,
    },
  },
];

export const DEFAULT_FUND_PROFILE: FundProfile = FUND_TEMPLATES[0].profile;

// STRICT EMPTY-WORKSPACE POLICY (Section 3): Zero fictional deals by default.
export const STARTER_DEALS: DealInput[] = [];

// STRICT EMPTY-WORKSPACE POLICY (Section 3): Zero fictional portfolio companies by default.
export const SEEDED_PORTFOLIO: PortfolioCompany[] = [];

export const SAMPLE_FOUNDER_UPDATE_EMAILS: Array<{
  id: string;
  label: string;
  companyId: string;
  text: string;
}> = [];

export const DEFAULT_WEBHOOK_CONFIG: WebhookConfig = {
  url: '',
  format: 'slack',
  label: 'Investment Committee Alerts',
};

export const DEFAULT_FIRM_IDENTITY: FirmIdentity = {
  firmName: 'MeridianVC Workspace',
  monogram: 'MV',
  planBadge: 'Institutional OS',
  icQuorumRequired: 1,
};

export const DEFAULT_TEAM_ROSTER: TeamMember[] = [];

export const INDIA_CONSUMER_PORTFOLIO: PortfolioCompany[] = [];

export function buildDefaultFundWorkspaces(): FundWorkspace[] {
  const fundOneProfile: FundProfile = {
    ...FUND_TEMPLATES[0].profile,
    targetSectors: [...FUND_TEMPLATES[0].profile.targetSectors],
    negativeThesis: [...FUND_TEMPLATES[0].profile.negativeThesis],
  };

  return [
    {
      id: 'ws-primary-fund',
      createdAt: new Date().toISOString(),
      fundProfile: fundOneProfile,
      portfolio: [],
      diligenceHistory: [],
      icVotes: {},
      winnerWeightPct: 75,
    },
  ];
}
