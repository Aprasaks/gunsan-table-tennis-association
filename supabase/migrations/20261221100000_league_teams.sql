-- 동호인리그 선수등록: 클럽 회원이 대표팀(웰빙A, 웰빙B …)을 만들고 회원명부의 선수를 넣는다.
-- 규칙
--   · 남자부·여자부 따로. 팀 이름은 클럽명 + A/B/C… (부별로 자동)
--   · 출전 6명(필수) + 후보 0~2명. 부수 제한 없음.
--   · 선수(후보 포함)는 한 시즌에 한 팀에만.
--   · 감독은 같은 클럽 여러 팀 겸임 가능, 하지만 선수로는 뛸 수 없다.
-- 선수 정보는 저장 당시 회원명부(mvp_rosters.draft.members)에서 복사해 둔다 (엑셀 명단용).

create table if not exists public.mvp_league_teams (
  id uuid primary key default gen_random_uuid(),
  season text not null,
  club text not null,
  gender text not null check (gender in ('남', '여')),
  letter text not null check (letter ~ '^[A-Z]$'),
  coach_row_id text not null,
  coach_name text not null,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (season, club, gender, letter)
);

create table if not exists public.mvp_league_team_players (
  team_id uuid not null references public.mvp_league_teams(id) on delete cascade,
  season text not null,
  club text not null,
  row_id text not null,
  name text not null,
  birth_date text not null default '',
  gender text not null,
  rank text not null default '',
  role text not null check (role in ('선수', '후보')),
  slot int not null,
  primary key (team_id, row_id),
  -- 한 선수는 한 시즌에 한 팀에만 (후보도 겸임 불가)
  unique (season, club, row_id)
);

create index if not exists mvp_league_teams_club_idx on public.mvp_league_teams (season, club, gender, letter);

alter table public.mvp_league_teams enable row level security;
alter table public.mvp_league_team_players enable row level security;

-- 팀 저장(새로 만들기·수정)을 한 번에 처리한다. 결과: {status, id, letter}
--   status: ok | missing | coach_is_player | player_is_coach | duplicate_player | full
create or replace function public.save_mvp_league_team(
  p_team uuid, p_season text, p_club text, p_gender text,
  p_coach_row_id text, p_coach_name text, p_players jsonb, p_actor uuid
) returns jsonb language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare
  t public.mvp_league_teams%rowtype;
  v_letter text;
begin
  -- 같은 클럽의 팀 저장은 한 번에 하나씩 (팀 글자·선수 중복 경쟁 방지)
  perform pg_advisory_xact_lock(hashtext('league:' || p_season || ':' || p_club));

  -- 감독이 (다른 팀 포함) 선수로 올라가 있으면 안 된다
  if exists (select 1 from public.mvp_league_team_players
             where season = p_season and club = p_club and row_id = p_coach_row_id
               and team_id is distinct from p_team) then
    return jsonb_build_object('status', 'coach_is_player');
  end if;
  if exists (select 1 from jsonb_array_elements(p_players) e where e->>'row_id' = p_coach_row_id) then
    return jsonb_build_object('status', 'coach_is_player');
  end if;
  -- 선수가 다른 팀 감독이면 안 된다
  if exists (select 1 from public.mvp_league_teams lt, jsonb_array_elements(p_players) e
             where lt.season = p_season and lt.club = p_club and lt.coach_row_id = e->>'row_id'
               and lt.id is distinct from p_team) then
    return jsonb_build_object('status', 'player_is_coach');
  end if;

  if p_team is null then
    select l into v_letter from unnest(string_to_array('A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y,Z', ',')) as l
      where not exists (select 1 from public.mvp_league_teams
                        where season = p_season and club = p_club and gender = p_gender and letter = l)
      order by l limit 1;
    if v_letter is null then return jsonb_build_object('status', 'full'); end if;
    insert into public.mvp_league_teams (season, club, gender, letter, coach_row_id, coach_name, created_by, updated_by)
      values (p_season, p_club, p_gender, v_letter, p_coach_row_id, p_coach_name, p_actor, p_actor)
      returning * into t;
  else
    select * into t from public.mvp_league_teams where id = p_team and season = p_season and club = p_club for update;
    if not found then return jsonb_build_object('status', 'missing'); end if;
    update public.mvp_league_teams set coach_row_id = p_coach_row_id, coach_name = p_coach_name,
      updated_by = p_actor, updated_at = now() where id = t.id;
    delete from public.mvp_league_team_players where team_id = t.id;
  end if;

  begin
    insert into public.mvp_league_team_players (team_id, season, club, row_id, name, birth_date, gender, rank, role, slot)
      select t.id, p_season, p_club, e->>'row_id', e->>'name', coalesce(e->>'birth_date', ''), e->>'gender',
             coalesce(e->>'rank', ''), e->>'role', (e->>'slot')::int
      from jsonb_array_elements(p_players) e;
  exception when unique_violation then
    raise exception 'duplicate_player' using errcode = 'P0001';
  end;

  return jsonb_build_object('status', 'ok', 'id', t.id, 'letter', t.letter);
exception when sqlstate 'P0001' then
  if sqlerrm = 'duplicate_player' then return jsonb_build_object('status', 'duplicate_player'); end if;
  raise;
end $function$;

revoke execute on function public.save_mvp_league_team(uuid, text, text, text, text, text, jsonb, uuid) from public, anon, authenticated;
