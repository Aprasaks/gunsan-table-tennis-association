import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';

/**
 * 임원진 대시보드 > 홈페이지 회원: 아이디 삭제 (되돌릴 수 없음). 홈페이지 관리자만 할 수 있다.
 * 보통은 관리자 대시보드의 탈퇴 처리를 쓴다. 삭제하면 탈퇴 기록이 없어 다시 가입할 수 있다.
 * 이적 기록은 이름으로 남고, 선수등록 명단은 동호회 단위라 그대로 남는다.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current?.admin) return NextResponse.json({ message: '회원 탈퇴·삭제는 홈페이지 관리자만 할 수 있습니다.' }, { status: 403 });
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    const { data, error } = await db().rpc('delete_mvp_member', { p_member: id });
    if (error) throw error;
    if (data !== 'ok') {
      const messages: Record<string, string> = {
        missing: '이미 삭제된 회원입니다.',
      };
      return NextResponse.json({ message: messages[String(data)] ?? '삭제하지 못했습니다.' }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/mvp/members/delete]', cause);
    return NextResponse.json({ message: '회원을 삭제하지 못했습니다.' }, { status: 503 });
  }
}
