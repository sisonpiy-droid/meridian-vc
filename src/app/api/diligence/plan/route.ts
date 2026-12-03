// MeridianVC — Project Ascension V4
// 17-Capability Dynamic Autonomous Diligence Plan & Incremental Pause/Resume API

import { NextRequest, NextResponse } from 'next/server';
import { assertRole, resolvePrincipal } from '@/lib/platform/auth';
import {
  DILIGENCE_CAPABILITIES,
  getAutonomousDiligencePlan,
  planAndRunAutonomousDiligence,
  resumeAutonomousDiligence,
  type DiligenceCapabilityId,
} from '@/lib/vc/autonomousDiligenceV4';

export const runtime = 'nodejs';

function isSameOriginMutation(req: Request): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('host');
  if (!host) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const dealRoomId = req.nextUrl.searchParams.get('dealRoomId')?.trim();
  if (!dealRoomId) {
    return NextResponse.json({
      totalCapabilities: DILIGENCE_CAPABILITIES.length,
      capabilities: DILIGENCE_CAPABILITIES.map((c) => ({
        id: c.id,
        name: c.name,
        specialistRole: c.specialistRole,
        dependsOn: c.dependsOn,
      })),
    });
  }

  const plan = await getAutonomousDiligencePlan(principal, dealRoomId);
  return NextResponse.json({ orgId: principal.orgId, dealRoomId, plan });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginMutation(req)) {
    return NextResponse.json({ error: 'Cross-origin mutation rejected.' }, { status: 403 });
  }
  const principal = await resolvePrincipal(req);
  try {
    assertRole(principal, 'analyst');
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Analyst role required.' },
      { status: principal.authenticated ? 403 : 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      action?: 'plan_and_run' | 'resume';
      dealRoomId?: string;
      affectedCapabilities?: DiligenceCapabilityId[];
      onlyCapabilities?: DiligenceCapabilityId[];
      forceRerunCapabilities?: DiligenceCapabilityId[];
      reason?: string;
    };

    const dealRoomId = String(body.dealRoomId || '').trim();
    if (!dealRoomId) {
      return NextResponse.json({ error: 'dealRoomId is required.' }, { status: 400 });
    }

    if (body.action === 'resume') {
      const outcome = await resumeAutonomousDiligence(principal, {
        dealRoomId,
        affectedCapabilities: body.affectedCapabilities,
        reason: body.reason,
      });
      return NextResponse.json(outcome, { status: 200 });
    }

    const outcome = await planAndRunAutonomousDiligence(principal, {
      dealRoomId,
      onlyCapabilities: body.onlyCapabilities,
      forceRerunCapabilities: body.forceRerunCapabilities,
    });
    return NextResponse.json(outcome, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Autonomous diligence execution failed.' },
      { status: 400 }
    );
  }
}
