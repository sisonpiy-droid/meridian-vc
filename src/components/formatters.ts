import type { CurrencyCode, DealInput, FundStage, PortfolioCompany } from '@/lib/vc/types';

// Native currency display helpers — ZERO hardcoded default FX rates.
// If explicitFxInrPerUsd is supplied, converts USD->INR explicitly; otherwise preserves native value directly.

export function formatMoneyM(
  valM: number,
  currency: CurrencyCode = 'USD',
  decimals = 1,
  explicitFxInrPerUsd?: number
): string {
  if (!Number.isFinite(valM)) return currency === 'INR' ? '₹0 Cr' : '$0M';
  const sign = valM < 0 ? '-' : '';
  const abs = Math.abs(valM);

  if (currency === 'INR') {
    const cr =
      typeof explicitFxInrPerUsd === 'number' && explicitFxInrPerUsd > 0
        ? (abs * explicitFxInrPerUsd) / 10
        : abs;
    if (cr >= 1000) {
      return `${sign}₹${cr.toLocaleString('en-IN', { maximumFractionDigits: 0 })} Cr`;
    }
    if (cr >= 100) {
      return `${sign}₹${cr.toFixed(0)} Cr`;
    }
    return `${sign}₹${cr.toFixed(decimals)} Cr`;
  }

  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(2)}B`;
  }
  return `${sign}$${abs.toFixed(decimals)}M`;
}

export function formatMoneyK(
  valK: number,
  currency: CurrencyCode = 'USD',
  explicitFxInrPerUsd?: number
): string {
  if (!Number.isFinite(valK)) return currency === 'INR' ? '₹0L' : '$0K';
  const sign = valK < 0 ? '-' : '';
  const abs = Math.abs(valK);

  if (currency === 'INR') {
    const lakhs =
      typeof explicitFxInrPerUsd === 'number' && explicitFxInrPerUsd > 0
        ? (abs * explicitFxInrPerUsd) / 100
        : abs / 10; // thousandths of a crore
    if (lakhs >= 100) {
      return `${sign}₹${(lakhs / 100).toFixed(2)} Cr`;
    }
    return `${sign}₹${lakhs.toFixed(0)}L`;
  }

  if (abs >= 1000) {
    return `${sign}$${(abs / 1000).toFixed(2)}M`;
  }
  return `${sign}$${Math.round(abs)}K`;
}

export function formatMoneyUnit(
  valUnit: number,
  currency: CurrencyCode = 'USD',
  explicitFxInrPerUsd?: number
): string {
  if (!Number.isFinite(valUnit)) return currency === 'INR' ? '₹0' : '$0';
  const sign = valUnit < 0 ? '-' : '';
  const abs = Math.abs(valUnit);

  if (currency === 'INR') {
    const inr =
      typeof explicitFxInrPerUsd === 'number' && explicitFxInrPerUsd > 0
        ? abs * explicitFxInrPerUsd
        : abs;
    if (inr >= 10000000) return `${sign}₹${(inr / 10000000).toFixed(2)} Cr`;
    if (inr >= 100000) return `${sign}₹${(inr / 100000).toFixed(1)}L`;
    return `${sign}₹${Math.round(inr).toLocaleString('en-IN')}`;
  }

  return `${sign}$${Math.round(abs).toLocaleString('en-US')}`;
}

export function formatTamB(
  valB: number,
  currency: CurrencyCode = 'USD',
  explicitFxInrPerUsd?: number
): string {
  if (!Number.isFinite(valB)) return currency === 'INR' ? '₹0 Cr' : '$0B';
  if (currency === 'INR') {
    const cr =
      typeof explicitFxInrPerUsd === 'number' && explicitFxInrPerUsd > 0
        ? (valB * 1000 * explicitFxInrPerUsd) / 10
        : valB * 100;
    if (cr >= 100000) return `₹${(cr / 100000).toFixed(1)}L Cr`;
    return `₹${Math.round(cr).toLocaleString('en-IN')} Cr`;
  }
  return valB >= 1 ? `$${valB.toFixed(1)}B` : `$${Math.round(valB * 1000)}M`;
}

export function formatPct(val: number, decimals = 1): string {
  if (!Number.isFinite(val)) return '0%';
  return `${val.toFixed(decimals)}%`;
}

export function formatMoic(val: number): string {
  if (!Number.isFinite(val)) return '0.0x';
  return `${val.toFixed(2)}x`;
}

export function currencyUnitHint(currency: CurrencyCode): string {
  return currency === 'INR' ? 'USD $M equiv (displayed in ₹ Cr)' : 'USD $M';
}

export function downloadTextFile(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  if (typeof window === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.clipboard) return false;
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// RFC-4180 lightweight CSV splitter (zero node:* deps, 100% browser-safe)
function splitCsvLines(raw: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  const text = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell.trim());
        cell = '';
      } else if (ch === '\n') {
        row.push(cell.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function parseNum(val: string | undefined, fallback: number): number {
  if (!val) return fallback;
  const cleaned = val.replace(/[$₹,%\s]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeStage(val: string | undefined): FundStage {
  const s = (val || '').toLowerCase();
  if (s.includes('pre')) return 'Pre-Seed';
  if (s.includes('series a') || s === 'a') return 'Series A';
  if (s.includes('growth') || s.includes('series b')) return 'Growth';
  return 'Seed';
}

function normalizeRetention(val: string | undefined): DealInput['retentionModel'] {
  const s = (val || '').toLowerCase();
  if (s.includes('consumable') || s.includes('refill') || s.includes('d2c')) return 'consumable-repeat';
  if (s.includes('market') || s.includes('habit')) return 'marketplace-habit';
  if (s.includes('hard') || s.includes('one-off') || s.includes('device')) return 'one-off-hardware';
  return 'saas-recurring';
}

export function parseDealCsv(csvText: string): DealInput[] {
  const rows = splitCsvLines(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const col = (r: string[], ...names: string[]): string | undefined => {
    for (const n of names) {
      const idx = headers.findIndex((h) => h === n || h.includes(n));
      if (idx >= 0 && r[idx] !== undefined && r[idx] !== '') return r[idx];
    }
    return undefined;
  };

  return rows.slice(1).map((r, i) => {
    const companyName = col(r, 'companyname', 'company', 'startup', 'name') || `Inbound Deal #${i + 1}`;
    const rawUrl = col(r, 'companyurl', 'url', 'website', 'domain') || '';
    const companyUrl = rawUrl
      ? rawUrl.startsWith('http')
        ? rawUrl
        : `https://${rawUrl}`
      : '';
    const gmvStr = col(r, 'gmvm', 'gmv');
    return {
      id: `csv-deal-${Date.now()}-${i}`,
      companyName,
      companyUrl,
      sector: col(r, 'sector', 'category', 'vertical') || 'Vertical AI SaaS',
      stage: normalizeStage(col(r, 'stage', 'round')),
      geography: col(r, 'geography', 'geo', 'region', 'market') || 'US & Global',
      askAmountM: parseNum(col(r, 'askamountm', 'ask', 'check'), 2.0),
      preMoneyValuationM: parseNum(col(r, 'premoneyvaluationm', 'premoney', 'valuation'), 14.0),
      arrM: parseNum(col(r, 'arrm', 'arr', 'revenue'), 1.2),
      gmvM: gmvStr ? parseNum(gmvStr, 0) : undefined,
      grossMarginPct: parseNum(col(r, 'grossmarginpct', 'grossmargin', 'gm'), 72),
      netContributionMarginPct: parseNum(col(r, 'netcontributionmarginpct', 'netcontribution', 'cm'), 52),
      cacUsd: parseNum(col(r, 'cacusd', 'cac'), 4500),
      ltvUsd: parseNum(col(r, 'ltvusd', 'ltv'), 28000),
      monthlyBurnK: parseNum(col(r, 'monthlyburnk', 'burn'), 120),
      cashOnHandM: parseNum(col(r, 'cashonhandm', 'cash'), 1.8),
      claimedTamB: parseNum(col(r, 'claimedtamb', 'claimedtam', 'tam'), 12),
      targetBuyersCount: parseNum(col(r, 'targetbuyerscount', 'buyers', 'customers'), 25000),
      acvUsd: parseNum(col(r, 'acvusd', 'acv', 'arpu'), 24000),
      retentionModel: normalizeRetention(col(r, 'retentionmodel', 'retention', 'model')),
      claimedMoat:
        col(r, 'claimedmoat', 'moat') ||
        'Proprietary system-of-record workflow integrations with deep switching costs.',
      pitchSummary:
        col(r, 'pitchsummary', 'summary', 'pitch', 'notes') ||
        `${companyName} inbound pipeline submission screened via MeridianVC CSV batch triage.`,
      skipWebFetch: true,
    };
  });
}

