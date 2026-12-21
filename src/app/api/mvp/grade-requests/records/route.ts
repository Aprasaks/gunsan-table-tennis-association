import { NextResponse } from 'next/server';
import { actor, db, logServerError } from '@/lib/mvpServer';
import { newttRecords, otherSiteLinks, sameClub, type PlayerRecord } from '@/lib/playerRecords';

export const dynamic = 'force-dynamic';

/** 같은 이름을 자꾸 바깥 사이트에 묻지 않도록 30분 동안 기억한다. */
const CACHE_MS = 30 * 60 * 1000;
const cache = new Map<string, { at: number; records: PlayerRecord[] }>();

/**
 * 이 회원이 거쳐 온 소속: 지금 소속 + 우리 DB의 이적 신청(반려 제외)에 나온 기존·새 소속.
 * 이적 신청은 계정이 없는 명단 선수로 들어가기도 해서 member_id 또는 이름+생년월일로 찾는다.
 */
async function memberClubs(user: { id: string; name: string; birthDate?: string; club?: string }) {
  const client = db();
  const queries = [client.from('mvp_transfers').select('from_club,to_club,status,request_date').eq('member_id', user.id)];
  const digits = String(user.birthDate ?? '').replace(/\D/g, '');
  // 이적 신청에는 생년월일 6자리(YYMMDD)로 저장된다.
  const birth = digits.length === 8 ? digits.slice(2) : digits;
  if (birth.length === 6) {
    queries.push(client.from('mvp_transfers').select('from_club,to_club,status,request_date')
      .eq('member_name', user.name).eq('birth_date', birth));
  }
  const clubs = new Map<string, string>();
  if (user.club) clubs.set(user.club, '지금 소속');
  for (const { data, error } of await Promise.all(queries)) {
    if (error) throw error;
    for (const row of data ?? []) {
      if (row.status === 'rejected') continue;
      const when = row.request_date ? ` (${row.request_date} 이적 신청)` : ' (이적 신청)';
      for (const club of [row.from_club, row.to_club]) if (club && !clubs.has(club)) clubs.set(club, '이전·이적 소속' + when);
    }
  }
  return [...clubs].map(([club, note]) => ({ club, note }));
}

/**
 * 로그인한 회원 '본인 이름'으로만 바깥 사이트 대회 기록을 찾는다.
 * 다른 사람 이름은 받지 않는다 (요청에 이름 칸이 없다).
 */
export async function GET() {
  try {
    const current = await actor();
    if (!current || current.admin || !current.user) return NextResponse.json({ message: '회원 로그인이 필요합니다.' }, { status: 401 });
    const { name, club } = current.user;
    if (!name?.trim()) return NextResponse.json({ message: '내 정보에 이름이 없습니다.' }, { status: 400 });

    let entry = cache.get(name);
    if (!entry || Date.now() - entry.at > CACHE_MS) {
      entry = { at: Date.now(), records: await newttRecords(name.trim()) };
      cache.set(name, entry);
    }
    const { records } = entry;
    const clubs = await memberClubs(current.user).catch((cause) => {
      logServerError('[api/mvp/grade-requests/records] transfer lookup failed', cause);
      return club ? [{ club, note: '지금 소속' }] : [];
    });

    return NextResponse.json({
      name, club: club ?? '',
      checkedAt: new Date(entry.at).toISOString(),
      clubs,
      records: records.map((record) => {
        const matched = clubs.find((item) => sameClub(record.club, item.club));
        return { ...record, mine: Boolean(matched), matchedClub: matched?.club ?? '' };
      }),
      links: otherSiteLinks(name),
    });
  } catch (cause) {
    logServerError('[api/mvp/grade-requests/records] lookup failed', cause);
    return NextResponse.json({ message: '대회 기록 사이트에 연결하지 못했습니다. 잠시 뒤 다시 눌러주세요.' }, { status: 502 });
  }
}
