import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createAdminServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const digest = (value: string) => createHash('sha256').update(value).digest();

/** 운영자 전용: 날짜별 방문자 수만 돌려준다 (EIDIS 보드용). Authorization: Bearer <VISIT_STATS_SECRET> */
export async function GET(request: NextRequest) {
  const secret = process.env.VISIT_STATS_SECRET?.trim();
  if (!secret || secret.length < 32) return NextResponse.json({ ok: false }, { status: 503 });
  const header = request.headers.get('authorization') ?? '';
  const given = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!timingSafeEqual(digest(given), digest(secret))) return NextResponse.json({ ok: false }, { status: 401 });
  const supabase = createAdminServerSupabase();
  if (!supabase) return NextResponse.json({ ok: false }, { status: 503 });
  const { data, error } = await supabase
    .from('site_daily_visits')
    .select('day, visitors, views')
    .order('day', { ascending: false })
    .limit(14);
  if (error) return NextResponse.json({ ok: false }, { status: 502 });
  return NextResponse.json({ ok: true, days: data ?? [] }, { headers: { 'Cache-Control': 'no-store' } });
}
