import { runContradictionEngine } from './contradictionEngine';
import { compareFairly } from './deckCheck';
import type { DealRoomRecord } from './dealRoomStore';

type Room = Pick<DealRoomRecord, 'id' | 'documents' | 'extractedFacts' | 'contradictions' | 'contradictionReport'>;

/**
 * Rebuilds a deal room's mismatches by the same rules as the deck check. Only the newest deck is held to account:
 * what changed since the older ones is listed separately. Answers a person gave are kept. Returns the figures used.
 */
export async function refreshRoomMismatches(room: Room, aiNotes = false) {
  const newest = new Map<string, string>();
  for (const d of room.documents) {
    const key = d.docCategory === 'pitch_deck' ? 'the deck' : d.fileName.toLowerCase();
    if (!newest.has(key)) newest.set(key, d.id);
  }
  const ids = new Set(newest.values());
  const facts = room.extractedFacts.filter((f) => ids.has(f.documentId));
  const deckFacts = facts.filter((f) => f.documentId === newest.get('the deck'));
  const report = deckFacts.length > 0
    ? (await compareFairly({ dealRoomId: room.id, deckFacts, accountFacts: facts.filter((f) => !deckFacts.includes(f)), aiNotes })).report
    : await runContradictionEngine({ dealRoomId: room.id, facts, enableAiEnrichment: aiNotes });

  const key = (c: (typeof report.contradictions)[number]) => `${c.metricCategory}::${c.claimA.sourceLocation}::${c.claimB.sourceLocation}`;
  const decided = new Map(room.contradictions.map((c) => [key(c), c.resolution]));
  room.contradictions = report.contradictions.map((c) => ({ ...c, resolution: decided.get(key(c)) ?? c.resolution }));
  room.contradictionReport = { ...report, contradictions: room.contradictions };
  return facts;
}
