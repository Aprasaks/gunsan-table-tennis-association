-- 방문자 통계 (2026-12-03): 쪽 하나 볼 때마다 한 줄.
-- IP·브라우저 정보는 저장하지 않는다. visitor 는 (날짜 + IP + 브라우저 + 서버 비밀값)의 해시라서
-- 같은 날 같은 사람만 하나로 묶이고, 다음 날에는 다른 값이 되어 사람을 따라갈 수 없다.
create table if not exists public.site_visits (
  id bigint generated always as identity primary key,
  day date not null,
  visitor text not null,
  path text not null,
  referrer text,
  created_at timestamptz not null default now()
);
create index if not exists site_visits_day_idx on public.site_visits (day);
-- 서버(service role)만 읽고 쓴다. 브라우저에서 직접은 못 본다.
alter table public.site_visits enable row level security;
