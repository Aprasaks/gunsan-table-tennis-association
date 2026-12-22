import { NextResponse } from 'next/server';
import { db, isWithdrawnPerson, passwordDigest, sameOrigin } from '@/lib/mvpServer';
import { isSignupClub } from '@/lib/clubs';

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  const body = await request.json().catch(() => null);
  const phone = String(body?.phone ?? '').replace(/\D/g, '');
  if (body?.privacyAgreed !== true) {
    return NextResponse.json({ message: '개인정보 수집·이용 동의가 필요합니다.' }, { status: 400 });
  }
  if (!String(body?.name ?? '').trim() || !/^\d{6}$/.test(body?.birthDate) ||
      !['남', '여'].includes(body?.gender) || !/^\d{10,11}$/.test(phone) ||
      !isSignupClub(String(body?.club ?? '')) || !String(body?.rank ?? '').trim() ||
      String(body?.password ?? '').length < 6) {
    return NextResponse.json({ message: '필수 정보와 6자 이상의 비밀번호를 확인해주세요.' }, { status: 400 });
  }
  const signature = String(body?.signatureDataUrl ?? '');
  if (!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(signature) || signature.length > 300_000) {
    return NextResponse.json({ message: '본인 서명을 등록해주세요.' }, { status: 400 });
  }
  try {
    if (await isWithdrawnPerson(phone, String(body.name), String(body.birthDate))) {
      return NextResponse.json({ message: '탈퇴 처리된 회원은 다시 가입할 수 없습니다. 협회에 문의해주세요.' }, { status: 409 });
    }
    const { error } = await db().from('mvp_members').insert({
      name: String(body.name).trim().slice(0, 80), birth_date: body.birthDate,
      gender: body.gender, phone, club: String(body.club).trim().slice(0, 100),
      rank: String(body.rank).slice(0, 40), position: '회원', association_title: '',
      signup_status: 'none', // 가입은 바로 되고, 게시판 글쓰기만 따로 요청한다
      password_hash: passwordDigest(body.password),
      signature_data_url: signature,
    });
    if (error?.code === '23505') return NextResponse.json({ message: '이미 가입된 휴대폰번호입니다.' }, { status: 409 });
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ message: '회원가입을 저장하지 못했습니다. 관리자에게 문의해주세요.' }, { status: 503 });
  }
}
