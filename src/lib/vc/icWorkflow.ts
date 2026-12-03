// MeridianVC — Project Ascension V3
// Fund-Specific Human IC Workflow & Section-Based Editable Investment Memo Studio
// GOVERNANCE INVARIANT:
//   - AI agents may ONLY generate clearly badged "AI-Simulated IC Perspectives" (isSimulated: true, canCastBindingVote: false).
//   - AI NEVER autonomously approves or commits investments.
//   - Only authorised, non-recused human IC roster members may cast binding votes & record decisions.

import crypto from 'node:crypto';
import { callGoogleViaOpenRouter, isOpenRouterConfigured, VERIFIED_GOOGLE_MODELS } from '@/lib/platform/openrouter';
import type { DealDocCategory, ExtractedDocumentFact } from './documentIngestor';
import type { ContradictionItem } from './contradictionEngine';

export type IcStageId =
  | 'intake'
  | 'diligence'
  | 'memo_draft'
  | 'partner_review'
  | 'ic_voting'
  | 'decided';

export type HumanIcVoteValue = 'approve' | 'conditional' | 'reject' | 'abstain';

export type FinalIcDecisionValue = 'APPROVE' | 'CONDITIONAL' | 'REJECT' | 'DEFER';

export interface IcRosterMember {
  id: string;
  userId?: string;
  email: string;
  name: string;
  role: string;
  votingWeight: number;
  canVeto: boolean;
}

export interface FundIcPolicy {
  orgId: string;
  fundName: string;
  icRoster: IcRosterMember[];
  quorumRequiredCount: number; // Minimum eligible non-recused human IC votes required
  approvalThresholdPct: number; // % of non-abstain votes (e.g. 60% or 67% or 100%)
  allowConflictRecusal: boolean;
  requiredDocCategories: DealDocCategory[];
  stages: IcStageId[];
  aiAutonomousApprovalPermitted: false; // Hardcoded immutable governance rule
  updatedBy: string;
  updatedAt: string;
}

export type EditableMemoSectionKey =
  | 'executive_summary'
  | 'market_and_tam'
  | 'business_model_unit_econ'
  | 'financials_and_reconciliation'
  | 'cap_table_and_deal_terms'
  | 'competitive_moat'
  | 'risks_and_contradictions'
  | 'diligence_plan_and_recommendation';

export interface EditableMemoSection {
  id: EditableMemoSectionKey;
  title: string;
  content: string;
  citedLocations: string[];
  version: number;
  lastEditedBy: string;
  lastEditedAt: string;
  editHistory: Array<{
    version: number;
    editedBy: string;
    editedAt: string;
    note?: string;
  }>;
}

export interface PartnerReviewComment {
  id: string;
  sectionId?: EditableMemoSectionKey;
  authorEmail: string;
  authorName: string;
  comment: string;
  kind: 'comment' | 'change_request' | 'resolved';
  createdAt: string;
}

export interface ConflictRecusalRecord {
  memberEmail: string;
  memberName: string;
  reason: string;
  recordedAt: string;
}

export interface HumanIcVoteRecord {
  id: string;
  memberEmail: string;
  memberName: string;
  memberRole: string;
  votingWeight: number;
  vote: HumanIcVoteValue;
  rationale: string;
  conditions?: string[];
  castAt: string;
}

export interface AiSimulatedIcPerspective {
  id: string;
  badge: 'AI-Simulated IC Perspective (Non-Binding — Cannot Vote or Approve)';
  isSimulated: true;
  canCastBindingVote: false;
  lensName: string;
  stanceSummary: string;
  keyArguments: string[];
  openQuestions: string[];
  citedLocations: string[];
  generatedByModel: string;
  generatedAt: string;
}

export interface IcWorkflowAuditEntry {
  id: string;
  timestamp: string;
  actorEmail: string;
  actorName: string;
  action: string;
  details: string;
}

