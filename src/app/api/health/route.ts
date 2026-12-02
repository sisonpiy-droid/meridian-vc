import { NextResponse } from 'next/server';
import { ENGINE_VERSION } from '@/lib/vc/diligence';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'meridian-vc',
      version: ENGINE_VERSION,
      timestamp: new Date().toISOString(),
      capabilities: [
        'pre-investment-7-node-ic-diligence',
        'bottom-up-tam-and-pricing-wall-audit',
        'gmv-aggregator-and-weak-moat-detector',
        '3-partner-adversarial-ic-debate',
        'bounded-red-team-critic-loop',
        'closed-loop-portfolio-thesis-drift',
        'follow-on-reserve-power-law-optimizer',
        'ssrf-hardened-live-scraper-and-webhooks',
      ],
    },
    { status: 200 }
  );
}
