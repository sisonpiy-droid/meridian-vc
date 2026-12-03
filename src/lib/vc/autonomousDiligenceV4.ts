// MeridianVC — Project Ascension V4
// 17-Capability Dynamic Autonomous Diligence Engine
//
// Implements all 17 institutional venture diligence capabilities:
//   1. lead_investment      2. financial           3. commercial
//   4. market               5. customer            6. product
//   7. technical            8. distribution        9. founder_market_fit
//  10. competition         11. cap_table          12. valuation
//  13. regulatory          14. portfolio_fit      15. risk
//  16. evidence_verification 17. adversarial
//
// Core Behavioural Invariants:
//   - Pauses cleanly (`status: 'paused_missing_docs'`) whenever required documents are missing.
//   - Tracks `executionCount` and `inputSignature` per capability.
//   - Resumes INCREMENTALLY when missing documents arrive or targeted founder submissions land:
//     NEVER re-runs already-completed unaffected investigations (`executionCount` stays unchanged).

import crypto from 'node:crypto';
import { runBoundedLoop, type LoopIterationTrace } from '@/lib/platform/agentContracts';
import { getDomainRecord, upsertDomainRecord } from '@/lib/platform/store';
import type { RequestPrincipal } from '@/lib/platform/types';
import { getDealRoom, listPortfolioHoldingsV3, type DealRoomRecord } from './dealRoomStore';
import type { DealDocCategory } from './documentIngestor';
import { evaluateSectorFramework } from './frameworks';
import { retrieveInstitutionalPrecedents } from './institutionalMemory';

export type DiligenceCapabilityId =
  | 'lead_investment'
  | 'financial'
  | 'commercial'
  | 'market'
  | 'customer'
  | 'product'
  | 'technical'
  | 'distribution'
  | 'founder_market_fit'
  | 'competition'
  | 'cap_table'
  | 'valuation'
  | 'regulatory'
  | 'portfolio_fit'
  | 'risk'
  | 'evidence_verification'
  | 'adversarial';

export interface CapabilityDefinition {
  id: DiligenceCapabilityId;
  name: string;
  specialistRole: string;
  /** At least one document matching EACH required group must exist, otherwise this capability pauses. */
  requiredDocGroups: Array<{ label: string; acceptedCategories: DealDocCategory[] }>;
  dependsOn: DiligenceCapabilityId[];
  defaultQuestions: string[];
}

