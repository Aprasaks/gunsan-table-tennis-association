import { NextResponse } from 'next/server';
import { actor, db } from '@/lib/mvpServer';
import { canReviewAssociation } from '@/lib/mvpAuth';

export const runtime = 'nodejs';

/** 광고 사진. 승인된 광고는 누구나, 대기·반려 광고는 신청자와 협회 임원만 본다. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) return new NextResponse(null, { status: 404 });
  const { data } = await db().from('mvp_ads').select('image,status,member_id').eq('id', id).maybeSingle();
  if (!data) return new NextResponse(null, { status: 404 });
  const open = data.status === 'approved';
  if (!open) {
    const current = await actor();
    const allowed = current && (current.admin || canReviewAssociation(current.user) || current.user?.id === data.member_id);
    if (!allowed) return new NextResponse(null, { status: 404 });
  }
  const match = /^data:(image\/(?:jpeg|png|webp));base64,(.+)$/.exec(String(data.image));
  if (!match) return new NextResponse(null, { status: 404 });
  return new NextResponse(Buffer.from(match[2], 'base64'), {
    headers: {
      'Content-Type': match[1],
      'Cache-Control': open ? 'public, max-age=86400, immutable' : 'private, no-store',
    },
  });
}
