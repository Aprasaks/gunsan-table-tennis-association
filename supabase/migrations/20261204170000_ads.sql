-- 광고 게재: 회원이 사진과 함께 신청하고, 협회 임원이 승인하면 첫 화면 팝업에 게시 기간 동안 뜬다.
create table if not exists public.mvp_ads (
  id uuid primary key default gen_random_uuid(),
  member_id uuid references public.mvp_members(id) on delete set null,
  applicant_name text not null default '',
  applicant_phone text not null default '',
  title text not null,
  link_url text not null default '',
  image text not null,
  start_date date not null,
  end_date date not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'ended')),
  note text not null default '',
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  check (end_date >= start_date)
);
create index if not exists mvp_ads_status_idx on public.mvp_ads (status, start_date, end_date);
alter table public.mvp_ads enable row level security;

alter table public.mvp_alerts drop constraint if exists mvp_alerts_kind_check;
alter table public.mvp_alerts add constraint mvp_alerts_kind_check
  check (kind in ('hope_signup', 'hope_registration', 'transfer', 'position_request', 'ad_request'));