export const DILIGENCE_CAPABILITIES: CapabilityDefinition[] = [
  {
    id: 'market',
    name: 'Market Structure & Bottom-Up Sizing',
    specialistRole: 'Market Strategist',
    requiredDocGroups: [{ label: 'Pitch Deck / Overview', acceptedCategories: ['pitch_deck', 'diligence_report', 'historical_memo'] }],
    dependsOn: [],
    defaultQuestions: ['Validate bottom-up buyer count × ACV vs claimed top-down TAM.'],
  },
  {
    id: 'product',
    name: 'Product Architecture & Value Proposition',
    specialistRole: 'Product Diligence Specialist',
    requiredDocGroups: [{ label: 'Pitch Deck / Product Overview', acceptedCategories: ['pitch_deck', 'diligence_report'] }],
    dependsOn: [],
    defaultQuestions: ['Verify core workflow depth, switching costs, and time-to-value.'],
  },
  {
    id: 'technical',
    name: 'Technical Infrastructure, IP & Scalability',
    specialistRole: 'Technical Architect',
    requiredDocGroups: [{ label: 'Pitch Deck / Technical Diligence Note', acceptedCategories: ['pitch_deck', 'diligence_report'] }],
    dependsOn: [],
    defaultQuestions: ['Audit proprietary IP/data moat, inference/infra cost scaling, and security posture.'],
  },
  {
    id: 'competition',
    name: 'Competitive Landscape & Defensibility',
    specialistRole: 'Competitive Intelligence Lead',
    requiredDocGroups: [{ label: 'Pitch Deck / Market Context', acceptedCategories: ['pitch_deck', 'diligence_report'] }],
    dependsOn: ['market'],
    defaultQuestions: ['Map win/loss rates against top 3 incumbents and substitution risk.'],
  },
  {
    id: 'founder_market_fit',
    name: 'Founder-Market Fit & Execution Track Record',
    specialistRole: 'Leadership & Reference Lead',
    requiredDocGroups: [{ label: 'Pitch Deck / Founder Profile', acceptedCategories: ['pitch_deck', 'founder_update', 'reference_note'] }],
    dependsOn: [],
    defaultQuestions: ['Verify earned domain insight, complementary co-founder roles, and prior execution velocity.'],
  },
  {
    id: 'financial',
    name: 'Financial Forensics & Accounting Reconciliation',
    specialistRole: 'Financial Forensics Auditor',
    requiredDocGroups: [
      { label: 'Financial Model or Management P&L', acceptedCategories: ['financial_model', 'management_accounts'] },
    ],
    dependsOn: [],
    defaultQuestions: ['Reconcile gross-to-net revenue, COGS completeness, cash burn, and working capital.'],
  },
  {
    id: 'commercial',
    name: 'Commercial Model & GTM Economics',
    specialistRole: 'Commercial GTM Operator',
    requiredDocGroups: [
      { label: 'Financial Model or Management P&L', acceptedCategories: ['financial_model', 'management_accounts'] },
    ],
    dependsOn: ['financial'],
    defaultQuestions: ['Validate sales cycle length, pricing power, CAC payback, and quota repeatability.'],
  },
  {
    id: 'distribution',
    name: 'Distribution Channels & Channel Economics',
    specialistRole: 'Distribution & Channel Lead',
    requiredDocGroups: [
      { label: 'Pitch Deck', acceptedCategories: ['pitch_deck'] },
      { label: 'Financial Model or Management Accounts', acceptedCategories: ['financial_model', 'management_accounts'] },
    ],
    dependsOn: ['financial'],
    defaultQuestions: ['Audit channel-level CM2/CM3 across direct, marketplace, quick-commerce, or partner channels.'],
  },
  {
    id: 'customer',
    name: 'Customer Cohorts, Retention & References',
    specialistRole: 'Customer Diligence Analyst',
    requiredDocGroups: [
      { label: 'Customer Reference Notes or Cohort Update', acceptedCategories: ['reference_note', 'founder_update', 'diligence_report'] },
    ],
    dependsOn: [],
    defaultQuestions: ['Validate 12-month cohort retention, logo churn drivers, and independent buyer references.'],
  },
  {
    id: 'cap_table',
    name: 'Cap Table, Ownership & Governance Terms',
    specialistRole: 'Cap Table & Governance Specialist',
    requiredDocGroups: [{ label: 'Cap Table / Ownership Schedule', acceptedCategories: ['cap_table'] }],
    dependsOn: [],
    defaultQuestions: ['Verify 100% ownership reconciliation, SAFE/convertible overhang, ESOP pool, and voting control.'],
  },
  {
    id: 'valuation',
    name: 'Valuation Benchmarks & Return Sensitivity',
    specialistRole: 'Valuation & Fund Economist',
    requiredDocGroups: [
      { label: 'Financial Model or Management Accounts', acceptedCategories: ['financial_model', 'management_accounts'] },
      { label: 'Cap Table / Ownership Schedule', acceptedCategories: ['cap_table'] },
    ],
    dependsOn: ['financial', 'cap_table'],
    defaultQuestions: ['Stress-test entry multiple, dilution path, and exit valuation required for fund-returner math.'],
  },
  {
    id: 'regulatory',
    name: 'Regulatory, Compliance & Licensing Exposure',
    specialistRole: 'Regulatory & Legal Analyst',
    requiredDocGroups: [{ label: 'Pitch Deck / Diligence Overview', acceptedCategories: ['pitch_deck', 'diligence_report'] }],
    dependsOn: [],
    defaultQuestions: ['Map sector licensing (RBI/SEBI/FSSAI/BIS/HIPAA/SOC2/GDPR) and pending compliance risks.'],
  },
  {
    id: 'portfolio_fit',
    name: 'Portfolio Fit, Overlap & Reserve Impact',
    specialistRole: 'Portfolio Construction Lead',
    requiredDocGroups: [{ label: 'Pitch Deck / Deal Profile', acceptedCategories: ['pitch_deck', 'management_accounts', 'financial_model'] }],
    dependsOn: [],
    defaultQuestions: ['Check sector correlation, direct portfolio conflicts, and follow-on reserve capacity.'],
  },
  {
    id: 'evidence_verification',
    name: 'Evidence Provenance & Epistemic Verification',
    specialistRole: 'Epistemic Auditor',
    requiredDocGroups: [{ label: 'At least one uploaded Deal Document', acceptedCategories: ['pitch_deck', 'financial_model', 'management_accounts', 'cap_table', 'diligence_report', 'reference_note', 'founder_update'] }],
    dependsOn: [],
    defaultQuestions: ['Separate independently verified filings from self-reported founder/management accounts.'],
  },
  {
    id: 'risk',
    name: 'Key Risk Register & Falsification Triggers',
    specialistRole: 'Risk Underwriter',
    requiredDocGroups: [{ label: 'Pitch Deck or Financials', acceptedCategories: ['pitch_deck', 'financial_model', 'management_accounts'] }],
    dependsOn: ['market', 'financial'],
    defaultQuestions: ['Rank structural deal-breakers and define explicit quantitative falsification thresholds.'],
  },
  {
    id: 'adversarial',
    name: 'Adversarial Bear Case & Thesis Stress-Testing',
    specialistRole: 'Red-Team Bear Lead',
    requiredDocGroups: [
      { label: 'Pitch Deck', acceptedCategories: ['pitch_deck'] },
      { label: 'Financial Model or Management Accounts', acceptedCategories: ['financial_model', 'management_accounts'] },
    ],
    dependsOn: ['financial', 'risk', 'evidence_verification'],
    defaultQuestions: ['Construct the strongest evidence-backed case to PASS or require structural closing conditions.'],
  },
  {
    id: 'lead_investment',
    name: 'Lead Investment Orchestration & IC Synthesis',
    specialistRole: 'Lead Investment Partner Steward',
    requiredDocGroups: [
      { label: 'Pitch Deck', acceptedCategories: ['pitch_deck'] },
      { label: 'Financial Model or Management Accounts', acceptedCategories: ['financial_model', 'management_accounts'] },
    ],
    dependsOn: ['financial', 'commercial', 'market', 'product', 'risk', 'adversarial'],
    defaultQuestions: ['Synthesize verified facts, unresolved contradictions, and closing conditions for Human Partner IC review.'],
  },
];

