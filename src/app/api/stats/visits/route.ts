import { NextResponse } from 'next/server';
import { db, logServerError } from '@/lib/mvpServer';
import { kstDay } from '@/lib/siteVisits';

export const dynamic = 'force-dynamic';

type Row = { day: string; visitor: string; path: string; referrer: string | null };

/**
 * 방문자 수 (숫자만, 누가 왔는지는 없다). 아이폰 이디스 탁구 화면이 읽는다.
 * today/yesterday: 방문자(같은 날 같은 사람은 1) · 페이지뷰, days: 최근 7일, pages/referrers: 오늘 많이 본 곳·들어온 곳
 * members: 홈페이지 회원 수(숫자만) · 날짜별 가입 수, server: DB가 답하는 데 걸린 시간
 */
export async function GET() {
  try {
    const from = kstDay(-6);
    const started = Date.now();
    const { data: memberRows, error: memberError } = await db().from('mvp_members')
      .select('created_at, signup_status, member_status').limit(5000);
    if (memberError) throw memberError;
    const dbMs = Date.now() - started;
    const rows: Row[] = [];
    for (let start = 0; start < 50_000; start += 1000) {
      const { data, error } = await db()
        .from('site_visits')
        .select('day, visitor, path, referrer')
        .gte('day', from)
        .order('id')
        .range(start, start + 999);
      if (error) throw error;
      rows.push(...(data as Row[]));
      if (!data || data.length < 1000) break;
    }

    const days = Array.from({ length: 7 }, (_, i) => kstDay(i - 6)).map((day) => {
      const dayRows = rows.filter((r) => r.day === day);
      return { day, visitors: new Set(dayRows.map((r) => r.visitor)).size, views: dayRows.length };
    });
    const today = kstDay();
    const active = (memberRows ?? []).filter((m) => m.member_status !== 'withdrawn');
    const joinedDay = (m: { created_at: string | null }) => m.created_at ? kstDay(0, new Date(m.created_at)) : '';
    const members = {
      total: active.filter((m) => (m.signup_status ?? 'approved') === 'approved').length,
      pending: active.filter((m) => m.signup_status === 'pending').length,
      today: active.filter((m) => joinedDay(m) === today).length,
      week: active.filter((m) => joinedDay(m) >= from).length,
      days: days.map(({ day }) => ({ day, joined: active.filter((m) => joinedDay(m) === day).length })),
    };
    const top = (pick: (r: Row) => string | null) => {
      const counts = new Map<string, number>();
      for (const r of rows) {
        const key = r.day === today ? pick(r) : null;
        if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name, count]) => ({ name, count }));
    };

    return NextResponse.json(
      {
        today: days[6],
        yesterday: days[5],
        days,
        pages: top((r) => r.path),
        referrers: top((r) => r.referrer),
        members,
        server: { dbMs, region: process.env.VERCEL_REGION ?? '' },
        checkedAt: new Date().toISOString(),
      },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=60' } },
    );
  } catch (error) {
    logServerError('site visit stats', error);
    return NextResponse.json({ error: '방문자 기록을 아직 읽을 수 없습니다.' }, { status: 503 });
  }
}
