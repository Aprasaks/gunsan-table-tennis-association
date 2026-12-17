import { NextResponse } from 'next/server';
import { isAssociationOfficer } from '@/lib/mvpAuth';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { gradeView } from '@/lib/gradeAdjust';

type Params = { params: Promise<{ id: string }> };

/** 임원: forward(도 협회 제출) · approve(승인, 회원 부수 변경) · reject(반려) · reopen(접수 대기로 되돌리기) */
export async function PATCH(request: Request, { params }: Params) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    const current = await actor();
    if (!current || !(current.admin || isAssociationOfficer(current.user))) {
      return NextResponse.json({ message: '협회 임원만 처리할 수 있습니다.' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const action = String(body?.action ?? '');
    const note = String(body?.note ?? '').trim().slice(0, 300);
    const client = db();
    const { data: row, error } = await client.from('mvp_grade_requests').select('*').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!row) return NextResponse.json({ message: '신청을 찾지 못했습니다.' }, { status: 404 });

    const allowed: Record<string, string[]> = {
      forward: ['pending'], approve: ['pending', 'forwarded'], reject: ['pending', 'forwarded'], reopen: ['forwarded', 'rejected'],
    };
    if (!allowed[action]) return NextResponse.json({ message: '잘못된 처리입니다.' }, { status: 400 });
    if (!allowed[action].includes(row.status)) return NextResponse.json({ message: '이미 처리된 신청입니다. 새로고침해주세요.' }, { status: 409 });
    if (action === 'reject' && !note) return NextResponse.json({ message: '반려 사유를 적어주세요.' }, { status: 400 });

    const status = action === 'forward' ? 'forwarded' : action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'pending';
    const by = current.admin ? '관리자' : current.user!.name;
    if (action === 'approve' && row.kind !== 'keep') {
      // 승인 결과를 회원 부수에 바로 반영한다. 신청 뒤에 부수가 바뀌었으면 덮어쓰지 않는다.
      const { data: member, error: memberError } = await client.from('mvp_members').select('rank').eq('id', row.member_id).maybeSingle();
      if (memberError) throw memberError;
      if (member && member.rank !== row.from_rank) {
        return NextResponse.json({ message: `회원 부수가 신청 뒤에 ${member.rank}(으)로 바뀌었습니다. 확인 후 회원 정보에서 직접 고쳐주세요.` }, { status: 409 });
      }
      if (member) {
        const { error: rankError } = await client.from('mvp_members').update({ rank: row.to_rank }).eq('id', row.member_id).eq('rank', row.from_rank);
        if (rankError) throw rankError;
      }
    }
    const { data: updated, error: updateError } = await client.from('mvp_grade_requests').update({
      status, admin_note: action === 'reopen' ? '' : note || row.admin_note,
      processed_by: action === 'reopen' ? '' : by, processed_at: action === 'reopen' ? null : new Date().toISOString(),
    }).eq('id', id).eq('status', row.status).select('*').single();
    if (updateError) throw updateError;
    return NextResponse.json({ ok: true, request: gradeView(updated) });
  } catch (cause) {
    logServerError('[api/mvp/grade-requests/id] update failed', cause);
    return NextResponse.json({ message: '처리하지 못했습니다.' }, { status: 503 });
  }
}

/** 본인: 협회 접수 전(pending)이면 신청을 취소할 수 있다. */
export async function DELETE(request: Request, { params }: Params) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const { id } = await params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    const current = await actor();
    if (!current || current.admin || !current.user) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    const { data, error } = await db().from('mvp_grade_requests').delete()
      .eq('id', id).eq('member_id', current.user.id).eq('status', 'pending').select('id');
    if (error) throw error;
    if (!data?.length) return NextResponse.json({ message: '협회가 이미 처리한 신청은 취소할 수 없습니다. 사무국에 문의해주세요.' }, { status: 409 });
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/mvp/grade-requests/id] delete failed', cause);
    return NextResponse.json({ message: '신청을 취소하지 못했습니다.' }, { status: 503 });
  }
}
