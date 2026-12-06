import { secretarySignature } from '@/lib/secretarySignature';
import { NextResponse } from 'next/server';
import { isAssociationOfficer, isPersonalClub } from '@/lib/mvpAuth';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';

export function transferView(row: Record<string, any>) {
  return {
    id: row.id, memberId: row.member_id, memberName: row.member_name,
    birthDate: row.birth_date ?? '', draftMemberId: row.draft_member_id ?? '',
    requestedBy: row.requested_by ?? '',
    gender: row.gender, rank: row.rank, phone: row.phone,
    fromClub: row.from_club, toClub: row.to_club,
    sourceChairUserId: row.source_chair_user_id,
    sourceChairName: row.source_chair_name,
    sourceChairSignatureDataUrl: row.source_chair_signature_data_url,
    requestDate: row.request_date, requestedAt: row.requested_at,
    status: row.status, processedBy: row.processed_by,
    processedAt: row.processed_at, adminNote: row.admin_note,
    destinationApprovedAt: row.destination_approved_at,
    destinationApprovedBy: row.destination_approved_by,
    sourceSignedAt: row.source_signed_at,
  };
}

export async function GET() {
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    const { data, error } = await db().from('mvp_transfers').select('*')
      .order('requested_at', { ascending: false }).limit(500);
    if (error) throw error;
    // Service-role 결과에서 이용자에게 허용된 신청만 반환한다.
    const rows = current.admin || isAssociationOfficer(current.user) ? data ?? [] :
      (data ?? []).filter((row) => row.member_id === current.user.id ||
        (current.user.position === '회장' && !isPersonalClub(current.user.club) &&
          (row.requested_by === current.user.id || row.source_chair_user_id === current.user.id ||
           row.to_club === current.user.club || row.from_club === current.user.club)));
    const officerView = current.admin || isAssociationOfficer(current.user);
    // 승인 당시 서명이 없던 신청은 기존 소속 회장의 현재 프로필 서명으로 서류를 채운다.
    const fallback = new Map<string, string>();
    if (officerView) {
      const ids = [...new Set(rows.filter((row) => !row.source_chair_signature_data_url && row.source_chair_user_id &&
        row.status !== 'pending_source_chair').map((row) => row.source_chair_user_id as string))];
      if (ids.length) {
        const { data: chairs } = await db().from('mvp_members').select('id, signature_data_url').in('id', ids);
        for (const chair of chairs ?? []) if (chair.signature_data_url) fallback.set(chair.id, chair.signature_data_url);
      }
    }
    const requests = rows.map((row) => {
      const view = transferView(row);
      if (officerView) {
        return view.sourceChairSignatureDataUrl || row.status === 'pending_source_chair' ? view :
          { ...view, sourceChairSignatureDataUrl: fallback.get(row.source_chair_user_id) ?? '' };
      }
      return row.source_chair_user_id === current.user.id ? view : { ...view, sourceChairSignatureDataUrl: '' };
    });
    const secretary = officerView ? await secretarySignature().catch(() => null) : null;
    return NextResponse.json({ requests, secretary });
  } catch (cause) {
    logServerError('[api/mvp/transfers] list failed', cause);
    return NextResponse.json({ message: '이적 신청을 불러오지 못했습니다.' }, { status: 503 });
  }
}

type RegistrationRow = {
  id?: unknown;
  name?: unknown;
  birthDate?: unknown;
  gender?: unknown;
  rank?: unknown;
  phone?: unknown;
  registrationType?: unknown;
};

