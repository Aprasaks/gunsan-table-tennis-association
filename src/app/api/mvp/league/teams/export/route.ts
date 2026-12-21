import { NextResponse } from 'next/server';
import { isAssociationOfficer } from '@/lib/mvpAuth';
import { actor, db, logServerError } from '@/lib/mvpServer';
import { LEAGUE_SEASON, teamName } from '@/lib/league';
import { buildLeagueWorkbook, leagueExportFilename, type LeagueExportTeam } from '@/lib/leagueExcel';

export const runtime = 'nodejs';

/** 협회 임원(관리자 포함)이 전체 클럽의 선수등록 명단을 엑셀로 받는다. */
export async function GET() {
  try {
    const current = await actor();
    if (!current || !(current.admin || isAssociationOfficer(current.user))) {
      return NextResponse.json({ message: '협회 임원만 내려받을 수 있습니다.' }, { status: 403 });
    }
    const client = db();
    const { data: teams, error } = await client.from('mvp_league_teams').select('*')
      .eq('season', LEAGUE_SEASON).order('club').order('letter');
    if (error) throw error;
    const { data: players, error: playerError } = await client.from('mvp_league_team_players').select('*')
      .eq('season', LEAGUE_SEASON).order('slot');
    if (playerError) throw playerError;

    const rows: LeagueExportTeam[] = (teams ?? []).map((team) => ({
      club: team.club, gender: team.gender, letter: team.letter, name: teamName(team.club, team.letter),
      coachName: team.coach_name,
      players: (players ?? []).filter((player) => player.team_id === team.id).map((player) => ({
        name: player.name, birthDate: player.birth_date, rank: player.rank, role: player.role, slot: player.slot,
      })),
    }));

    const buffer = await buildLeagueWorkbook(rows);
    return new NextResponse(buffer as ArrayBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(leagueExportFilename())}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (cause) {
    logServerError('[api/mvp/league/teams/export] failed', cause);
    return NextResponse.json({ message: '명단을 만들지 못했습니다.' }, { status: 503 });
  }
}
