-- 가입 승인제: 기존 회원은 승인된 상태로 두고, 새 가입부터 '승인 대기'
alter table mvp_members add column if not exists signup_status text not null default 'approved';
alter table mvp_members alter column signup_status set default 'pending';
alter table mvp_members drop constraint if exists mvp_members_signup_status_check;
alter table mvp_members add constraint mvp_members_signup_status_check check (signup_status in ('pending', 'approved', 'rejected'));

-- 협회 임원 업무 권한 4가지 (관리자가 직책 표에서 체크)
alter table mvp_members add column if not exists perm_signup boolean not null default false;   -- 가입 승인
alter table mvp_members add column if not exists perm_transfer boolean not null default false; -- 이적 최종 승인
alter table mvp_members add column if not exists perm_notice boolean not null default false;   -- 공지사항 작성·수정·삭제
alter table mvp_members add column if not exists perm_board boolean not null default false;    -- 게시판 글 관리(삭제)

-- 지금 임원에게 기본값: 협회장·총무는 4가지 모두, 다른 임원은 공지·게시판 + 이미 받은 이적 승인
update mvp_members set
  perm_signup = association_title in ('협회장', '총무'),
  perm_transfer = association_title in ('협회장', '총무') or approval_granted,
  perm_notice = association_title <> '',
  perm_board = association_title <> '';
