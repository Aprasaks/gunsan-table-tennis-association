-- 동호회 회장·총무 직책은 회원이 신청하고 협회 임원이 승인한다.
-- 승인하면 같은 동호회에서 그 직책을 가진 기존 사람은 자동으로 '회원'이 된다.

alter table public.mvp_members add column if not exists position_request text not null default '';
alter table public.mvp_members add column if not exists position_request_status text not null default '';
alter table public.mvp_members add column if not exists position_requested_at timestamptz;
alter table public.mvp_members drop constraint if exists mvp_members_position_request_check;
alter table public.mvp_members add constraint mvp_members_position_request_check
  check (position_request in ('', '회장', '총무') and position_request_status in ('', 'pending', 'rejected'));

alter table public.mvp_alerts drop constraint if exists mvp_alerts_kind_check;
alter table public.mvp_alerts add constraint mvp_alerts_kind_check
  check (kind in ('hope_signup', 'hope_registration', 'transfer', 'position_request'));

create or replace function public.decide_mvp_position_request(p_member uuid, p_action text)
returns text language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare m public.mvp_members%rowtype; wanted text;
begin
  select * into m from public.mvp_members where id = p_member for update;
  if not found then return 'missing'; end if;
  wanted := m.position_request;
  if wanted = '' or m.position_request_status <> 'pending' then return 'no_request'; end if;
  if p_action = 'reject' then
    update public.mvp_members set position_request_status = 'rejected' where id = p_member;
    return 'ok';
  end if;
  if p_action <> 'approve' then return 'invalid'; end if;
  if m.member_status <> 'active' or m.club in ('개인', '개인(타지역)', '협회') then return 'invalid_club'; end if;
  -- 같은 동호회 직책 변경이 동시에 일어나지 않게 동호회 단위로 잠근다.
  perform pg_advisory_xact_lock(hashtext('club-position:' || m.club));
  update public.mvp_members set position = '회원'
    where club = m.club and position = wanted and id <> p_member;
  update public.mvp_members set position = wanted, position_request = '', position_request_status = '',
    position_requested_at = null
    where id = p_member;
  return 'ok';
end $function$;
