import React from 'react';
import type { DeckCheckSummary } from '@/lib/vc/deckCheck';

/** The page a partner reads. Hidden on screen, and the only thing that prints. */
export function DeckCheckReport({ result, company, preparedBy, note }: {
  result: DeckCheckSummary; company: string; preparedBy: string; note: string;
}) {
  const n = result.mismatches.length;
  const date = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <article className="print-report" aria-hidden>
      <h1>{company || 'Deck check'}: {n === 0 ? (result.agreed.length < 3 ? 'too few figures to compare' : 'no mismatches found') : `${n} ${n === 1 ? 'number does' : 'numbers do'} not match`}</h1>
      <p className="meta">
        {date}{preparedBy ? `. Prepared by ${preparedBy}` : ''}. Compared {result.files.deck} with {result.files.accounts.join(', ')}.
      </p>
      {note ? <p className="note">{note}</p> : null}

      {n > 0 ? (
        <>
          <table>
            <thead><tr><th>Figure</th><th>Deck says</th><th>Accounts show</th><th>Gap</th></tr></thead>
            <tbody>
              {result.mismatches.map((m, i) => (
                <tr key={i}>
                  <td><strong>{m.metric}</strong><br />{m.deck.period}</td>
                  <td>{m.deck.value}<br /><small>{m.deck.where}</small></td>
                  <td>{m.accounts.value}<br /><small>{m.accounts.where}</small></td>
                  <td>{m.gap}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <h2>Questions for the founder</h2>
          <ol>
            {result.mismatches.map((m, i) => (
              <li key={i}>{m.question}{m.possibleReason ? <em> Possible reason: {m.possibleReason}</em> : null}</li>
            ))}
          </ol>
        </>
      ) : null}

      {result.deckConflicts.length > 0 ? (
        <>
          <h2>The deck disagrees with itself</h2>
          <ol>{result.deckConflicts.map((c, i) => <li key={i}>{c.question}{c.note ? <em> {c.note}</em> : null}</li>)}</ol>
        </>
      ) : null}
      {result.proofChecks.length > 0 ? (
        <>
          <h2>The accounts against GST returns and bank statements</h2>
          <table>
            <thead><tr><th>Revenue</th><th>Accounts show</th><th>Checked with</th><th>Result</th></tr></thead>
            <tbody>
              {result.proofChecks.map((c, i) => (
                <tr key={i}>
                  <td><strong>{c.period}</strong></td><td>{c.accounts}</td><td>{c.proof}<br /><small>{c.source}</small></td>
                  <td>{c.status === 'agrees' ? 'Fits' : c.status === 'cannot' ? c.detail : <>{c.question}{c.possibleReason ? <em> Possible reason: {c.possibleReason}</em> : null}</>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}

      {result.agreed.length > 0 ? (
        <>
          <h2>Figures that agree</h2>
          <p>{result.agreed.map((a) => `${a.metric} ${a.deck.value} (${a.deck.where})`).join('; ')}.</p>
        </>
      ) : null}
      {result.notCompared.length > 0 ? (
        <>
          <h2>Could not be checked</h2>
          <p>{result.notCompared.map((u) => `${u.metric} ${u.deck.value} (${u.deck.where})`).join('; ')}. The accounts have no matching figure for the same period, or the figure covers only part of the business.</p>
        </>
      ) : null}
      <p className="foot">
        {result.notes.join(' ')} A mismatch is a question to ask, not proof of wrongdoing. This check compares documents with each other. {result.proofChecks.length > 0 ? ' It is not an audit.' : ' It does not verify that the accounts themselves are true.'}
      </p>
    </article>
  );
}
