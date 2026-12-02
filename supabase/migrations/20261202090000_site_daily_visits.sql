-- 하루 방문자 집계 (2026-12-02). 쿠키 없음, IP를 저장하지 않음.
-- 방문자 구분은 서버에서 만든 "하루짜리 해시"(IP+브라우저+날짜+비밀 소금)로만 하고, 이틀 지나면 지운다.
create table if not exists public.site_daily_visits (
  day date primary key,
  views integer not null default 0,
  visitors integer not null default 0
);

create table if not exists public.site_visit_seen (
  day date not null,
  visitor_hash text not null,
  primary key (day, visitor_hash)
);

alter table public.site_daily_visits enable row level security;
alter table public.site_visit_seen enable row level security;
-- 정책 없음: 서버(service role)만 읽고 쓴다.

create or replace function public.record_site_visit(p_day date, p_hash text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fresh boolean;
begin
  insert into site_visit_seen (day, visitor_hash) values (p_day, p_hash) on conflict do nothing;
  fresh := found;
  insert into site_daily_visits (day, views, visitors)
    values (p_day, 1, case when fresh then 1 else 0 end)
  on conflict (day) do update
    set views = site_daily_visits.views + 1,
        visitors = site_daily_visits.visitors + (case when fresh then 1 else 0 end);
  delete from site_visit_seen where day < p_day - 2;
end;
$$;

revoke all on function public.record_site_visit(date, text) from public, anon, authenticated;
