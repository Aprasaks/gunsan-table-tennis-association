'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { canApproveSignup, isAdmin, isAssociationOfficer, isPersonalClub, refreshCurrentUser, type MvpUser } from '@/lib/mvpAuth';
import type { TransferRequest } from '@/lib/mvpTransfer';
import styles from './association.module.css';
import AccountForm from './AccountForm';

/** 협회에 제출된 동호회 선수등록 명단의 한 줄 */
type RosterMember = {
  id?: string;
  name: string;
  birthDate?: string;
  gender?: string;
  rank?: string;
  phone?: string;
  position?: string;
  registrationType?: string;
};
type Roster = { club: string; submittedAt: string; members: RosterMember[] };
type Player = RosterMember & { club: string; year: string; division: string };

type Tab = 'roster' | 'hope' | 'site' | 'transfer' | 'signup' | 'account';

const DIVISIONS = ['Ace', '1부', '2부', '3부', '4부', '5부', '6부', '7부', '희망부'];
const HOPE = '희망부';

const transferLabels: Record<string, string> = {
  pending_source_chair: '기존 소속 회장 승인 대기',
  pending_destination: '기존 소속 회장 승인 대기',
  pending_admin: '협회 최종 승인 대기',
  approved: '이적 완료',
  rejected: '반려',
};
const signupLabels: Record<string, string> = { pending: '승인 대기', approved: '승인', rejected: '거절' };

/** '남 3부' → '3부'. 성별 접두어를 떼고 부수만 남긴다. */
function divisionOf(rank?: string) {
  const value = String(rank ?? '').replace(/^(남|여)\s*/, '').replace(/선수부\s*\(?Ace\)?/i, 'Ace').trim();
  return value || '미입력';
}

function dateText(value?: string) {
  return value ? new Date(value).toLocaleDateString('ko-KR') : '-';
}

function byDivision(a: string, b: string) {
  const ia = DIVISIONS.indexOf(a), ib = DIVISIONS.indexOf(b);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
}

