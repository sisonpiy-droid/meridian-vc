import { NextResponse } from 'next/server';
import { runIcDiligence } from '@/lib/vc/diligence';
import { extractDealMetricsFromPitch } from '@/lib/vc/pitchParser';
import { DEFAULT_FUND_PROFILE } from '@/lib/vc/presets';
import type { DealInput, FundProfile, LlmConfig } from '@/lib/vc/types';

export const runtime = 'nodejs';

interface DiligenceRequestBody {
  deal?: DealInput;
  rawPitchNotes?: string;
  fundProfile?: Partial<FundProfile>;
  activePortfolioLessons?: string[];
  llmConfig?: LlmConfig;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as DiligenceRequestBody;
    if (!body?.deal || typeof body.deal.companyName !== 'string' || !body.deal.companyName.trim()) {
      return NextResponse.json(
        { error: 'Invalid request: deal.companyName is required.' },
        { status: 400 }
      );
    }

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

    const activePortfolioLessons = Array.isArray(body.activePortfolioLessons)
      ? body.activePortfolioLessons.filter((x): x is string => typeof x === 'string')
      : [];

    // Optional server-side quick pitch note auto-enrichment when rawPitchNotes is explicitly supplied
    const resolvedDeal: DealInput =
      typeof body.rawPitchNotes === 'string' && body.rawPitchNotes.trim().length > 0
        ? extractDealMetricsFromPitch({
            companyName: body.deal.companyName,
            companyUrl: body.deal.companyUrl,
            rawPitchText: body.rawPitchNotes,
            fundProfile,
            baseDeal: body.deal,
          }).deal
        : body.deal;

    const result = await runIcDiligence({
      deal: resolvedDeal,
      fundProfile,
      activePortfolioLessons,
      llmConfig: body.llmConfig,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error('[api/diligence] error:', err);
    return NextResponse.json(
      { error: 'Failed to execute IC diligence pipeline.' },
      { status: 500 }
    );
  }
}
