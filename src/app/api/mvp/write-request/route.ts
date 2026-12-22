import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';

/** 회원 본인이 게시판 글·댓글 쓰기 권한을 요청한다. 거절된 뒤에도 다시 요청할 수 있다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current || current.admin || !current.user) return NextResponse.json({ message: '회원 로그인이 필요합니다.' }, { status: 401 });
    const user = current.user;
    const { data, error } = await db().from('mvp_members')
      .update({ signup_status: 'pending', write_requested_at: new Date().toISOString() })
      .eq('id', user.id).in('signup_status', ['none', 'rejected']).select('id').maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ message: '이미 요청했거나 글을 쓸 수 있는 상태입니다. 새로고침해주세요.' }, { status: 409 });
    const { error: alertError } = await db().from('mvp_alerts').insert({
      kind: 'write_request', title: '글쓰기 권한 요청',
      detail: user.name + ' (' + user.club + ')', target_url: '/association', recipient_key: null,
    });
    // 알림이 실패해도 요청은 임원진 대시보드 첫 화면에 나온다.
    if (alertError) logServerError('[api/mvp/write-request] alert failed', alertError);
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/mvp/write-request] failed', cause);
    return NextResponse.json({ message: '글쓰기 권한을 요청하지 못했습니다. 잠시 후 다시 시도해주세요.' }, { status: 503 });
  }
}