export default function AssociationPage() {
  const router = useRouter();
  const [viewer, setViewer] = useState<MvpUser | null>(null);
  const [rosters, setRosters] = useState<Roster[]>([]);
  const [members, setMembers] = useState<MvpUser[]>([]);
  const [transfers, setTransfers] = useState<TransferRequest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('roster');
  const [club, setClub] = useState('');
  const [division, setDivision] = useState('');
  const [gender, setGender] = useState('');
  const [year, setYear] = useState('');
  const [query, setQuery] = useState('');
  const [transferStatus, setTransferStatus] = useState('');
  const [deciding, setDeciding] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const current = await refreshCurrentUser();
        if (!current) { router.replace('/login'); return; }
        if (!isAdmin(current) && !isAssociationOfficer(current)) { router.replace('/'); return; }
        if (cancelled) return;
        setViewer(current);
        const [rosterRes, memberRes, transferRes] = await Promise.all([
          fetch('/api/mvp/rosters', { cache: 'no-store' }),
          fetch('/api/mvp/members', { cache: 'no-store' }),
          fetch('/api/mvp/transfers', { cache: 'no-store' }),
        ]);
        if (!rosterRes.ok || !memberRes.ok || !transferRes.ok) throw new Error('협회관리 자료를 불러오지 못했습니다.');
        const [r, m, t] = await Promise.all([rosterRes.json(), memberRes.json(), transferRes.json()]);
        if (cancelled) return;
        setRosters(r.rosters ?? []);
        setMembers((m.users ?? []) as MvpUser[]);
        setTransfers(t.requests ?? []);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '협회관리 자료를 불러오지 못했습니다.');
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [router]);

  /** 제출된 명단 전체를 선수 한 명 단위로 편다. */
  const players = useMemo<Player[]>(() => rosters.flatMap((roster) =>
    roster.members.filter((member) => String(member.name ?? '').trim()).map((member) => ({
      ...member,
      club: roster.club,
      year: roster.submittedAt ? String(new Date(roster.submittedAt).getFullYear()) : '',
      division: divisionOf(member.rank),
    }))), [rosters]);

  const siteMembers = useMemo(() => members.filter((member) => member.memberStatus !== 'withdrawn'), [members]);
  const years = useMemo(() => [...new Set(players.map((p) => p.year).filter(Boolean))].sort().reverse(), [players]);
  const clubs = useMemo(() => [...new Set([...players.map((p) => p.club), ...siteMembers.map((m) => m.club)])]
    .filter((name) => name && !isPersonalClub(name)).sort((a, b) => a.localeCompare(b, 'ko')), [players, siteMembers]);

  const yearPlayers = useMemo(() => players.filter((p) => !year || p.year === year), [players, year]);
  const filteredPlayers = useMemo(() => yearPlayers.filter((p) =>
    (!club || p.club === club) && (!division || p.division === division) && (!gender || p.gender === gender) &&
    (!query.trim() || p.name.includes(query.trim()))
  ).sort((a, b) => a.club.localeCompare(b.club, 'ko') || byDivision(a.division, b.division) || a.name.localeCompare(b.name, 'ko')),
  [yearPlayers, club, division, gender, query]);

  const filteredSite = useMemo(() => siteMembers.filter((m) =>
    (!club || m.club === club) && (!division || divisionOf(m.rank) === division) && (!gender || m.gender === gender) &&
    (!query.trim() || m.name.includes(query.trim()))
  ).sort((a, b) => a.club.localeCompare(b.club, 'ko') || byDivision(divisionOf(a.rank), divisionOf(b.rank)) || a.name.localeCompare(b.name, 'ko')),
  [siteMembers, club, division, gender, query]);

  const hopePlayers = useMemo(() => yearPlayers.filter((p) => p.division === HOPE)
    .sort((a, b) => a.club.localeCompare(b.club, 'ko') || a.name.localeCompare(b.name, 'ko')), [yearPlayers]);
  const hopeSite = useMemo(() => siteMembers.filter((m) => divisionOf(m.rank) === HOPE)
    .sort((a, b) => a.club.localeCompare(b.club, 'ko') || a.name.localeCompare(b.name, 'ko')), [siteMembers]);

  const signups = useMemo(() => [...siteMembers].sort((a, b) =>
    Number(b.signupStatus === 'pending') - Number(a.signupStatus === 'pending') ||
    String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))), [siteMembers]);
  const pendingSignups = signups.filter((m) => m.signupStatus === 'pending');
  const activeTransfers = transfers.filter((t) => t.status !== 'approved' && t.status !== 'rejected');
  const shownTransfers = transfers.filter((t) => !transferStatus ||
    (transferStatus === 'active' ? t.status !== 'approved' && t.status !== 'rejected' : t.status === transferStatus));

  /** 동호회 × 부수 인원표 */
  const matrix = useMemo(() => {
    const source = yearPlayers.filter((p) => !gender || p.gender === gender);
    const columns = [...new Set([...DIVISIONS, ...source.map((p) => p.division)])].sort(byDivision)
      .filter((col) => DIVISIONS.includes(col) || source.some((p) => p.division === col));
    const rowClubs = [...new Set(source.map((p) => p.club))].sort((a, b) => a.localeCompare(b, 'ko'));
    const count = (c: string | null, d: string | null) =>
      source.filter((p) => (!c || p.club === c) && (!d || p.division === d)).length;
    return { columns, rowClubs, count };
  }, [yearPlayers, gender]);

  function pick(nextClub: string, nextDivision: string) {
    setClub(nextClub);
    setDivision(nextDivision);
    setQuery('');
    document.getElementById('roster-list')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  async function reloadMembers() {
    const response = await fetch('/api/mvp/members', { cache: 'no-store' }).catch(() => null);
    if (response?.ok) setMembers(((await response.json()).users ?? []) as MvpUser[]);
  }

  async function decideSignup(member: MvpUser, action: 'approve' | 'reject') {
    const label = action === 'approve' ? '승인' : '거절';
    if (!window.confirm(member.name + ' (' + member.club + ') 회원의 가입을 ' + label + '하시겠습니까?')) return;
    setDeciding(member.id);
    setError('');
    try {
      const response = await fetch('/api/mvp/signups', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, action }),
      });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '가입 ' + label + '을 처리하지 못했습니다.');
      setMembers((current) => current.map((item) => item.id === member.id
        ? { ...item, signupStatus: action === 'approve' ? 'approved' : 'rejected' } : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '가입 ' + label + '을 처리하지 못했습니다.');
    } finally {
      setDeciding('');
    }
  }

  if (!loaded) return <div className="siteShell pageContent">협회관리 자료를 불러오고 있습니다.</div>;
  if (!viewer) return <div className="siteShell pageContent">{error || '협회 임원진만 볼 수 있습니다.'}</div>;

  const filters = (withYear: boolean) => <div className={styles.filters}>
    {withYear && <select aria-label="등록 연도" value={year} onChange={(e) => setYear(e.target.value)}>
      <option value="">전체 연도</option>{years.map((y) => <option key={y} value={y}>{y}년 제출</option>)}
    </select>}
    <select aria-label="동호회" value={club} onChange={(e) => setClub(e.target.value)}>
      <option value="">전체 동호회</option>{clubs.map((c) => <option key={c} value={c}>{c}</option>)}
    </select>
    <select aria-label="부수" value={division} onChange={(e) => setDivision(e.target.value)}>
      <option value="">전체 부수</option>{DIVISIONS.map((d) => <option key={d} value={d}>{d}</option>)}
    </select>
    <select aria-label="성별" value={gender} onChange={(e) => setGender(e.target.value)}>
      <option value="">남녀 전체</option><option value="남">남</option><option value="여">여</option>
    </select>
    <input aria-label="이름 검색" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름 검색" />
  </div>;

  const tabs: Array<{ key: Tab; label: string; count: number }> = [
    { key: 'roster', label: '선수등록 명단', count: yearPlayers.length },
    { key: 'hope', label: '희망부', count: hopePlayers.length + hopeSite.length },
    { key: 'site', label: '홈페이지 가입 회원', count: siteMembers.length },
    { key: 'transfer', label: '이적 신청', count: activeTransfers.length },
    { key: 'signup', label: '신규 가입', count: pendingSignups.length },
  ];
  const canCreateAccount = isAdmin(viewer) || canApproveSignup(viewer);

  return <>
    <h1 className="visuallyHidden">협회관리</h1>
    <section className={'siteShell pageContent ' + styles.page}>
      <div className={styles.head}>
        <div><h2>협회관리</h2><p>협회 임원진만 볼 수 있는 화면입니다. {viewer.associationTitle ? viewer.name + ' ' + viewer.associationTitle : '관리자'}</p></div>
        <div className={styles.links}>
          <Link href="/members/approvals">이적 최종 승인 →</Link>
          <Link href="/admin/notifications">임원 알림함 →</Link>
          <Link href="/admin/registrations">제출 명단 원본 →</Link>
        </div>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}

      <div className={styles.stats}>
        <button type="button" className={styles.stat} onClick={() => setTab('roster')}><span>선수등록 인원</span><strong>{yearPlayers.length}명</strong><small>제출 동호회 {new Set(yearPlayers.map((p) => p.club)).size}곳{year ? ' · ' + year + '년' : ''}</small></button>
        <button type="button" className={styles.stat + ' ' + styles.statHope} onClick={() => setTab('hope')}><span>희망부</span><strong>{hopePlayers.length}명</strong><small>선수등록 기준 · 가입 회원 {hopeSite.length}명</small></button>
        <button type="button" className={styles.stat} onClick={() => setTab('site')}><span>홈페이지 가입 회원</span><strong>{siteMembers.length}명</strong><small>탈퇴 제외</small></button>
        <button type="button" className={styles.stat} onClick={() => setTab('transfer')}><span>이적 진행 중</span><strong>{activeTransfers.length}건</strong><small>전체 {transfers.length}건</small></button>
        <button type="button" className={styles.stat} onClick={() => setTab('signup')}><span>가입 승인 대기</span><strong>{pendingSignups.length}명</strong><small>신규 가입자</small></button>
      </div>

      <div className={styles.tabs} role="tablist">
        {tabs.map((item) => <button key={item.key} type="button" role="tab" aria-selected={tab === item.key}
          className={styles.tab} onClick={() => setTab(item.key)}>{item.label}<em>{item.count}</em></button>)}
        {canCreateAccount && <button type="button" role="tab" aria-selected={tab === 'account'} className={styles.tab}
          onClick={() => setTab('account')}>+ 계정 등록</button>}
      </div>

      {tab === 'account' && canCreateAccount && <AccountForm onCreated={reloadMembers} />}

      {tab === 'roster' && <>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <div><h3>동호회별 · 부수별 인원</h3><p className={styles.note}>매년 협회에 제출한 선수등록 명단 기준입니다. 숫자를 누르면 아래 명단이 그 조건으로 걸러집니다.</p></div>
            <div className={styles.filters}>
              <select aria-label="등록 연도" value={year} onChange={(e) => setYear(e.target.value)}>
                <option value="">전체 연도</option>{years.map((y) => <option key={y} value={y}>{y}년 제출</option>)}
              </select>
              <select aria-label="성별" value={gender} onChange={(e) => setGender(e.target.value)}>
                <option value="">남녀 전체</option><option value="남">남</option><option value="여">여</option>
              </select>
            </div>
          </div>
          {matrix.rowClubs.length === 0 ? <div className={styles.empty}>아직 협회에 제출된 선수등록 명단이 없습니다.</div> :
            <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.matrix}>
              <thead><tr><th>동호회</th>{matrix.columns.map((col) => <th key={col} className={col === HOPE ? styles.hopeCol : ''}>{col}</th>)}<th>합계</th></tr></thead>
              <tbody>{matrix.rowClubs.map((c) => <tr key={c}>
                <td>{c}</td>
                {matrix.columns.map((col) => { const n = matrix.count(c, col); return <td key={col} className={(n ? '' : styles.zero) + (col === HOPE ? ' ' + styles.hopeCol : '')}>
                  {n ? <button type="button" onClick={() => pick(c, col)}>{n}</button> : 0}</td>; })}
                <td><button type="button" onClick={() => pick(c, '')}>{matrix.count(c, null)}</button></td>
              </tr>)}</tbody>
              <tfoot><tr><td>합계</td>{matrix.columns.map((col) => <td key={col} className={col === HOPE ? styles.hopeCol : ''}>
                <button type="button" onClick={() => pick('', col)}>{matrix.count(null, col)}</button></td>)}
                <td>{matrix.count(null, null)}</td></tr></tfoot>
            </table></div>}
        </section>
        <section className={styles.panel} id="roster-list">
          <div className={styles.panelHead}><h3>선수등록 명단 <small className={styles.note}>{filteredPlayers.length}명</small></h3>{filters(true)}</div>
          {filteredPlayers.length === 0 ? <div className={styles.empty}>조건에 맞는 선수가 없습니다.</div> :
            <div className={styles.tableWrap}><table className={styles.table}>
              <thead><tr><th>동호회</th><th>이름</th><th>성별</th><th>생년월일</th><th>부수</th><th>등록구분</th><th>연락처</th><th>제출</th></tr></thead>
              <tbody>{filteredPlayers.map((p, i) => <tr key={p.club + (p.id ?? i)}>
                <td>{p.club}</td><td><strong>{p.name}</strong></td><td>{p.gender || '-'}</td><td>{p.birthDate || '-'}</td>
                <td>{p.division === HOPE ? <span className={styles.badge + ' ' + styles.badgeHope}>희망부</span> : p.division}</td>
                <td>{p.registrationType || '-'}</td><td>{p.phone || '-'}</td><td>{p.year || '-'}</td>
              </tr>)}</tbody>
            </table></div>}
        </section>
      </>}

      {tab === 'hope' && <div className={styles.split}>
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>희망부 · 선수등록 <small className={styles.note}>{hopePlayers.length}명</small></h3><p className={styles.note}>제출된 선수등록 명단에서 희망부로 등록된 선수입니다.</p></div>
            <select aria-label="등록 연도" value={year} onChange={(e) => setYear(e.target.value)}>
              <option value="">전체 연도</option>{years.map((y) => <option key={y} value={y}>{y}년 제출</option>)}
            </select></div>
          {hopePlayers.length === 0 ? <div className={styles.empty}>희망부로 등록된 선수가 없습니다.</div> :
            <div className={styles.tableWrap}><table className={styles.table}>
              <thead><tr><th>동호회</th><th>이름</th><th>성별</th><th>생년월일</th><th>연락처</th></tr></thead>
              <tbody>{hopePlayers.map((p, i) => <tr key={p.club + (p.id ?? i)}><td>{p.club}</td><td><strong>{p.name}</strong></td><td>{p.gender || '-'}</td><td>{p.birthDate || '-'}</td><td>{p.phone || '-'}</td></tr>)}</tbody>
            </table></div>}
        </section>
        <section className={styles.panel}>
          <div className={styles.panelHead}><div><h3>희망부 · 홈페이지 가입 <small className={styles.note}>{hopeSite.length}명</small></h3><p className={styles.note}>홈페이지 가입 때 희망부를 고른 회원입니다.</p></div></div>
          {hopeSite.length === 0 ? <div className={styles.empty}>희망부로 가입한 회원이 없습니다.</div> :
            <div className={styles.tableWrap}><table className={styles.table}>
              <thead><tr><th>동호회</th><th>이름</th><th>성별</th><th>가입일</th><th>연락처</th></tr></thead>
              <tbody>{hopeSite.map((m) => <tr key={m.id}><td>{m.club}</td><td><strong>{m.name}</strong></td><td>{m.gender}</td><td>{dateText(m.createdAt)}</td><td>{m.phone}</td></tr>)}</tbody>
            </table></div>}
        </section>
      </div>}

      {tab === 'site' && <section className={styles.panel}>
        <div className={styles.panelHead}><div><h3>홈페이지 가입 회원 <small className={styles.note}>{filteredSite.length}명</small></h3><p className={styles.note}>선수등록 명단과 별개로, 홈페이지에 직접 가입한 회원입니다.</p></div>{filters(false)}</div>
        {filteredSite.length === 0 ? <div className={styles.empty}>조건에 맞는 회원이 없습니다.</div> :
          <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>동호회</th><th>이름</th><th>성별</th><th>부수</th><th>직책</th><th>가입 승인</th><th>가입일</th><th>연락처</th></tr></thead>
            <tbody>{filteredSite.map((m) => { const d = divisionOf(m.rank); return <tr key={m.id}>
              <td>{m.club}</td><td><strong>{m.name}</strong></td><td>{m.gender}</td>
              <td>{d === HOPE ? <span className={styles.badge + ' ' + styles.badgeHope}>희망부</span> : d}</td>
              <td>{[m.associationTitle && '협회 ' + m.associationTitle, m.position !== '회원' && m.position].filter(Boolean).join(' · ') || '회원'}</td>
              <td><span className={styles.badge + ' ' + (m.signupStatus === 'pending' ? styles.badgeWarn : m.signupStatus === 'rejected' ? styles.badgeNo : styles.badgeOk)}>{signupLabels[m.signupStatus ?? 'approved']}</span></td>
              <td>{dateText(m.createdAt)}</td><td>{m.phone}</td>
            </tr>; })}</tbody>
          </table></div>}
      </section>}

      {tab === 'transfer' && <section className={styles.panel}>
        <div className={styles.panelHead}><div><h3>이적 신청 <small className={styles.note}>{shownTransfers.length}건</small></h3><p className={styles.note}>새 소속 회장 신청 → 기존 소속 회장 승인 → 협회 최종 승인 순서로 진행됩니다.</p></div>
          <div className={styles.filters}><select aria-label="이적 상태" value={transferStatus} onChange={(e) => setTransferStatus(e.target.value)}>
            <option value="">전체</option><option value="active">진행 중</option><option value="pending_source_chair">기존 소속 회장 승인 대기</option>
            <option value="pending_admin">협회 최종 승인 대기</option><option value="approved">이적 완료</option><option value="rejected">반려</option>
          </select></div></div>
        {shownTransfers.length === 0 ? <div className={styles.empty}>해당하는 이적 신청이 없습니다.</div> :
          <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>신청일</th><th>이름</th><th>부수</th><th>기존 소속</th><th>새 소속</th><th>상태</th><th>비고</th></tr></thead>
            <tbody>{shownTransfers.map((t) => <tr key={t.id}>
              <td>{t.requestDate || dateText(t.requestedAt)}</td><td><strong>{t.memberName}</strong></td><td>{divisionOf(t.rank)}</td>
              <td>{t.fromClub}</td><td>{t.toClub}</td>
              <td><span className={styles.badge + ' ' + (t.status === 'approved' ? styles.badgeOk : t.status === 'rejected' ? styles.badgeNo : styles.badgeWarn)}>{transferLabels[t.status] ?? t.status}</span></td>
              <td>{t.status === 'pending_admin' ? <Link href="/members/approvals">승인하러 가기 →</Link> : t.adminNote || '-'}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>}

      {tab === 'signup' && <section className={styles.panel}>
        <div className={styles.panelHead}><div><h3>신규 가입 <small className={styles.note}>승인 대기 {pendingSignups.length}명</small></h3><p className={styles.note}>승인 대기 회원이 위에, 나머지는 최근 가입 순입니다. 승인된 회원만 게시판에 글을 쓸 수 있습니다.</p></div></div>
        {signups.length === 0 ? <div className={styles.empty}>가입한 회원이 없습니다.</div> :
          <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>가입일</th><th>이름</th><th>동호회</th><th>부수</th><th>연락처</th><th>상태</th><th></th></tr></thead>
            <tbody>{signups.map((m) => <tr key={m.id}>
              <td>{dateText(m.createdAt)}</td><td><strong>{m.name}</strong></td><td>{m.club}</td><td>{divisionOf(m.rank)}</td><td>{m.phone}</td>
              <td><span className={styles.badge + ' ' + (m.signupStatus === 'pending' ? styles.badgeWarn : m.signupStatus === 'rejected' ? styles.badgeNo : styles.badgeOk)}>{signupLabels[m.signupStatus ?? 'approved']}</span></td>
              <td>{m.signupStatus === 'pending' && (isAdmin(viewer) || canApproveSignup(viewer)) && <span className={styles.actions}>
                <button type="button" className={styles.approve} disabled={!!deciding} onClick={() => decideSignup(m, 'approve')}>{deciding === m.id ? '처리 중' : '승인'}</button>
                <button type="button" className={styles.reject} disabled={!!deciding} onClick={() => decideSignup(m, 'reject')}>거절</button>
              </span>}</td>
            </tr>)}</tbody>
          </table></div>}
      </section>}
    </section>
  </>;
}
