import { NextResponse } from 'next/server';
import { actor, db, sameOrigin } from '@/lib/mvpServer';
import { isPersonalClub } from '@/lib/mvpAuth';

/** 회원 본인이 동호회 회장·총무 직책을 신청하거나 신청을 취소한다. 협회 임원이 승인해야 바뀐다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current || current.admin || !current.user) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    const user = current.user;
    const body = await request.json().catch(() => null);
    if (body?.cancel === true) {
      const { error } = await db().from('mvp_members')
        .update({ position_request: '', position_request_status: '', position_requested_at: null }).eq('id', user.id);
      if (error) throw error;
      return NextResponse.json({ ok: true });
    }
    const position = String(body?.position ?? '');
    if (position !== '회장' && position !== '총무') return NextResponse.json({ message: '회장 또는 총무를 선택해주세요.' }, { status: 400 });
    if (isPersonalClub(user.club)) return NextResponse.json({ message: '동호회 소속 회원만 직책을 신청할 수 있습니다.' }, { status: 400 });
    if (user.position === position) return NextResponse.json({ message: '이미 ' + position + ' 직책입니다.' }, { status: 409 });
    const { error } = await db().from('mvp_members').update({
      position_request: position, position_request_status: 'pending', position_requested_at: new Date().toISOString(),
    }).eq('id', user.id);
    if (error) throw error;
    await db().from('mvp_alerts').insert({
      kind: 'position_request', title: '동호회 직책 신청',
      detail: user.name + ': ' + user.club + ' ' + position, target_url: '/association', recipient_key: null,
    });
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ message: '직책 신청을 저장하지 못했습니다.' }, { status: 503 });
  }
}
