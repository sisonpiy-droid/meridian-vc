import { NextResponse } from 'next/server';
import { isAuthSecretConfigured } from '@/lib/platform/auth';
import { getStorageMode } from '@/lib/platform/store';
import { ENGINE_VERSION } from '@/lib/vc/diligence';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'meridian-vc',
      version: ENGINE_VERSION,
      timestamp: new Date().toISOString(),
      storageMode: getStorageMode(),
      schemaVersion: '0001_ascension_core',
      authSecretConfigured: isAuthSecretConfigured(),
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
      ascensionFeatures: [
        'multi-tenant-auth-rbac-restricted-deal-rooms',
        'persistent-agent-control-plane-loops-a-to-g',
        '4-layer-hybrid-org-memory-and-entity-graph',
        'evidence-provenance-ledger-and-contradiction-auditor',
        '6-sector-specific-vc-diligence-frameworks',
        'deterministic-financial-sensitivity-and-cap-table-lab',
        'multi-doc-deal-intake-and-conflict-reconciler',
        '6-perspective-ai-simulated-virtual-ic-with-human-gate',
        'section-by-section-memo-studio-and-8-export-formats',
        'hypothesis-ledger-interventions-and-anti-hindsight-retrospectives',
        'thesisradar-ascension-handoff-1.0-bidirectional-sync',
      ],
    },
    { status: 200 }
  );
}