export interface DealIcWorkflowState {
  dealRoomId: string;
  companyName: string;
  stage: IcStageId;
  memoSections: EditableMemoSection[];
  submittedBy?: string;
  submittedAt?: string;
  comments: PartnerReviewComment[];
  changeRequestsOpen: number;
  recusals: ConflictRecusalRecord[];
  humanVotes: HumanIcVoteRecord[];
  aiSimulatedPerspectives: AiSimulatedIcPerspective[];
  quorumStatus: {
    eligibleVotersCount: number;
    recusedCount: number;
    votesCastCount: number;
    quorumRequiredCount: number;
    quorumMet: boolean;
    approveWeightedPct: number;
    vetoTriggered: boolean;
  };
  finalDecision?: {
    decision: FinalIcDecisionValue;
    decidedBy: string;
    decidedAt: string;
    rationale: string;
    conditions: string[];
    humanVotesCount: number;
    quorumVerified: boolean;
  };
  auditLog: IcWorkflowAuditEntry[];
  updatedAt: string;
}

export function createDefaultFundIcPolicy(
  orgId: string,
  fundName: string,
  creator: { userId: string; email: string; displayName: string }
): FundIcPolicy {
  return {
    orgId,
    fundName,
    icRoster: [
      {
        id: `icm_${crypto.randomBytes(4).toString('hex')}`,
        userId: creator.userId,
        email: creator.email,
        name: creator.displayName,
        role: 'Managing Partner',
        votingWeight: 1,
        canVeto: true,
      },
    ],
    quorumRequiredCount: 1,
    approvalThresholdPct: 60,
    allowConflictRecusal: true,
    requiredDocCategories: ['pitch_deck', 'financial_model'],
    stages: ['intake', 'diligence', 'memo_draft', 'partner_review', 'ic_voting', 'decided'],
    aiAutonomousApprovalPermitted: false,
    updatedBy: creator.email,
    updatedAt: new Date().toISOString(),
  };
}

export function buildInitialMemoSections(params: {
  companyName: string;
  sector: string;
  stage: string;
  currency: 'USD' | 'INR';
  facts: ExtractedDocumentFact[];
  contradictions: ContradictionItem[];
  authorEmail: string;
}): EditableMemoSection[] {
  const now = new Date().toISOString();
  const topFacts = params.facts.slice(0, 12);
  const factLines =
    topFacts.length > 0
      ? topFacts.map((f) => `- **${f.metricLabel}**: ${f.rawQuote} _(${f.sourceLocation})_`).join('\n')
      : '- No extracted document metrics yet. Upload pitch deck and financial model to populate verified figures.';
  const conflictLines =
    params.contradictions.length > 0
      ? params.contradictions
          .map(
            (c) =>
              `- **[${c.materiality.toUpperCase()}] ${c.metricLabel}**: ${c.claimA.rawValueFormatted} (${c.claimA.sourceLocation}) vs ${c.claimB.rawValueFormatted} (${c.claimB.sourceLocation}) — Delta: ${c.quantitativeDelta.summary} [Status: ${c.resolution.status}]`
          )
          .join('\n')
      : '- No cross-document contradictions detected across currently uploaded files.';

  const cited = [...new Set(topFacts.map((f) => f.sourceLocation))];

  const defs: Array<{ id: EditableMemoSectionKey; title: string; content: string; citations: string[] }> = [
    {
      id: 'executive_summary',
      title: '1. Executive Summary & Investment Thesis',
      content: `Company: ${params.companyName} (${params.sector}, ${params.stage}, Reporting Currency: ${params.currency}).\n\nSummary grounded strictly in uploaded deal-room documents. Binding investment decisions require formal human Investment Committee review and vote.`,
      citations: cited.slice(0, 4),
    },
    {
      id: 'market_and_tam',
      title: '2. Market Structure & Bottom-Up Sizing',
      content: `Verify bottom-up addressable buyer count × realized ACV/AOV before accepting top-down market claims. Document any regional pricing-wall constraints and channel concentration risks.`,
      citations: [],
    },
    {
      id: 'business_model_unit_econ',
      title: '3. Business Model & Unit Economics',
      content: `Extracted metrics from deal-room files:\n${factLines}`,
      citations: cited,
    },
    {
      id: 'financials_and_reconciliation',
      title: '4. Financial Performance & Deck-vs-P&L Reconciliation',
      content: `Cross-document financial reconciliation audit:\n${conflictLines}`,
      citations: params.contradictions.flatMap((c) => [c.claimA.sourceLocation, c.claimB.sourceLocation]),
    },
    {
      id: 'cap_table_and_deal_terms',
      title: '5. Cap Table, SAFEs & Proposed Round Structure',
      content: `Confirm 100% pre-round ownership reconciliation, SAFE/convertible note conversion caps, ESOP top-up mechanics, and liquidation preference stack with legal counsel.`,
      citations: [],
    },
    {
      id: 'competitive_moat',
      title: '6. Competitive Landscape & Defensibility',
      content: `Evaluate verifiable switching costs, proprietary formulations/IP, distribution lock-in, or workflow data network effects. Strip unsubstantiated pitch buzzwords.`,
      citations: [],
    },
    {
      id: 'risks_and_contradictions',
      title: '7. Key Risks, Contradictions & Falsification Conditions',
      content: `Open diligence risks and contradictions requiring written founder reconciliation prior to IC vote:\n${conflictLines}`,
      citations: params.contradictions.map((c) => c.claimB.sourceLocation),
    },
    {
      id: 'diligence_plan_and_recommendation',
      title: '8. Diligence Action Plan & Human IC Recommendation',
      content: `Pending human IC partner review and quorum vote. Complete customer references, audited financial verification, and cap-table legal sign-off.`,
      citations: [],
    },
  ];

  return defs.map((d) => ({
    id: d.id,
    title: d.title,
    content: d.content,
    citedLocations: [...new Set(d.citations)],
    version: 1,
    lastEditedBy: params.authorEmail,
    lastEditedAt: now,
    editHistory: [{ version: 1, editedBy: params.authorEmail, editedAt: now, note: 'Initial draft generated from deal-room facts' }],
  }));
}