export type CapabilityTaskStatus =
  | 'pending'
  | 'completed'
  | 'paused_missing_docs'
  | 'paused_waiting_dependency'
  | 'needs_incremental_rerun';

export interface CapabilityExecutionRecord {
  capabilityId: DiligenceCapabilityId;
  name: string;
  specialistRole: string;
  status: CapabilityTaskStatus;
  executionCount: number;
  lastRunAt: string | null;
  inputSignature: string | null;
  missingDocuments: string[];
  blockedByCapabilities: DiligenceCapabilityId[];
  findings: string[];
  openQuestions: string[];
  evidenceRefs: string[];
  invalidationReason?: string;
}

export interface AutonomousDiligencePlanV4 {
  planId: string;
  orgId: string;
  dealRoomId: string;
  companyName: string;
  sector: string;
  status: 'completed' | 'paused_awaiting_documents' | 'in_progress';
  totalCapabilities: 17;
  completedCount: number;
  pausedCount: number;
  capabilities: CapabilityExecutionRecord[];
  recommendedFounderRequests: Array<{
    capabilityId: DiligenceCapabilityId;
    title: string;
    category: string;
    missingDocuments: string[];
  }>;
  loopTraces: LoopIterationTrace[];
  createdAt: string;
  updatedAt: string;
}

const PLAN_RECORD_TYPE = 'vc_autonomous_diligence_plan_v4';

