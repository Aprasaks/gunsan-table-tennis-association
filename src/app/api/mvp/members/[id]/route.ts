import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { actor, db, passwordDigest, publicMember, sameOrigin, TITLES } from '@/lib/mvpServer';
import { CLUB_POSITIONS, defaultPermissions, isPersonalClub, PERMISSIONS, SINGLE_ASSOCIATION_TITLES, type Permissions } from '@/lib/mvpAuth';
/** 임원이 아니면 권한 없음. 체크값을 보냈으면 그대로, 직책만 바뀌었으면 그 직책의 기본 권한으로 */
function permissionColumns(title: string, previousTitle: string, sent: Permissions | undefined) {
  const next = !title ? defaultPermissions('') : sent ?? (title !== previousTitle ? defaultPermissions(title) : null);
  if (!next) return {};
  return { perm_signup: next.permSignup, perm_transfer: next.permTransfer, perm_notice: next.permNotice, perm_board: next.permBoard };
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current?.admin) return NextResponse.json({ message: '관리자 권한이 필요합니다.' }, { status: 403 });
    const { id } = await context.params;
    const body = await request.json().catch(() => null);
    if (!TITLES.includes(body?.associationTitle) || !CLUB_POSITIONS.includes(body?.position) ||
        !['active', 'withdrawn'].includes(body?.memberStatus)) {
      return NextResponse.json({ message: '직책과 회원 상태를 확인해주세요.' }, { status: 400 });
    }
    const sent = body.permissions;
    if (sent !== undefined && (typeof sent !== 'object' || sent === null ||
        PERMISSIONS.some(({ key }) => typeof sent[key] !== 'boolean'))) {
      return NextResponse.json({ message: '권한 값을 확인해주세요.' }, { status: 400 });
    }
    const { data: member, error: lookupError } = await db().from('mvp_members')
      .select('club, association_title').eq('id', id).single();
    if (lookupError || !member) return NextResponse.json({ message: '회원을 찾을 수 없습니다.' }, { status: 404 });
    if (isPersonalClub(member.club) && body.position !== '회원') {
      return NextResponse.json({ message: '개인 소속 회원에게는 회원 직책만 부여할 수 있습니다.' }, { status: 400 });
    }
    // 협회장·총무·사무국장은 활동 회원 중 1명만
    if (body.memberStatus === 'active' && SINGLE_ASSOCIATION_TITLES.some((title) => title === body.associationTitle)) {
      const { data: holders, error: holderError } = await db().from('mvp_members')
        .select('id, name, club').eq('association_title', body.associationTitle).eq('member_status', 'active').neq('id', id).limit(1);
      if (holderError) throw holderError;
      if (holders?.length) {
        const holder = holders[0];
        return NextResponse.json({ message: body.associationTitle + ' 직책은 1명만 맡을 수 있습니다. 현재 ' + holder.name + '(' + holder.club + ') 회원이 맡고 있으니 먼저 그 회원의 직책을 해제해주세요.' }, { status: 409 });
      }
    }
    const { data, error } = await db().from('mvp_members')
      .update({
        association_title: body.associationTitle, position: body.position, member_status: body.memberStatus,
        ...permissionColumns(body.associationTitle, member.association_title, sent),
      })
      .eq('id', id).select('*').single();
    if (error?.code === '23505') return NextResponse.json({ message: body.associationTitle + ' 직책은 1명만 맡을 수 있습니다.' }, { status: 409 });
    if (error || !data) return NextResponse.json({ message: '회원을 찾을 수 없습니다.' }, { status: 404 });
    return NextResponse.json({ user: publicMember(data) });
  } catch {
    return NextResponse.json({ message: '직책을 저장하지 못했습니다.' }, { status: 503 });
  }
}


export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current?.admin) return NextResponse.json({ message: '관리자 권한이 필요합니다.' }, { status: 403 });
    const body = await request.json().catch(() => null);
    if (body?.action !== 'reset-password') return NextResponse.json({ message: '요청을 확인해주세요.' }, { status: 400 });

    const { id } = await context.params;
    const temporaryPassword = 'GT!' + randomBytes(6).toString('hex');
    const { data, error } = await db().from('mvp_members')
      .update({ password_hash: passwordDigest(temporaryPassword) })
      .eq('id', id).select('id').single();
    if (error || !data) return NextResponse.json({ message: '회원을 찾을 수 없습니다.' }, { status: 404 });
    return NextResponse.json({ ok: true, temporaryPassword });
  } catch {
    return NextResponse.json({ message: '임시 비밀번호를 발급하지 못했습니다.' }, { status: 503 });
  }
}
