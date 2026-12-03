import { createHash } from 'node:crypto';

/** 한국 시간 기준 오늘 날짜 (YYYY-MM-DD) */
export function kstDay(offsetDays = 0, now = new Date()) {
  const kst = new Date(now.getTime() + 9 * 3600_000 + offsetDays * 86_400_000);
  return kst.toISOString().slice(0, 10);
}

/** 그날만 통하는 방문자 표시. IP·브라우저 원문은 남지 않고, 날이 바뀌면 다른 값이 된다. */
export function dailyVisitor(day: string, ip: string, userAgent: string) {
  const pepper = process.env.ADMIN_SESSION_SECRET ?? process.env.ADMIN_PASSWORD ?? 'gunsan-tt';
  return createHash('sha256').update([day, ip, userAgent, pepper].join('|')).digest('hex').slice(0, 24);
}

const BOT = /bot|crawl|spider|slurp|preview|fetch|monitor|headless|lighthouse|facebookexternalhit|yeti|daum|bingpreview|curl|wget|python|axios|node/i;
export function isBot(userAgent: string) {
  return !userAgent || BOT.test(userAgent);
}

/** 들어온 곳은 도메인만 (검색어·주소 뒤쪽은 버린다). 우리 사이트 안에서 넘어온 건 비운다. */
export function referrerHost(raw: unknown, ownHost: string | null) {
  if (typeof raw !== 'string' || !raw) return null;
  try {
    const host = new URL(raw).hostname.replace(/^www\./, '');
    if (!host || (ownHost && host === ownHost.replace(/^www\./, ''))) return null;
    return host.slice(0, 100);
  } catch {
    return null;
  }
}

export function cleanPath(raw: unknown) {
  if (typeof raw !== 'string' || !raw.startsWith('/')) return null;
  const path = raw.split(/[?#]/)[0].slice(0, 200);
  if (path.startsWith('/admin') || path.startsWith('/api')) return null;
  return path;
}
