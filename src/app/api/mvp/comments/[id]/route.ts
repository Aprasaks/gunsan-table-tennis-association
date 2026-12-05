import { NextResponse } from 'next/server';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { canDeleteComment } from '@/lib/commentsServer';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: Context) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ message: '댓글이 없습니다.' }, { status: 404 });
    const { data: row } = await db().from('mvp_comments').select('id,author_key,mvp_posts(kind)').eq('id', id).maybeSingle();
    if (!row) return NextResponse.json({ message: '댓글이 없습니다.' }, { status: 404 });
    const kind = String((row as any).mvp_posts?.kind ?? 'board');
    if (!canDeleteComment(current, kind, row.author_key)) return NextResponse.json({ message: '삭제 권한이 없습니다.' }, { status: 403 });
    const { error } = await db().from('mvp_comments').delete().eq('id', id);
    if (error) throw error;
    return NextResponse.json({ ok: true });
  } catch (cause) {
    logServerError('[api/mvp/comments/:id] failed to delete', cause);
    return NextResponse.json({ message: '댓글을 삭제하지 못했습니다.' }, { status: 503 });
  }
}
