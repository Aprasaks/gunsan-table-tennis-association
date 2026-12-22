import { NextResponse } from 'next/server';
import { canSubmitClubRoster, isPersonalClub, type MvpUser } from '@/lib/mvpAuth';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import {
  LEAGUE_PLAYERS, LEAGUE_SEASON, LEAGUE_SUBS, rosterRowId, teamName,
  type LeagueGender, type LeagueRosterMember, type LeagueTeam,
} from '@/lib/league';
import { leagueDeadline } from '@/lib/leagueDeadline';
import { personKey } from '@/lib/officeRoster';

type RosterRow = { id?: unknown; name?: unknown; birthDate?: unknown; gender?: unknown; rank?: unknown };
type FullMember = LeagueRosterMember & { birthDate: string };

/**
 * 소속 동호회 회원명부에 이름·생년월일이 있는 회원만 선수등록을 쓸 수 있다. 회장·총무도 예외가 없다.
 * 소속은 가입할 때 본인이 고르므로, 명부로 확인하지 않으면 아무나 그 동호회 회원 명단을 보게 된다.
 */
async function leagueUser(): Promise<{ user: MvpUser; roster: Awaited<ReturnType<typeof clubRoster>> } | { error: NextResponse }> {
  const current = await actor();
  if (!current || current.admin || !current.user) {
    return { error: NextResponse.json({ message: '회원 로그인이 필요합니다.' }, { status: 401 }) };
  }
  const user = current.user;
  if (isPersonalClub(user.club)) {
    return { error: NextResponse.json({ message: '동호회 소속 회원만 선수등록을 할 수 있습니다.' }, { status: 403 }) };
  }
  const roster = await clubRoster(user.club);
  const mine = personKey(user.name, user.birthDate, user.club);
  if (![...roster.members.values()].some((member) => personKey(member.name, member.birthDate, user.club) === mine)) {
    return { error: NextResponse.json({ message: roster.exists
      ? user.club + ' 회원명부에 회원님의 이름과 생년월일이 없습니다. 동호회 회장이나 총무에게 회원등록을 요청해주세요.'
      : user.club + ' 회원명부가 아직 없습니다. 동호회 회장이나 총무가 회원등록을 한 뒤 이용할 수 있습니다.' }, { status: 403 }) };
  }
  return { user, roster };
}

/** 우리 클럽 회원명부 (회장·총무가 회원등록에서 올린 명단) */
async function clubRoster(club: string) {
  const { data, error } = await db().from('mvp_rosters').select('draft').eq('club', club).maybeSingle();
  if (error) throw error;
  const rows: RosterRow[] = Array.isArray(data?.draft?.members) ? data.draft.members : [];
  const members = new Map<string, FullMember>();
  for (const row of rows) {
    const name = String(row.name ?? '').trim();
    const gender = String(row.gender ?? '');
    if (!name || !['남', '여'].includes(gender)) continue;
    const birthDate = String(row.birthDate ?? '').replace(/\D/g, '');
    const rowId = rosterRowId(row);
    if (members.has(rowId)) continue;
    members.set(rowId, {
      rowId, name: name.slice(0, 80), gender, rank: String(row.rank ?? '').slice(0, 40),
      birthYear: birthDate.slice(0, 2), birthDate: birthDate.slice(0, 6),
    });
  }
  return { exists: Boolean(data), members };
}

function canEditTeam(user: MvpUser, createdBy: string | null) {
  return createdBy === user.id || canSubmitClubRoster(user);
}

