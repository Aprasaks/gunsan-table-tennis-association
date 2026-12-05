import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { db, logServerError, sameOrigin } from '@/lib/mvpServer';

export const runtime = 'nodejs';
type Context = { params: Promise<{ id: string }> };

const COOKIE = 'gtt-viewed';
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|preview|headless|lighthouse/i;

/** 글을 한 번 열 때마다 조회수 +1. 같은 브라우저는 24시간 안에 다시 열어도 한 번만 센다. */
export async function POST(request: Request, context: Context) {
  if (!sameOrigin(request)) return NextResponse.json({ message: '잘못된 요청입니다.' }, { status: 403 });
  try {
    const { id } = await context.params;
    if (!/^[0-9a-f-]{36}$/.test(id)) return NextResponse.json({ message: '게시글이 없습니다.' }, { status: 404 });
    const jar = await cookies();
    const seen = (jar.get(COOKIE)?.value ?? '').split('.').filter((v) => /^[0-9a-f]{8}$/.test(v));
    const short = id.slice(0, 8);
    const isBot = BOT.test(request.headers.get('user-agent') ?? '');

    if (seen.includes(short) || isBot) {
      const { data } = await db().from('mvp_posts').select('view_count').eq('id', id).maybeSingle();
      if (!data) return NextResponse.json({ message: '게시글이 없습니다.' }, { status: 404 });
      return NextResponse.json({ viewCount: data.view_count ?? 0, counted: false });
    }

    const { data, error } = await db().rpc('increment_post_view', { p_id: id });
    if (error) throw error;
    if (data === null || data === undefined) return NextResponse.json({ message: '게시글이 없습니다.' }, { status: 404 });
    const response = NextResponse.json({ viewCount: Number(data), counted: true });
    response.cookies.set(COOKIE, [...seen.slice(-59), short].join('.'), {
      httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 60 * 60 * 24,
    });
    return response;
  } catch (cause) {
    logServerError('[api/mvp/posts/:id/view] failed', cause);
    return NextResponse.json({ message: '조회수를 기록하지 못했습니다.' }, { status: 503 });
  }
}
