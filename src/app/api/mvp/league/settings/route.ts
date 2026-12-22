import { NextResponse } from 'next/server';
import { isAssociationOfficer } from '@/lib/mvpAuth';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { LEAGUE_SEASON } from '@/lib/league';
import { leagueDeadline } from '@/lib/leagueDeadline';

async function officer() {
  const current = await actor();
  return current && (current.admin || isAssociationOfficer(current.user)) ? current : null;
}
const denied = () => NextResponse.json({ message: '협회 임원만 이용할 수 있습니다.' }, { status: 403 });

async function summary() {
  const [deadline, teams] = await Promise.all([
    leagueDeadline(),
    db().from('mvp_league_teams').select('club').eq('season', LEAGUE_SEASON),
  ]);
  if (teams.error) throw teams.error;
  const rows = teams.data ?? [];
  return { season: LEAGUE_SEASON, ...deadline, teamCount: rows.length, clubCount: new Set(rows.map((row) => row.club)).size };
}

/** 협회 임원: 선수등록 마감일과 등록된 팀 수 */
export async function GET() {
  try {
    if (!await officer()) return denied();
    return NextResponse.json(await summary(), { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    logServerError('[api/mvp/league/settings] load failed', cause);
    return NextResponse.json({ message: '마감일을 불러오지 못했습니다.' }, { status: 503 });
  }
}

/** 협회 임원: 마감일 정하기 { closesOn: 'YYYY-MM-DD' | null } */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await officer();
    if (!current) return denied();
    const body = await request.json().catch(() => null);
    const closesOn = body?.closesOn;
    const valid = closesOn === null || (typeof closesOn === 'string' && /^20\d{2}-\d{2}-\d{2}$/.test(closesOn) &&
      !Number.isNaN(Date.parse(closesOn)) && new Date(closesOn).toISOString().slice(0, 10) === closesOn);
    if (!valid) return NextResponse.json({ message: '마감일을 확인해주세요.' }, { status: 400 });
    const { error } = await db().from('mvp_league_settings').upsert({
      season: LEAGUE_SEASON, closes_on: closesOn,
      updated_by: current.admin ? 'admin-root' : current.user.id, updated_at: new Date().toISOString(),
    }, { onConflict: 'season' });
    if (error) throw error;
    return NextResponse.json(await summary());
  } catch (cause) {
    logServerError('[api/mvp/league/settings] save failed', cause);
    return NextResponse.json({ message: '마감일을 저장하지 못했습니다.' }, { status: 503 });
  }
}
