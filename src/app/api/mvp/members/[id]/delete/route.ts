import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { canApproveSignup } from '@/lib/mvpAuth';

/**
 * 협회관리 > 홈페이지 회원: 아이디 삭제 (되돌릴 수 없음).
 * 이적 기록은 이름으로 남고, 선수등록 명단은 같은 동호회 회장·총무에게 넘어간다.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    if (!current.admin && !canApproveSignup(current.user)) {
      return NextResponse.json({ message: '가입 승인 권한이 있는 협회 임원(협회장·총무)만 삭제할 수 있습니다.' }, { status: 403 });
    }
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    if (!current.admin && current.user?.id === id) {
      return NextResponse.json({ message: '본인 아이디는 삭제할 수 없습니다.' }, { status: 400 });
    }
    const { data: member } = await db().from('mvp_members').select('association_title').eq('id', id).maybeSingle();
    if (!member) return NextResponse.json({ message: '이미 삭제된 회원입니다.' }, { status: 404 });
    if (member.association_title && !current.admin) {
      return NextResponse.json({ message: '협회 임원(' + member.association_title + ')은 관리자만 삭제할 수 있습니다.' }, { status: 403 });
    }
    const { data, error } = await db().rpc('delete_mvp_member', { p_member: id });
    if (error) throw error;
    if (data !== 'ok') {
      const messages: Record<string, string> = {
        missing: '이미 삭제된 회원입니다.',
        roster_manager: '이 회원이 동호회 선수등록 명단을 관리하고 있습니다. 같은 동호회에 회장이나 총무를 먼저 지정한 뒤 삭제해주세요.',
        roster_conflict: '선수등록 명단을 넘길 회장·총무에게 이미 다른 명단이 있습니다. 관리자에게 문의해주세요.',
      };
      return NextResponse.json({ message: messages[String(data)] ?? '삭제하지 못했습니다.' }, { status: 409 });
    }
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/mvp/members/delete]', cause);
    return NextResponse.json({ message: '회원을 삭제하지 못했습니다.' }, { status: 503 });
  }
}
