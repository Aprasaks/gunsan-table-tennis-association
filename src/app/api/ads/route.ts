import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { AD_IMAGE_MAX, AD_MAX_DAYS, cleanLink, daysBetween, isDateText, todayKst } from '@/lib/ads';
import { AD_COLUMNS, publicAd } from '@/lib/adsServer';

export const runtime = 'nodejs';

/** 내가 신청한 광고 목록 */
export async function GET() {
  const current = await actor();
  if (!current?.user) return NextResponse.json({ ads: [] });
  const { data, error } = await db().from('mvp_ads').select(AD_COLUMNS)
    .eq('member_id', current.user.id).order('created_at', { ascending: false }).limit(50);
  if (error) {
    logServerError('[api/ads] list mine', error);
    return NextResponse.json({ message: '신청 내역을 불러오지 못했습니다.' }, { status: 503 });
  }
  return NextResponse.json({ ads: (data ?? []).map(publicAd) });
}

/** 회원이 광고 게재를 신청한다. 협회 임원이 승인해야 첫 화면에 뜬다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current?.user) return NextResponse.json({ message: '회원 로그인 후 신청할 수 있습니다.' }, { status: 401 });
    const user = current.user;
    if (user.signupStatus && user.signupStatus !== 'approved') return NextResponse.json({ message: '가입 승인 후 신청할 수 있습니다.' }, { status: 403 });
    const body = await request.json().catch(() => null);
    const title = String(body?.title ?? '').trim();
    const link = cleanLink(body?.linkUrl);
    const image = String(body?.image ?? '');
    const { startDate, endDate } = body ?? {};
    const note = String(body?.note ?? '').trim().slice(0, 300);
    if (!title || title.length > 40) return NextResponse.json({ message: '광고 제목을 40자 이내로 적어주세요.' }, { status: 400 });
    if (link === null) return NextResponse.json({ message: '링크 주소를 확인해주세요.' }, { status: 400 });
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image) || image.length > AD_IMAGE_MAX) {
      return NextResponse.json({ message: '광고 사진을 다시 골라주세요.' }, { status: 400 });
    }
    if (!isDateText(startDate) || !isDateText(endDate) || endDate < startDate || startDate < todayKst()) {
      return NextResponse.json({ message: '게시 기간을 확인해주세요. 시작일은 오늘 이후여야 합니다.' }, { status: 400 });
    }
    if (daysBetween(startDate, endDate) > AD_MAX_DAYS) {
      return NextResponse.json({ message: '한 번에 최대 ' + AD_MAX_DAYS + '일까지 신청할 수 있습니다.' }, { status: 400 });
    }
    const { count } = await db().from('mvp_ads').select('id', { count: 'exact', head: true })
      .eq('member_id', user.id).eq('status', 'pending');
    if ((count ?? 0) >= 3) return NextResponse.json({ message: '승인 대기 중인 신청이 3건 있습니다. 처리된 뒤 다시 신청해주세요.' }, { status: 429 });

    const { error } = await db().from('mvp_ads').insert({
      member_id: user.id, applicant_name: user.name, applicant_phone: user.phone,
      title, link_url: link, image, start_date: startDate, end_date: endDate, note,
    });
    if (error) throw error;
    await db().from('mvp_alerts').insert({
      kind: 'ad_request', title: '광고 게재 신청',
      detail: user.name + ' (' + user.club + '): ' + title + ' · ' + startDate.replace(/-/g, '.') + '~' + endDate.replace(/-/g, '.'),
      target_url: '/association', recipient_key: null,
    });
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/ads] create', cause);
    return NextResponse.json({ message: '광고 신청을 저장하지 못했습니다.' }, { status: 503 });
  }
}
