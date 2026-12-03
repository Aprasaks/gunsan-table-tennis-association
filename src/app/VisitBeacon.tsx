'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** 쪽을 열 때마다 방문 한 번을 알린다 (방문자 통계용, 쿠키 없음). */
export default function VisitBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return;
    const body = JSON.stringify({ path: pathname, referrer: document.referrer });
    if (!navigator.sendBeacon?.('/api/visit', new Blob([body], { type: 'application/json' }))) {
      fetch('/api/visit', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
    }
  }, [pathname]);
  return null;
}