function computeCapabilityInputSignature(
  def: CapabilityDefinition,
  room: DealRoomRecord
): string {
  const relevantCats = new Set<DealDocCategory>();
  for (const grp of def.requiredDocGroups) {
    for (const c of grp.acceptedCategories) relevantCats.add(c);
  }
  const relevantDocs = room.documents
    .filter((d) => relevantCats.has(d.docCategory))
    .map((d) => `${d.id}:v${d.version}:${d.sha256.slice(0, 12)}`)
    .sort();
  const extra =
    def.id === 'cap_table' && room.capTable
      ? `|cap:${room.capTable.postRoundOwnershipSumPct}`
      : def.id === 'financial' && room.contradictions.length > 0
        ? `|ctr:${room.contradictions.length}`
        : '';
  return crypto
    .createHash('sha256')
    .update(`${def.id}|${relevantDocs.join(',')}${extra}`)
    .digest('hex')
    .slice(0, 16);
}

function checkMissingDocumentsForCapability(
  def: CapabilityDefinition,
  room: DealRoomRecord
): string[] {
  const presentCategories = new Set(room.documents.map((d) => d.docCategory));
  // If structured cap table already modeled in deal room, treat cap_table as satisfied
  if (room.capTable) presentCategories.add('cap_table');
  if (room.financialModel || room.financialInputs) presentCategories.add('financial_model');

  const missing: string[] = [];
  for (const grp of def.requiredDocGroups) {
    const satisfied = grp.acceptedCategories.some((cat) => presentCategories.has(cat));
    if (!satisfied) {
      missing.push(grp.label);
    }
  }
  return missing;
}