async function clubTeams(user: MvpUser): Promise<LeagueTeam[]> {
  const client = db();
  const { data: teams, error } = await client.from('mvp_league_teams').select('*')
    .eq('season', LEAGUE_SEASON).eq('club', user.club).order('gender').order('letter');
  if (error) throw error;
  const ids = (teams ?? []).map((team) => team.id);
  const { data: players, error: playerError } = ids.length
    ? await client.from('mvp_league_team_players').select('*').in('team_id', ids).order('slot')
    : { data: [], error: null };
  if (playerError) throw playerError;
  return (teams ?? []).map((team) => ({
    id: team.id, club: team.club, gender: team.gender, letter: team.letter,
    name: teamName(team.club, team.letter), coachRowId: team.coach_row_id, coachName: team.coach_name,
    players: (players ?? []).filter((player) => player.team_id === team.id).map((player) => ({
      rowId: player.row_id, name: player.name, gender: player.gender, rank: player.rank, role: player.role, slot: player.slot,
    })),
    canEdit: canEditTeam(user, team.created_by), updatedAt: team.updated_at,
  }));
}

export async function GET() {
  try {
    const found = await leagueUser();
    if ('error' in found) return found.error;
    const { user, roster } = found;
    const [teams, deadline] = await Promise.all([clubTeams(user), leagueDeadline()]);
    return NextResponse.json({
      season: LEAGUE_SEASON, club: user.club, rosterExists: roster.exists,
      roster: [...roster.members.values()].map(({ birthDate: _birthDate, ...member }) => member),
      teams, ...deadline,
    });
  } catch (cause) {
    logServerError('[api/mvp/league/teams] list failed', cause);
    return NextResponse.json({ message: '선수등록 내역을 불러오지 못했습니다.' }, { status: 503 });
  }
}

const SAVE_MESSAGES: Record<string, [string, number]> = {
  missing: ['팀을 찾지 못했습니다. 새로고침해주세요.', 404],
  coach_is_player: ['감독은 선수로 등록할 수 없습니다. 이미 다른 팀 선수로 등록된 사람은 감독이 될 수 없습니다.', 409],
  player_is_coach: ['다른 팀 감독은 선수로 등록할 수 없습니다.', 409],
  duplicate_player: ['이미 다른 팀에 등록된 선수가 있습니다. 새로고침 후 다시 확인해주세요.', 409],
  full: ['더 이상 팀을 만들 수 없습니다.', 409],
};

function closedResponse() {
  return NextResponse.json({ message: '선수등록이 마감되어 더 이상 바꿀 수 없습니다. 협회에 문의해주세요.' }, { status: 403 });
}

