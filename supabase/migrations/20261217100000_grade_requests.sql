-- 부수조정(정기) 신청: 회원이 온라인으로 신청하고(서명 자동), 협회 임원이 모아서 도 협회에 제출한다.
-- 상태: pending(협회 접수 대기) → forwarded(도 협회 제출) → approved(승인, 회원 부수 자동 변경) / rejected(반려)

create table if not exists public.mvp_grade_requests (
  id uuid primary key default gen_random_uuid(),
  season text not null,
  member_id uuid not null references public.mvp_members(id) on delete cascade,
  member_name text not null,
  club text not null,
  gender text not null,
  birth_date text not null default '',
  phone text not null default '',
  kind text not null check (kind in ('down', 'up', 'keep')),
  from_rank text not null,
  to_rank text not null,
  reason text not null default '' check (char_length(reason) <= 500),
  signature_data_url text not null default '',
  status text not null default 'pending' check (status in ('pending', 'forwarded', 'approved', 'rejected')),
  admin_note text not null default '' check (char_length(admin_note) <= 300),
  processed_by text not null default '',
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

-- 한 시즌에 한 사람은 진행 중인 신청을 하나만 가진다.
create unique index if not exists mvp_grade_requests_one_active
  on public.mvp_grade_requests (member_id, season) where status in ('pending', 'forwarded');
create index if not exists mvp_grade_requests_season_idx on public.mvp_grade_requests (season, created_at desc);

alter table public.mvp_grade_requests enable row level security;

alter table public.mvp_alerts drop constraint if exists mvp_alerts_kind_check;
alter table public.mvp_alerts add constraint mvp_alerts_kind_check
  check (kind in ('hope_signup', 'hope_registration', 'transfer', 'position_request', 'ad_request', 'grade_request'));