export function computeQuorumStatus(
  policy: FundIcPolicy,
  recusals: ConflictRecusalRecord[],
  humanVotes: HumanIcVoteRecord[]
): DealIcWorkflowState['quorumStatus'] {
  const recusedEmails = new Set(recusals.map((r) => r.memberEmail.toLowerCase()));
  const eligibleRoster = policy.icRoster.filter(
    (m) => !recusedEmails.has(m.email.toLowerCase())
  );
  const eligibleVotersCount = eligibleRoster.length;

  // Count only votes from eligible non-recused human members
  const validVotes = humanVotes.filter((v) => !recusedEmails.has(v.memberEmail.toLowerCase()));
  const effectiveQuorumRequired = Math.min(
    Math.max(1, policy.quorumRequiredCount),
    Math.max(1, eligibleVotersCount)
  );
  const quorumMet = eligibleVotersCount > 0 && validVotes.length >= effectiveQuorumRequired;

  const nonAbstain = validVotes.filter((v) => v.vote !== 'abstain');
  const totalWeight = nonAbstain.reduce((s, v) => s + Math.max(1, v.votingWeight), 0);
  const approveWeight = nonAbstain
    .filter((v) => v.vote === 'approve')
    .reduce((s, v) => s + Math.max(1, v.votingWeight), 0);
  const approveWeightedPct =
    totalWeight > 0 ? Math.round((approveWeight / totalWeight) * 1000) / 10 : 0;

  const vetoEmails = new Set(
    eligibleRoster.filter((m) => m.canVeto).map((m) => m.email.toLowerCase())
  );
  const vetoTriggered = validVotes.some(
    (v) => v.vote === 'reject' && vetoEmails.has(v.memberEmail.toLowerCase())
  );

  return {
    eligibleVotersCount,
    recusedCount: recusals.length,
    votesCastCount: validVotes.length,
    quorumRequiredCount: effectiveQuorumRequired,
    quorumMet,
    approveWeightedPct,
    vetoTriggered,
  };
}

