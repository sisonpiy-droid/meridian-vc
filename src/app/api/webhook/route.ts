import { NextResponse } from 'next/server';
import { buildFormattedWebhookPayload } from '@/lib/vc/exporter';
import {
  resolveAndValidateExternalUrl,
  signWebhookPayload,
  validateExternalUrl,
} from '@/lib/vc/security';

export const runtime = 'nodejs';

interface WebhookRequestBody {
  url?: string;
  format?: 'slack' | 'affinity' | 'notion';
  payload?: Record<string, unknown>;
  dryRun?: boolean;
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as WebhookRequestBody;
    const rawUrl = body?.url ?? '';
    const format: 'slack' | 'affinity' | 'notion' =
      body?.format === 'affinity' || body?.format === 'notion' ? body.format : 'slack';
    const dryRun = body?.dryRun !== false;
    const payload =
      body?.payload && typeof body.payload === 'object' ? body.payload : { title: 'MeridianVC Ping' };

    // Step 1: Strict synchronous SSRF validation (blocks private IPs, loopback, metadata, non-HTTP(S))
    const urlCheck = validateExternalUrl(rawUrl);
    if (!urlCheck.ok || !urlCheck.normalizedUrl) {
      return NextResponse.json(
        {
          ok: false,
          httpStatus: 400,
          message: `SSRF Guard Blocked: ${urlCheck.reason ?? 'Invalid webhook URL'}`,
          signedHeaders: {},
        },
        { status: 400 }
      );
    }

    const formattedPayload = buildFormattedWebhookPayload(format, payload);
    const serialized = JSON.stringify(formattedPayload);
    const signed = signWebhookPayload(serialized);

    if (dryRun) {
      return NextResponse.json(
        {
          ok: true,
          httpStatus: 200,
          message: `Dry-run validated (${format.toUpperCase()} payload signed with HMAC-SHA256; no outbound call sent).`,
          signedHeaders: signed.headers,
          formattedPayload,
        },
        { status: 200 }
      );
    }

    // Step 2: Live DNS SSRF validation before dispatch
    const dnsCheck = await resolveAndValidateExternalUrl(urlCheck.normalizedUrl, 2500);
    if (!dnsCheck.ok || !dnsCheck.normalizedUrl) {
      return NextResponse.json(
        {
          ok: false,
          httpStatus: 400,
          message: `SSRF DNS Guard Blocked: ${dnsCheck.reason ?? 'Disallowed target host'}`,
          signedHeaders: {},
        },
        { status: 400 }
      );
    }

    // Step 3: Live outbound dispatch with strict 6-second timeout and redirect rejection
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await fetch(dnsCheck.normalizedUrl, {
        method: 'POST',
        redirect: 'error',
        signal: controller.signal,
        headers: signed.headers,
        body: serialized,
      });

      return NextResponse.json(
        {
          ok: res.ok,
          httpStatus: res.status,
          message: res.ok
            ? `Dispatched signed ${format.toUpperCase()} webhook (HTTP ${res.status}).`
            : `Webhook endpoint rejected payload with HTTP ${res.status}.`,
          signedHeaders: signed.headers,
        },
        { status: 200 }
      );
    } catch (dispatchErr) {
      const isAbort = dispatchErr instanceof Error && dispatchErr.name === 'AbortError';
      return NextResponse.json(
        {
          ok: false,
          httpStatus: 502,
          message: isAbort
            ? 'Webhook delivery timed out after 6000ms.'
            : 'Webhook target unreachable or redirected (redirects are disabled for SSRF defense).',
          signedHeaders: signed.headers,
        },
        { status: 200 }
      );
    } finally {
      clearTimeout(timer);
    }
  } catch (err) {
    console.error('[api/webhook] error:', err);
    return NextResponse.json(
      {
        ok: false,
        httpStatus: 500,
        message: 'Failed to process webhook dispatch.',
        signedHeaders: {},
      },
      { status: 500 }
    );
  }
}
