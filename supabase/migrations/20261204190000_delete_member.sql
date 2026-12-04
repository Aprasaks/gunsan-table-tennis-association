-- 협회관리에서 회원 아이디를 완전히 삭제한다.
-- 이적 기록은 이름이 따로 저장되어 있으므로 회원 연결만 끊고 남긴다.
-- 선수등록 명단은 회원(manager_id)에 묶여 있어 같이 지워지지 않도록, 같은 동호회 회장·총무에게 넘긴다.

alter table public.mvp_transfers alter column source_chair_user_id drop not null;

alter table public.mvp_transfers drop constraint if exists mvp_transfers_member_id_fkey;
alter table public.mvp_transfers add constraint mvp_transfers_member_id_fkey
  foreign key (member_id) references public.mvp_members(id) on delete set null;
alter table public.mvp_transfers drop constraint if exists mvp_transfers_source_chair_user_id_fkey;
alter table public.mvp_transfers add constraint mvp_transfers_source_chair_user_id_fkey
  foreign key (source_chair_user_id) references public.mvp_members(id) on delete set null;
alter table public.mvp_transfers drop constraint if exists mvp_transfers_destination_approved_by_fkey;
alter table public.mvp_transfers add constraint mvp_transfers_destination_approved_by_fkey
  foreign key (destination_approved_by) references public.mvp_members(id) on delete set null;
alter table public.mvp_transfers drop constraint if exists mvp_transfers_requested_by_fkey;
alter table public.mvp_transfers add constraint mvp_transfers_requested_by_fkey
  foreign key (requested_by) references public.mvp_members(id) on delete set null;

create or replace function public.delete_mvp_member(p_member uuid)
returns text language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare m public.mvp_members%rowtype; successor uuid;
begin
  select * into m from public.mvp_members where id = p_member for update;
  if not found then return 'missing'; end if;

  -- 이 회원이 관리하던 선수등록 명단은 같은 동호회 회장(없으면 총무)에게 넘긴다.
  if exists (select 1 from public.mvp_rosters where manager_id = p_member) then
    select id into successor from public.mvp_members
      where club = m.club and id <> p_member and member_status = 'active' and position in ('회장', '총무')
      order by (position = '회장') desc, created_at limit 1;
    if successor is null then return 'roster_manager'; end if;
    if exists (select 1 from public.mvp_rosters where manager_id = successor) then return 'roster_conflict'; end if;
    update public.mvp_rosters set manager_id = successor where manager_id = p_member;
  end if;

  -- 지난 이적서에 이 회원(기존 소속 회장)의 서명이 프로필에서만 쓰였다면 이적 기록에 옮겨 둔다.
  if coalesce(m.signature_data_url, '') <> '' then
    update public.mvp_transfers set source_chair_signature_data_url = m.signature_data_url
      where source_chair_user_id = p_member and status <> 'pending_source_chair'
        and coalesce(source_chair_signature_data_url, '') = '';
  end if;

  delete from public.mvp_members where id = p_member;
  return 'ok';
end $function$;

-- 서버(service role)만 부를 수 있게 한다.
revoke execute on function public.delete_mvp_member(uuid) from public, anon, authenticated;