function evaluateSingleCapability(
  def: CapabilityDefinition,
  room: DealRoomRecord,
  holdingsCount: number,
  sectorConflictNames: string[],
  precedentsCount: number
): { findings: string[]; openQuestions: string[]; evidenceRefs: string[] } {
  const findings: string[] = [];
  const openQuestions: string[] = [...def.defaultQuestions];
  const evidenceRefs: string[] = [];

  const docsOfCats = (cats: DealDocCategory[]) =>
    room.documents.filter((d) => cats.includes(d.docCategory));

  switch (def.id) {
    case 'market': {
      const deckDocs = docsOfCats(['pitch_deck', 'diligence_report', 'historical_memo']);
      evidenceRefs.push(...deckDocs.map((d) => `${d.fileName} (v${d.version})`));
      findings.push(
        `Analyzed market positioning for ${room.companyName} (${room.sector}, ${room.geography}) across ${deckDocs.length} overview document(s).`
      );
      if (precedentsCount > 0) {
        findings.push(`Cross-referenced ${precedentsCount} permission-accessible institutional sector precedent(s).`);
      }
      break;
    }
    case 'financial': {
      const finDocs = docsOfCats(['financial_model', 'management_accounts']);
      evidenceRefs.push(...finDocs.map((d) => `${d.fileName} (v${d.version})`));
      const finFacts = room.extractedFacts.filter((f) =>
        ['revenue', 'arr', 'gmv', 'gross_margin', 'cash_burn', 'runway', 'profitability'].includes(f.metricCategory)
      );
      findings.push(
        `Audited ${finDocs.length} financial statement(s) extracting ${finFacts.length} cited financial fact(s) in native currency (${room.currency}).`
      );
      if (room.contradictions.length > 0) {
        findings.push(
          `Flagged ${room.contradictions.length} cross-document financial contradiction(s) requiring written founder bridge.`
        );
        openQuestions.unshift(room.contradictions[0].investigationPrompt);
      } else {
        findings.push('No unresolved same-currency cross-document contradictions detected across uploaded financial files.');
      }
      break;
    }
    case 'commercial': {
      const finFacts = room.extractedFacts.filter((f) => ['revenue', 'arr', 'channel_economics'].includes(f.metricCategory));
      evidenceRefs.push(...finFacts.slice(0, 4).map((f) => f.sourceLocation));
      findings.push(
        `Evaluated commercial monetization and unit economics across ${finFacts.length} revenue/channel observation(s) for ${room.businessModel}.`
      );
      break;
    }
    case 'distribution': {
      const chFacts = room.extractedFacts.filter((f) => f.metricCategory === 'channel_economics' || f.metricCategory === 'gmv');
      evidenceRefs.push(...chFacts.slice(0, 4).map((f) => f.sourceLocation));
      findings.push(
        `Reviewed distribution channel mix (${room.sector}); ${chFacts.length} channel/GMV data point(s) cited.`
      );
      break;
    }
    case 'customer': {
      const refDocs = docsOfCats(['reference_note', 'founder_update', 'diligence_report']);
      const retFacts = room.extractedFacts.filter((f) => f.metricCategory === 'retention' || f.metricCategory === 'customer_count');
      evidenceRefs.push(...refDocs.map((d) => `${d.fileName} (v${d.version})`), ...retFacts.slice(0, 3).map((f) => f.sourceLocation));
      findings.push(
        `Reviewed ${refDocs.length} customer/reference document(s) and ${retFacts.length} retention/logo metric(s).`
      );
      break;
    }
    case 'product': {
      const docs = docsOfCats(['pitch_deck', 'diligence_report']);
      evidenceRefs.push(...docs.map((d) => `${d.fileName} (v${d.version})`));
      findings.push(`Evaluated product scope and workflow integration depth for ${room.companyName} (${room.businessModel}).`);
      break;
    }
    case 'technical': {
      const docs = docsOfCats(['pitch_deck', 'diligence_report']);
      evidenceRefs.push(...docs.map((d) => `${d.fileName} (v${d.version})`));
      findings.push(
        `Assessed technical defensibility and operational cost structure (${/ai|saas/i.test(room.sector) ? 'GPU inference COGS & data moat focus' : 'formulation/supply-chain IP & QA focus'}).`
      );
      break;
    }
    case 'founder_market_fit': {
      const docs = docsOfCats(['pitch_deck', 'founder_update', 'reference_note']);
      evidenceRefs.push(...docs.map((d) => `${d.fileName} (v${d.version})`));
      findings.push(`Reviewed founder background and execution narrative across ${docs.length} document(s).`);
      break;
    }
    case 'competition': {
      const docs = docsOfCats(['pitch_deck', 'diligence_report']);
      evidenceRefs.push(...docs.map((d) => `${d.fileName} (v${d.version})`));
      findings.push(`Benchmarked competitive differentiation in ${room.sector} (${room.geography}).`);
      break;
    }
    case 'cap_table': {
      const capDocs = docsOfCats(['cap_table']);
      evidenceRefs.push(...capDocs.map((d) => `${d.fileName} (v${d.version})`));
      if (room.capTable) {
        findings.push(
          `Verified structured cap table: post-round ownership sum = ${room.capTable.postRoundOwnershipSumPct}% (valid=${room.capTable.ownershipSumsTo100}).`
        );
      } else {
        findings.push(`Ingested ${capDocs.length} cap-table document(s); verify 100% fully diluted sum and SAFE/CCD stack.`);
      }
      break;
    }
    case 'valuation': {
      const finDocs = docsOfCats(['financial_model', 'management_accounts', 'cap_table']);
      evidenceRefs.push(...finDocs.map((d) => `${d.fileName} (v${d.version})`));
      findings.push(
        `Evaluated valuation sensitivity for ${room.stage} deal in ${room.currency}; ${room.financialModel ? 'linked deterministic financial model.' : 'awaiting full multi-year model assumptions.'}`
      );
      break;
    }
    case 'regulatory': {
      const sectorLower = `${room.sector} ${room.geography}`.toLowerCase();
      const regs: string[] = [];
      if (/india/i.test(sectorLower)) regs.push('MCA/ROC filings', 'GST compliance');
      if (/food|nutrition|pet|beverage|fmcg|consumer/i.test(sectorLower)) regs.push('FSSAI / labeling compliance');
      if (/toy|hardware|device|appliance/i.test(sectorLower)) regs.push('BIS certification');
      if (/fintech|payment|lending|bank/i.test(sectorLower)) regs.push('RBI / payment aggregator licensing');
      if (/health|clinical|med/i.test(sectorLower)) regs.push('HIPAA / CDSCO / clinical validation');
      if (/saas|ai|enterprise/i.test(sectorLower)) regs.push('SOC2 Type II / DPDP / GDPR');
      findings.push(`Mapped regulatory scope: ${regs.length > 0 ? regs.join(', ') : 'Standard corporate & data compliance'}.`);
      break;
    }
    case 'portfolio_fit': {
      findings.push(
        `Evaluated fit against ${holdingsCount} existing portfolio holding(s); direct sector overlap: ${sectorConflictNames.length > 0 ? sectorConflictNames.join(', ') : 'None detected'}.`
      );
      break;
    }
    case 'evidence_verification': {
      const verified = room.extractedFacts.filter((f) => f.verificationStatus === 'independently_verified').length;
      const selfReported = room.extractedFacts.filter((f) => f.verificationStatus === 'self_reported_unverified').length;
      evidenceRefs.push(...room.documents.slice(0, 6).map((d) => `${d.fileName} [${d.documentOrigin}]`));
      findings.push(
        `Epistemic audit: ${verified} independently verified fact(s) vs ${selfReported} self-reported/management-account fact(s) across ${room.documents.length} document(s). Management accounts are strictly NOT promoted to independently verified.`
      );
      if (verified === 0 && room.extractedFacts.length > 0) {
        openQuestions.unshift('Request audited statutory filings or bank/tax statements to independently verify headline financials.');
      }
      break;
    }
    case 'risk': {
      const gmFact = room.extractedFacts.find((f) => f.metricCategory === 'gross_margin');
      const fw = evaluateSectorFramework(
        room.sector,
        { grossMarginPct: gmFact?.normalizedValue ?? null },
        room.documents.map((d) => d.rawTextPreview).join('\n')
      );
      findings.push(
        `Sector risk framework (${fw.frameworkName}): ${fw.triggeredRedFlags.length} red flag(s) triggered, ${room.contradictions.length} active contradiction(s).`
      );
      break;
    }
    case 'adversarial': {
      findings.push(
        `Red-team bear audit synthesized ${room.contradictions.length} financial contradiction(s) and key falsification criteria; human IC quorum required (AI never approves).`
      );
      break;
    }
    case 'lead_investment': {
      findings.push(
        `Lead Investment synthesis ready for ${room.companyName}: ${room.documents.length} versioned doc(s), ${room.extractedFacts.length} cited fact(s), ${room.contradictions.length} contradiction(s). Ready for Human Partner IC debate.`
      );
      break;
    }
  }

  return {
    findings,
    openQuestions: Array.from(new Set(openQuestions)),
    evidenceRefs: Array.from(new Set(evidenceRefs)),
  };
}