export async function generateAiSimulatedIcPerspectives(params: {
  companyName: string;
  sector: string;
  facts: ExtractedDocumentFact[];
  contradictions: ContradictionItem[];
  precedentNotes?: string[];
  enableLiveLlm?: boolean;
}): Promise<AiSimulatedIcPerspective[]> {
  const now = new Date().toISOString();
  const openCritical = params.contradictions.filter(
    (c) => c.resolution.status === 'open' && (c.materiality === 'critical' || c.materiality === 'high')
  );
  const cited = [...new Set(params.facts.slice(0, 6).map((f) => f.sourceLocation))];

  let modelTag = 'deterministic-vc-ic-simulator-v3';
  let llmBearExtra = '';

  if (params.enableLiveLlm !== false && isOpenRouterConfigured()) {
    const res = await callGoogleViaOpenRouter({
      model: VERIFIED_GOOGLE_MODELS.default,
      systemPrompt:
        'You are providing a NON-BINDING AI-Simulated Bear IC Perspective for a human Venture Capital Investment Committee. Give 2 crisp sentences highlighting the sharpest diligence risk based ONLY on the facts supplied. Never vote or approve.',
      userPrompt: `Company: ${params.companyName} (${params.sector}). Facts: ${params.facts.slice(0, 5).map((f) => `${f.metricLabel}=${f.rawQuote} (${f.sourceLocation})`).join('; ') || 'None'}. Contradictions: ${openCritical.map((c) => `${c.metricLabel}: ${c.quantitativeDelta.summary}`).join('; ') || 'None'}.`,
      maxTokens: 160,
      temperature: 0.15,
      timeoutMs: 8000,
    });
    if (res.ok && res.text) {
      llmBearExtra = res.text.trim();
      modelTag = `openrouter:${res.modelUsed}`;
    }
  }

  const badge = 'AI-Simulated IC Perspective (Non-Binding — Cannot Vote or Approve)' as const;

  return [
    {
      id: `sim_bull_${crypto.randomBytes(3).toString('hex')}`,
      badge,
      isSimulated: true,
      canCastBindingVote: false,
      lensName: 'Simulated Deal Champion (Upside Lens)',
      stanceSummary: `Evaluates category leadership potential and compounding upside for ${params.companyName} in ${params.sector}, strictly conditional on resolving open data-room items.`,
      keyArguments: [
        params.facts.length > 0
          ? `${params.facts.length} structured metric(s) extracted with verbatim page/cell citations across uploaded deal documents.`
          : 'Early-stage deal room initialized; awaiting primary traction and cohort files to underwrite upside case.',
        `Sector focus (${params.sector}) merits bottom-up cohort and distribution diligence if unit economics hold after reconciliation.`,
      ],
      openQuestions: [
        'Which single distribution channel or repeat-retention mechanic drives compounding organic growth without paid-acquisition drag?',
      ],
      citedLocations: cited.slice(0, 3),
      generatedByModel: modelTag,
      generatedAt: now,
    },
    {
      id: `sim_bear_${crypto.randomBytes(3).toString('hex')}`,
      badge,
      isSimulated: true,
      canCastBindingVote: false,
      lensName: 'Simulated Skeptical Bear (Pre-Mortem Lens)',
      stanceSummary:
        openCritical.length > 0
          ? `Flags ${openCritical.length} unresolved high/critical Deck-vs-P&L contradiction(s) as primary pre-mortem failure triggers.`
          : 'Tests fragility of gross margins, customer concentration, and capital efficiency under slower growth.',
      keyArguments: [
        ...(openCritical.length > 0
          ? openCritical.slice(0, 2).map(
              (c) =>
                `Unresolved ${c.materiality.toUpperCase()} variance on ${c.metricLabel}: ${c.quantitativeDelta.summary} (${c.claimA.sourceLocation} vs ${c.claimB.sourceLocation}).`
            )
          : ['Require independent verification of P&L COGS, bank cash balance, and cohort retention before binding vote.']),
        ...(llmBearExtra ? [llmBearExtra] : []),
        ...(params.precedentNotes && params.precedentNotes.length > 0
          ? [`Institutional memory alert: ${params.precedentNotes[0]}`]
          : []),
      ],
      openQuestions:
        openCritical.length > 0
          ? openCritical.slice(0, 2).map((c) => c.investigationPrompt)
          : ['What falsification threshold in the next 2 quarters would prove the core investment thesis wrong?'],
      citedLocations: openCritical.flatMap((c) => [c.claimA.sourceLocation, c.claimB.sourceLocation]).slice(0, 4),
      generatedByModel: modelTag,
      generatedAt: now,
    },
    {
      id: `sim_econ_${crypto.randomBytes(3).toString('hex')}`,
      badge,
      isSimulated: true,
      canCastBindingVote: false,
      lensName: 'Simulated Fund Economist (Ownership & Downside Lens)',
      stanceSummary:
        'Audits entry ownership, future round dilution, cap-table liquidation overhang, and realistic exit multiple needed to move fund TVPI.',
      keyArguments: [
        'Verify 100% cap-table share reconciliation and SAFE conversion caps prior to pricing.',
        'Stress-test follow-on reserve requirement assuming 30–40% cumulative dilution through exit.',
      ],
      openQuestions: [
        'Does our entry ownership + reserve plan support a meaningful fund-level return under median sector exit multiples?',
      ],
      citedLocations: cited.slice(0, 2),
      generatedByModel: modelTag,
      generatedAt: now,
    },
  ];
}

