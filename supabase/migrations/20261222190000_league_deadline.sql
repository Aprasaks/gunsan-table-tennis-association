-- 동호인리그 선수등록 마감일. 협회 임원이 정하고, 그날 밤 12시까지 등록할 수 있다. 비어 있으면 마감 없음.
create table if not exists public.mvp_league_settings (
  season text primary key,
  closes_on date,
  updated_by text not null default '',
  updated_at timestamptz not null default now()
);
alter table public.mvp_league_settings enable row level security;
