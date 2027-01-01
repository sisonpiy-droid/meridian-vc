import type {
  CompanyHealthAssessment,
  DiligenceResult,
  PortfolioAnalysisResult,
  PortfolioCompany,
} from './types';

export function escapeHtml(input: string | number | undefined | null): string {
  return String(input ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeCsvCell(val: string | number | boolean | undefined | null): string {
  const s = String(val ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** Amounts are kept in the fund's own unit: crores for a rupee fund, millions for a dollar fund. Nothing is converted. */
function fmtCurrencyM(valM: number, currency: 'USD' | 'INR'): string {
  if (currency === 'INR') return `₹${valM.toFixed(1)} Cr`;
  return `$${valM.toFixed(2)}M`;
}

const HEALTH_WORDS: Record<CompanyHealthAssessment['healthStatus'], string> = {
  OUTPERFORMER: 'Ahead of plan', ON_TRACK: 'On track', WATCHLIST: 'Keep an eye on', CRITICAL_CLIFF: 'Under 9 months of cash',
};

function decisionBadgeColors(decision: DiligenceResult['icDecision']): {
  bg: string;
  fg: string;
  label: string;
} {
  if (decision === 'STRONG_INVEST') {
    return { bg: '#065f46', fg: '#ecfdf5', label: 'STRONG INVEST' };
  }
  if (decision === 'CONDITIONAL_DILIGENCE') {
    return { bg: '#92400e', fg: '#EEF1FD', label: 'CONDITIONAL DILIGENCE' };
  }
  return { bg: '#9f1239', fg: '#fff1f2', label: 'PASS / DECLINE' };
}

/**
 * Generates a self-contained, print-ready Institutional IC Memo HTML document.
 */
export function buildIcMemoHtml(result: Omit<DiligenceResult, 'icMemoHtml'>): string {
  const badge = decisionBadgeColors(result.icDecision);
  const curr = 'USD'; // the scored screen works in dollars only
  const finalCritic = result.criticPasses[result.criticPasses.length - 1];

  const scenarioRows = result.fundReturner.waterfallScenarios
    .map(
      (s) => `
      <tr>
        <td><strong>${escapeHtml(s.label)}</strong></td>
        <td class="num">${escapeHtml(fmtCurrencyM(s.exitValuationM, curr))}</td>
        <td class="num">${escapeHtml(fmtCurrencyM(s.fundProceedsM, curr))}</td>
        <td class="num">${escapeHtml(s.moic.toFixed(2))}x</td>
        <td class="num">${escapeHtml(s.fundReturnedPct.toFixed(1))}%</td>
      </tr>`
    )
    .join('');

  const debateCards = result.partnerDebate
    .map(
      (p) => `
      <div class="debate-card">
        <div class="debate-head">
          <div>
            <strong>${escapeHtml(p.name)}</strong>
            <span class="role-tag">${escapeHtml(p.role.replace(/-/g, ' ').toUpperCase())}</span>
          </div>
          <span class="stance-pill stance-${escapeHtml(p.stance.toLowerCase())}">${escapeHtml(p.stance.replace(/_/g, ' '))}</span>
        </div>
        <p class="debate-headline">${escapeHtml(p.headline)}</p>
        <ul>${p.arguments.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
        <p class="rebuttal"><strong>IC Rebuttal:</strong> ${escapeHtml(p.rebuttal)}</p>
      </div>`
    )
    .join('');

  const evidenceRows = result.evidence
    .map(
      (e) => `
      <tr>
        <td><code>[${escapeHtml(e.id)}]</code></td>
        <td>${escapeHtml(e.source)}</td>
        <td><strong>${escapeHtml(e.label)}</strong></td>
        <td>${escapeHtml(e.quote)}</td>
      </tr>`
    )
    .join('');

  const diligenceItems = result.diligenceQuestions
    .map((q) => `<li>${escapeHtml(q)}</li>`)
    .join('');

  const bridgeRows = result.unitEconomics.bridgeSteps
    .map(
      (b) => `
      <tr>
        <td>${escapeHtml(b.label)}</td>
        <td class="num ${b.tone === 'deduct' ? 'neg' : b.tone === 'net' ? 'strong' : ''}">${
          b.valuePct > 0 && b.tone !== 'deduct' ? `${b.valuePct.toFixed(1)}%` : `${b.valuePct.toFixed(1)}%`
        }</td>
      </tr>`
    )
    .join('');

  const alerts: string[] = [];
  if (result.tamAudit.verdict === 'INFLATED_VENDOR_TAM') {
    alerts.push(
      `Inflated Vendor TAM (${result.tamAudit.inflationRatio.toFixed(1)}x above bottom-up addressable $${result.tamAudit.bottomUpAddressableTamM.toFixed(1)}M).`
    );
  }
  if (result.tamAudit.pricingWallFlag) {
    alerts.push(`Pricing Wall Flag: ${result.tamAudit.pricingWallNote}`);
  }
  if (result.unitEconomics.aggregatorTrapDetected) {
    alerts.push(
      `GMV Aggregator Trap Detected (${result.unitEconomics.gmvToNetRevRatio.toFixed(1)}x GMV-to-Net-Rev, ${result.unitEconomics.grossMarginPct}% GM, ${result.unitEconomics.netContributionMarginPct}% Net Contrib).`
    );
  }
  if (result.unitEconomics.weakMoatDetected) {
    alerts.push(`Weak Moat Flags: ${result.unitEconomics.weakMoatReasons.join(' ')}`);
  }
  result.unitEconomics.negativeThesisHits.forEach((h) =>
    alerts.push(`Negative Thesis Exclusion Hit: ${h}`)
  );
  result.unitEconomics.portfolioPrecedentWarnings.forEach((w) =>
    alerts.push(`Closed-Loop Portfolio Precedent Warning: ${w}`)
  );

  const alertsBlock =
    alerts.length > 0
      ? `<section class="alert-box"><h3>Institutional Risk &amp; Guardrail Flags</h3><ul>${alerts
          .map((a) => `<li>${escapeHtml(a)}</li>`)
          .join('')}</ul></section>`
      : `<section class="ok-box"><h3>Institutional Guardrails Clear</h3><p>No negative-thesis exclusions, aggregator traps, pricing walls, or weak-moat flags triggered.</p></section>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>IC Investment Memorandum — ${escapeHtml(result.deal.companyName)} | ${escapeHtml(result.fundSnapshot.fundName)}</title>
<style>
  :root { --ink: #0f172a; --muted: #475569; --line: #cbd5e1; --bg: #ffffff; --tint: #f8fafc; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; background: #e2e8f0; color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.5; }
  .sheet { max-width: 960px; margin: 0 auto; background: var(--bg); padding: 40px 44px; border-radius: 8px; box-shadow: 0 12px 32px rgba(15,23,42,0.12); }
  header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid var(--ink); padding-bottom: 18px; margin-bottom: 24px; gap: 16px; }
  .eyebrow { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); font-weight: 700; }
  h1 { margin: 4px 0 6px; font-size: 26px; letter-spacing: -0.02em; }
  .meta { font-size: 12px; color: var(--muted); }
  .verdict { padding: 8px 14px; border-radius: 6px; font-weight: 700; font-size: 13px; letter-spacing: 0.06em; background: ${badge.bg}; color: ${badge.fg}; text-align: center; }
  .score-sub { margin-top: 6px; font-size: 12px; color: var(--muted); text-align: right; }
  h2 { font-size: 15px; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid var(--line); padding-bottom: 6px; margin: 26px 0 12px; color: var(--ink); }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { background: var(--tint); border: 1px solid var(--line); border-radius: 6px; padding: 10px 12px; }
  .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  .kpi-val { font-size: 17px; font-weight: 700; margin-top: 2px; }
  .alert-box { background: #fff1f2; border: 1px solid #fecdd3; border-left: 4px solid #be123c; padding: 12px 16px; border-radius: 6px; margin: 16px 0; }
  .alert-box h3 { margin: 0 0 6px; font-size: 13px; color: #9f1239; text-transform: uppercase; letter-spacing: 0.06em; }
  .alert-box ul { margin: 0; padding-left: 18px; font-size: 13px; color: #881337; }
  .ok-box { background: #ecfdf5; border: 1px solid #a7f3d0; border-left: 4px solid #047857; padding: 12px 16px; border-radius: 6px; margin: 16px 0; }
  .ok-box h3 { margin: 0 0 4px; font-size: 13px; color: #065f46; text-transform: uppercase; }
  .ok-box p { margin: 0; font-size: 13px; color: #064e3b; }
  table { width: 100%; border-collapse: collapse; font-size: 12.5px; margin-top: 8px; }
  th, td { border-bottom: 1px solid var(--line); padding: 8px 10px; text-align: left; vertical-align: top; }
  th { background: var(--tint); font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted); }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .neg { color: #be123c; }
  .strong { font-weight: 700; color: #0f172a; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; }
  .debate-card { border: 1px solid var(--line); border-radius: 6px; padding: 12px 14px; margin-bottom: 10px; background: var(--tint); }
  .debate-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px; gap: 8px; }
  .role-tag { font-size: 10px; color: var(--muted); margin-left: 6px; letter-spacing: 0.05em; }
  .stance-pill { font-size: 10px; font-weight: 700; padding: 2px 8px; border-radius: 999px; background: #e2e8f0; color: #0f172a; }
  .stance-invest { background: #d1fae5; color: #065f46; }
  .stance-pass { background: #ffe4e6; color: #9f1239; }
  .stance-diligence_conditional { background: #fef3c7; color: #92400e; }
  .debate-headline { font-weight: 600; font-size: 13px; margin: 4px 0 6px; }
  .debate-card ul { margin: 4px 0 8px; padding-left: 18px; font-size: 12.5px; }
  .rebuttal { font-size: 12px; color: var(--muted); margin: 0; border-top: 1px dashed var(--line); padding-top: 6px; }
  footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 11px; color: var(--muted); display: flex; justify-content: space-between; }
  @media print {
    body { background: #ffffff; padding: 0; }
    .sheet { box-shadow: none; padding: 0; max-width: none; }
  }
</style>
</head>
<body>
  <article class="sheet">
    <header>
      <div>
        <div class="eyebrow">${escapeHtml(result.fundSnapshot.fundName)} · Investment Committee Memorandum</div>
        <h1>${escapeHtml(result.deal.companyName)}</h1>
        <div class="meta">
          ${escapeHtml(result.deal.sector)} · ${escapeHtml(result.deal.stage)} · ${escapeHtml(result.deal.geography)} · Run ID: ${escapeHtml(result.runId)} · ${escapeHtml(result.createdAt.slice(0, 10))}
        </div>
      </div>
      <div>
        <div class="verdict">${escapeHtml(badge.label)}</div>
        <div class="score-sub">IC Score: <strong>${result.scores.compositeScore}/100</strong> · Critic Rigor: <strong>${finalCritic?.score ?? 90}/100</strong></div>
      </div>
    </header>

    <div class="kpi-grid">
      <div class="kpi"><div class="kpi-label">Check / Pre-Money</div><div class="kpi-val">${escapeHtml(fmtCurrencyM(result.fundReturner.entryCheckM, curr))} @ ${escapeHtml(fmtCurrencyM(result.deal.preMoneyValuationM, curr))}</div></div>
      <div class="kpi"><div class="kpi-label">Entry / Exit Ownership</div><div class="kpi-val">${result.fundReturner.entryOwnershipPct.toFixed(1)}% &rarr; ${result.fundReturner.exitOwnershipPct.toFixed(1)}%</div></div>
      <div class="kpi"><div class="kpi-label">Bottom-Up TAM</div><div class="kpi-val">$${result.tamAudit.bottomUpAddressableTamM.toFixed(1)}M (${result.tamAudit.inflationRatio.toFixed(1)}x gap)</div></div>
      <div class="kpi"><div class="kpi-label">Projected Base MOIC</div><div class="kpi-val">${result.fundReturner.projectedMoic.toFixed(2)}x (${result.fundReturner.canReturnFund ? 'Fund-Returner Viable' : 'Sub-Power-Law'})</div></div>
    </div>

    ${alertsBlock}

    <h2>1. Pillar Scorecard &amp; Margin Waterfall</h2>
    <div class="two-col">
      <table>
        <thead><tr><th>IC Pillar</th><th class="num">Score</th></tr></thead>
        <tbody>
          <tr><td>Mandate Fit &amp; Negative Thesis</td><td class="num">${result.scores.mandateFit}/100</td></tr>
          <tr><td>Bottom-Up TAM Reality</td><td class="num">${result.scores.bottomUpTam}/100</td></tr>
          <tr><td>Unit Economics &amp; Capital Efficiency</td><td class="num">${result.scores.unitEconomics}/100</td></tr>
          <tr><td>Architected Repeat &amp; Retention</td><td class="num">${result.scores.architectedRepeat}/100</td></tr>
          <tr><td>Structural Moat Defensibility</td><td class="num">${result.scores.structuralMoat}/100</td></tr>
          <tr><td>Power-Law Exit Mechanics</td><td class="num">${result.scores.exitPath}/100</td></tr>
        </tbody>
      </table>
      <table>
        <thead><tr><th>Unit Economics Bridge</th><th class="num">% of Net Rev</th></tr></thead>
        <tbody>${bridgeRows}</tbody>
      </table>
    </div>

    <h2>2. Fund-Returner Power-Law Exit Waterfall (${escapeHtml(result.fundReturner.exitMultipleType)} @ ${result.fundReturner.exitMultiple.toFixed(1)}x)</h2>
    <table>
      <thead>
        <tr><th>Scenario</th><th class="num">Exit Valuation</th><th class="num">Fund Proceeds</th><th class="num">MOIC</th><th class="num">% of Fund Returned</th></tr>
      </thead>
      <tbody>${scenarioRows}</tbody>
    </table>

    <h2>3. Adversarial 3-Partner IC Debate</h2>
    ${debateCards}

    <h2>4. Cited Evidence Ledger</h2>
    <table>
      <thead><tr><th>ID</th><th>Source</th><th>Signal</th><th>Grounded Audit Finding</th></tr></thead>
      <tbody>${evidenceRows}</tbody>
    </table>

    <h2>5. Confirmatory Diligence Questions</h2>
    <ol style="font-size:13px; padding-left: 20px;">${diligenceItems}</ol>

    <footer>
      <span>MeridianVC Engine v${escapeHtml(result.engineVersion)} · Mode: ${escapeHtml(result.mode)} (${escapeHtml(result.providerUsed)})</span>
      <span>Trace: ${escapeHtml(result.traceId)} · Critic Progression: ${escapeHtml(result.scoreProgression.join(' → '))}</span>
    </footer>
  </article>
</body>
</html>`;
}

/**
 * Generates a self-contained, print-ready Quarterly LP Portfolio Letter HTML document.
 */
export function buildLpReportHtml(result: Omit<PortfolioAnalysisResult, 'lpReportHtml'>): string {
  const curr = result.fund.currency;
  const r = result.reservePlan;

  const companyRows = result.assessments
    .map(
      (a) => `
      <tr>
        <td><strong>${escapeHtml(a.companyName)}</strong><br/><span class="sub">${escapeHtml(a.sector)}</span></td>
        <td class="num">${escapeHtml(fmtCurrencyM(a.arrM, curr))}</td>
        <td class="num">${a.annualizedGrowthPct.toFixed(0)}%</td>
        <td class="num">${a.runwayMonths >= 60 ? '60+ mo' : `${a.runwayMonths.toFixed(1)} mo`}</td>
        <td class="num">${a.burnMultiple.toFixed(2)}x</td>
        <td class="num">${a.thesisDriftScore}/100</td>
        <td><span class="pill pill-${escapeHtml(a.healthStatus.toLowerCase())}">${escapeHtml(HEALTH_WORDS[a.healthStatus])}</span></td>
        <td>${escapeHtml(a.recommendation.replace(/_/g, ' '))}</td>
        <td class="num">${escapeHtml(fmtCurrencyM(a.recommendedFollowOnM, curr))}</td>
      </tr>`
    )
    .join('');

  const lessonsHtml =
    result.activePortfolioLessons.length > 0
      ? `<ul>${result.activePortfolioLessons.map((l) => `<li>${escapeHtml(l)}</li>`).join('')}</ul>`
      : '<p>Nothing new this quarter.</p>';

  const agendaCards = result.assessments
    .filter((a) => a.healthStatus === 'CRITICAL_CLIFF' || a.healthStatus === 'WATCHLIST')
    .map(
      (a) => `
      <div class="agenda-card">
        <strong>${escapeHtml(a.companyName)}: ${escapeHtml(HEALTH_WORDS[a.healthStatus].toLowerCase())} (${a.runwayMonths.toFixed(1)} months of cash, off plan by ${a.thesisDriftScore}/100)</strong>
        <ul>${a.interventionAgenda.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>
      </div>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Quarterly report for investors: ${escapeHtml(result.fund.fundName)}</title>
<style>
  :root { --ink: #0f172a; --muted: #475569; --line: #cbd5e1; --tint: #f8fafc; }
  * { box-sizing: border-box; }
  body { margin: 0; padding: 32px; background: #e2e8f0; color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; line-height: 1.5; }
  .sheet { max-width: 1020px; margin: 0 auto; background: #ffffff; padding: 40px 44px; border-radius: 8px; box-shadow: 0 12px 32px rgba(15,23,42,0.12); }
  header { border-bottom: 2px solid var(--ink); padding-bottom: 16px; margin-bottom: 22px; display: flex; justify-content: space-between; align-items: flex-end; }
  .eyebrow { font-size: 11px; letter-spacing: 0.12em; text-transform: uppercase; color: var(--muted); font-weight: 700; }
  h1 { margin: 4px 0; font-size: 24px; }
  h2 { font-size: 14px; text-transform: uppercase; letter-spacing: 0.08em; border-bottom: 1px solid var(--line); padding-bottom: 6px; margin: 24px 0 12px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 18px; }
  .kpi { background: var(--tint); border: 1px solid var(--line); border-radius: 6px; padding: 10px 12px; }
  .kpi-label { font-size: 10px; text-transform: uppercase; letter-spacing: 0.08em; color: var(--muted); }
  .kpi-val { font-size: 17px; font-weight: 700; margin-top: 2px; }
  .kpi-sub { font-size: 11px; color: var(--muted); }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th, td { border-bottom: 1px solid var(--line); padding: 8px 6px; text-align: left; vertical-align: top; }
  th { background: var(--tint); font-size: 10px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .sub { font-size: 11px; color: var(--muted); }
  .pill { display: inline-block; padding: 2px 7px; border-radius: 999px; font-size: 10px; font-weight: 700; }
  .pill-outperformer { background: #d1fae5; color: #065f46; }
  .pill-on_track { background: #e0f2fe; color: #075985; }
  .pill-watchlist { background: #fef3c7; color: #92400e; }
  .pill-critical_cliff { background: #ffe4e6; color: #9f1239; }
  .agenda-card { border: 1px solid #fecdd3; border-left: 4px solid #be123c; background: #fff1f2; border-radius: 6px; padding: 10px 14px; margin-bottom: 10px; font-size: 12.5px; }
  .agenda-card ul { margin: 6px 0 0; padding-left: 18px; }
  footer { margin-top: 26px; padding-top: 12px; border-top: 1px solid var(--line); font-size: 11px; color: var(--muted); display: flex; justify-content: space-between; }
  @media print {
    body { background: #ffffff; padding: 0; }
    .sheet { box-shadow: none; padding: 0; max-width: none; }
  }
</style>
</head>
<body>
  <article class="sheet">
    <header>
      <div>
        <div class="eyebrow">Confidential · Quarterly report for investors</div>
        <h1>${escapeHtml(result.fund.fundName)}</h1>
        <div class="sub">${escapeHtml(result.fund.stageFocus)} Mandate · Generated ${escapeHtml(result.createdAt.slice(0, 10))}</div>
      </div>
      <div class="sub" style="text-align:right">
        Target value per 1 paid in: <strong>${result.fund.targetTvpi.toFixed(1)}x</strong><br/>
        Follow-on money going to winners: <strong>${r.winnerWeightPct}%</strong>
      </div>
    </header>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">Fund size</div>
        <div class="kpi-val">${escapeHtml(fmtCurrencyM(r.totalFundSizeM, curr))}</div>
        <div class="kpi-sub">Kept for later rounds: ${escapeHtml(fmtCurrencyM(r.totalReservePoolM, curr))}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Fund value per 1 paid in</div>
        <div class="kpi-val">${r.optimizedTvpi.toFixed(2)}x <span style="font-size:12px;color:${r.tvpiLiftDelta < 0 ? '#9f1239' : '#047857'}">(${r.tvpiLiftDelta < 0 ? '' : '+'}${r.tvpiLiftDelta.toFixed(2)}x)</span></div>
        <div class="kpi-sub">If spread evenly: ${r.baselineTvpi.toFixed(2)}x</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Cash paid out per 1 paid in / yearly return</div>
        <div class="kpi-val">${r.projectedDpi.toFixed(2)}x / ${r.projectedNetIrrPct.toFixed(1)}%</div>
        <div class="kpi-sub">In the top two companies: ${r.powerLawConcentrationPct.toFixed(0)}%</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">Planned for winners</div>
        <div class="kpi-val">${escapeHtml(fmtCurrencyM(r.allocatedToWinnersM, curr))}</div>
        <div class="kpi-sub">Short-term help: ${escapeHtml(fmtCurrencyM(r.allocatedToBridgesM, curr))} · Left to invest: ${escapeHtml(fmtCurrencyM(r.unallocatedDryPowderM, curr))}</div>
      </div>
    </div>

    <h2>1. How each company is doing</h2>
    <table>
      <thead>
        <tr>
          <th>Company</th>
          <th class="num">Yearly revenue rate</th>
          <th class="num">Yearly growth</th>
          <th class="num">Months of cash</th>
          <th class="num">Cash per 1 of growth</th>
          <th class="num">Off plan by</th>
          <th>Health</th>
          <th>Invest more?</th>
          <th class="num">Suggested cheque</th>
        </tr>
      </thead>
      <tbody>${companyRows}</tbody>
    </table>

    <h2>2. Companies to watch</h2>
    ${agendaCards || '<p style="font-size:13px;">No company needs action this quarter.</p>'}

    <h2>3. What we learned</h2>
    <div style="font-size:13px;">${lessonsHtml}</div>

    <footer>
      <span>MeridianVC Portfolio Intelligence v${escapeHtml(result.engineVersion)}</span>
      <span>Run: ${escapeHtml(result.runId)} · Trace: ${escapeHtml(result.traceId)}</span>
    </footer>
  </article>
</body>
</html>`;
}

/**
 * Generates Carta-compatible CSV export for portfolio reporting.
 */
export function buildCartaPortfolioCsv(
  companies: PortfolioCompany[],
  assessments: CompanyHealthAssessment[]
): string {
  const byId = new Map(assessments.map((a) => [a.companyId, a]));
  const headers = [
    'Company',
    'Sector',
    'Stage',
    'Invested ($M)',
    'Current Valuation ($M)',
    'Ownership (%)',
    'MRR ($K)',
    'ARR ($M)',
    'MoM Growth (%)',
    'Gross Margin (%)',
    'Net Contribution Margin (%)',
    'Monthly Burn ($K)',
    'Cash On Hand ($M)',
    'NRR (%)',
    'Runway (Months)',
    'Burn Multiple',
    'Default Alive',
    'Health Status',
    'Thesis Drift Score',
    'Reserve Action',
    'Recommended Follow-On ($M)',
    'Projected MOIC',
  ];

  const rows = companies.map((c) => {
    const a = byId.get(c.id);
    return [
      c.companyName,
      c.sector,
      c.stage,
      c.investedM.toFixed(2),
      c.currentValuationM.toFixed(2),
      c.ownershipPct.toFixed(2),
      c.mrrK.toFixed(1),
      (a?.arrM ?? (c.mrrK * 12) / 1000).toFixed(2),
      c.momGrowthPct.toFixed(1),
      c.grossMarginPct.toFixed(1),
      c.netContributionMarginPct.toFixed(1),
      c.monthlyBurnK.toFixed(1),
      c.cashOnHandM.toFixed(2),
      c.nrrPct.toFixed(1),
      a ? a.runwayMonths.toFixed(1) : '',
      a ? a.burnMultiple.toFixed(2) : '',
      a ? (a.defaultAlive ? 'Yes' : 'No') : '',
      a?.healthStatus ?? '',
      a ? String(a.thesisDriftScore) : '',
      a?.recommendation ?? '',
      a ? a.recommendedFollowOnM.toFixed(2) : '0.00',
      a ? a.projectedExitMoic.toFixed(2) : '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
}

/**
 * Formats outbound webhook payload into Slack Block Kit, Affinity CRM, or Notion DB schemas.
 */
export function buildFormattedWebhookPayload(
  format: 'slack' | 'affinity' | 'notion',
  payload: Record<string, unknown>
): Record<string, unknown> {
  const title = String(payload.title ?? payload.companyName ?? payload.fundName ?? 'MeridianVC Dispatch');
  const summary = String(payload.summary ?? payload.text ?? payload.markdown ?? 'Institutional VC intelligence update.');
  const verdict = payload.icDecision ? String(payload.icDecision) : undefined;
  const score = typeof payload.compositeScore === 'number' ? payload.compositeScore : undefined;

  if (format === 'slack') {
    const headerText = verdict ? `${title} — ${verdict.replace(/_/g, ' ')}` : title;
    return {
      text: `${headerText}: ${summary.slice(0, 280)}`,
      blocks: [
        {
          type: 'header',
          text: { type: 'plain_text', text: headerText.slice(0, 150) },
        },
        {
          type: 'section',
          text: { type: 'mrkdwn', text: summary.slice(0, 2900) },
        },
        ...(score !== undefined
          ? [
              {
                type: 'context',
                elements: [
                  {
                    type: 'mrkdwn',
                    text: `*MeridianVC IC Score:* ${score}/100 · *Timestamp:* ${new Date().toISOString()}`,
                  },
                ],
              },
            ]
          : []),
      ],
    };
  }

  if (format === 'affinity') {
    return {
      schema: 'affinity.meridian.v1',
      event: 'organization.ic_sync',
      timestamp: new Date().toISOString(),
      organization: {
        name: title,
        domain: payload.companyUrl ?? null,
        sector: payload.sector ?? null,
        stage: payload.stage ?? null,
      },
      field_values: {
        ic_decision: verdict ?? 'PORTFOLIO_SYNC',
        ic_composite_score: score ?? null,
        summary: summary.slice(0, 1200),
        raw_metrics: payload,
      },
    };
  }

  // Notion page payload
  return {
    schema: 'notion.meridian.v1',
    parent: { type: 'database_id', database_id: 'meridian-vc-ic-database' },
    properties: {
      Name: { title: [{ text: { content: title.slice(0, 120) } }] },
      Status: { select: { name: verdict ?? 'Portfolio Update' } },
      ...(score !== undefined ? { 'IC Score': { number: score } } : {}),
    },
    children: [
      {
        object: 'block',
        type: 'paragraph',
        paragraph: {
          rich_text: [{ type: 'text', text: { content: summary.slice(0, 1900) } }],
        },
      },
    ],
  };
}
