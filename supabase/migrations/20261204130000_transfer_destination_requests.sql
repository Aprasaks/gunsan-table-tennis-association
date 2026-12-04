-- 이적 흐름 변경: B(새 소속) 회장이 신청 → A(기존 소속) 회장이 승인 → 협회 임원 최종 승인 → 명부 자동 이동
-- 상태: pending_source_chair(A회장 확인 대기) → pending_admin(협회 승인 대기) → approved / rejected
-- 서명 단계는 없다. A회장 승인 시 정보수정에 등록된 A회장 서명을 이적동의서용으로 복사해 둔다(없으면 빈 값).

create or replace function public.advance_mvp_transfer(p_id uuid, p_action text, p_actor uuid)
returns text language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare t public.mvp_transfers%rowtype; u public.mvp_members%rowtype;
begin
  select * into t from public.mvp_transfers where id = p_id for update;
  if not found then return 'missing'; end if;
  select * into u from public.mvp_members where id = p_actor and member_status = 'active';
  if not found or u.position <> '회장' then return 'forbidden'; end if;
  if t.status <> 'pending_source_chair' then return 'already_processed'; end if;
  if t.from_club <> u.club then return 'forbidden'; end if;

  if p_action = 'source_approve' then
    update public.mvp_transfers set
      source_chair_user_id = p_actor, source_chair_name = u.name,
      source_chair_signature_data_url = coalesce(u.signature_data_url, ''),
      source_signed_at = now(), status = 'pending_admin'
    where id = p_id;
    insert into public.mvp_alerts(kind, title, detail, target_url, recipient_key)
    values ('transfer', '이적 최종 승인 요청', t.member_name || ': ' || t.from_club || ' → ' || t.to_club, '/members/approvals', null);
    return 'ok';
  elsif p_action = 'source_reject' then
    update public.mvp_transfers set status = 'rejected', processed_by = p_actor::text, processed_at = now(),
      admin_note = '기존 소속 동호회(' || t.from_club || ')에서 이적 신청을 반려했습니다.'
    where id = p_id;
    insert into public.mvp_alerts(kind, title, detail, target_url, recipient_key)
    values ('transfer', '이적 신청 반려', t.member_name || ': ' || t.from_club || ' → ' || t.to_club, '/members/transfer', t.requested_by::text);
    return 'ok';
  end if;
  return 'invalid';
end $function$;

-- 최종 승인: A회장 승인(source_signed_at)과 B회장 신청(destination_approved_by)만 확인. 서명 유무는 묻지 않는다.
create or replace function public.process_mvp_transfer(p_id uuid, p_action text, p_actor text, p_note text default ''::text)
returns text language plpgsql set search_path to 'public', 'pg_temp' as $function$
declare t public.mvp_transfers%rowtype; r_from public.mvp_rosters%rowtype; r_to public.mvp_rosters%rowtype;
  player jsonb; members_from jsonb; members_to jsonb; next_member jsonb; destination_chair public.mvp_members%rowtype;