/** 팀 만들기·수정: { id?, gender, coachRowId, players: [{ rowId, role }] } */
export async function POST(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const found = await leagueUser();
    if ('error' in found) return found.error;
    const { user, roster } = found;
    if ((await leagueDeadline()).closed) return closedResponse();
    const body = await request.json().catch(() => null);
    const teamId = body?.id ? String(body.id) : null;
    const gender = String(body?.gender ?? '') as LeagueGender;
    const coachRowId = String(body?.coachRowId ?? '');
    const picks: { rowId?: unknown; role?: unknown }[] = Array.isArray(body?.players) ? body.players : [];
    if (teamId && !/^[0-9a-f-]{36}$/.test(teamId)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    if (!['남', '여'].includes(gender)) return NextResponse.json({ message: '남자부·여자부를 골라주세요.' }, { status: 400 });

    const coach = roster.members.get(coachRowId);
    if (!coach) return NextResponse.json({ message: '감독을 회원명부에서 골라주세요.' }, { status: 400 });

    const starters = picks.filter((pick) => pick?.role === '선수');
    const subs = picks.filter((pick) => pick?.role === '후보');
    if (starters.length !== LEAGUE_PLAYERS || subs.length > LEAGUE_SUBS || starters.length + subs.length !== picks.length) {
      return NextResponse.json({ message: `출전 선수 ${LEAGUE_PLAYERS}명을 모두 고르고, 후보는 ${LEAGUE_SUBS}명까지 고를 수 있습니다.` }, { status: 400 });
    }
    const seen = new Set<string>();
    const players = [];
    for (const [index, pick] of [...starters, ...subs].entries()) {
      const member = roster.members.get(String(pick.rowId ?? ''));
      if (!member) return NextResponse.json({ message: '회원명부에 없는 선수가 있습니다. 새로고침해주세요.' }, { status: 400 });
      if (member.gender !== gender) return NextResponse.json({ message: `${member.name} 선수는 ${gender === '남' ? '남자부' : '여자부'}에 등록할 수 없습니다.` }, { status: 400 });
      if (seen.has(member.rowId)) return NextResponse.json({ message: `${member.name} 선수가 두 번 들어갔습니다.` }, { status: 400 });
      if (member.rowId === coach.rowId) return NextResponse.json({ message: '감독은 선수로 뛸 수 없습니다.' }, { status: 400 });
      seen.add(member.rowId);
      players.push({
        row_id: member.rowId, name: member.name, birth_date: member.birthDate, gender: member.gender,
        rank: member.rank, role: pick.role, slot: index + 1,
      });
    }

    const client = db();
    if (teamId) {
      const { data: team, error } = await client.from('mvp_league_teams').select('created_by,club,gender')
        .eq('id', teamId).eq('season', LEAGUE_SEASON).maybeSingle();
      if (error) throw error;
      if (!team || team.club !== user.club) return NextResponse.json({ message: '팀을 찾지 못했습니다.' }, { status: 404 });
      if (team.gender !== gender) return NextResponse.json({ message: '팀의 남자부·여자부는 바꿀 수 없습니다.' }, { status: 400 });
      if (!canEditTeam(user, team.created_by)) return NextResponse.json({ message: '팀을 만든 사람이나 동호회 회장·총무만 고칠 수 있습니다.' }, { status: 403 });
    }

    const { data, error } = await client.rpc('save_mvp_league_team', {
      p_team: teamId, p_season: LEAGUE_SEASON, p_club: user.club, p_gender: gender,
      p_coach_row_id: coach.rowId, p_coach_name: coach.name, p_players: players, p_actor: user.id,
    });
    if (error) throw error;
    const status = String(data?.status ?? '');
    if (status !== 'ok') {
      const [message, code] = SAVE_MESSAGES[status] ?? ['팀을 저장하지 못했습니다.', 409];
      return NextResponse.json({ message }, { status: code });
    }
    return NextResponse.json({ ok: true, id: data.id, name: teamName(user.club, data.letter), teams: await clubTeams(user) });
  } catch (cause) {
    logServerError('[api/mvp/league/teams] save failed', cause);
    return NextResponse.json({ message: '팀을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.' }, { status: 503 });
  }
}

/** 팀 삭제: ?id=... */
export async function DELETE(request: Request) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const found = await leagueUser();
    if ('error' in found) return found.error;
    const { user } = found;
    if ((await leagueDeadline()).closed) return closedResponse();
    const teamId = new URL(request.url).searchParams.get('id') ?? '';
    if (!/^[0-9a-f-]{36}$/.test(teamId)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 400 });
    const client = db();
    const { data: team, error } = await client.from('mvp_league_teams').select('created_by,club')
      .eq('id', teamId).eq('season', LEAGUE_SEASON).maybeSingle();
    if (error) throw error;
    if (!team || team.club !== user.club) return NextResponse.json({ message: '팀을 찾지 못했습니다.' }, { status: 404 });
    if (!canEditTeam(user, team.created_by)) return NextResponse.json({ message: '팀을 만든 사람이나 동호회 회장·총무만 지울 수 있습니다.' }, { status: 403 });
    const { error: deleteError } = await client.from('mvp_league_teams').delete().eq('id', teamId);
    if (deleteError) throw deleteError;
    return NextResponse.json({ ok: true, teams: await clubTeams(user) });
  } catch (cause) {
    logServerError('[api/mvp/league/teams] delete failed', cause);
    return NextResponse.json({ message: '팀을 지우지 못했습니다.' }, { status: 503 });
  }
}
