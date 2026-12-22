import { NextResponse } from 'next/server';
import { canApproveSignup } from '@/lib/mvpAuth';
import { actor, db, logServerError, publicMember, sameOrigin } from '@/lib/mvpServer';

/** 글쓰기 권한 승인: 관리자 또는 '회원 요청 승인' 권한을 받은 협회 임원 */
async function approver() {
  const current = await actor();
  if (!current) return null;
  return current.admin || canApproveSignup(current.user) ? current : null;
}

/** 처리할 글쓰기 권한 요청 목록 */
export async function GET() {
  try {
    if (!await approver()) return NextResponse.json({ message: '회원 요청 승인 권한이 없습니다.' }, { status: 403 });
    const { data, error } = await db().from('mvp_members').select('*')
      .eq('signup_status', 'pending').eq('member_status', 'active')
      .order('write_requested_at', { ascending: true }).limit(200);
    if (error) throw error;
    return NextResponse.json({ members: (data ?? []).map(publicMember) });
  } catch (cause) {
    logServerError('[api/mvp/signups] failed to list', cause);
    return NextResponse.json({ message: '글쓰기 권한 요청 목록을 불러오지 못했습니다.' }, { status: 503 });
  }
}

/** { id, action: 'approve' | 'reject' } */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    if (!await approver()) return NextResponse.json({ message: '회원 요청 승인 권한이 없습니다.' }, { status: 403 });
    const body = await request.json().catch(() => null);
    if (!/^[0-9a-f-]{36}$/.test(String(body?.id ?? '')) || !['approve', 'reject'].includes(body?.action)) {
      return NextResponse.json({ message: '요청을 확인해주세요.' }, { status: 400 });
    }
    const { data, error } = await db().from('mvp_members')
      .update({ signup_status: body.action === 'approve' ? 'approved' : 'rejected' })
      .eq('id', body.id).eq('signup_status', 'pending').select('id').maybeSingle();
    if (error) throw error;
    if (!data) return NextResponse.json({ message: '이미 처리했거나 없는 요청입니다.' }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/mvp/signups] failed to update', cause);
    return NextResponse.json({ message: '글쓰기 권한 요청을 처리하지 못했습니다.' }, { status: 503 });
  }
}
