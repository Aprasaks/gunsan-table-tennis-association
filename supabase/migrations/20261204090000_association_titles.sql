-- 협회 직책: 협회장·총무·사무국장(각 1명) + 운영지원(인원 제한 없음)
-- 예전 직책(이사·고문)을 가진 계정은 '없음'으로 돌린다.
update mvp_members set association_title = '' where association_title in ('이사', '고문');

alter table mvp_members drop constraint if exists mvp_members_association_title_check;
alter table mvp_members add constraint mvp_members_association_title_check
  check (association_title in ('', '협회장', '총무', '사무국장', '운영지원'));

-- 활동 회원 중 협회장·총무·사무국장은 각 1명만 (동시에 저장해도 DB가 막는다)
create unique index if not exists mvp_members_single_association_title_idx
  on mvp_members (association_title)
  where association_title in ('협회장', '총무', '사무국장') and member_status = 'active';

-- 승인 권한: 협회장·총무는 기본, 사무국장·운영지원은 관리자가 켜 준 경우만
alter table mvp_members add column if not exists approval_granted boolean not null default false;
