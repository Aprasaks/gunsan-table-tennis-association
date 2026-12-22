'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { canReviewAssociation, refreshCurrentUser } from '@/lib/mvpAuth';
import styles from '@/app/members/transfer/transfer.module.css';

type Alert = { id: string; kind: string; title: string; detail: string; targetUrl: string; createdAt: string; read: boolean };
export default function OfficerNotificationsPage() {
  const router = useRouter();
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [error, setError] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [confirming, setConfirming] = useState('');
  const sync = useCallback(async () => {
    try {
      const response = await fetch('/api/mvp/alerts', { cache: 'no-store' });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message);
      setAlerts(result.alerts); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : '알림을 불러오지 못했습니다.'); }
    finally { setLoaded(true); }
  }, []);
  useEffect(() => {
    refreshCurrentUser().then((user) => { if (!canReviewAssociation(user)) router.replace('/login'); else sync(); });
    const interval = window.setInterval(sync, 15000);
    return () => window.clearInterval(interval);
  }, [router, sync]);
  async function confirmAlert(id: string) {
    setConfirming(id);
    setError('');
    try {
      const response = await fetch('/api/mvp/alerts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
      if (!response.ok) throw new Error('알림을 확인 처리하지 못했습니다.');
      setAlerts((current) => current.map((item) => item.id === id ? { ...item, read: true } : item));
      window.dispatchEvent(new Event('gunsan-tt-alerts-change'));
    } catch {
      setError('알림을 확인 처리하지 못했습니다. 다시 시도해주세요.');
    } finally {
      setConfirming('');
    }
  }
  /** 알림 종류별로 실제 처리하는 화면 */
  function workLink(alert: Alert) {
    if (alert.kind === 'position_request' || alert.kind === 'write_request' || alert.kind === 'ad_request') return '/association';
    if (alert.kind === 'transfer' && alert.title.includes('최종 승인 요청')) return '/members/approvals';
    if (alert.targetUrl && alert.targetUrl.startsWith('/')) return alert.targetUrl;
    return '';
  }

  return <>
    <h1 className="visuallyHidden">협회 임원 알림함</h1>
    <section className="siteShell pageContent"><div className={styles.panel}>
      <div className={styles.head}><div><h2>새 알림 {alerts.filter((item) => !item.read).length}건</h2><p>승인·반려는 [처리하러 가기]를 눌러 처리 화면에서 해주세요. 읽음 표시는 임원마다 따로 저장됩니다.</p></div></div>
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {!loaded && <p role="status">알림을 불러오는 중입니다.</p>}
      {loaded && alerts.length === 0 && !error && <p className={styles.empty}>현재 알림이 없습니다.</p>}
      <div className={styles.list}>{alerts.map((alert) => <article className={styles.item} key={alert.id}>
        <div className={styles.itemTop}><h3>{!alert.read && <span className={styles.badge}>{alert.kind.startsWith('hope_') ? '긴급 · 희망부' : '새 알림'}</span>} {alert.title}</h3><span className={styles.meta}>{new Date(alert.createdAt).toLocaleString('ko-KR')}</span></div>
        <p>{alert.detail}</p><div className={styles.itemActions}>
          {/* 알림은 소식일 뿐이고, 승인·반려는 처리 화면에서 한다. 처리하러 가면 읽음으로 표시한다. */}
          {workLink(alert) && <Link className={styles.approve} href={workLink(alert)}
            onClick={() => { if (!alert.read) void confirmAlert(alert.id); }}>처리하러 가기 →</Link>}
          {alert.read ? <span className={styles.meta}>읽음</span> :
            <button type="button" disabled={!!confirming} onClick={() => confirmAlert(alert.id)}>
              {confirming === alert.id ? '처리 중…' : '읽음으로 표시'}
            </button>}
        </div>
      </article>)}</div>
    </div></section>
  </>;
}
