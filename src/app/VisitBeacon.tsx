'use client';

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';

/** 페이지를 볼 때마다 방문 신호 하나 (쿠키 없음). 관리자 화면은 세지 않는다. */
export default function VisitBeacon() {
  const pathname = usePathname();
  useEffect(() => {
    if (!pathname || pathname.startsWith('/admin')) return;
    try {
      if (navigator.sendBeacon) navigator.sendBeacon('/api/visit');
      else void fetch('/api/visit', { method: 'POST', keepalive: true });
    } catch {
      // 집계 실패는 무시한다
    }
  }, [pathname]);
  return null;
}