export function createInitialIcWorkflowState(params: {
  dealRoomId: string;
  companyName: string;
  sector: string;
  stage: string;
  currency: 'USD' | 'INR';
  policy: FundIcPolicy;
  facts: ExtractedDocumentFact[];
  contradictions: ContradictionItem[];
  authorEmail: string;
}): DealIcWorkflowState {
  const now = new Date().toISOString();
  const sections = buildInitialMemoSections({
    companyName: params.companyName,
    sector: params.sector,
    stage: params.stage,
    currency: params.currency,
    facts: params.facts,
    contradictions: params.contradictions,
    authorEmail: params.authorEmail,
  });

  return {
    dealRoomId: params.dealRoomId,
    companyName: params.companyName,
    stage: 'memo_draft',
    memoSections: sections,
    comments: [],
    changeRequestsOpen: 0,
    recusals: [],
    humanVotes: [],
    aiSimulatedPerspectives: [],
    quorumStatus: computeQuorumStatus(params.policy, [], []),
    auditLog: [
      {
        id: `ica_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        actorEmail: params.authorEmail,
        actorName: params.authorEmail,
        action: 'ic_workflow.initialized',
        details: `Initialized editable IC memo (${sections.length} sections) and human voting workflow.`,
      },
    ],
    updatedAt: now,
  };
}

export function applyEditMemoSection(
  workflow: DealIcWorkflowState,
  input: { sectionId: EditableMemoSectionKey; content: string; actorEmail: string; actorName: string; note?: string }
): DealIcWorkflowState {
  const now = new Date().toISOString();
  const nextSections = workflow.memoSections.map((sec) => {
    if (sec.id !== input.sectionId) return sec;
    const nextVersion = sec.version + 1;
    return {
      ...sec,
      content: input.content,
      version: nextVersion,
      lastEditedBy: input.actorEmail,
      lastEditedAt: now,
      editHistory: [
        { version: nextVersion, editedBy: input.actorEmail, editedAt: now, note: input.note || 'Analyst/Partner edit' },
        ...sec.editHistory,
      ].slice(0, 20),
    };
  });

  return {
    ...workflow,
    memoSections: nextSections,
    auditLog: [
      {
        id: `ica_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        actorEmail: input.actorEmail,
        actorName: input.actorName,
        action: 'ic_memo.section_edited',
        details: `Edited memo section "${input.sectionId}"${input.note ? ` (${input.note})` : ''}.`,
      },
      ...workflow.auditLog,
    ],
    updatedAt: now,
  };
}

