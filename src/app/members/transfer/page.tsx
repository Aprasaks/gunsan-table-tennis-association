'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { isPersonalClub, refreshCurrentUser, type MvpUser } from '@/lib/mvpAuth';
import type { TransferRequest } from '@/lib/mvpTransfer';
import styles from './transfer.module.css';

const statusLabels: Record<string, string> = {
  pending_source_chair: '기존 소속(A) 회장 승인 대기',
  pending_destination: '기존 소속(A) 회장 승인 대기',
  pending_admin: '협회 최종 승인 대기',
  approved: '이적 완료',
  rejected: '반려',
};

export default function TransferPage() {
  const router = useRouter();
  const [user, setUser] = useState<MvpUser | null>(null);
  const [fromClubs, setFromClubs] = useState<string[]>([]);
  const [fromClub, setFromClub] = useState('');
  const [name, setName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [requests, setRequests] = useState<TransferRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [working, setWorking] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const refreshRequests = useCallback(async () => {
    const response = await fetch('/api/mvp/transfers', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message ?? '이적 신청 내역을 불러오지 못했습니다.');
    setRequests(result.requests ?? []);
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const current = await refreshCurrentUser();
        if (cancelled) return;
        if (!current) { router.replace('/login'); return; }
        if (current.role === 'admin' || current.position !== '회장' || isPersonalClub(current.club)) {
          router.replace('/members?need=transfer');
          return;
        }
        setUser(current);
        const clubsResponse = await fetch('/api/mvp/clubs', { cache: 'no-store' });
        const clubs = await clubsResponse.json();
        if (!clubsResponse.ok) throw new Error(clubs.message ?? '동호회 목록을 불러오지 못했습니다.');
        if (cancelled) return;
        setFromClubs((clubs.clubs ?? []).filter((club: string) => club !== current.club && !isPersonalClub(club)));
        await refreshRequests();
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '이적 업무를 불러오지 못했습니다.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshRequests().catch(() => undefined);
    }, 15000);
    return () => { cancelled = true; window.clearInterval(interval); };
  }, [refreshRequests, router]);

  const outgoing = useMemo(() => requests.filter((request) => request.requestedBy === user?.id), [requests, user?.id]);
  const incoming = useMemo(() => requests.filter((request) =>
    request.fromClub === user?.club && request.requestedBy !== user?.id), [requests, user?.club, user?.id]);
  const ready = !!fromClub && !!name.trim() && /^\d{6}$/.test(birthDate);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!ready) {
      setError('기존 소속 동호회, 선수 이름, 생년월일 6자리를 모두 입력해주세요.');
      return;
    }
    if (!window.confirm(
      fromClub + ' 소속 ' + name.trim() + '(' + birthDate + ') 선수를\n우리 동호회(' + user?.club +
      ')로 데려오는 이적 신청서를 ' + fromClub + ' 회장에게 보내시겠습니까?'
    )) return;
    setSubmitting(true);
    try {
      const response = await fetch('/api/mvp/transfers', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fromClub, name: name.trim(), birthDate }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message ?? '이적 신청서를 보내지 못했습니다.');
      setName('');
      setBirthDate('');
      setMessage(fromClub + ' 회장에게 이적 신청서를 보냈습니다. A회장 승인 → 협회 최종 승인 후 선수가 우리 명부로 자동 이동합니다.');
      await refreshRequests();
      window.dispatchEvent(new Event('gunsan-tt-alerts-change'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '이적 신청서를 보내지 못했습니다.');
    } finally {
      setSubmitting(false);
    }
  }

  async function advance(request: TransferRequest, action: 'source_approve' | 'source_reject') {
    const label = action === 'source_approve'
      ? '이적에 동의하고 협회에 최종 승인을 요청하시겠습니까?\n프로필에 등록된 회장 서명이 이적동의서에 자동으로 들어갑니다.'
      : '이 이적 신청서를 반려하시겠습니까?\n신청한 동호회 회장에게 반려 알림이 갑니다.';
    if (!window.confirm(request.memberName + ' 선수\n' + request.fromClub + ' → ' + request.toClub + '\n\n' + label)) return;
    setWorking(request.id);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/mvp/transfers/' + request.id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const result = await response.json() as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '요청을 처리하지 못했습니다.');
      setMessage(action === 'source_approve'
        ? '이적에 동의했습니다. 협회 임원에게 최종 승인 알림이 전달되었습니다.'
        : '이적 신청서를 반려했습니다.');
      await refreshRequests();
      window.dispatchEvent(new Event('gunsan-tt-alerts-change'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '처리하지 못했습니다.');
    } finally {
      setWorking('');
    }
  }

  if (!user || loading) return <div className="siteShell pageContent">이적 업무를 확인하고 있습니다.</div>;

  return (
    <>
      <h1 className="visuallyHidden">회원 이적신청</h1>
      <section className="siteShell pageContent">
        <form className={styles.panel} onSubmit={submit}>
          <div className={styles.head}>
            <div><h2>이적 신청서 보내기</h2><p>새 소속 동호회 회장이 데려올 선수의 기존 소속 회장에게 이적 신청서를 보냅니다.</p></div>
            <Link href="/members/register" className={styles.secondary}>우리 회원등록 명부 →</Link>
          </div>
          <p className={styles.notice}>1. 선수의 기존 소속 동호회(A)를 고르고 이름과 생년월일을 입력합니다. 2. A회장이 승인하면 협회 임원에게 최종 승인이 넘어갑니다. 3. 협회 승인 시 선수가 A 명부에서 우리 명부로 자동 이동합니다. <strong>승인 전에는 선수명부가 바뀌지 않습니다.</strong></p>
          <div className={styles.grid}>
            <div className={styles.field}>
              <label htmlFor="source-club">기존 소속 동호회 (A)</label>
              <select id="source-club" value={fromClub} onChange={(event) => setFromClub(event.target.value)}>
                <option value="">동호회 선택</option>
                {fromClubs.map((club) => <option key={club} value={club}>{club}</option>)}
              </select>
              {!fromClubs.length && <p className={styles.helper}>회장이 지정된 다른 동호회가 아직 없습니다.</p>}
            </div>
            <div className={styles.field}>
              <label>새 소속 동호회 (B · 우리)</label>
              <input value={user.club} readOnly />
            </div>
            <div className={styles.field}>
              <label htmlFor="member-name">선수 이름</label>
              <input id="member-name" value={name} maxLength={30} onChange={(event) => setName(event.target.value)} placeholder="예) 홍길동" />
            </div>
            <div className={styles.field}>
              <label htmlFor="member-birth">생년월일 (6자리)</label>
              <input id="member-birth" inputMode="numeric" maxLength={6} value={birthDate} placeholder="예: 900101"
                onChange={(event) => setBirthDate(event.target.value.replace(/\D/g, '').slice(0, 6))} />
            </div>
          </div>
          <p className={styles.helper}>A동호회 명부에서 이름과 생년월일이 일치하는 선수 한 명을 찾아 신청합니다. 다른 동호회 명부 전체는 보이지 않습니다.</p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {message && <p className={styles.message} role="status">{message}</p>}
          <div className={styles.actions}>
            <Link href="/members" className={styles.secondary}>업무 목록</Link>
            <button type="submit" className={styles.primary} disabled={submitting || !ready}>
              {submitting ? '보내는 중…' : '이적 신청서 보내기'}
            </button>
          </div>
        </form>
        <section className={styles.panel + ' ' + styles.sectionGap}>
          <div className={styles.head}>
            <div><h2>받은 이적 신청서</h2><p>다른 동호회 회장이 우리 동호회 선수를 데려가겠다고 보낸 신청서입니다.</p></div>
          </div>
          {!user.signatureDataUrl && <p className={styles.helper}>프로필에 회장 서명을 등록해 두면 승인할 때 이적동의서에 자동으로 들어갑니다. <Link href="/profile">서명 등록하기 →</Link></p>}
          {!incoming.length ? <p className={styles.empty}>받은 이적 신청서가 없습니다.</p> :
            <div className={styles.list}>
              {incoming.map((request) => (
                <article key={request.id} className={styles.item}>
                  <div className={styles.itemTop}>
                    <h3>{request.memberName}</h3>
                    <span className={styles.badge}>{statusLabels[request.status] ?? request.status}</span>
                  </div>
                  <div className={styles.route}>{request.fromClub} → {request.toClub}</div>
                  <p className={styles.meta}>생년월일 {request.birthDate || '-'} · {request.gender} · {request.rank} · 신청일 {request.requestDate}</p>
                  {request.status === 'pending_source_chair' &&
                    <div className={styles.itemActions}>
                      <button type="button" className={styles.approve} disabled={!!working}
                        onClick={() => advance(request, 'source_approve')}>
                        {working === request.id ? '처리 중…' : '이적 승인 · 협회에 보내기'}
                      </button>
                      <button type="button" className={styles.reject} disabled={!!working}
                        onClick={() => advance(request, 'source_reject')}>반려</button>
                    </div>}
                  {request.status === 'pending_admin' && <p className={styles.helper}>승인 완료 · 협회 임원의 최종 승인을 기다리는 중입니다.</p>}
                  {request.status === 'approved' && <p className={styles.helper}>협회 승인 완료 · 선수가 {request.toClub} 명부로 이동했습니다.</p>}
                  {request.adminNote && <p className={styles.meta}>반려 사유: {request.adminNote}</p>}
                </article>
              ))}
            </div>}
        </section>
        <section className={styles.panel + ' ' + styles.sectionGap}>
          <div className={styles.head}><div><h2>보낸 이적 신청서</h2><p>협회 승인 전까지 선수는 기존 동호회 명부에 남아 있습니다.</p></div></div>
          {!outgoing.length ? <p className={styles.empty}>보낸 이적 신청서가 없습니다.</p> :
            <div className={styles.list}>
              {outgoing.map((request) => (
                <article key={request.id} className={styles.item}>
                  <div className={styles.itemTop}><h3>{request.memberName}</h3><span className={styles.badge}>{statusLabels[request.status] ?? request.status}</span></div>
                  <div className={styles.route}>{request.fromClub} → {request.toClub}</div>
                  <p className={styles.meta}>신청일 {request.requestDate}</p>
                  {request.status === 'approved' && <p className={styles.helper}>이적 완료 · 우리 선수등록 명부에 ‘이적’으로 반영되었습니다.</p>}
                  {request.adminNote && <p className={styles.meta}>반려 사유: {request.adminNote}</p>}
                </article>
              ))}
            </div>}
        </section>
      </section>
    </>
  );
}
