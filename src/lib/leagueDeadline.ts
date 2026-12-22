import { todayKst } from '@/lib/ads';
import { LEAGUE_SEASON } from '@/lib/league';
import { db } from '@/lib/mvpServer';

/** 선수등록 마감일. 마감일 당일 밤 12시(한국 시간)까지는 등록할 수 있다. */
export async function leagueDeadline(): Promise<{ closesOn: string | null; closed: boolean }> {
  const { data, error } = await db().from('mvp_league_settings').select('closes_on').eq('season', LEAGUE_SEASON).maybeSingle();
  if (error) throw error;
  const closesOn = data?.closes_on ? String(data.closes_on).slice(0, 10) : null;
  return { closesOn, closed: Boolean(closesOn && todayKst() > closesOn) };
}
