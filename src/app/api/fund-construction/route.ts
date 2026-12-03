// MeridianVC — Project Ascension V4
// Deterministic Fund Return & Portfolio Construction Lab API

import { NextRequest, NextResponse } from 'next/server';
import {
  runFundConstructionLab,
  type FundConstructionInputs,
} from '@/lib/vc/fundConstructionLab';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({
    service: 'meridian-vc-fund-construction-lab-v4',
    epistemicClass: 'hypothetical_scenario',
    note: 'POST deterministic FundConstructionInputs to compute fee drag, cheque distribution, dilution, fund-returner requirements, power-law scenarios, reserve simulations, and LP opportunity cost.',
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as FundConstructionInputs;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'JSON FundConstructionInputs payload is required.' }, { status: 400 });
    }
    const result = runFundConstructionLab(body);
    if (!result.validation.valid) {
      return NextResponse.json(
        {
          error: 'Fund construction input validation failed.',
          validation: result.validation,
          result,
        },
        { status: 400 }
      );
    }
    return NextResponse.json({ result }, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Invalid fund construction payload.' },
      { status: 400 }
    );
  }
}
