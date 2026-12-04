import { NextResponse } from 'next/server';
import { isAuthSecretConfigured } from '@/lib/platform/auth';
import { SCHEMA_VERSION, V4_SCHEMA_VERSION } from '@/lib/platform/db';
import { getDbStatusSummary, getStorageMode } from '@/lib/platform/store';
import { ENGINE_VERSION } from '@/lib/vc/diligence';
import { registerMeridianV3Handlers } from '@/lib/vc/v3Handlers';

registerMeridianV3Handlers();

export const runtime = 'nodejs';

export async function GET() {
  const databaseStatus = getDbStatusSummary();
  return NextResponse.json(
    {
      status: 'ok',
      service: 'meridian-vc',
      version: ENGINE_VERSION,
      timestamp: new Date().toISOString(),
      storageMode: getStorageMode(),
      schemaVersion: databaseStatus.schemaVersion || V4_SCHEMA_VERSION,
      appliedSchemaVersions: [SCHEMA_VERSION, V4_SCHEMA_VERSION],
      databaseStatus,
      authSecretConfigured: isAuthSecretConfigured(),
      capabilities: [
        'native-multi-format-document-ingestion-pdf-xlsx-pptx-docx-csv',
        'deck-vs-pnl-cross-document-contradiction-engine',
        'deterministic-business-model-financial-studio-d2c-saas-marketplace',
        'cap-table-intelligence-safes-100pct-validation-exit-waterfall',
        'lp-reporting-tvpi-dpi-rvpi-xirr-reported-vs-verified-nav',
        'fund-specific-human-ic-workflow-quorum-recusal-audit',
        'institutional-investment-memory-verbatim-precedent-retrieval',
        'autonomous-diligence-and-portfolio-drift-control-plane-handlers',
        'real-binary-exports-docx-pptx-pdf-xlsx',
        'ssrf-hardened-live-scraper-and-webhooks',
        'term-sheet-safe-ccps-liquidation-waterfall-simulator',
        'monday-partner-meeting-deal-pipeline-and-sla-aging',
        'global-and-india-inr-founder-update-nlp',
      ],
      ascensionFeatures: [
        'multi-tenant-auth-rbac-restricted-deal-rooms',
        'normalized-relational-v3-schema-postgresql-sqlite',
        'durable-worker-lease-and-checkpoint-resume',
        'google-only-openrouter-model-routing',
        'strict-empty-workspace-zero-fabricated-defaults',
        'native-pdf-xlsx-pptx-docx-ingestion-with-page-cell-slide-citations',
        'deck-vs-pnl-unit-currency-period-accounting-contradiction-engine',
        'deterministic-d2c-saas-marketplace-financial-and-captable-studio',
        'human-ic-voting-quorum-with-non-binding-ai-simulated-perspectives',
        'permission-aware-institutional-investment-memory',
        'real-binary-docx-pptx-pdf-xlsx-exports',
        'thesisradar-ascension-handoff-1.0-bidirectional-sync',
      ],
    },
    { status: 200 }
  );
}
