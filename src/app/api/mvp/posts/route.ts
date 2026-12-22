import { NextRequest, NextResponse } from 'next/server';
import { canWriteBoard, canWriteNotice, isAssociationOfficer } from '@/lib/mvpAuth';
import { actor, db, logServerError, sameOrigin } from '@/lib/mvpServer';
import { authorKey, authorName, postView, validPostInput, type PostKind } from '@/lib/mvpPostsServer';
import { materializeUploads, normalizePostHtml, parseUploadDescriptors, PostFileInputError, removeStoredFiles } from '@/lib/postFilesServer';
import { isUuid } from '@/lib/postUploads';

export const runtime = 'nodejs';
export const maxDuration = 60;

function kindOf(value: string | null): PostKind | null { return value === 'notice' || value === 'board' ? value : null; }
export async function GET(request: NextRequest) {
  const kind = kindOf(request.nextUrl.searchParams.get('kind'));
  if (!kind) return NextResponse.json({ message: '게시판을 선택해주세요.' }, { status: 400 });
  try {
    const current = await actor();

    // 게시판은 서버에서 검색·페이지 이동을 처리해 100개 제한 없이 열람할 수 있습니다.
    if (kind === 'board') {
      const pageSize = 15;
      const pageParam = request.nextUrl.searchParams.get('page') ?? '1';
      const page = /^[1-9]\d{0,5}$/.test(pageParam) ? Number(pageParam) : 1;
      const search = (request.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 80);
      let query = db().from('mvp_posts').select('*', { count: 'exact' })
        .eq('kind', 'board')
        .order('created_at', { ascending: false })
        .order('id', { ascending: false });
      if (search) query = query.ilike('title', '%' + search.replace(/[\\%_]/g, '\\$&') + '%');
      const { data, count, error } = await query.range((page - 1) * pageSize, page * pageSize - 1);
      if (error) throw error;
      return NextResponse.json({ posts: (data ?? []).map((row) => postView(row)), total: count ?? 0, page, pageSize });
    }

    let query = db().from('mvp_posts').select('*').eq('kind', kind).order('created_at', { ascending: false }).limit(100);
    if (!(current?.admin || isAssociationOfficer(current?.user))) query = query.eq('visibility', 'public');
    const { data, error } = await query;
    if (error) throw error;
    return NextResponse.json({ posts: (data ?? []).map((row) => postView(row)) });
  } catch (cause) {
    logServerError('[api/mvp/posts] failed to load posts', cause);
    return NextResponse.json({ message: '게시글을 불러오지 못했습니다.' }, { status: 503 });
  }
}
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  const kind = kindOf(request.nextUrl.searchParams.get('kind'));
  if (!kind) return NextResponse.json({ message: '게시판을 선택해주세요.' }, { status: 400 });
  let finalized: Awaited<ReturnType<typeof materializeUploads>> | null = null;
  let insertedPost = false;
  try {
    const current = await actor();
    if (!current) return NextResponse.json({ message: '로그인이 필요합니다.' }, { status: 401 });
    // 공지: 관리자·공지사항 권한 임원 / 게시판: 관리자·글쓰기 권한을 받은 회원
    if (kind === 'notice' && !(current.admin || canWriteNotice(current.user)))
      return NextResponse.json({ message: '공지사항 작성 권한이 없습니다.' }, { status: 403 });
    if (kind === 'board' && !(current.admin || canWriteBoard(current.user)))
      return NextResponse.json({ message: '글쓰기 권한을 받은 뒤 글을 쓸 수 있습니다.' }, { status: 403 });
    const body = await request.json().catch(() => null);
    const postId = body?.id;
    if (!isUuid(postId)) return NextResponse.json({ message: '게시글 정보를 확인해주세요.' }, { status: 400 });
    const rawHtml = String(body?.contentHtml ?? '');
    if (!rawHtml || rawHtml.length > 500_000) return NextResponse.json({ message: '본문을 확인해주세요.' }, { status: 400 });
    const files = parseUploadDescriptors(body?.newFiles ?? [], postId);
    finalized = await materializeUploads(postId, files);
    const contentHtml = normalizePostHtml(rawHtml, postId, finalized.rows, new Set());
    const input = validPostInput({ ...body, contentHtml });
    if (!input) throw new PostFileInputError('제목과 본문을 확인해주세요.');
    const { data, error } = await db().from('mvp_posts').insert({ ...input, id: postId, kind,
      visibility: kind === 'notice' && body.visibility === 'private' ? 'private' : 'public',
      author_key: authorKey(current), author_name: authorName(current) }).select('*').single();
    if (error) throw error;
    insertedPost = true;
    if (finalized.rows.length) {
      const { error: fileError } = await db().from('mvp_post_files').insert(finalized.rows);
      if (fileError) throw fileError;
    }
    return NextResponse.json({ post: postView(data, finalized.rows) }, { status: 201 });
  } catch (cause) {
    if (insertedPost && finalized?.rows[0]?.post_id) await db().from('mvp_posts').delete().eq('id', finalized.rows[0].post_id);
    if (finalized?.rows.length) await removeStoredFiles(finalized.rows).catch((cleanupError) => logServerError('[api/mvp/posts] failed to roll back files', cleanupError));
    if (cause instanceof PostFileInputError) return NextResponse.json({ message: cause.message }, { status: 400 });
    logServerError('[api/mvp/posts] failed to save post', cause);
    return NextResponse.json({ message: '게시글을 저장하지 못했습니다.' }, { status: 503 });
  }
}
