// MeridianVC — Project Ascension V4
// Institutional Memory 2.0 — Fund Knowledge Graph & Permission-Aware Historical Q&A API

import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import {
  answerInstitutionalMemoryQuestion,
  buildFundKnowledgeGraph,
} from '@/lib/vc/institutionalMemoryV4';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const sector = req.nextUrl.searchParams.get('sector')?.trim() || undefined;
  const companyName = req.nextUrl.searchParams.get('companyName')?.trim() || undefined;

  const graph = await buildFundKnowledgeGraph(principal, { sector, companyName });
  return NextResponse.json(graph);
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  try {
    const body = (await req.json()) as {
      question?: string;
      sector?: string;
      companyName?: string;
      minSampleSizeForPattern?: number;
    };
    const question = String(body.question || '').trim();
    if (!question) {
      return NextResponse.json({ error: 'question is required for historical Q&A.' }, { status: 400 });
    }

    const qa = await answerInstitutionalMemoryQuestion(principal, {
      question,
      sector: body.sector?.trim() || undefined,
      companyName: body.companyName?.trim() || undefined,
      minSampleSizeForPattern:
        typeof body.minSampleSizeForPattern === 'number' ? body.minSampleSizeForPattern : undefined,
    });
    return NextResponse.json(qa, { status: 200 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Institutional memory Q&A failed.' },
      { status: 400 }
    );
  }
}