export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    // 새 소속(B) 동호회 회장이 기존 소속(A) 동호회의 선수를 데려오겠다고 신청한다.
    const current = await actor();
    if (!current || current.admin || current.user.position !== '회장' || isPersonalClub(current.user.club)) {
      return NextResponse.json({ message: '이적 신청은 새로 받을 동호회의 회장만 할 수 있습니다.' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const source = String(body?.fromClub ?? '').trim();
    const wantedName = String(body?.name ?? '').replace(/\s/g, '');
    // 명부의 생년월일은 6자리(900101). 8자리(19900101)로 와도 뒤 6자리로 맞춘다.
    const birthDigits = String(body?.birthDate ?? '').replace(/\D/g, '');
    const wantedBirth = birthDigits.length === 8 ? birthDigits.slice(2) : birthDigits;
    const destination = current.user.club;
    if (!source || source.length > 100 || source === destination || isPersonalClub(source) ||
        !wantedName || wantedName.length > 80 || !/^\d{6}$/.test(wantedBirth)) {
      return NextResponse.json({ message: '기존 소속 동호회와 선수 이름, 생년월일(6자리)을 확인해주세요.' }, { status: 400 });
    }

    const client = db();
    const { data: roster, error: rosterError } = await client.from('mvp_rosters')
      .select('club,draft').eq('club', source).maybeSingle();
    if (rosterError) throw rosterError;
    const players: RegistrationRow[] = Array.isArray(roster?.draft?.members) ? roster.draft.members : [];
    // A동호회 명단은 B회장에게 보여주지 않고, 이름+생년월일이 맞는 선수만 서버에서 찾는다.
    const matches = players.filter((item) => String(item?.name ?? '').replace(/\s/g, '') === wantedName &&
      String(item?.birthDate ?? '').replace(/\D/g, '') === wantedBirth);
    if (!roster || !matches.length) {
      return NextResponse.json({ message: source + ' 선수등록 명단에서 해당 이름·생년월일의 선수를 찾지 못했습니다.' }, { status: 404 });
    }
    if (matches.length > 1) {
      return NextResponse.json({ message: source + ' 명단에 같은 이름·생년월일의 선수가 여러 명입니다. 협회에 문의해주세요.' }, { status: 409 });
    }
    const player = matches[0];
    const rowId = String(player.id ?? '').trim();
    const name = String(player.name ?? '').trim();
    const birthDate = String(player.birthDate ?? '').trim();
    const gender = String(player.gender ?? '');
    const rank = String(player.rank ?? '').trim();
    const phone = String(player.phone ?? '').replace(/\D/g, '');
    if (!rowId || rowId.length > 100 || !name || name.length > 80 || !/^\d{6}$/.test(birthDate) ||
        !['남', '여'].includes(gender) || !rank || rank.length > 40 || !/^\d{10,11}$/.test(phone)) {
      return NextResponse.json({ message: source + ' 명단에 이 선수의 성별·부수·연락처가 비어 있습니다. ' + source + ' 회장에게 명단 보완을 요청해주세요.' }, { status: 400 });
    }

    const { data: chairs, error: chairsError } = await client.from('mvp_members')
      .select('id,name').eq('club', source).eq('position', '회장').eq('member_status', 'active');
    if (chairsError) throw chairsError;
    if (!chairs?.length) return NextResponse.json({ message: source + '의 회장 계정이 없습니다. 관리자에게 직책 지정을 요청해주세요.' }, { status: 409 });
    if (chairs.length !== 1) return NextResponse.json({ message: source + ' 회장이 여러 명입니다. 관리자에게 확인해주세요.' }, { status: 409 });

    const { data: pending, error: pendingError } = await client.from('mvp_transfers')
      .select('id').eq('from_club', source).eq('member_name', name)
      .eq('birth_date', birthDate).in('status', ['pending_source_chair', 'pending_destination', 'pending_admin']).limit(1);
    if (pendingError) throw pendingError;
    if (pending?.length) return NextResponse.json({ message: '이미 처리 대기 중인 이적 신청입니다.' }, { status: 409 });

    const now = new Date().toISOString();
    const { data: transfer, error: insertError } = await client.from('mvp_transfers').insert({
      member_id: null, requested_by: current.user.id, draft_member_id: rowId,
      birth_date: birthDate, member_name: name, gender, rank, phone,
      from_club: source, to_club: destination,
      source_chair_user_id: chairs[0].id, source_chair_name: chairs[0].name,
      source_chair_signature_data_url: '',
      // B회장의 신청이 곧 새 소속의 동의다.
      destination_approved_by: current.user.id, destination_approved_at: now,
      request_date: new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }),
      status: 'pending_source_chair',
    }).select('id').single();
    if (insertError) {
      if (insertError.code === '23505') return NextResponse.json({ message: '이미 처리 대기 중인 이적 신청입니다.' }, { status: 409 });
      throw insertError;
    }
    const { error: alertError } = await client.from('mvp_alerts').insert({
      kind: 'transfer', title: '이적 신청서 도착',
      detail: name + ': ' + source + ' → ' + destination,
      target_url: '/members/transfer', recipient_key: chairs[0].id,
    });
    if (alertError) {
      const { error: cleanupError } = await client.from('mvp_transfers').delete().eq('id', transfer.id);
      if (cleanupError) logServerError('[api/mvp/transfers] failed to revert request', cleanupError);
      throw alertError;
    }
    return NextResponse.json({ ok: true, id: transfer.id, status: 'pending_source_chair', memberName: name }, { status: 201 });
  } catch (cause) {
    logServerError('[api/mvp/transfers] request failed', cause);
    return NextResponse.json({ message: '이적 신청을 저장하지 못했습니다.' }, { status: 503 });
  }
}
