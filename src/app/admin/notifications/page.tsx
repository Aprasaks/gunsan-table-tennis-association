'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { canReviewAssociation, refreshCurrentUser, type MvpUser } from '@/lib/mvpAuth';
import type { OfficeAlert, OfficeAlertGroup } from '@/lib/officeAlerts';
import styles from '@/app/association/association.module.css';
import own from './notifications.module.css';

const MENU: Array<{ key: 'all' | OfficeAlertGroup; label: string }> = [
  { key: 'all', label: '전체' },
  { key: 'position', label: '동호회 직책' },
  { key: 'write', label: '게시글 권한' },
  { key: 'transfer', label: '이적' },
  { key: 'ad', label: '광고' },
  { key: 'hope', label: '희망부' },
];

function day(value: string) {
  return new Date(value).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' }).replace(/-/g, '.');
}

/** 무슨 알림이 있었는지 보는 이력. 승인·반려는 임원진 대시보드에서 한다. */
export default function OfficerNotificationsPage() {
  const router = useRouter();
  const [viewer, setViewer] = useState<MvpUser | null>(null);
  const [history, setHistory] = useState<OfficeAlert[] | null>(null);
  const [view, setView] = useState<(typeof MENU)[number]['key']>('all');
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    let interval = 0;
    async function load() {
      try {
        const response = await fetch('/api/mvp/alerts/history', { cache: 'no-store' });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.message);
        if (!cancelled) { setHistory(result.history); setError(''); }
      } catch (cause) {
        if (!cancelled) setError((cause instanceof Error && cause.message) || '알림을 불러오지 못했습니다.');
      }
    }
    refreshCurrentUser().then((user) => {
      if (cancelled) return;
      if (!canReviewAssociation(user)) { router.replace('/login'); return; }
      setViewer(user);
      void load();
      interval = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30000);
    }).catch(() => { if (!cancelled) setError('로그인 정보를 확인하지 못했습니다. 새로고침해주세요.'); });
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [router]);

  if (!viewer || !history) return <div className="siteShell pageContent" role={error ? 'alert' : 'status'}>{error || '불러오는 중입니다.'}</div>;

  const inView = (key: string) => history.filter((item) => key === 'all' || item.group === key);
  const rows = inView(view);

  return <>
    <h1 className="visuallyHidden">협회 임원 알림</h1>
    <div className={'siteShell pageContent ' + styles.page}>
      <div className={styles.titleRow}>
        <h2>임원 알림</h2>
        <span>{viewer.associationTitle ? viewer.associationTitle + ' ' + viewer.name : '관리자'}</span>
      </div>
      <div className={styles.layout}>
        <nav className={styles.menu} aria-label="임원 알림 메뉴">
          {MENU.map((item) => {
            const waiting = inView(item.key).filter((alert) => alert.status === 'waiting').length;
            return <button key={item.key} type="button" aria-current={view === item.key ? 'page' : undefined} onClick={() => setView(item.key)}>
              <span>{item.label}</span>
              {waiting > 0 && <span className={styles.alert} aria-label={'처리 전 ' + waiting + '건'}>{waiting}</span>}
            </button>;
          })}
        </nav>
        <div className={styles.content}>
          {error && <p role="alert" className={styles.error}>{error}</p>}
          {rows.length === 0 ? <p className={styles.empty}>알림 이력이 없습니다.</p> :
            <ul className={own.list}>{rows.map((item) => <li key={item.id}>
              <time dateTime={item.createdAt}>{day(item.createdAt)}</time>
              <b>{item.title}</b>
              <p>{item.detail}</p>
              {item.status === 'waiting'
                ? item.workUrl ? <Link href={item.workUrl} className={own.waiting}>처리 전 →</Link> : <span className={own.waiting}>처리 전</span>
                : item.status === 'done' && <span className={own.done}>완료</span>}
            </li>)}</ul>}
        </div>
      </div>
    </div>
  </>;
}
