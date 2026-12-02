import { NextResponse } from 'next/server';
import {
  applyExtractedUpdateToCompany,
  parseFounderUpdateEmail,
  runPortfolioAnalysis,
} from '@/lib/vc/portfolio';
import { DEFAULT_FUND_PROFILE, SEEDED_PORTFOLIO } from '@/lib/vc/presets';
import type { FundProfile, LlmConfig, PortfolioCompany } from '@/lib/vc/types';

export const runtime = 'nodejs';

interface PortfolioRequestBody {
  fundProfile?: Partial<FundProfile>;
  companies?: PortfolioCompany[];
  winnerWeightPct?: number;
  rawUpdateEmail?: string;
  targetCompanyId?: string;
  llmConfig?: LlmConfig;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as PortfolioRequestBody;

    const fundProfile: FundProfile = {
      ...DEFAULT_FUND_PROFILE,
      ...(body.fundProfile ?? {}),
      targetSectors: Array.isArray(body.fundProfile?.targetSectors)
        ? body.fundProfile.targetSectors
        : DEFAULT_FUND_PROFILE.targetSectors,
      negativeThesis: Array.isArray(body.fundProfile?.negativeThesis)
        ? body.fundProfile.negativeThesis
        : DEFAULT_FUND_PROFILE.negativeThesis,
    };

    const companies: PortfolioCompany[] =
      Array.isArray(body.companies) && body.companies.length > 0
        ? body.companies
        : SEEDED_PORTFOLIO;

    let updatedCompany: PortfolioCompany | undefined;
    if (body.rawUpdateEmail && body.rawUpdateEmail.trim().length > 0) {
      let target = body.targetCompanyId
        ? companies.find((c) => c.id === body.targetCompanyId)
        : undefined;
      if (!target) {
        const lower = body.rawUpdateEmail.toLowerCase();
        target = companies.find((c) =>
          lower.includes(c.companyName.toLowerCase().split(' ')[0])
        );
      }
      if (target) {
        const extracted = parseFounderUpdateEmail(body.rawUpdateEmail, target.companyName);
        updatedCompany = applyExtractedUpdateToCompany(target, extracted, body.rawUpdateEmail);
      }
    }

    const result = await runPortfolioAnalysis({
      fundProfile,
      companies,
      winnerWeightPct: body.winnerWeightPct,
      rawUpdateEmail: body.rawUpdateEmail,
      targetCompanyId: body.targetCompanyId,
      llmConfig: body.llmConfig,
    });

    return NextResponse.json(
      updatedCompany ? { ...result, updatedCompany } : result,
      { status: 200 }
    );
  } catch (err) {
    console.error('[api/portfolio] error:', err);
    return NextResponse.json(
      { error: 'Failed to execute portfolio analysis pipeline.' },
      { status: 500 }
    );
  }
}
