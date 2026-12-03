import { NextRequest, NextResponse } from 'next/server';
import { db, logServerError } from '@/lib/mvpServer';
import { cleanPath, dailyVisitor, isBot, kstDay, referrerHost } from '@/lib/siteVisits';

export const dynamic = 'force-dynamic';

/** 쪽을 볼 때마다 브라우저가 한 번 알려 온다 (VisitBeacon). 실패해도 화면에는 아무 영향 없다. */
export async function POST(request: NextRequest) {
  const ok = new NextResponse(null, { status: 204 });
  try {
    const userAgent = request.headers.get('user-agent') ?? '';
    if (isBot(userAgent)) return ok;
    const body = await request.json().catch(() => null);
    const path = cleanPath(body?.path);
    if (!path) return ok;
    const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || request.headers.get('x-real-ip') || '';
    const day = kstDay();
    const { error } = await db().from('site_visits').insert({
      day,
      visitor: dailyVisitor(day, ip, userAgent),
      path,
      referrer: referrerHost(body?.referrer, request.headers.get('host')),
    });
    if (error) logServerError('site visit insert', error);
  } catch (error) {
    logServerError('site visit', error);
  }
  return ok;
}
