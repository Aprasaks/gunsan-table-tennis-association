import { NextResponse } from 'next/server';
import { actor, db, isWithdrawnPerson, passwordDigest, sameOrigin } from '@/lib/mvpServer';
import { canApproveSignup } from '@/lib/mvpAuth';
import { isAccountClub, ranksFor } from '@/lib/clubs';

/**
 * 관리자·회원 요청 승인 권한 임원이 회원 계정을 직접 만들어 준다.
 * 아이디는 휴대폰번호, 처음 비밀번호는 등록자가 정해 본인에게 알려준다. 협회가 확인한 사람이라 글쓰기 권한도 바로 준다.
 */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    if (!current.admin && !canApproveSignup(current.user)) {
      return NextResponse.json({ message: '회원 요청 승인 권한이 있는 협회 임원만 계정을 등록할 수 있습니다.' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const name = String(body?.name ?? '').trim();
    const phone = String(body?.phone ?? '').replace(/\D/g, '');
    const club = String(body?.club ?? '');
    const gender = String(body?.gender ?? '');
    const rank = String(body?.rank ?? '');
    const password = String(body?.password ?? '');
    if (!name || !/^\d{6}$/.test(String(body?.birthDate ?? '')) || !['남', '여'].includes(gender) ||
        !/^\d{10,11}$/.test(phone) || !isAccountClub(club) || !ranksFor(gender).some(([value]) => value === rank)) {
      return NextResponse.json({ message: '이름·생년월일(6자리)·성별·휴대폰번호·소속·부수를 확인해주세요.' }, { status: 400 });
    }
    if (password.length < 8 || password.length > 72) {
      return NextResponse.json({ message: '처음 비밀번호는 8자 이상이어야 합니다.' }, { status: 400 });
    }
    if (await isWithdrawnPerson(phone, name, String(body.birthDate))) {
      return NextResponse.json({ message: '탈퇴 처리된 회원입니다. 홈페이지 관리자가 관리자 대시보드에서 되살려야 합니다.' }, { status: 409 });
    }
    const { data, error } = await db().from('mvp_members').insert({
      name: name.slice(0, 80), birth_date: body.birthDate, gender, phone,
      club, rank, position: '회원', association_title: '',
      signup_status: 'approved',
      password_hash: passwordDigest(password),
    }).select('id').single();
    if (error?.code === '23505') return NextResponse.json({ message: '이미 가입된 휴대폰번호입니다.' }, { status: 409 });
    if (error || !data) throw error;
    return NextResponse.json({ ok: true, id: data.id, phone });
  } catch {
    return NextResponse.json({ message: '계정을 등록하지 못했습니다.' }, { status: 503 });
  }
}
