// A startup sent from ThesisRadar arrives in the part of the link after "#", which browsers keep to themselves.
// Anyone can make such a link, so it is only ever shown to the user, who decides whether to add it.

export interface IncomingStartup {
  schemaVersion: string;
  packetId: string;
  companyName: string;
  sector: string;
  stage?: string;
  geography?: string;
  websiteUrl?: string;
  pitchSummary?: string;
  signals: unknown[];
  knownUnknowns?: unknown[];
}

const KEY = '#thesisradar=';
const MAX = 200_000;

export function readIncoming(hash: string): IncomingStartup | null {
  if (!hash.startsWith(KEY) || hash.length > MAX) return null;
  try {
    const raw = atob(hash.slice(KEY.length).replace(/-/g, '+').replace(/_/g, '/'));
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(raw, (c) => c.charCodeAt(0)))) as IncomingStartup;
    const text = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
    return p.schemaVersion === 'ascension-handoff-1.0' && text(p.packetId) && text(p.companyName) && text(p.sector) && Array.isArray(p.signals) ? p : null;
  } catch {
    return null;
  }
}
