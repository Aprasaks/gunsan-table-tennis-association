-- 조회수: 공지사항·게시판 글을 연 횟수. 같은 사람은 하루 한 번만 센다(쿠키로 서버에서 거른다).
alter table public.mvp_posts add column if not exists view_count integer not null default 0;

create or replace function public.increment_post_view(p_id uuid)
returns integer
language sql
security definer
set search_path = public
as $$
  update public.mvp_posts set view_count = view_count + 1 where id = p_id returning view_count;
$$;
revoke all on function public.increment_post_view(uuid) from public, anon, authenticated;
