import { NextResponse } from 'next/server';
import { actor, db, publicMember } from '@/lib/mvpServer';
import { isAssociationOfficer } from '@/lib/mvpAuth';
export async function GET() {
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    const { data, error } = await db().from('mvp_members').select('*').order('name');
    if (error) throw error;
    const users = (data ?? []).map(publicMember);
    if (current.admin) return NextResponse.json({ users });
    // 협회 임원은 협회관리 화면에서 전체 가입 회원을 본다. 서명 이미지는 내려주지 않는다.
    if (isAssociationOfficer(current.user)) {
      return NextResponse.json({ users: users.map((u) => ({ ...u, signatureDataUrl: undefined })) });
    }
    return NextResponse.json({ users: users.filter((u) =>
      u.id === current.user.id || (current.user.position === '회장' && u.club === current.user.club)) });
  } catch {
    return NextResponse.json({ message: '회원 목록을 불러오지 못했습니다.' }, { status: 503 });
  }
}