export function applySubmitForPartnerReview(
  workflow: DealIcWorkflowState,
  policy: FundIcPolicy,
  uploadedCategories: DealDocCategory[],
  actor: { email: string; name: string }
): { workflow: DealIcWorkflowState; missingRequiredDocs: DealDocCategory[] } {
  const now = new Date().toISOString();
  const present = new Set(uploadedCategories);
  const missingRequiredDocs = policy.requiredDocCategories.filter((cat) => !present.has(cat));

  const next: DealIcWorkflowState = {
    ...workflow,
    stage: 'partner_review',
    submittedBy: actor.email,
    submittedAt: now,
    auditLog: [
      {
        id: `ica_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        actorEmail: actor.email,
        actorName: actor.name,
        action: 'ic_workflow.submitted_for_review',
        details:
          missingRequiredDocs.length > 0
            ? `Submitted memo for partner review (missing required doc categories: ${missingRequiredDocs.join(', ')}).`
            : 'Submitted memo for partner review with all required document categories present.',
      },
      ...workflow.auditLog,
    ],
    updatedAt: now,
  };

  return { workflow: next, missingRequiredDocs };
}

export function applyPartnerCommentOrChangeRequest(
  workflow: DealIcWorkflowState,
  input: {
    sectionId?: EditableMemoSectionKey;
    comment: string;
    kind: 'comment' | 'change_request' | 'resolved';
    actorEmail: string;
    actorName: string;
  }
): DealIcWorkflowState {
  const now = new Date().toISOString();
  const item: PartnerReviewComment = {
    id: `cmt_${crypto.randomBytes(4).toString('hex')}`,
    sectionId: input.sectionId,
    authorEmail: input.actorEmail,
    authorName: input.actorName,
    comment: input.comment.trim(),
    kind: input.kind,
    createdAt: now,
  };
  const nextComments = [item, ...workflow.comments];
  const openReqs = nextComments.filter((c) => c.kind === 'change_request').length;
  const resolvedReqs = nextComments.filter((c) => c.kind === 'resolved').length;
  const changeRequestsOpen = Math.max(0, openReqs - resolvedReqs);
  const nextStage: IcStageId =
    input.kind === 'change_request' ? 'memo_draft' : workflow.stage === 'memo_draft' ? 'partner_review' : workflow.stage;

  return {
    ...workflow,
    stage: nextStage,
    comments: nextComments,
    changeRequestsOpen,
    auditLog: [
      {
        id: `ica_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        actorEmail: input.actorEmail,
        actorName: input.actorName,
        action: input.kind === 'change_request' ? 'ic_workflow.changes_requested' : 'ic_workflow.partner_comment',
        details: `${input.kind === 'change_request' ? 'Requested changes' : 'Commented'}${input.sectionId ? ` on ${input.sectionId}` : ''}: ${input.comment.slice(0, 140)}`,
      },
      ...workflow.auditLog,
    ],
    updatedAt: now,
  };
}

export function applyConflictRecusal(
  workflow: DealIcWorkflowState,
  policy: FundIcPolicy,
  input: { memberEmail: string; memberName: string; reason: string }
): DealIcWorkflowState {
  if (!policy.allowConflictRecusal) {
    throw new Error('Conflict-of-interest recusal is disabled by current fund IC policy.');
  }
  const now = new Date().toISOString();
  const filtered = workflow.recusals.filter(
    (r) => r.memberEmail.toLowerCase() !== input.memberEmail.toLowerCase()
  );
  const recusals = [
    ...filtered,
    { memberEmail: input.memberEmail, memberName: input.memberName, reason: input.reason.trim(), recordedAt: now },
  ];
  // Remove any previously cast vote by the recused member
  const humanVotes = workflow.humanVotes.filter(
    (v) => v.memberEmail.toLowerCase() !== input.memberEmail.toLowerCase()
  );

  return {
    ...workflow,
    recusals,
    humanVotes,
    quorumStatus: computeQuorumStatus(policy, recusals, humanVotes),
    auditLog: [
      {
        id: `ica_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        actorEmail: input.memberEmail,
        actorName: input.memberName,
        action: 'ic_workflow.conflict_recusal',
        details: `Declared conflict-of-interest recusal: ${input.reason.trim()}`,
      },
      ...workflow.auditLog,
    ],
    updatedAt: now,
  };
}

export function applyHumanIcVote(
  workflow: DealIcWorkflowState,
  policy: FundIcPolicy,
  input: {
    memberEmail: string;
    memberName: string;
    actorRole: string;
    vote: HumanIcVoteValue;
    rationale: string;
    conditions?: string[];
  }
): DealIcWorkflowState {
  const emailLower = input.memberEmail.toLowerCase();
  if (workflow.recusals.some((r) => r.memberEmail.toLowerCase() === emailLower)) {
    throw new Error(`CONFLICT_RECUSED: ${input.memberEmail} is recused from this deal and cannot vote.`);
  }
  const rosterMember = policy.icRoster.find((m) => m.email.toLowerCase() === emailLower);
  if (!rosterMember) {
    throw new Error(
      `NOT_ON_IC_ROSTER: Only authorised human IC roster members may cast binding votes (${input.memberEmail} is not on the fund IC roster).`
    );
  }

  const now = new Date().toISOString();
  const voteRecord: HumanIcVoteRecord = {
    id: `vote_${crypto.randomBytes(4).toString('hex')}`,
    memberEmail: rosterMember.email,
    memberName: rosterMember.name || input.memberName,
    memberRole: rosterMember.role,
    votingWeight: rosterMember.votingWeight,
    vote: input.vote,
    rationale: input.rationale.trim(),
    conditions: (input.conditions ?? []).filter(Boolean),
    castAt: now,
  };

  const nextVotes = [
    ...workflow.humanVotes.filter((v) => v.memberEmail.toLowerCase() !== emailLower),
    voteRecord,
  ];
  const quorumStatus = computeQuorumStatus(policy, workflow.recusals, nextVotes);

  return {
    ...workflow,
    stage: workflow.stage === 'decided' ? 'decided' : 'ic_voting',
    humanVotes: nextVotes,
    quorumStatus,
    auditLog: [
      {
        id: `ica_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        actorEmail: rosterMember.email,
        actorName: rosterMember.name,
        action: 'ic_workflow.human_vote_cast',
        details: `Cast binding human IC vote: ${input.vote.toUpperCase()} (weight ${rosterMember.votingWeight}) — "${input.rationale.trim().slice(0, 140)}"`,
      },
      ...workflow.auditLog,
    ],
    updatedAt: now,
  };
}

