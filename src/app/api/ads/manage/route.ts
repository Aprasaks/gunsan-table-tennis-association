import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { canApproveAds, canReviewAssociation } from '@/lib/mvpAuth';
import { isDateText } from '@/lib/ads';
import { AD_COLUMNS, publicAd } from '@/lib/adsServer';

export const runtime = 'nodejs';

/** 협회관리: 광고 신청·게시 목록 */
export async function GET() {
  const current = await actor();
  if (!current || (!current.admin && !canReviewAssociation(current.user))) {
    return NextResponse.json({ message: '협회 임원만 볼 수 있습니다.' }, { status: 403 });
  }
  const { data, error } = await db().from('mvp_ads').select(AD_COLUMNS).order('created_at', { ascending: false }).limit(200);
  if (error) {
    logServerError('[api/ads/manage] list', error);
    return NextResponse.json({ message: '광고 목록을 불러오지 못했습니다.' }, { status: 503 });
  }
  return NextResponse.json({ ads: (data ?? []).map(publicAd) });
}

/** 승인(기간 조정 가능)·반려·내리기 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    if (!current.admin && !canApproveAds(current.user)) {
      return NextResponse.json({ message: '회원 요청 승인 권한이 있는 협회 임원(협회장·총무)만 처리할 수 있습니다.' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const id = String(body?.id ?? '');
    const action = body?.action;
    if (!/^[0-9a-f-]{36}$/.test(id) || !['approve', 'reject', 'end'].includes(action)) {
      return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    }
    const { data: ad } = await db().from('mvp_ads').select('status,start_date,end_date').eq('id', id).maybeSingle();
    if (!ad) return NextResponse.json({ message: '광고를 찾을 수 없습니다.' }, { status: 404 });

    let update: Record<string, unknown>;
    if (action === 'end') {
      if (ad.status !== 'approved') return NextResponse.json({ message: '게시 중인 광고만 내릴 수 있습니다.' }, { status: 409 });
      update = { status: 'ended' };
    } else {
      if (ad.status !== 'pending') return NextResponse.json({ message: '이미 처리된 신청입니다.' }, { status: 409 });
      if (action === 'reject') {
        update = { status: 'rejected', decided_at: new Date().toISOString() };
      } else {
        const startDate = isDateText(body?.startDate) ? body.startDate : ad.start_date;
        const endDate = isDateText(body?.endDate) ? body.endDate : ad.end_date;
        if (endDate < startDate) return NextResponse.json({ message: '게시 기간을 확인해주세요.' }, { status: 400 });
        update = { status: 'approved', start_date: startDate, end_date: endDate, decided_at: new Date().toISOString() };
      }
    }
    const { error } = await db().from('mvp_ads').update(update).eq('id', id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/ads/manage] decide', cause);
    return NextResponse.json({ message: '광고를 처리하지 못했습니다.' }, { status: 503 });
  }
}
