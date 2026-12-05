// MeridianVC — Project Ascension V4
// Investor-Side Founder Data Room & Diligence Request Administration API

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import { verifySameOriginRequest } from '@/lib/platform/crypto';
import {
  createDiligenceRequest,
  issueFounderPortalInvite,
  listFounderPortalAdminSummary,
  revokeFounderPortalInvite,
  type DiligenceRequestCategory,
} from '@/lib/vc/founderPortalV4';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.authenticated) {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  const dealRoomId = req.nextUrl.searchParams.get('dealRoomId')?.trim() || undefined;
  const summary = await listFounderPortalAdminSummary(principal, dealRoomId);
  return NextResponse.json({ orgId: principal.orgId, ...summary });
}

export async function POST(req: NextRequest) {
  const csrf = verifySameOriginRequest(req);
  if (!csrf.ok) {
    return NextResponse.json({ error: csrf.reason || 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(req);
  if (principal.authenticated) {
    try {
      assertRole(principal, 'analyst');
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : 'Analyst role required.' },
        { status: 403 }
      );
    }
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || 'create_request');

    if (action === 'issue_invite') {
      const issued = await issueFounderPortalInvite(principal, {
        dealRoomId: String(body.dealRoomId || ''),
        companyName: String(body.companyName || ''),
        founderEmail: String(body.founderEmail || ''),
        allowedRequestIds: Array.isArray(body.allowedRequestIds)
          ? body.allowedRequestIds.map(String)
          : undefined,
        expiresInHours: typeof body.expiresInHours === 'number' ? body.expiresInHours : undefined,
        expiresAtOverride: typeof body.expiresAtOverride === 'string' ? body.expiresAtOverride : undefined,
      });
      return NextResponse.json(issued, { status: 201 });
    }

    if (action === 'revoke_invite') {
      await revokeFounderPortalInvite(principal, String(body.inviteId || ''));
      return NextResponse.json({ ok: true, revokedInviteId: String(body.inviteId || '') });
    }

    const requestRecord = await createDiligenceRequest(principal, {
      dealRoomId: String(body.dealRoomId || ''),
      title: String(body.title || ''),
      category: String(body.category || 'general') as DiligenceRequestCategory,
      description: String(body.description || ''),
      linkedContradictionId:
        typeof body.linkedContradictionId === 'string' ? body.linkedContradictionId : undefined,
      dueDate: typeof body.dueDate === 'string' ? body.dueDate : undefined,
    });
    return NextResponse.json({ request: requestRecord }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Founder portal operation failed.' },
      { status: 400 }
    );
  }
}