export function parsePortfolioCsv(csvText: string): PortfolioCompany[] {
  const rows = splitCsvLines(csvText);
  if (rows.length < 2) return [];

  const headers = rows[0].map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
  const col = (r: string[], ...names: string[]): string | undefined => {
    for (const n of names) {
      const idx = headers.findIndex((h) => h === n || h.includes(n));
      if (idx >= 0 && r[idx] !== undefined && r[idx] !== '') return r[idx];
    }
    return undefined;
  };

  return rows.slice(1).map((r, i) => {
    const companyName = col(r, 'companyname', 'company', 'name') || `Imported Co #${i + 1}`;
    const investedM = parseNum(col(r, 'investedm', 'invested', 'check'), 1.5);
    const currentValuationM = parseNum(col(r, 'currentvaluationm', 'valuation', 'mark'), 18.0);
    const ownershipPct = parseNum(col(r, 'ownershippct', 'ownership'), 11.0);
    const mrrK = parseNum(col(r, 'mrrk', 'mrr'), 110);
    const momGrowthPct = parseNum(col(r, 'momgrowthpct', 'momgrowth', 'growth'), 6.5);
    const grossMarginPct = parseNum(col(r, 'grossmarginpct', 'grossmargin', 'gm'), 74);
    const netContributionMarginPct = parseNum(col(r, 'netcontributionmarginpct', 'netcontribution', 'cm'), 52);
    const monthlyBurnK = parseNum(col(r, 'monthlyburnk', 'burn'), 130);
    const cashOnHandM = parseNum(col(r, 'cashonhandm', 'cash'), 1.9);
    const nrrPct = parseNum(col(r, 'nrrpct', 'nrr'), 115);

    return {
      id: `port-csv-${Date.now()}-${i}`,
      companyName,
      sector: col(r, 'sector', 'vertical') || 'Vertical AI SaaS',
      stage: normalizeStage(col(r, 'stage')),
      websiteUrl: col(r, 'websiteurl', 'url', 'website') || undefined,
      investedM,
      currentValuationM,
      ownershipPct,
      mrrK,
      momGrowthPct,
      grossMarginPct,
      netContributionMarginPct,
      monthlyBurnK,
      cashOnHandM,
      nrrPct,
      headcount: Math.round(parseNum(col(r, 'headcount', 'team'), 15)),
      latestUpdateText:
        col(r, 'latestupdatetext', 'update', 'notes') ||
        `Imported from LP/Carta CSV ledger: MRR $${mrrK}k (+${momGrowthPct}% MoM), GM ${grossMarginPct}%, Burn $${monthlyBurnK}k, Cash $${cashOnHandM}M.`,
      lastUpdatedAt: new Date().toISOString(),
      source: 'csv-imported',
      underwriting: {
        committedAt: new Date().toISOString(),
        checkSizeM: investedM,
        entryOwnershipPct: ownershipPct,
        entryValuationM: Math.max(investedM * 5, currentValuationM * 0.8),
        targetGrossMarginPct: parseNum(col(r, 'targetgrossmarginpct', 'targetgm'), Math.max(grossMarginPct, 70)),
        targetNetContributionPct: parseNum(col(r, 'targetnetcontributionpct', 'targetcm'), Math.max(netContributionMarginPct, 50)),
        targetBurnMultiple: 1.6,
        targetArrGrowthMoMPct: 8.0,
        targetExitValuationM: Math.max(250, currentValuationM * 12),
        keyThesisDrivers: ['Imported underwriting benchmark'],
        watchedRisks: ['Margin compression or burn multiple expansion'],
      },
    };
  });
}

