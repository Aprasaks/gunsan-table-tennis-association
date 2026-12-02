import { createHash } from 'node:crypto';
import { NextRequest } from 'next/server';
import { createAdminServerSupabase } from '@/lib/supabase/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|kakaotalk-scrap|headless|lighthouse|vercel/i;

/** 한국 시간 기준 오늘 날짜 (YYYY-MM-DD) */
function seoulDay(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
}

/** 페이지 한 번 볼 때마다 한 번. 쿠키 없음, IP 저장 없음. 실패해도 방문자에게는 아무 영향이 없다. */
export async function POST(request: NextRequest) {
  const salt = process.env.VISIT_HASH_SALT;
  const ua = request.headers.get('user-agent') ?? '';
  if (!salt || salt.length < 16 || !ua || BOT.test(ua)) return new Response(null, { status: 204 });
  const supabase = createAdminServerSupabase();
  if (!supabase) return new Response(null, { status: 204 });
  const ip = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const day = seoulDay();
  const hash = createHash('sha256').update([ip, ua, day, salt].join('|')).digest('hex').slice(0, 32);
  await supabase.rpc('record_site_visit', { p_day: day, p_hash: hash });
  return new Response(null, { status: 204 });
}