export function applyRecordHumanDecision(
  workflow: DealIcWorkflowState,
  policy: FundIcPolicy,
  input: {
    decision: FinalIcDecisionValue;
    decidedByEmail: string;
    decidedByName: string;
    rationale: string;
    conditions?: string[];
  }
): DealIcWorkflowState {
  const quorumStatus = computeQuorumStatus(policy, workflow.recusals, workflow.humanVotes);
  if ((input.decision === 'APPROVE' || input.decision === 'CONDITIONAL') && !quorumStatus.quorumMet) {
    throw new Error(
      `QUORUM_NOT_MET: Cannot record ${input.decision} with ${quorumStatus.votesCastCount}/${quorumStatus.quorumRequiredCount} eligible human IC vote(s).`
    );
  }
  if (input.decision === 'APPROVE' && quorumStatus.vetoTriggered) {
    throw new Error('VETO_ACTIVE: A voting IC member with veto power voted REJECT.');
  }
  if (input.decision === 'APPROVE' && quorumStatus.approveWeightedPct < policy.approvalThresholdPct) {
    throw new Error(
      `THRESHOLD_NOT_MET: Weighted human approval is ${quorumStatus.approveWeightedPct}% (policy requires >= ${policy.approvalThresholdPct}%).`
    );
  }

  const now = new Date().toISOString();
  return {
    ...workflow,
    stage: 'decided',
    quorumStatus,
    finalDecision: {
      decision: input.decision,
      decidedBy: input.decidedByEmail,
      decidedAt: now,
      rationale: input.rationale.trim(),
      conditions: (input.conditions ?? []).filter(Boolean),
      humanVotesCount: quorumStatus.votesCastCount,
      quorumVerified: quorumStatus.quorumMet,
    },
    auditLog: [
      {
        id: `ica_${crypto.randomBytes(4).toString('hex')}`,
        timestamp: now,
        actorEmail: input.decidedByEmail,
        actorName: input.decidedByName,
        action: 'ic_workflow.final_human_decision_recorded',
        details: `Recorded binding human IC decision: ${input.decision} (${quorumStatus.votesCastCount}/${quorumStatus.eligibleVotersCount} votes, ${quorumStatus.approveWeightedPct}% weighted approval).`,
      },
      ...workflow.auditLog,
    ],
    updatedAt: now,
  };
}
