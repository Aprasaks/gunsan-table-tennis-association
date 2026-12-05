-- 댓글: 공지사항·게시판 글 아래에 가입 승인 회원이 댓글을 단다. 글이 지워지면 댓글도 같이 지워진다.
create table if not exists public.mvp_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.mvp_posts(id) on delete cascade,
  author_key text not null,
  author_name text not null default '',
  author_club text not null default '',
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists mvp_comments_post_idx on public.mvp_comments (post_id, created_at);
alter table public.mvp_comments enable row level security;
