'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { canApproveAssociation, canApproveSignup, isAdmin, isAssociationOfficer, refreshCurrentUser, type MvpUser } from '@/lib/mvpAuth';
import type { TransferRequest } from '@/lib/mvpTransfer';
import styles from './dashboard.module.css';

type AlertItem = {
  id: string;
  title: string;
  detail: string;
  createdAt: string;
  read: boolean;
};

type Overview = {
  members: MvpUser[] | null;
  requests: TransferRequest[];
  alerts: AlertItem[];
  rosterCount: number;
  signups: MvpUser[] | null;
};

export default function AdminPage() {
  const router = useRouter();
  const [viewer, setViewer] = useState<MvpUser | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const current = await refreshCurrentUser();
        const admin = isAdmin(current);
        const executive = isAssociationOfficer(current);
        if (!current || (!admin && !executive)) {
          router.replace('/login');
          return;
        }
        if (!cancelled) setViewer(current);

        const [transfersResponse, alertsResponse, rostersResponse, membersResponse, signupsResponse] = await Promise.all([
          fetch('/api/mvp/transfers', { cache: 'no-store' }),
          fetch('/api/mvp/alerts', { cache: 'no-store' }),
          fetch('/api/mvp/rosters', { cache: 'no-store' }),
          admin ? fetch('/api/mvp/members', { cache: 'no-store' }) : Promise.resolve(null),
          canApproveSignup(current) ? fetch('/api/mvp/signups', { cache: 'no-store' }) : Promise.resolve(null),
        ]);

        if (!transfersResponse.ok || !alertsResponse.ok || !rostersResponse.ok || (membersResponse && !membersResponse.ok) || (signupsResponse && !signupsResponse.ok)) {
          throw new Error('협회 운영 현황을 불러오지 못했습니다. 데이터베이스 설정을 확인해주세요.');
        }

        const [transfers, alerts, rosters, members, signups] = await Promise.all([
          transfersResponse.json(),
          alertsResponse.json(),
          rostersResponse.json(),
          membersResponse ? membersResponse.json() : Promise.resolve(null),
          signupsResponse ? signupsResponse.json() : Promise.resolve(null),
        ]);

        if (!cancelled) {
          setOverview({
            members: members?.users ?? null,
            requests: transfers.requests ?? [],
            alerts: alerts.alerts ?? [],
            rosterCount: (rosters.rosters ?? []).length,
            signups: signups ? signups.members ?? [] : null,
          });
        }
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '협회 운영 현황을 불러오지 못했습니다.');
      }
    }
    load();
    return () => { cancelled = true; };
  }, [router]);

  const admin = isAdmin(viewer);
  const activeMembers = overview?.members?.filter((member) => member.memberStatus !== 'withdrawn') ?? [];
  const officers = activeMembers.filter(isAssociationOfficer);
  const pendingAdmin = overview?.requests.filter((request) => request.status === 'pending_admin') ?? [];
  const canApprove = canApproveAssociation(viewer);
  const unreadAlerts = overview?.alerts.filter((alert) => !alert.read).length ?? 0;
  const [deciding, setDeciding] = useState('');

  /** 가입 신청 승인·거절. 승인된 회원만 게시판에 글을 쓸 수 있다. */
  async function decideSignup(member: MvpUser, action: 'approve' | 'reject') {
    const label = action === 'approve' ? '승인' : '거절';
    if (!window.confirm(member.name + ' (' + member.club + ') 회원의 가입을 ' + label + '하시겠습니까?')) return;
    setDeciding(member.id);
    setError('');
    try {
      const response = await fetch('/api/mvp/signups', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, action }) });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '가입 ' + label + '을 처리하지 못했습니다.');
      setOverview((current) => current && { ...current, signups: (current.signups ?? []).filter((item) => item.id !== member.id) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '가입 ' + label + '을 처리하지 못했습니다.');
    } finally {
      setDeciding('');
    }
  }

  return <>
    <h1 className="visuallyHidden">협회 임원진 대시보드</h1>
    <section className="siteShell pageContent">
      {error && <p role="alert" className={styles.error}>{error}</p>}
      {!overview && !error && <p role="status">협회 운영 현황을 불러오는 중입니다.</p>}
      {overview && <>
        <div className={styles.stats}>
          {admin && <div className={styles.stat}><span>활동 회원</span><strong>{activeMembers.length}명</strong><small>전체 등록 {overview.members?.length ?? 0}명</small></div>}
          {admin && <div className={styles.stat}><span>협회 직책 회원</span><strong>{officers.length}명</strong><small>협회장 · 총무 · 사무국장 · 운영지원</small></div>}
          {overview.signups && <a href="#signup-heading" className={styles.stat}><span>가입 승인 대기</span><strong>{overview.signups.length}명</strong><small>승인하면 게시판 글쓰기 가능</small></a>}
          {canApprove && <Link href="/members/approvals" className={styles.stat}><span>협회 승인 대기</span><strong>{pendingAdmin.length}건</strong><small>협회 임원진 최종 확인 업무</small></Link>}
          <Link href="/admin/notifications" className={styles.stat}><span>읽지 않은 알림</span><strong>{unreadAlerts}건</strong><small>회원등록 · 이적 · 희망부 알림</small></Link>
          <Link href="/admin/registrations" className={styles.stat}><span>제출 선수등록</span><strong>{overview.rosterCount}건</strong><small>협회에 제출된 구장별 명단</small></Link>
        </div>
        {overview.signups && <section className={styles.panel + ' ' + styles.signupPanel} aria-labelledby="signup-heading">
          <div className={styles.heading}><h2 id="signup-heading">가입 승인 대기</h2><span className={styles.headingNote}>승인 전에도 게시판·공지·대회일정은 볼 수 있습니다</span></div>
          {overview.signups.length === 0 ? <p className={styles.empty}>현재 가입 승인 대기 중인 회원이 없습니다.</p> :
            overview.signups.map((member) => <div className={styles.row} key={member.id}>
              <strong>{member.name} <small className={styles.signupMeta}>{member.club} · {member.rank} · {member.phone}{member.createdAt ? ' · ' + new Date(member.createdAt).toLocaleDateString('ko-KR') + ' 신청' : ''}</small></strong>
              <span className={styles.signupActions}>
                <button type="button" className={styles.approveButton} disabled={!!deciding} onClick={() => decideSignup(member, 'approve')}>{deciding === member.id ? '처리 중' : '승인'}</button>
                <button type="button" className={styles.rejectButton} disabled={!!deciding} onClick={() => decideSignup(member, 'reject')}>거절</button>
              </span>
            </div>)}
        </section>}
        <div className={styles.columns}>
          {canApprove && <section className={styles.panel} aria-labelledby="pending-heading">
            <div className={styles.heading}><h2 id="pending-heading">협회 승인 대기</h2><Link href="/members/approvals">전체 승인 업무 →</Link></div>
            {pendingAdmin.length === 0 ? <p className={styles.empty}>현재 협회 승인 대기 건이 없습니다.</p> :
              pendingAdmin.slice(0, 5).map((request) => <div className={styles.row} key={request.id}>
                <strong>{request.memberName}</strong><span>{request.fromClub} → {request.toClub}</span>
              </div>)}
          </section>}
          <section className={styles.panel} aria-labelledby="alert-heading">
            <div className={styles.heading}><h2 id="alert-heading">최근 임원 알림</h2><Link href="/admin/notifications">알림함 →</Link></div>
            {overview.alerts.length === 0 ? <p className={styles.empty}>현재 알림이 없습니다.</p> :
              overview.alerts.slice(0, 5).map((alert) => <div className={styles.row} key={alert.id}>
                <strong>{alert.read ? alert.title : '새 알림 · ' + alert.title}</strong>
                <span>{new Date(alert.createdAt).toLocaleDateString('ko-KR')}</span>
              </div>)}
          </section>
        </div>
      </>}
      <div className={styles.quickLinks}>
        {admin && <Link href="/admin/members">회원 명부와 직책 관리 →</Link>}
        {canApprove && <Link href="/members/approvals">이적 승인 업무 →</Link>}
        <Link href="/admin/notifications">협회 임원 알림함 →</Link>
        <Link href="/admin/registrations">제출된 선수등록 명단 →</Link>
        <Link href="/notice">공지사항 →</Link>
        <Link href="/schedule">대회정보 →</Link>
      </div>
    </section>
  </>;
}
