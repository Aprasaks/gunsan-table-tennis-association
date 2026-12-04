import { NextResponse } from 'next/server';
import { db, logServerError } from '@/lib/mvpServer';
import { todayKst, type ActiveAd } from '@/lib/ads';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** 첫 화면 팝업: 지금 게시 기간인 승인된 광고 */
export async function GET() {
  const today = todayKst();
  const { data, error } = await db().from('mvp_ads').select('id,title,link_url,decided_at')
    .eq('status', 'approved').lte('start_date', today).gte('end_date', today)
    .order('decided_at', { ascending: true }).limit(10);
  if (error) {
    logServerError('[api/ads/active]', error);
    return NextResponse.json({ ads: [] });
  }
  const ads: ActiveAd[] = (data ?? []).map((row) => ({
    id: row.id, title: row.title, linkUrl: row.link_url ?? '', version: String(Date.parse(row.decided_at ?? '') || 0),
  }));
  return NextResponse.json({ ads }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
}
