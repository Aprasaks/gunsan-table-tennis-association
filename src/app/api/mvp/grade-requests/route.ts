import { NextResponse } from 'next/server';
import { isAssociationOfficer } from '@/lib/mvpAuth';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { GRADE_SEASON, gradeOptions, gradeView, seasonOpen, type GradeKind } from '@/lib/gradeAdjust';

/** 본인 신청은 누구나, 전체 목록은 협회 임원(관리자 포함)만 본다. */
export async function GET() {
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    const officer = current.admin || isAssociationOfficer(current.user);
    let query = db().from('mvp_grade_requests').select('*').eq('season', GRADE_SEASON.season)
      .order('created_at', { ascending: false }).limit(1000);
    if (!officer) query = query.eq('member_id', current.user!.id);
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ officer, requests: (data ?? []).map(gradeView) });
  } catch (cause) {
    logServerError('[api/mvp/grade-requests] list failed', cause);
    return NextResponse.json({ message: '부수조정 신청을 불러오지 못했습니다.' }, { status: 503 });
  }
}

/** 회원 본인이 부수조정을 신청한다. 이름·소속·부수·서명은 프로필에서 자동으로 채운다. */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current || current.admin || !current.user) return NextResponse.json({ message: '회원 로그인이 필요합니다.' }, { status: 401 });
    const user = current.user;
    if (user.signupStatus !== 'approved') return NextResponse.json({ message: '가입 승인을 받은 회원만 신청할 수 있습니다.' }, { status: 403 });
    if (!seasonOpen()) return NextResponse.json({ message: '지금은 부수조정 신청기간이 아닙니다.' }, { status: 409 });
    if (!user.signatureDataUrl) return NextResponse.json({ message: '내 정보에서 본인 서명을 먼저 등록해주세요.' }, { status: 400 });

    const body = await request.json().catch(() => null);
    const kind = String(body?.kind ?? '') as GradeKind;
    const reason = String(body?.reason ?? '').trim();
    const { options, blocked } = gradeOptions(user.gender, user.rank, user.birthDate);
    if (blocked) return NextResponse.json({ message: blocked }, { status: 400 });
    const option = options[kind];
    if (!option) return NextResponse.json({ message: '이 신청은 회원님의 나이·부수로는 할 수 없습니다.' }, { status: 400 });
    if (kind !== 'keep' && (reason.length < 2 || reason.length > 500)) {
      return NextResponse.json({ message: '조정 사유를 적어주세요. (500자 이내)' }, { status: 400 });
    }
    if (kind === 'down' && body?.conditionsConfirmed !== true) {
      return NextResponse.json({ message: '하향 신청 조건을 확인해주세요.' }, { status: 400 });
    }

    const client = db();
    const { data, error } = await client.from('mvp_grade_requests').insert({
      season: GRADE_SEASON.season, member_id: user.id, member_name: user.name, club: user.club,
      gender: user.gender, birth_date: user.birthDate ?? '', phone: user.phone ?? '',
      kind, from_rank: user.rank, to_rank: option.toRank, reason: reason.slice(0, 500),
      signature_data_url: user.signatureDataUrl, status: 'pending',
    }).select('*').single();
    if (error) {
      if (error.code === '23505') return NextResponse.json({ message: '이미 진행 중인 부수조정 신청이 있습니다.' }, { status: 409 });
      throw error;
    }
    const { error: alertError } = await client.from('mvp_alerts').insert({
      kind: 'grade_request', title: '부수조정 신청',
      detail: `${user.name} (${user.club}): ${user.rank} → ${option.toRank}`,
      target_url: '/members/grade', recipient_key: null,
    });
    if (alertError) logServerError('[api/mvp/grade-requests] alert failed', alertError);
    return NextResponse.json({ ok: true, request: gradeView(data) }, { status: 201 });
  } catch (cause) {
    logServerError('[api/mvp/grade-requests] create failed', cause);
    return NextResponse.json({ message: '부수조정 신청을 저장하지 못했습니다.' }, { status: 503 });
  }
}