begin
  select * into t from public.mvp_transfers where id = p_id for update;
  if not found then return 'missing'; end if;
  if t.status <> 'pending_admin' then return 'already_processed'; end if;
  if p_action = 'reject' then
    if trim(p_note) = '' then return 'invalid'; end if;
    update public.mvp_transfers set status = 'rejected', processed_by = p_actor, processed_at = now(), admin_note = trim(p_note) where id = p_id;
    insert into public.mvp_alerts(kind, title, detail, target_url, recipient_key)
    values ('transfer', '이적 협회 반려', t.member_name || ': ' || t.from_club || ' → ' || t.to_club, '/members/transfer', t.requested_by::text);
    return 'ok';
  end if;
  if p_action <> 'approve' then return 'invalid'; end if;
  if t.source_signed_at is null or t.destination_approved_by is null or t.destination_approved_at is null then return 'missing_consents'; end if;
  if t.draft_member_id is null or t.birth_date is null or t.from_club = t.to_club then return 'legacy_not_supported'; end if;
  select * into destination_chair from public.mvp_members
    where id = t.destination_approved_by and club = t.to_club and position = '회장' and member_status = 'active';
  if not found then return 'destination_changed'; end if;
  -- 잠금 순서는 클럽명 기준으로 고정해 역방향 이적 간 교착상태를 방지한다.
  perform pg_advisory_xact_lock(hashtext(least(t.from_club, t.to_club)));
  perform pg_advisory_xact_lock(hashtext(greatest(t.from_club, t.to_club)));
  select * into r_from from public.mvp_rosters where club = t.from_club for update;
  if not found then return 'source_missing'; end if;
  if jsonb_typeof(r_from.draft->'members') <> 'array' then return 'source_invalid'; end if;
  select item into player from jsonb_array_elements(r_from.draft->'members') as item where item->>'id' = t.draft_member_id;
  if not found then return 'player_missing'; end if;
  if player->>'name' <> t.member_name or player->>'birthDate' <> t.birth_date or player->>'gender' <> t.gender
     or player->>'phone' is null or regexp_replace(player->>'phone', '[^0-9]', '', 'g') <> regexp_replace(t.phone, '[^0-9]', '', 'g') then
    return 'player_changed';
  end if;
  select * into r_to from public.mvp_rosters where club = t.to_club for update;
  if not found then
    insert into public.mvp_rosters(manager_id, club, draft, saved_at)
    values (destination_chair.id, t.to_club, jsonb_build_object('clubName', t.to_club, 'clubAddress', '', 'members', '[]'::jsonb), now())
    returning * into r_to;
  end if;
  if jsonb_typeof(r_to.draft->'members') <> 'array' then return 'destination_invalid'; end if;
  if exists (select 1 from jsonb_array_elements(r_to.draft->'members') as item
             where item->>'name' = t.member_name and item->>'birthDate' = t.birth_date) then
    return 'duplicate_player';
  end if;
  if jsonb_array_length(r_to.draft->'members') >= 200 then return 'destination_full'; end if;
  select coalesce(jsonb_agg(item order by ord), '[]'::jsonb) into members_from
    from jsonb_array_elements(r_from.draft->'members') with ordinality as rows(item, ord) where item->>'id' <> t.draft_member_id;
  next_member := player || jsonb_build_object('id', t.id::text, 'athleteId', coalesce(player->>'athleteId', t.id::text),
    'registrationType', '이적', 'transferDate', to_char(now() at time zone 'Asia/Seoul', 'YYYY-MM-DD'));
  members_to := (r_to.draft->'members') || jsonb_build_array(next_member);
  update public.mvp_rosters set draft = jsonb_set(draft, '{members}', members_from, true), saved_at = now() where manager_id = r_from.manager_id;
  update public.mvp_rosters set draft = jsonb_set(draft, '{members}', members_to, true), saved_at = now() where manager_id = r_to.manager_id;
  -- 별도 홈페이지 계정을 가진 선수라면 해당 계정의 소속도 이동한다.
  if t.member_id is not null then
    update public.mvp_members set club = t.to_club where id = t.member_id and club = t.from_club and position = '회원';
  end if;
  update public.mvp_transfers set status = 'approved', processed_by = p_actor, processed_at = now(), admin_note = '' where id = p_id;
  insert into public.mvp_alerts(kind, title, detail, target_url, recipient_key)
  values ('transfer', '이적 최종 승인 완료', t.member_name || ': ' || t.from_club || ' → ' || t.to_club, '/members/transfer', t.source_chair_user_id::text);
  insert into public.mvp_alerts(kind, title, detail, target_url, recipient_key)
  values ('transfer', '이적 최종 승인 완료', t.member_name || ': ' || t.from_club || ' → ' || t.to_club, '/members/transfer', t.destination_approved_by::text);
  return 'ok';
end $function$;
