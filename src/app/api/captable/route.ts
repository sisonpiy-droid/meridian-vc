// MeridianVC — Project Ascension V3
// Cap-Table Intelligence API (Share Classes, ESOP, SAFEs/Convertibles, 100% Ownership Validation, Exit Waterfall)

import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  getDealRoom,
  listSavedCapTables,
  saveCapTableRecord,
  saveDealRoom,
} from '@/lib/vc/dealRoomStore';
import {
  computeCapTableIntelligence,
  type PricedRoundParams,
  type SafeOrConvertibleNote,
  type ShareClassEntry,
} from '@/lib/vc/financialStudio';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const capTables = await listSavedCapTables(principal);
  return NextResponse.json({ orgId: principal.orgId, capTables });
}

export async function POST(req: NextRequest) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(req);
  let body: {
    companyName?: string;
    currency?: 'USD' | 'INR';
    dealRoomId?: string;
    shareClasses?: ShareClassEntry[];
    safes?: SafeOrConvertibleNote[];
    newRound?: PricedRoundParams;
    exitValuationsM?: number[];
    fundStakeholderLabel?: string;
    save?: boolean;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const companyName = (body.companyName || '').trim();
  if (!companyName) {
    return NextResponse.json({ error: 'companyName is required.' }, { status: 400 });
  }

  const result = computeCapTableIntelligence({
    companyName,
    currency: body.currency || 'USD',
    shareClasses: Array.isArray(body.shareClasses) ? body.shareClasses : [],
    safes: Array.isArray(body.safes) ? body.safes : [],
    newRound: body.newRound,
    exitValuationsM: body.exitValuationsM,
    fundStakeholderLabel: body.fundStakeholderLabel || principal.orgName || 'Our Fund',
  });

  let savedId: string | undefined;
  if (body.save || body.dealRoomId) {
    try {
      if (principal.authenticated) {
        assertRole(principal, 'analyst');
      }
      savedId = body.dealRoomId
        ? `cap_${body.dealRoomId}`
        : `cap_${crypto.randomBytes(4).toString('hex')}`;
      await saveCapTableRecord(principal, savedId, result);
      if (body.dealRoomId) {
        const room = await getDealRoom(principal, body.dealRoomId);
        if (room) {
          room.capTable = result;
          await saveDealRoom(principal, room);
        }
      }
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Unauthorized to save cap table.' },
        { status: principal.authenticated ? 403 : 401 }
      );
    }
  }

  return NextResponse.json({ capTable: result, savedId }, { status: 200 });
}
