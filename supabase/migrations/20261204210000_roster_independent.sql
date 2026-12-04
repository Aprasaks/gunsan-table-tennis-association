-- 선수등록 명단은 동호회(club) 단위로 공유된다. manager_id는 처음 만든 사람 기록일 뿐이라
-- 그 사람 아이디를 지워도 명단은 그대로 남아야 한다. (저장·조회는 모두 club 기준)
alter table public.mvp_rosters drop constraint if exists mvp_rosters_manager_id_fkey;

create or replace function public.delete_mvp_member(p_member uuid)
returns text language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare m public.mvp_members%rowtype;
begin
  select * into m from public.mvp_members where id = p_member for update;
  if not found then return 'missing'; end if;

  -- 지난 이적서에 이 회원(기존 소속 회장)의 서명이 프로필에서만 쓰였다면 이적 기록에 옮겨 둔다.
  if coalesce(m.signature_data_url, '') <> '' then
    update public.mvp_transfers set source_chair_signature_data_url = m.signature_data_url
      where source_chair_user_id = p_member and status <> 'pending_source_chair'
        and coalesce(source_chair_signature_data_url, '') = '';
  end if;

  delete from public.mvp_members where id = p_member;
  return 'ok';
end $function$;

revoke execute on function public.delete_mvp_member(uuid) from public, anon, authenticated;