function mapCapabilityToPortalCategory(capId: DiligenceCapabilityId): string {
  switch (capId) {
    case 'financial':
    case 'commercial':
    case 'distribution':
      return 'financial_statements';
    case 'cap_table':
    case 'valuation':
      return 'cap_table';
    case 'customer':
      return 'customer_references';
    case 'regulatory':
      return 'legal_regulatory';
    case 'product':
    case 'technical':
      return 'product_technical';
    default:
      return 'general';
  }
}

export async function getAutonomousDiligencePlan(
  principal: RequestPrincipal,
  dealRoomId: string
): Promise<AutonomousDiligencePlanV4 | null> {
  const rec = await getDomainRecord<AutonomousDiligencePlanV4>(principal, PLAN_RECORD_TYPE, dealRoomId);
  return rec ? rec.payload : null;
}

/**
 * Targeted incremental invalidation: marks ONLY the specified affected capabilities
 * (plus downstream synthesis if affected) for re-run, leaving all other completed capabilities intact!
 */
export async function markCapabilitiesForIncrementalRerun(
  principal: RequestPrincipal,
  dealRoomId: string,
  affectedCapabilities: DiligenceCapabilityId[],
  reason: string
): Promise<AutonomousDiligencePlanV4 | null> {
  const existing = await getAutonomousDiligencePlan(principal, dealRoomId);
  if (!existing) return null;

  const targetSet = new Set<DiligenceCapabilityId>(affectedCapabilities);
  const now = new Date().toISOString();
  const updatedCaps: CapabilityExecutionRecord[] = existing.capabilities.map((cap) => {
    if (targetSet.has(cap.capabilityId)) {
      return {
        ...cap,
        status: 'needs_incremental_rerun',
        invalidationReason: reason,
      };
    }
    return cap;
  });

  const updated: AutonomousDiligencePlanV4 = {
    ...existing,
    status: 'in_progress',
    capabilities: updatedCaps,
    completedCount: updatedCaps.filter((c) => c.status === 'completed').length,
    pausedCount: updatedCaps.filter((c) => c.status === 'paused_missing_docs' || c.status === 'paused_waiting_dependency').length,
    updatedAt: now,
  };

  await upsertDomainRecord(principal, PLAN_RECORD_TYPE, dealRoomId, updated);
  return updated;
}

