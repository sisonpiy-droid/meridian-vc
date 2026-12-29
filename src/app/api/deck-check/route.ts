// Open to signed-out visitors. Files are read in memory for this one request and never stored.
import { NextRequest, NextResponse } from 'next/server';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import { checkDeckAgainstAccounts, summariseDeckCheck, type DeckCheckFile } from '@/lib/vc/deckCheck';

export const runtime = 'nodejs';
export const maxDuration = 30;

const MAX_BYTES = 4 * 1024 * 1024; // Vercel rejects request bodies above 4.5 MB
const DECK = /\.(pptx|pdf)$/i;
const ACCOUNTS = /\.(xlsx|csv|pdf)$/i;

export async function POST(req: NextRequest) {
  const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });
  const origin = verifySameOriginRequest(req);
  if (!origin.ok) return fail('This check only runs from the Meridian site.', 403);
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BYTES + 100_000) return fail('The two files together must be under 4 MB.', 413);

  let deck: FormDataEntryValue | null;
  let accounts: FormDataEntryValue | null;
  try {
    const form = await req.formData();
    deck = form.get('deck');
    accounts = form.get('accounts');
  } catch {
    return fail('Add a pitch deck and an accounts file.');
  }
  if (!(deck instanceof File) || !(accounts instanceof File)) return fail('Add a pitch deck and an accounts file.');
  if (!DECK.test(deck.name)) return fail('The deck must be a PowerPoint (.pptx) or PDF file.');
  if (!ACCOUNTS.test(accounts.name)) return fail('The accounts must be an Excel (.xlsx), CSV or PDF file.');
  if (deck.size + accounts.size > MAX_BYTES) return fail('The two files together must be under 4 MB.', 413);

  const read = async (f: File): Promise<DeckCheckFile> => ({ fileName: f.name.slice(0, 120), buffer: Buffer.from(await f.arrayBuffer()), mimeType: f.type || undefined });
  const result = await checkDeckAgainstAccounts({ deck: await read(deck), accounts: await read(accounts) });
  for (const doc of [result.deck, result.accounts]) {
    if (doc.extractionStatus === 'error') return fail(`${doc.fileName} could not be opened. It may be damaged or password protected.`, 422);
    if (doc.extractionStatus === 'empty' || doc.extractionStatus === 'scanned_or_unreadable') return fail(`${doc.fileName} has no readable text. Scanned or image-only files are not supported.`, 422);
  }
  return NextResponse.json(summariseDeckCheck(result), { headers: { 'Cache-Control': 'no-store' } });
}