export const SAMPLE_DEAL_CSV = `companyName,companyUrl,sector,stage,geography,askAmountM,preMoneyValuationM,arrM,gmvM,grossMarginPct,netContributionMarginPct,cacUsd,ltvUsd,monthlyBurnK,cashOnHandM,claimedTamB,targetBuyersCount,acvUsd,retentionModel,claimedMoat,pitchSummary
LedgerPulse AI,https://stripe.com,FinTech Infra,Seed,US Enterprise,2.0,15.0,1.6,,82,69,8500,62000,110,2.4,6.5,24000,48000,saas-recurring,"ERP reconciliation state graph with 16-month audit compliance lock-in","Autonomous treasury reconciliation platform with 132% NRR across 34 CFO teams."
QuickBazaar Trade,https://razorpay.com,B2B Commerce Aggregator,Seed,India Tier 2,2.5,20.0,0.9,16.0,12,-8,380,410,240,1.4,120.0,95000,900,marketplace-habit,"First-mover advantage with sleek UI and disruptive synergy","Kirana wholesale aggregator running 5.6% take rate with heavy delivery subsidies."
PureBrew Refills,https://linear.app,Consumable Consumer Brands,Seed,India Metro,1.5,10.0,2.3,,66,26,10,56,60,1.6,2.8,12000000,40,consumable-repeat,"Proprietary cold-extraction pods driving 54% 90-day repeat","Daily functional coffee refill pods priced at Rs 320/pack across quick-commerce."`;

export const SAMPLE_PORTFOLIO_CSV = `companyName,sector,stage,investedM,currentValuationM,ownershipPct,mrrK,momGrowthPct,grossMarginPct,netContributionMarginPct,monthlyBurnK,cashOnHandM,nrrPct,headcount,targetGrossMarginPct
VectorOps Cloud,Developer Infrastructure,Seed,1.8,32.0,11.5,210,10.4,84,72,125,3.1,129,19,80
Meridian BioSupply,Supply Chain Software,Seed,1.5,14.0,10.8,88,1.8,48,22,185,1.1,96,24,72`;
