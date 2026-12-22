import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { SIGNUP_CLUBS } from '@/lib/clubs';
import { CLUB_FEE, MEMBER_FEE, canCheckFees, isFeeYear, rosterPeople, type FeePayment } from '@/lib/officeRoster';

async function listPayments(year: number): Promise<FeePayment[]> {
  const rows: FeePayment[] = [];
  // 한 번에 1000줄까지만 오므로 나눠 읽는다.
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db().from('mvp_fee_payments').select('*').eq('year', year)
      .order('kind').order('target_key').range(from, from + 999);
    if (error) throw error;
    rows.push(...(data ?? []).map((row) => ({
      kind: row.kind, key: row.target_key, name: row.name, club: row.club, amount: row.amount,
      checkedBy: row.checked_by_name, checkedAt: row.checked_at,
    })));
    if ((data ?? []).length < 1000) return rows;
  }
}

/** 연회비 납부 기록: ?year=2027. 협회장·총무·사무국장과 홈페이지 관리자(보기만)가 본다. */
export async function GET(request: Request) {
  try {
    const current = await actor();
    if (!current || !(current.admin || canCheckFees(current.user))) {
      return NextResponse.json({ message: '연회비는 협회장·총무·사무국장만 볼 수 있습니다.' }, { status: 403 });
    }
    const year = Number(new URL(request.url).searchParams.get('year'));
    if (!isFeeYear(year)) return NextResponse.json({ message: '연도를 확인해주세요.' }, { status: 400 });
    return NextResponse.json({ payments: await listPayments(year) });
  } catch (cause) {
    logServerError('[api/mvp/fees] list failed', cause);
    return NextResponse.json({ message: '연회비 기록을 불러오지 못했습니다.' }, { status: 503 });
  }
}

/** 납부 체크·해제: { year, kind: 'club'|'member', keys: string[], paid: boolean } */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current || current.admin || !canCheckFees(current.user)) {
      return NextResponse.json({ message: '연회비는 협회장·총무·사무국장만 체크할 수 있습니다.' }, { status: 403 });
    }
    const body = await request.json().catch(() => null);
    const year = Number(body?.year);
    const kind = body?.kind;
    const keys: string[] = Array.isArray(body?.keys) ? [...new Set<string>(body.keys.map(String))] : [];
    if (!isFeeYear(year) || !['club', 'member'].includes(kind) || typeof body?.paid !== 'boolean' ||
        !keys.length || keys.length > 200 || keys.some((key) => !key || key.length > 220)) {
      return NextResponse.json({ message: '체크할 대상을 확인해주세요.' }, { status: 400 });
    }

    const client = db();
    if (!body.paid) {
      // 해제는 한 건씩만 (실수로 여러 명이 한꺼번에 풀리지 않게)
      if (keys.length !== 1) return NextResponse.json({ message: '체크 해제는 한 건씩 해주세요.' }, { status: 400 });
      const { error } = await client.from('mvp_fee_payments').delete().eq('year', year).eq('kind', kind).eq('target_key', keys[0]);
      if (error) throw error;
      return NextResponse.json({ payments: await listPayments(year) });
    }

    // 이름·소속은 화면이 보낸 값을 믿지 않고 제출된 명부에서 다시 찾는다.
    const { data: rosters, error: rosterError } = await client.from('mvp_rosters')
      .select('club,submitted_at,submitted_snapshot').not('submitted_at', 'is', null).limit(200);
    if (rosterError) throw rosterError;
    const submitted = (rosters ?? []).map((row) => ({
      club: row.club, submittedAt: row.submitted_at,
      members: Array.isArray(row.submitted_snapshot?.members) ? row.submitted_snapshot.members : [],
    }));
    const people = new Map(rosterPeople(submitted).map((person) => [person.key, person]));
    const clubs = new Set<string>([...SIGNUP_CLUBS, ...submitted.map((row) => row.club)]);
    const stamp = { checked_by: current.user.id, checked_by_name: current.user.name, checked_at: new Date().toISOString() };
    const rows = [];
    for (const key of keys) {
      if (kind === 'club') {
        if (!clubs.has(key)) return NextResponse.json({ message: '없는 클럽입니다. 새로고침해주세요.' }, { status: 409 });
        rows.push({ year, kind, target_key: key, name: key, birth_date: '', club: key, amount: CLUB_FEE, ...stamp });
      } else {
        const person = people.get(key);
        if (!person) return NextResponse.json({ message: '명부가 바뀌었습니다. 새로고침한 뒤 다시 체크해주세요.' }, { status: 409 });
        rows.push({ year, kind, target_key: key, name: person.name, birth_date: person.birthDate, club: person.club, amount: MEMBER_FEE, ...stamp });
      }
    }
    // 이미 체크된 줄은 그대로 둔다 (처음 체크한 사람과 날짜를 지킨다)
    const { error } = await client.from('mvp_fee_payments').upsert(rows, { onConflict: 'year,kind,target_key', ignoreDuplicates: true });
    if (error) throw error;
    return NextResponse.json({ payments: await listPayments(year) });
  } catch (cause) {
    logServerError('[api/mvp/fees] save failed', cause);
    return NextResponse.json({ message: '연회비를 저장하지 못했습니다. 잠시 후 다시 시도해주세요.' }, { status: 503 });
  }
}
