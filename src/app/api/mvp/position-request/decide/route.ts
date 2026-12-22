import { NextResponse } from 'next/server';
import { actor, db, sameOrigin } from '@/lib/mvpServer';
import { canApproveSignup } from '@/lib/mvpAuth';

/** 협회 임원이 동호회 직책 신청을 승인·반려한다. 승인하면 같은 동호회의 기존 회장(또는 총무)은 회원이 된다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    if (!current.admin && !canApproveSignup(current.user)) {
      return NextResponse.json({ message: '회원 요청 승인 권한이 있는 협회 임원만 처리할 수 있습니다.' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const id = String(body?.id ?? '');
    const action = body?.action;
    if (!/^[0-9a-f-]{36}$/.test(id) || (action !== 'approve' && action !== 'reject')) {
      return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    }
    const { data, error } = await db().rpc('decide_mvp_position_request', { p_member: id, p_action: action });
    if (error) throw error;
    if (data !== 'ok') {
      const messages: Record<string, string> = {
        missing: '회원을 찾을 수 없습니다.',
        no_request: '이미 처리된 신청입니다.',
        invalid_club: '동호회 소속 회원만 직책을 받을 수 있습니다.',
      };
      return NextResponse.json({ message: messages[String(data)] ?? '처리하지 못했습니다.' }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ message: '직책 신청을 처리하지 못했습니다.' }, { status: 503 });
  }
}
