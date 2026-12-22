import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { authorKey, authorName } from '@/lib/mvpPostsServer';
import { canWriteComment, commentView, visiblePost } from '@/lib/commentsServer';
import { COMMENT_MAX } from '@/lib/comments';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const current = await actor().catch(() => null);
    const post = await visiblePost(id, current);
    if (!post) return NextResponse.json({ message: '게시글이 없습니다.' }, { status: 404 });
    const { data, error } = await db().from('mvp_comments').select('*').eq('post_id', id).order('created_at', { ascending: true }).limit(500);
    if (error) throw error;
    return NextResponse.json({
      comments: (data ?? []).map((row) => commentView(row, current, post.kind)),
      viewer: { loggedIn: Boolean(current), canWrite: canWriteComment(current), writeStatus: current?.user?.signupStatus },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    logServerError('[api/mvp/posts/:id/comments] failed to load', cause);
    return NextResponse.json({ message: '댓글을 불러오지 못했습니다.' }, { status: 503 });
  }
}

export async function POST(request: Request, context: Context) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인 후 댓글을 쓸 수 있습니다.' }, { status: 401 });
    if (!canWriteComment(current)) return NextResponse.json({ message: '글쓰기 권한을 받은 회원만 댓글을 쓸 수 있습니다.' }, { status: 403 });
    const { id } = await context.params;
    const post = await visiblePost(id, current);
    if (!post) return NextResponse.json({ message: '게시글이 없습니다.' }, { status: 404 });
    const body = await request.json().catch(() => null);
    const text = String(body?.body ?? '').replace(/\r\n/g, '\n').trim();
    if (!text) return NextResponse.json({ message: '댓글 내용을 입력해주세요.' }, { status: 400 });
    if (text.length > COMMENT_MAX) return NextResponse.json({ message: '댓글은 ' + COMMENT_MAX + '자까지 쓸 수 있습니다.' }, { status: 400 });
    const { data, error } = await db().from('mvp_comments').insert({
      post_id: id,
      author_key: authorKey(current),
      author_name: authorName(current),
      author_club: current.admin ? '' : current.user.club ?? '',
      body: text,
    }).select('*').single();
    if (error) throw error;
    return NextResponse.json({ comment: commentView(data, current, post.kind) });
  } catch (cause) {
    logServerError('[api/mvp/posts/:id/comments] failed to create', cause);
    return NextResponse.json({ message: '댓글을 등록하지 못했습니다.' }, { status: 503 });
  }
}
