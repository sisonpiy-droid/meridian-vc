import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { appendAuditLog, loadPlatformState, mutatePlatformState } from '@/lib/platform/store';
import {
  validateFeedbackInput,
  type PersistedFeedbackRecord,
  type PersistedHandoffRecord,
} from '@/lib/vc/handoff';
import {
  resolveAndValidateExternalUrl,
  signWebhookPayload,
  validateExternalUrl,
} from '@/lib/vc/security';

export const runtime = 'nodejs';

export async function GET(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  const state = await loadPlatformState();
  const domain = state.domainData[principal.orgId] ?? {};
  const feedback = Array.isArray(domain.handoffFeedback)
    ? (domain.handoffFeedback as PersistedFeedbackRecord[])
    : [];

  return NextResponse.json({
    orgId: principal.orgId,
    feedback: feedback.filter((f) => f.orgId === principal.orgId),
  });
}

export async function POST(req: NextRequest) {
  const principal = await resolvePrincipal(req);
  if (principal.authenticated && principal.role === 'viewer') {
    return NextResponse.json(
      { error: 'FORBIDDEN: Viewer role cannot dispatch ThesisRadar feedback.' },
      { status: 403 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const validated = validateFeedbackInput(rawBody);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const { feedback, webhookUrl, dryRun } = validated;
  const targetUrl = webhookUrl || process.env.THESISRADAR_WEBHOOK_URL || undefined;

  let webhookDispatched = false;
  let webhookStatus = 'local_persisted_only';
  let signedHeaders: Record<string, string> | undefined;

  if (targetUrl) {
    // Strictly enforce SSRF guard before any webhook signing/forwarding
    const urlCheck = dryRun
      ? validateExternalUrl(targetUrl)
      : await resolveAndValidateExternalUrl(targetUrl, 2500);

    if (!urlCheck.ok || !urlCheck.normalizedUrl) {
      return NextResponse.json(
        {
          ok: false,
          error: `SSRF guard blocked ThesisRadar webhook target: ${urlCheck.reason}`,
        },
        { status: 400 }
      );
    }

    const signed = signWebhookPayload({
      event: 'meridian.feedback_to_radar',
      schemaVersion: 'ascension-handoff-1.0',
      orgName: principal.orgName,
      feedback,
    });
    signedHeaders = signed.headers;

    if (dryRun) {
      webhookDispatched = false;
      webhookStatus = 'dry_run_signed_valid';
    } else {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 5500);
        const res = await fetch(urlCheck.normalizedUrl, {
          method: 'POST',
          headers: signed.headers,
          body: JSON.stringify({
            event: 'meridian.feedback_to_radar',
            schemaVersion: 'ascension-handoff-1.0',
            orgName: principal.orgName,
            feedback,
          }),
          signal: controller.signal,
        });
        clearTimeout(timer);
        webhookDispatched = res.ok;
        webhookStatus = res.ok ? `delivered_http_${res.status}` : `remote_error_http_${res.status}`;
      } catch (err) {
        webhookDispatched = false;
        webhookStatus = `delivery_failed: ${err instanceof Error ? err.message : 'network error'}`;
      }
    }
  }

  const saved = await mutatePlatformState((state) => {
    if (!state.domainData[principal.orgId]) {
      state.domainData[principal.orgId] = {};
    }
    const domain = state.domainData[principal.orgId];
    const now = new Date().toISOString();

    const record: PersistedFeedbackRecord = {
      ...feedback,
      id: `fb_${crypto.randomBytes(4).toString('hex')}`,
      orgId: principal.orgId,
      recordedBy: principal.email,
      webhookDispatched,
      webhookTarget: targetUrl,
      webhookStatus,
    };

    const existingFb = Array.isArray(domain.handoffFeedback)
      ? (domain.handoffFeedback as PersistedFeedbackRecord[])
      : [];
    domain.handoffFeedback = [record, ...existingFb].slice(0, 100);

    // Update matching handoff inbox record if present
    const inbox = Array.isArray(domain.handoffInbox)
      ? (domain.handoffInbox as PersistedHandoffRecord[])
      : [];
    const matched = inbox.find((item) => item.packet.packetId === feedback.packetId);
    if (matched) {
      matched.currentStatus = feedback.status;
      matched.latestFeedback = feedback;
    }

    // Mirror feedback to Org Memory for institutional thesis calibration
    state.memories.unshift({
      id: `mem_fb_tr_${crypto.randomBytes(4).toString('hex')}`,
      orgId: principal.orgId,
      layer: feedback.status === 'mandate_update' ? 'procedural' : 'episodic',
      entityId: matched?.entityId,
      title: `ThesisRadar Feedback [${feedback.status.toUpperCase()}]: ${feedback.companyName}`,
      content: `${feedback.reason}${feedback.missingEvidence?.length ? ` | Missing Evidence: ${feedback.missingEvidence.join('; ')}` : ''}`,
      tags: ['thesisradar-feedback', feedback.status, feedback.packetId],
      sourceRef: `feedback:${record.id}`,
      immutableOriginal: true,
      createdBy: principal.userId,
      createdAt: now,
    });

    appendAuditLog(state, {
      orgId: principal.orgId,
      actorId: principal.userId,
      actorRole: principal.role,
      action: 'handoff.feedback_recorded',
      resourceType: 'handoff_feedback',
      resourceId: record.id,
      details: {
        packetId: feedback.packetId,
        companyName: feedback.companyName,
        status: feedback.status,
        webhookStatus,
      },
    });

    return record;
  });

  return NextResponse.json(
    {
      ok: true,
      feedback: saved,
      webhookStatus,
      signedHeaders,
    },
    { status: 201 }
  );
}
