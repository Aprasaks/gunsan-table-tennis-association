-- 가입 승인을 없애고, 게시판 글·댓글 쓰기만 권한을 요청받는다.
-- signup_status: none 요청 안 함 / pending 요청 중 / approved 쓸 수 있음 / rejected 거절
alter table public.mvp_members drop constraint if exists mvp_members_signup_status_check;
alter table public.mvp_members add constraint mvp_members_signup_status_check
  check (signup_status in ('none', 'pending', 'approved', 'rejected'));
alter table public.mvp_members alter column signup_status set default 'none';

-- 처음 한 번만: 가입 승인을 기다리던 회원은 글쓰기를 요청한 적이 없으므로 '요청 안 함'으로 바꾼다.
do $$
begin
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'mvp_members' and column_name = 'write_requested_at') then
    alter table public.mvp_members add column write_requested_at timestamptz;
    update public.mvp_members set signup_status = 'none' where signup_status = 'pending';
  end if;
end $$;

alter table public.mvp_alerts drop constraint if exists mvp_alerts_kind_check;
alter table public.mvp_alerts add constraint mvp_alerts_kind_check
  check (kind in ('hope_signup', 'hope_registration', 'transfer', 'position_request', 'ad_request', 'grade_request', 'write_request'));
