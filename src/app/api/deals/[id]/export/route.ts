// MeridianVC — Project Ascension V3
// Real Binary Deal Exports API (.docx, .pptx, .pdf, .xlsx)
// All four formats consume ONE single validated DealExportSnapshot so every figure matches identically.

import { NextRequest, NextResponse } from 'next/server';
import { resolvePrincipal } from '@/lib/platform/auth';
import { getDealRoom } from '@/lib/vc/dealRoomStore';
import {
  buildDealExportSnapshot,
  exportBriefPdf,
  exportFinancialWorkbookXlsx,
  exportIcPresentationPptx,
  exportInvestmentMemoDocx,
} from '@/lib/vc/documentExports';

export const runtime = 'nodejs';

type ExportKind = 'docx' | 'pptx' | 'pdf' | 'xlsx';

const MIME_BY_FORMAT: Record<ExportKind, { mime: string; ext: string }> = {
  docx: {
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ext: 'docx',
  },
  pptx: {
    mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    ext: 'pptx',
  },
  pdf: {
    mime: 'application/pdf',
    ext: 'pdf',
  },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ext: 'xlsx',
  },
};

async function buildExportResponse(req: NextRequest, dealId: string, format: ExportKind) {
  const principal = await resolvePrincipal(req);
  const room = await getDealRoom(principal, dealId);
  if (!room) {
    return NextResponse.json({ error: 'Deal room not found or access denied.' }, { status: 404 });
  }

  const snapshot = buildDealExportSnapshot(room, principal.orgName || 'MeridianVC Fund');
  const slug = room.companyName.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'deal';

  let buffer: Buffer;
  if (format === 'docx') {
    buffer = await exportInvestmentMemoDocx(snapshot);
  } else if (format === 'pptx') {
    buffer = await exportIcPresentationPptx(snapshot);
  } else if (format === 'pdf') {
    buffer = await exportBriefPdf(snapshot);
  } else {
    buffer = await exportFinancialWorkbookXlsx(snapshot);
  }

  const meta = MIME_BY_FORMAT[format];
  const fileName = `${slug}-ic-deliverable.${meta.ext}`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': meta.mime,
      'Content-Disposition': `attachment; filename="${fileName}"`,
      'Content-Length': String(buffer.byteLength),
      'X-Meridian-Export-Format': format,
      'X-Meridian-Snapshot-At': snapshot.generatedAt,
    },
  });
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const rawFmt = (req.nextUrl.searchParams.get('format') || 'docx').toLowerCase();
  if (!['docx', 'pptx', 'pdf', 'xlsx'].includes(rawFmt)) {
    return NextResponse.json({ error: 'format must be one of: docx, pptx, pdf, xlsx' }, { status: 400 });
  }
  return buildExportResponse(req, id, rawFmt as ExportKind);
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let format: ExportKind = 'docx';
  try {
    const body = (await req.json()) as { format?: string };
    if (body.format && ['docx', 'pptx', 'pdf', 'xlsx'].includes(body.format.toLowerCase())) {
      format = body.format.toLowerCase() as ExportKind;
    }
  } catch {
    // default docx
  }
  return buildExportResponse(req, id, format);
}