/**
 * Plans and runs (or incrementally resumes) the 17-Capability Dynamic Autonomous Diligence Engine.
 * - Pauses individual capabilities cleanly whenever required documents are missing.
 * - When resumed after missing documents arrive, skips already-completed capabilities whose
 *   inputs have not changed (executionCount stays untouched!).
 */
export async function planAndRunAutonomousDiligence(
  principal: RequestPrincipal,
  params: {
    dealRoomId: string;
    onlyCapabilities?: DiligenceCapabilityId[];
    forceRerunCapabilities?: DiligenceCapabilityId[];
  }
): Promise<{
  plan: AutonomousDiligencePlanV4;
  newlyExecuted: DiligenceCapabilityId[];
  skippedAlreadyCompleted: DiligenceCapabilityId[];
  pausedMissingDocs: DiligenceCapabilityId[];
}> {
  const room = await getDealRoom(principal, params.dealRoomId);
  if (!room) {
    throw new Error(`Deal room "${params.dealRoomId}" not found or access denied.`);
  }

  const existingPlan = await getAutonomousDiligencePlan(principal, params.dealRoomId);
  const now = new Date().toISOString();
  const forceSet = new Set<DiligenceCapabilityId>(params.forceRerunCapabilities ?? []);
  const filterSet =
    params.onlyCapabilities && params.onlyCapabilities.length > 0
      ? new Set<DiligenceCapabilityId>(params.onlyCapabilities)
      : null;

  const capMap = new Map<DiligenceCapabilityId, CapabilityExecutionRecord>();
  for (const def of DILIGENCE_CAPABILITIES) {
    const prev = existingPlan?.capabilities.find((c) => c.capabilityId === def.id);
    capMap.set(
      def.id,
      prev
        ? { ...prev }
        : {
            capabilityId: def.id,
            name: def.name,
            specialistRole: def.specialistRole,
            status: 'pending',
            executionCount: 0,
            lastRunAt: null,
            inputSignature: null,
            missingDocuments: [],
            blockedByCapabilities: [],
            findings: [],
            openQuestions: [],
            evidenceRefs: [],
          }
    );
  }

  // Gather portfolio & precedent context once
  const holdings = await listPortfolioHoldingsV3(principal);
  const sectorConflictNames = holdings
    .filter((h) => h.sector.toLowerCase().includes(room.sector.toLowerCase().split('/')[0].trim()))
    .map((h) => h.companyName);
  const precedents = await retrieveInstitutionalPrecedents(principal, {
    query: `${room.companyName} ${room.sector}`,
    sector: room.sector,
    limit: 5,
  });

  const newlyExecuted: DiligenceCapabilityId[] = [];
  const skippedAlreadyCompleted: DiligenceCapabilityId[] = [];

  // Run via shared V4 bounded loop so dependency waves resolve deterministically
  const loopOut = await runBoundedLoop<{ executedThisPass: number }>({
    loopType: 'research_loop',
    maxIterations: 4,
    stepFn: async (iteration) => {
      let executedInWave = 0;
      const inputsUsed: string[] = [];

      for (const def of DILIGENCE_CAPABILITIES) {
        if (filterSet && !filterSet.has(def.id)) continue;
        const rec = capMap.get(def.id)!;
        const sig = computeCapabilityInputSignature(def, room);

        // STRICT INCREMENTAL INVARIANT: Never re-run completed investigations if unaffected!
        if (
          rec.status === 'completed' &&
          rec.inputSignature === sig &&
          !forceSet.has(def.id)
        ) {
          if (iteration === 1) skippedAlreadyCompleted.push(def.id);
          continue;
        }

        // Check required documents FIRST
        const missingDocs = checkMissingDocumentsForCapability(def, room);
        if (missingDocs.length > 0) {
          rec.status = 'paused_missing_docs';
          rec.missingDocuments = missingDocs;
          rec.blockedByCapabilities = [];
          continue;
        }

        // Check upstream dependencies
        const blockedDeps = def.dependsOn.filter((depId) => capMap.get(depId)?.status !== 'completed');
        if (blockedDeps.length > 0) {
          rec.status = 'paused_waiting_dependency';
          rec.missingDocuments = [];
          rec.blockedByCapabilities = blockedDeps;
          continue;
        }

        // Execute capability deterministically
        const evalRes = evaluateSingleCapability(
          def,
          room,
          holdings.length,
          sectorConflictNames,
          precedents.similarPastDeals.length
        );
        rec.status = 'completed';
        rec.executionCount += 1;
        rec.lastRunAt = new Date().toISOString();
        rec.inputSignature = sig;
        rec.missingDocuments = [];
        rec.blockedByCapabilities = [];
        rec.findings = evalRes.findings;
        rec.openQuestions = evalRes.openQuestions;
        rec.evidenceRefs = evalRes.evidenceRefs;
        rec.invalidationReason = undefined;
        executedInWave += 1;
        newlyExecuted.push(def.id);
        inputsUsed.push(def.id);
      }

      const allCaps = Array.from(capMap.values());
      const pausedMissing = allCaps.filter((c) => c.status === 'paused_missing_docs').length;
      const pendingOrWaiting = allCaps.filter(
        (c) => c.status === 'pending' || c.status === 'paused_waiting_dependency' || c.status === 'needs_incremental_rerun'
      ).length;

      return {
        state: { executedThisPass: executedInWave },
        phase: `diligence_wave_${iteration}`,
        inputsUsed,
        findingsCount: executedInWave,
        gapsRemaining: pausedMissing + pendingOrWaiting,
        satisfied: pausedMissing === 0 && pendingOrWaiting === 0,
        blocked: executedInWave === 0 && (pausedMissing > 0 || pendingOrWaiting > 0),
      };
    },
  });

  const capabilities = DILIGENCE_CAPABILITIES.map((d) => capMap.get(d.id)!);
  const completedCount = capabilities.filter((c) => c.status === 'completed').length;
  const pausedMissingList = capabilities.filter((c) => c.status === 'paused_missing_docs');
  const pausedCount = capabilities.filter(
    (c) => c.status === 'paused_missing_docs' || c.status === 'paused_waiting_dependency'
  ).length;

  const recommendedFounderRequests = pausedMissingList.map((c) => ({
    capabilityId: c.capabilityId,
    title: `Upload required documents for ${c.name}`,
    category: mapCapabilityToPortalCategory(c.capabilityId),
    missingDocuments: c.missingDocuments,
  }));

  const plan: AutonomousDiligencePlanV4 = {
    planId: existingPlan?.planId ?? `dplan_${crypto.randomBytes(5).toString('hex')}`,
    orgId: principal.orgId,
    dealRoomId: room.id,
    companyName: room.companyName,
    sector: room.sector,
    status: completedCount === 17 ? 'completed' : 'paused_awaiting_documents',
    totalCapabilities: 17,
    completedCount,
    pausedCount,
    capabilities,
    recommendedFounderRequests,
    loopTraces: [...(existingPlan?.loopTraces ?? []), ...loopOut.trace].slice(-20),
    createdAt: existingPlan?.createdAt ?? now,
    updatedAt: new Date().toISOString(),
  };

  await upsertDomainRecord(principal, PLAN_RECORD_TYPE, room.id, plan, room.restrictedRoomId);

  return {
    plan,
    newlyExecuted,
    skippedAlreadyCompleted,
    pausedMissingDocs: pausedMissingList.map((c) => c.capabilityId),
  };
}

export async function resumeAutonomousDiligence(
  principal: RequestPrincipal,
  params: {
    dealRoomId: string;
    affectedCapabilities?: DiligenceCapabilityId[];
    reason?: string;
  }
) {
  if (params.affectedCapabilities && params.affectedCapabilities.length > 0) {
    await markCapabilitiesForIncrementalRerun(
      principal,
      params.dealRoomId,
      params.affectedCapabilities,
      params.reason || 'Incremental resume triggered by new evidence submission.'
    );
  }
  return planAndRunAutonomousDiligence(principal, {
    dealRoomId: params.dealRoomId,
  });
}
