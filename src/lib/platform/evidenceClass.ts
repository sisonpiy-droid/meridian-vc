// How far a figure can be trusted, given the kind of document it came from. No server code: used in the browser too.

export type EpistemicClassV4 =
  | 'independently_verified_fact'
  | 'primary_source_statement'
  | 'company_reported_information'
  | 'founder_reported_information'
  | 'secondary_estimate'
  | 'analytical_inference'
  | 'user_provided_assumption'
  | 'hypothetical_scenario'
  | 'unknown_information';

export type ExtractionAccuracy = 'high' | 'medium' | 'low' | 'not_applicable';

export type VerificationStatus =
  | 'independently_verified'
  | 'corroborated_multiple_primary'
  | 'unverified_extracted'
  | 'self_reported_unverified'
  | 'disputed_contradicted'
  | 'unknown';

export function classifyExtractedDocumentEvidence(params: {
  documentOrigin:
    | 'audited_statutory_filing'
    | 'bank_statement_or_tax_registry'
    | 'third_party_customer_evidence'
    | 'management_accounts_pnl'
    | 'founder_spreadsheet'
    | 'pitch_deck'
    | 'market_research_report'
    | 'user_assumption';
  extractionConfidence?: number;
  hasThirdPartyCorroboration?: boolean;
}): {
  epistemicClass: EpistemicClassV4;
  extractionAccuracy: ExtractionAccuracy;
  verificationStatus: VerificationStatus;
  explanation: string;
} {
  const conf = params.extractionConfidence ?? 0.9;
  const extractionAccuracy: ExtractionAccuracy =
    conf >= 0.85 ? 'high' : conf >= 0.6 ? 'medium' : 'low';

  if (
    params.documentOrigin === 'audited_statutory_filing' ||
    params.documentOrigin === 'bank_statement_or_tax_registry'
  ) {
    return {
      epistemicClass: 'independently_verified_fact',
      extractionAccuracy,
      verificationStatus: 'independently_verified',
      explanation: 'Backed by third-party audited statutory or bank/tax registry record.',
    };
  }
  if (params.documentOrigin === 'third_party_customer_evidence') {
    return {
      epistemicClass: 'primary_source_statement',
      extractionAccuracy,
      verificationStatus: params.hasThirdPartyCorroboration
        ? 'corroborated_multiple_primary'
        : 'unverified_extracted',
      explanation: 'Direct primary-source customer or counterparty statement.',
    };
  }
  if (params.documentOrigin === 'management_accounts_pnl') {
    return {
      epistemicClass: 'company_reported_information',
      extractionAccuracy,
      verificationStatus: 'self_reported_unverified',
      explanation:
        'Extracted accurately from company management accounts; remains company-reported until reconciled against audited filings or bank statements.',
    };
  }
  if (params.documentOrigin === 'founder_spreadsheet' || params.documentOrigin === 'pitch_deck') {
    return {
      epistemicClass: 'founder_reported_information',
      extractionAccuracy,
      verificationStatus: 'self_reported_unverified',
      explanation:
        'Extracted from founder-supplied spreadsheet or deck; extraction accuracy does not equal independent verification.',
    };
  }
  if (params.documentOrigin === 'market_research_report') {
    return {
      epistemicClass: 'secondary_estimate',
      extractionAccuracy,
      verificationStatus: 'unverified_extracted',
      explanation: 'Secondary market estimate; requires primary or bottom-up triangulation.',
    };
  }
  return {
    epistemicClass: 'user_provided_assumption',
    extractionAccuracy: 'not_applicable',
    verificationStatus: 'unknown',
    explanation: 'Explicit user-supplied modelling assumption.',
  };
}
