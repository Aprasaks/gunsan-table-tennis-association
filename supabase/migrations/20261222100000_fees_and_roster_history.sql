-- 임원진 대시보드: 연회비 체크 + 제출 명부 보관
-- 새 표 2개와 트리거 1개만 만든다. 기존 표의 내용은 바꾸지 않는다.

-- 1) 연회비. 줄이 있으면 납부, 없으면 미납. 명부와 따로 두어 명단을 다시 제출하거나 클럽을 옮겨도 남는다.
create table if not exists public.mvp_fee_payments (
  year int not null check (year between 2020 and 2100),
  kind text not null check (kind in ('club', 'member')),
  target_key text not null,            -- club: 클럽명, member: 이름|생년월일6자리
  name text not null default '',
  birth_date text not null default '',
  club text not null,                  -- 체크할 때의 소속
  amount int not null check (amount > 0),
  checked_by uuid,
  checked_by_name text not null default '',
  checked_at timestamptz not null default now(),
  primary key (year, kind, target_key)
);
alter table public.mvp_fee_payments enable row level security;

-- 2) 제출 명부 보관. 클럽이 다시 제출해도 예전 제출본이 남는다.
create table if not exists public.mvp_roster_history (
  club text not null,
  submitted_at timestamptz not null,
  snapshot jsonb not null,
  primary key (club, submitted_at)
);
alter table public.mvp_roster_history enable row level security;

create or replace function public.keep_mvp_roster_history()
returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $function$
begin
  if new.submitted_at is not null and new.submitted_snapshot is not null then
    insert into public.mvp_roster_history (club, submitted_at, snapshot)
      values (new.club, new.submitted_at, new.submitted_snapshot)
      on conflict (club, submitted_at) do nothing;
  end if;
  return new;
end $function$;
revoke execute on function public.keep_mvp_roster_history() from public, anon, authenticated;

create or replace trigger mvp_roster_history_keep after insert or update on public.mvp_rosters
  for each row execute function public.keep_mvp_roster_history();

-- 지금 있는 제출본도 옮겨 둔다.
insert into public.mvp_roster_history (club, submitted_at, snapshot)
  select club, submitted_at, submitted_snapshot from public.mvp_rosters
  where submitted_at is not null and submitted_snapshot is not null
  on conflict (club, submitted_at) do nothing;
