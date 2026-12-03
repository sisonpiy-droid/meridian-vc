// MeridianVC — Project Ascension V4
// External Founder-Facing Token-Authenticated Portal API
//
// Strictly isolated from internal investor IC memos, votes, scores, hypotheses, and partner notes.
// Authenticates ONLY via HMAC-signed expiring invite tokens.

import { NextRequest, NextResponse } from 'next/server';
import {
  getFounderPortalSessionView,
  submitToFounderPortal,
  type FounderSubmissionRecord,
} from '@/lib/vc/founderPortalV4';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const session = await getFounderPortalSessionView(token);
  if (!session.ok) {
    const status = session.code === 'PORTAL_TOKEN_EXPIRED' ? 401 : 403;
    return NextResponse.json({ error: session.error, code: session.code }, { status });
  }
  return NextResponse.json(session.view);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  const contentType = req.headers.get('content-type') || '';

  try {
    let requestId = '';
    let submissionType: FounderSubmissionRecord['submissionType'] = 'questionnaire_answer';
    let answerText: string | undefined;
    let filePayload:
      | {
          filename: string;
          buffer: Buffer;
          mimeType?: string;
          declaredOrigin?: 'management_accounts_pnl' | 'founder_spreadsheet' | 'pitch_deck';
        }
      | undefined;

    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      requestId = String(form.get('requestId') || '').trim();
      submissionType = String(form.get('submissionType') || 'document_upload') as FounderSubmissionRecord['submissionType'];
      const ans = form.get('answerText');
      if (typeof ans === 'string' && ans.trim()) answerText = ans.trim();
      const f = form.get('file');
      if (f instanceof File) {
        const arrBuf = await f.arrayBuffer();
        filePayload = {
          filename: f.name,
          buffer: Buffer.from(arrBuf),
          mimeType: f.type || undefined,
        };
      }
    } else {
      const body = (await req.json()) as {
        requestId?: string;
        submissionType?: FounderSubmissionRecord['submissionType'];
        answerText?: string;
        filename?: string;
        contentBase64?: string;
        contentText?: string;
        mimeType?: string;
        declaredOrigin?: 'management_accounts_pnl' | 'founder_spreadsheet' | 'pitch_deck';
      };
      requestId = String(body.requestId || '').trim();
      submissionType = body.submissionType || (body.filename ? 'document_upload' : 'questionnaire_answer');
      answerText = body.answerText;
      if (body.filename) {
        const buf = body.contentBase64
          ? Buffer.from(body.contentBase64, 'base64')
          : Buffer.from(body.contentText ?? '', 'utf-8');
        filePayload = {
          filename: body.filename,
          buffer: buf,
          mimeType: body.mimeType,
          declaredOrigin: body.declaredOrigin,
        };
      }
    }

    if (!requestId) {
      return NextResponse.json({ error: 'requestId is required.' }, { status: 400 });
    }

    const res = await submitToFounderPortal(token, {
      requestId,
      submissionType,
      answerText,
      file: filePayload,
    });

    if (!res.ok) {
      return NextResponse.json({ error: res.error, code: res.code }, { status: res.status });
    }

    return NextResponse.json(
      {
        portalScope: 'founder_external_isolated',
        submission: res.submission,
        requestStatus: res.updatedRequest.status,
        ingestedDocumentId: res.ingestedDocumentId,
        extractedFactsCount: res.extractedFactsCount,
        triggeredCapabilities: res.triggeredCapabilities,
        triggeredWorkflowIds: res.triggeredWorkflowIds,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Founder submission failed.' },
      { status: 400 }
    );
  }
}
