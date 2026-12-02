import { NextResponse } from 'next/server';
import { testModelConnectivity } from '@/lib/vc/llm';
import type { LlmConfig } from '@/lib/vc/types';

export const runtime = 'nodejs';

interface TestModelBody {
  provider?: LlmConfig['provider'];
  apiKey?: string;
  model?: string;
  llmConfig?: LlmConfig;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as TestModelBody;
    const cfg: LlmConfig = body?.llmConfig ?? {
      provider: body?.provider ?? 'local',
      apiKey: body?.apiKey,
      model: body?.model,
    };

    const result = await testModelConnectivity(cfg);
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error('[api/test-model] error:', err);
    return NextResponse.json(
      {
        ok: false,
        provider: 'local',
        model: 'meridian-local-quant-v1',
        mode: 'local-quant-engine',
        latencyMs: 1,
        message: 'Invalid request payload for model connectivity check.',
      },
      { status: 400 }
    );
  }
}
