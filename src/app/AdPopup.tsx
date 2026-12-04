'use client';

import { useEffect, useState } from 'react';
import { todayKst, type ActiveAd } from '@/lib/ads';
import styles from './AdPopup.module.css';

const HIDE_KEY = 'gunsan-ad-hidden-date';

/** 첫 화면 광고 팝업. 협회가 승인한 광고가 게시 기간이면 뜬다. '오늘 하루 보지 않기'는 이 기기에 저장된다. */
export default function AdPopup() {
  const [ads, setAds] = useState<ActiveAd[]>([]);
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try { if (localStorage.getItem(HIDE_KEY) === todayKst()) return; } catch { /* 저장소를 못 쓰면 그냥 띄운다 */ }
    let cancelled = false;
    // 첫 화면 그림이 먼저 뜨도록 잠깐 늦게 받는다.
    const timer = window.setTimeout(async () => {
      const response = await fetch('/api/ads/active').catch(() => null);
      if (!response?.ok || cancelled) return;
      const list = ((await response.json()).ads ?? []) as ActiveAd[];
      if (!list.length || cancelled) return;
      // 사진을 먼저 받아 두고 연다 (빈 틀이 뜨지 않게).
      await new Promise<void>((resolve) => {
        const image = new Image();
        image.onload = image.onerror = () => resolve();
        image.src = srcOf(list[0]);
      });
      if (cancelled) return;
      setAds(list);
      setOpen(true);
    }, 700);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
      if (event.key === 'ArrowRight') setIndex((i) => (i + 1) % ads.length);
      if (event.key === 'ArrowLeft') setIndex((i) => (i - 1 + ads.length) % ads.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, ads.length]);

  if (!open || !ads.length) return null;
  const ad = ads[index];

  function hideToday() {
    try { localStorage.setItem(HIDE_KEY, todayKst()); } catch { /* 무시 */ }
    setOpen(false);
  }

  // eslint-disable-next-line @next/next/no-img-element
  const picture = <img src={srcOf(ad)} alt={ad.title} />;

  return <div className={styles.backdrop} onClick={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
    <div className={styles.card} role="dialog" aria-modal="true" aria-label={'광고: ' + ad.title}>
      <div className={styles.media}>
        {ad.linkUrl ? <a href={ad.linkUrl} target="_blank" rel="noopener noreferrer sponsored">{picture}</a> : picture}
        <span className={styles.tag}>광고</span>
        {ads.length > 1 && <>
          <button type="button" className={styles.prev} aria-label="이전 광고" onClick={() => setIndex((index - 1 + ads.length) % ads.length)}>‹</button>
          <button type="button" className={styles.next} aria-label="다음 광고" onClick={() => setIndex((index + 1) % ads.length)}>›</button>
          <span className={styles.count}>{index + 1} / {ads.length}</span>
        </>}
      </div>
      <div className={styles.bar}>
        <button type="button" onClick={hideToday}>오늘 하루 보지 않기</button>
        <button type="button" onClick={() => setOpen(false)} autoFocus>닫기</button>
      </div>
    </div>
  </div>;
}

function srcOf(ad: ActiveAd) {
  return '/api/ads/' + ad.id + '/image?v=' + ad.version;
}
