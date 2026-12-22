'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { canApproveAds, canApproveAssociation, canApproveSignup, isAdmin, isAssociationOfficer, isPersonalClub, refreshCurrentUser, type MvpUser } from '@/lib/mvpAuth';
import type { TransferRequest } from '@/lib/mvpTransfer';
import styles from './association.module.css';
import AccountForm from './AccountForm';
import AdsPanel, { AdRequests } from './AdsPanel';
import { isShowing, todayKst, type Ad } from '@/lib/ads';
import { SIGNUP_CLUBS } from '@/lib/clubs';
import { canCheckFees, canViewFees, clubFees, mergePeople, rosterPeople, type FeePayment } from '@/lib/officeRoster';
import FeesPanel from './FeesPanel';
import LeagueOfficerPanel from '../league/players/OfficerPanel';
import PeoplePanel, { type PeopleFilter } from './PeoplePanel';

/** 협회에 제출된 동호회 선수등록 명단의 한 줄 */
type RosterMember = {
  id?: string;
  name: string;
  birthDate?: string;
  gender?: string;
  rank?: string;
  phone?: string;
  registrationType?: string;
};
type Roster = { club: string; submittedAt: string; members: RosterMember[] };
type Player = RosterMember & { club: string; year: string; division: string };

type View = 'todo' | 'people' | 'fees' | 'roster' | 'stats' | 'hope' | 'site' | 'transfer' | 'ads' | 'league' | 'account';

const DIVISIONS = ['Ace', '1부', '2부', '3부', '4부', '5부', '6부', '7부', '희망부'];
const HOPE = '희망부';

const transferLabels: Record<string, string> = {
  pending_source_chair: '기존 회장 확인 중',
  pending_destination: '기존 회장 확인 중',
  pending_admin: '협회 승인 대기',
  approved: '이적 완료',
  rejected: '반려',
};
const signupLabels: Record<string, string> = { none: '-', pending: '요청 중', approved: '가능', rejected: '거절' };

/** '남 3부' → '3부' */
function divisionOf(rank?: string) {
  const value = String(rank ?? '').replace(/^(남|여)\s*/, '').replace(/선수부\s*\(?Ace\)?/i, 'Ace').trim();
  return value || '미입력';
}

function dateText(value?: string) {
  if (!value) return '-';
  const d = new Date(value);
  return d.getFullYear() + '.' + String(d.getMonth() + 1).padStart(2, '0') + '.' + String(d.getDate()).padStart(2, '0');
}

function byDivision(a: string, b: string) {
  const ia = DIVISIONS.indexOf(a), ib = DIVISIONS.indexOf(b);
  return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
}

const ko = (a: string, b: string) => a.localeCompare(b, 'ko');

export default function AssociationPage() {
  const router = useRouter();
  const [viewer, setViewer] = useState<MvpUser | null>(null);
  const [rosters, setRosters] = useState<Roster[]>([]);
  const [members, setMembers] = useState<MvpUser[]>([]);
  const [transfers, setTransfers] = useState<TransferRequest[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState<View>('todo');
  const [club, setClub] = useState('');
  const [division, setDivision] = useState('');
  const [gender, setGender] = useState('');
  const [year, setYear] = useState('');
  const [query, setQuery] = useState('');
  const [transferStatus, setTransferStatus] = useState('');
  const [deciding, setDeciding] = useState('');
  const [ads, setAds] = useState<Ad[]>([]);
  const [peopleFilter, setPeopleFilter] = useState<PeopleFilter>('');
  const [feeYear, setFeeYear] = useState(() => Number(todayKst().slice(0, 4)));
  const [payments, setPayments] = useState<FeePayment[] | null>(null);
  const [feeError, setFeeError] = useState('');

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
        if (!rosterRes.ok || !memberRes.ok || !transferRes.ok) throw new Error('자료를 불러오지 못했습니다. 잠시 후 다시 열어주세요.');
        const [r, m, t] = await Promise.all([rosterRes.json(), memberRes.json(), transferRes.json()]);
        if (cancelled) return;
        setRosters(r.rosters ?? []);
        setMembers((m.users ?? []) as MvpUser[]);
        setTransfers(t.requests ?? []);
        void reloadAds();
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '자료를 불러오지 못했습니다.');
      } finally {
        if (!cancelled) setLoaded(true);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [router]);

  const seesFees = canViewFees(viewer);
  useEffect(() => {
    if (!seesFees) return;
    let cancelled = false;
    setPayments(null);
    setFeeError('');
    fetch('/api/mvp/fees?year=' + feeYear, { cache: 'no-store' }).then(async (response) => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message ?? '연회비 기록을 불러오지 못했습니다.');
      if (!cancelled) setPayments(result.payments ?? []);
    }).catch((cause) => { if (!cancelled) setFeeError(cause instanceof Error ? cause.message : '연회비 기록을 불러오지 못했습니다.'); });
    return () => { cancelled = true; };
  }, [seesFees, feeYear]);

  const registered = useMemo(() => rosterPeople(rosters), [rosters]);
  const registeredKeys = useMemo(() => new Set(registered.map((person) => person.key)), [registered]);
  const people = useMemo(() => mergePeople(registered, members), [registered, members]);
  const fees = useMemo(() => clubFees(rosters, registered, payments ?? []), [rosters, registered, payments]);
  const paidKeys = useMemo(() => payments && new Set(payments.filter((item) => item.kind === 'member').map((item) => item.key)), [payments]);
  const missingClubs = SIGNUP_CLUBS.filter((name) => !rosters.some((roster) => roster.club === name));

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
    .filter((name) => name && !isPersonalClub(name)).sort(ko), [players, siteMembers]);

  const yearPlayers = useMemo(() => players.filter((p) => !year || p.year === year), [players, year]);
  const filteredPlayers = useMemo(() => yearPlayers.filter((p) =>
    (!club || p.club === club) && (!division || p.division === division) && (!gender || p.gender === gender) &&
    (!query.trim() || p.name.includes(query.trim()))
  ).sort((a, b) => ko(a.club, b.club) || byDivision(a.division, b.division) || ko(a.name, b.name)),
  [yearPlayers, club, division, gender, query]);

  const filteredSite = useMemo(() => siteMembers.filter((m) =>
    (!club || m.club === club) && (!division || divisionOf(m.rank) === division) && (!gender || m.gender === gender) &&
    (!query.trim() || m.name.includes(query.trim()))
  ).sort((a, b) => ko(a.club, b.club) || byDivision(divisionOf(a.rank), divisionOf(b.rank)) || ko(a.name, b.name)),
  [siteMembers, club, division, gender, query]);

  const hopePlayers = useMemo(() => yearPlayers.filter((p) => p.division === HOPE)
    .sort((a, b) => ko(a.club, b.club) || ko(a.name, b.name)), [yearPlayers]);
  const hopeSite = useMemo(() => siteMembers.filter((m) => divisionOf(m.rank) === HOPE)
    .sort((a, b) => ko(a.club, b.club) || ko(a.name, b.name)), [siteMembers]);

  const pendingSignups = useMemo(() => siteMembers.filter((m) => m.signupStatus === 'pending')
    .sort((a, b) => String(a.writeRequestedAt ?? '').localeCompare(String(b.writeRequestedAt ?? ''))), [siteMembers]);
  const positionRequests = useMemo(() => siteMembers.filter((m) => m.positionRequestStatus === 'pending' && m.positionRequest)
    .sort((a, b) => String(a.positionRequestedAt ?? '').localeCompare(String(b.positionRequestedAt ?? ''))), [siteMembers]);
  const pendingAdmin = transfers.filter((t) => t.status === 'pending_admin');
  const pendingChair = transfers.filter((t) => t.status === 'pending_source_chair' || t.status === 'pending_destination');
  const shownTransfers = transfers.filter((t) => !transferStatus ||
    (transferStatus === 'active' ? t.status !== 'approved' && t.status !== 'rejected' : t.status === transferStatus));

  const matrix = useMemo(() => {
    const source = yearPlayers.filter((p) => !gender || p.gender === gender);
    const columns = [...new Set([...DIVISIONS, ...source.map((p) => p.division)])].sort(byDivision);
    const rowClubs = [...new Set(source.map((p) => p.club))].sort(ko);
    const count = (c: string | null, d: string | null) =>
      source.filter((p) => (!c || p.club === c) && (!d || p.division === d)).length;
    return { columns, rowClubs, count };
  }, [yearPlayers, gender]);

  const canSignup = isAdmin(viewer) || canApproveSignup(viewer);
  const canTransfer = isAdmin(viewer) || canApproveAssociation(viewer);
  const canAds = isAdmin(viewer) || canApproveAds(viewer);
  const pendingAds = ads.filter((ad) => ad.status === 'pending');
  const liveAds = ads.filter((ad) => isShowing(ad, todayKst()));

  function go(next: View) {
    setView(next);
    setQuery('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openPeople(filter: PeopleFilter) {
    setPeopleFilter(filter);
    go('people');
  }

  /** 현황표 숫자를 누르면 그 조건의 선수 명단으로 간다. */
  function pick(nextClub: string, nextDivision: string) {
    setClub(nextClub);
    setDivision(nextDivision);
    go('roster');
  }

  async function reloadAds() {
    const response = await fetch('/api/ads/manage', { cache: 'no-store' }).catch(() => null);
    if (response?.ok) setAds(((await response.json()).ads ?? []) as Ad[]);
  }

  async function reloadMembers() {
    const response = await fetch('/api/mvp/members', { cache: 'no-store' }).catch(() => null);
    if (response?.ok) setMembers(((await response.json()).users ?? []) as MvpUser[]);
  }

  /** 동호회 직책 신청 승인·반려. 승인하면 같은 동호회의 기존 회장(총무)은 회원이 된다. */
  async function decidePosition(member: MvpUser, action: 'approve' | 'reject') {
    const wanted = member.positionRequest ?? '';
    const holder = siteMembers.find((m) => m.club === member.club && m.position === wanted && m.id !== member.id);
    const question = action === 'approve'
      ? member.name + ' 님을 ' + member.club + ' ' + wanted + '(으)로 지정할까요?' + (holder ? '\n지금 ' + wanted + '인 ' + holder.name + ' 님은 회원으로 바뀝니다.' : '')
      : member.name + ' 님의 ' + wanted + ' 신청을 반려할까요?';
    if (!window.confirm(question)) return;
    setDeciding(member.id);
    setError('');
    try {
      const response = await fetch('/api/mvp/position-request/decide', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, action }),
      });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '처리하지 못했습니다.');
      await reloadMembers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '처리하지 못했습니다.');
    } finally {
      setDeciding('');
    }
  }

  /** 홈페이지 회원 아이디 삭제. 되돌릴 수 없다. */
  async function deleteMember(member: MvpUser) {
    const question = member.name + ' (' + member.club + ' · ' + member.phone + ') 회원의 아이디를 삭제할까요?\n\n' +
      '· 삭제하면 되돌릴 수 없고, 이 회원은 로그인할 수 없습니다.\n' +
      '· 같은 휴대폰번호로 다시 가입할 수 있습니다.\n' +
      '· 이적 기록은 이름으로 남습니다.';
    if (!window.confirm(question)) return;
    if (!window.confirm('정말 삭제할까요? ' + member.name + ' 님의 아이디가 완전히 지워집니다.')) return;
    setDeciding(member.id);
    setError('');
    try {
      const response = await fetch('/api/mvp/members/' + member.id + '/delete', { method: 'POST' });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '삭제하지 못했습니다.');
      setMembers((current) => current.filter((item) => item.id !== member.id));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '삭제하지 못했습니다.');
    } finally {
      setDeciding('');
    }
  }

  async function decideSignup(member: MvpUser, action: 'approve' | 'reject') {
    const label = action === 'approve' ? '승인' : '거절';
    if (!window.confirm(member.name + ' (' + member.club + ') 님의 글쓰기 권한 요청을 ' + label + '할까요?')) return;
    setDeciding(member.id);
    setError('');
    try {
      const response = await fetch('/api/mvp/signups', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: member.id, action }),
      });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '글쓰기 권한 요청을 처리하지 못했습니다.');
      setMembers((current) => current.map((item) => item.id === member.id
        ? { ...item, signupStatus: action === 'approve' ? 'approved' : 'rejected' } : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '글쓰기 권한 요청을 처리하지 못했습니다.');
    } finally {
      setDeciding('');
    }
  }

  if (!loaded) return <div className="siteShell pageContent">불러오는 중입니다.</div>;
  if (!viewer) return <div className="siteShell pageContent">{error || '협회 임원만 볼 수 있습니다.'}</div>;

  const todoCount = (canSignup ? pendingSignups.length + positionRequests.length : 0) + (canTransfer ? pendingAdmin.length : 0) +
    (canAds ? pendingAds.length : 0);
  const menu: Array<{ key: View; label: string; count?: number; show?: boolean }> = [
    { key: 'todo', label: '첫 화면', count: todoCount || undefined },
    { key: 'people', label: '통합 명부', count: people.length },
    { key: 'fees', label: '연회비', show: seesFees },
    { key: 'roster', label: '선수등록 명단', count: yearPlayers.length },
    { key: 'league', label: '리그 선수등록' },
    { key: 'stats', label: '부수·동호회 현황' },
    { key: 'hope', label: '희망부', count: hopePlayers.length },
    { key: 'site', label: '홈페이지 회원', count: siteMembers.length },
    { key: 'transfer', label: '이적 현황', count: transfers.length },
    { key: 'ads', label: '광고 관리', count: liveAds.length },
    { key: 'account', label: '계정 만들기', show: canSignup },
  ];

  const countPeople = (test: (person: (typeof people)[number]) => boolean) => people.filter(test).length;
  const differentCount = countPeople((person) => person.differences.length > 0);
  const countedFees = fees.filter((fee) => fee.submitted || fee.clubPaid);
  const feePaid = countedFees.reduce((sum, fee) => sum + fee.paid, 0);
  const feeLeft = countedFees.reduce((sum, fee) => sum + fee.remaining, 0);
  const thisYear = Number(todayKst().slice(0, 4));
  const feeYears = [thisYear + 1, thisYear, thisYear - 1];

  const yearSelect = <select aria-label="연도" value={year} onChange={(e) => setYear(e.target.value)}>
    <option value="">전체 연도</option>{years.map((y) => <option key={y} value={y}>{y}년</option>)}
  </select>;
  const genderSelect = <select aria-label="성별" value={gender} onChange={(e) => setGender(e.target.value)}>
    <option value="">남녀</option><option value="남">남</option><option value="여">여</option>
  </select>;
  const filterBar = (withYear: boolean, count: number) => <div className={styles.toolbar}>
    <span className={styles.total}>총 <b>{count}</b>명</span>
    <div className={styles.filters}>
      {withYear && yearSelect}
      <select aria-label="동호회" value={club} onChange={(e) => setClub(e.target.value)}>
        <option value="">전체 동호회</option>{clubs.map((c) => <option key={c} value={c}>{c}</option>)}
      </select>
      <select aria-label="부수" value={division} onChange={(e) => setDivision(e.target.value)}>
        <option value="">전체 부수</option>{DIVISIONS.map((d) => <option key={d} value={d}>{d}</option>)}
      </select>
      {genderSelect}
      <input type="search" aria-label="이름 검색" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="이름" />
      {(club || division || gender || query) && <button type="button" className={styles.plain}
        onClick={() => { setClub(''); setDivision(''); setGender(''); setQuery(''); }}>초기화</button>}
    </div>
  </div>;

  return <>
    <h1 className="visuallyHidden">임원진 대시보드</h1>
    <div className={'siteShell pageContent ' + styles.page}>
      <div className={styles.titleRow}>
        <h2>임원진 대시보드</h2>
        <span>{viewer.associationTitle ? viewer.associationTitle + ' ' + viewer.name : '관리자'}</span>
      </div>

      <div className={styles.layout}>
        <nav className={styles.menu} aria-label="임원진 대시보드 메뉴">
          {menu.filter((item) => item.show !== false).map((item) =>
            <button key={item.key} type="button" aria-current={view === item.key ? 'page' : undefined} onClick={() => go(item.key)}>
              <span>{item.label}</span>
              {item.count !== undefined && <span className={item.key === 'todo' && item.count > 0 ? styles.alert : styles.count}>{item.count}</span>}
            </button>)}
        </nav>

        <div className={styles.content}>
          {error && <p role="alert" className={styles.error}>{error}</p>}

          {feeError && (view === 'todo' || view === 'fees') && <p role="alert" className={styles.error}>{feeError}</p>}

          {view === 'todo' && <>
            <div className={styles.cards}>
              <button type="button" onClick={() => openPeople('')}>
                <span>클럽 회원명부</span><strong>{registered.length}명</strong><small>{rosters.length}개 클럽 제출</small></button>
              <button type="button" onClick={() => openPeople('roster')}>
                <span>사이트 미가입</span><strong>{countPeople((person) => person.state === 'roster')}명</strong><small>명부에만 있는 사람</small></button>
              <button type="button" onClick={() => openPeople('site')}>
                <span>명부에 없음</span><strong>{countPeople((person) => person.state === 'site')}명</strong><small>사이트에만 가입한 사람</small></button>
              <button type="button" className={differentCount ? styles.cardAlert : ''} onClick={() => openPeople('different')}>
                <span>정보 다름</span><strong>{differentCount}명</strong><small>두 명부의 소속·부수가 다름</small></button>
              {seesFees && payments && <button type="button" className={feeLeft ? styles.cardAlert : ''} onClick={() => go('fees')}>
                <span>{feeYear} 연회비 남은 돈</span><strong>{feeLeft.toLocaleString('ko-KR')}원</strong><small>걷힌 돈 {feePaid.toLocaleString('ko-KR')}원</small></button>}
            </div>

            {missingClubs.length > 0 && <section className={styles.section}>
              <h3>회원명부 미제출 클럽 <small>{missingClubs.length}곳</small></h3>
              <p className={styles.missing}>{missingClubs.join(' · ')}</p>
            </section>}

            <section className={styles.section}>
              <h3>글쓰기 권한 요청 <small>{pendingSignups.length}명</small></h3>
              {!canSignup ? <p className={styles.empty}>회원 요청 승인 권한이 없습니다. 협회장·총무에게 요청해주세요.</p> :
                pendingSignups.length === 0 ? <p className={styles.empty}>처리할 글쓰기 권한 요청이 없습니다.</p> :
                <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.stack}>
                  <thead><tr><th>신청일</th><th>이름</th><th>소속</th><th>부수</th><th>연락처</th><th>처리</th></tr></thead>
                  <tbody>{pendingSignups.map((m) => <tr key={m.id}>
                    <td data-label="신청일">{dateText(m.writeRequestedAt ?? m.createdAt)}</td><td className={styles.name}>{m.name}</td><td data-label="소속">{m.club}</td>
                    <td data-label="부수">{divisionOf(m.rank)}</td><td data-label="연락처">{m.phone}</td>
                    <td className={styles.actions}>
                      <button type="button" className={styles.primary} disabled={!!deciding} onClick={() => decideSignup(m, 'approve')}>{deciding === m.id ? '처리 중' : '승인'}</button>
                      <button type="button" className={styles.plain} disabled={!!deciding} onClick={() => decideSignup(m, 'reject')}>거절</button>
                    </td>
                  </tr>)}</tbody>
                </table></div>}
            </section>

            <section className={styles.section}>
              <h3>동호회 직책 신청 <small>{positionRequests.length}명</small></h3>
              {!canSignup ? <p className={styles.empty}>회원 요청 승인 권한이 있는 임원이 처리합니다.</p> :
                positionRequests.length === 0 ? <p className={styles.empty}>처리할 직책 신청이 없습니다.</p> :
                <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.stack}>
                  <thead><tr><th>신청일</th><th>이름</th><th>동호회</th><th>신청 직책</th><th>지금 그 직책</th><th>처리</th></tr></thead>
                  <tbody>{positionRequests.map((m) => {
                    const holder = siteMembers.find((x) => x.club === m.club && x.position === m.positionRequest && x.id !== m.id);
                    return <tr key={m.id}>
                      <td data-label="신청일">{dateText(m.positionRequestedAt)}</td><td className={styles.name}>{m.name}</td>
                      <td data-label="동호회">{m.club}</td><td data-label="신청" className={styles.wait}>{m.positionRequest}</td>
                      <td data-label="지금">{holder ? holder.name + ' → 회원' : '없음'}</td>
                      <td className={styles.actions}>
                        <button type="button" className={styles.primary} disabled={!!deciding} onClick={() => decidePosition(m, 'approve')}>{deciding === m.id ? '처리 중' : '승인'}</button>
                        <button type="button" className={styles.plain} disabled={!!deciding} onClick={() => decidePosition(m, 'reject')}>반려</button>
                      </td>
                    </tr>; })}</tbody>
                </table></div>}
            </section>

            <section className={styles.section}>
              <h3>이적 승인 <small>{pendingAdmin.length}건</small></h3>
              {!canTransfer ? <p className={styles.empty}>이적 승인 권한이 없습니다.</p> :
                pendingAdmin.length === 0 ? <p className={styles.empty}>협회 승인할 이적이 없습니다.</p> :
                <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.stack}>
                  <thead><tr><th>신청일</th><th>이름</th><th>부수</th><th>기존 소속</th><th>새 소속</th><th>처리</th></tr></thead>
                  <tbody>{pendingAdmin.map((t) => <tr key={t.id}>
                    <td data-label="신청일">{t.requestDate ? t.requestDate.replace(/-/g, '.') : dateText(t.requestedAt)}</td><td className={styles.name}>{t.memberName}</td><td data-label="부수">{divisionOf(t.rank)}</td>
                    <td data-label="기존 소속">{t.fromClub}</td><td data-label="새 소속">{t.toClub}</td>
                    <td className={styles.actions}><Link href="/members/approvals" className={styles.primaryLink}>서류 보고 승인</Link></td>
                  </tr>)}</tbody>
                </table></div>}
              {pendingChair.length > 0 && <p className={styles.sub}>기존 소속 회장이 확인 중인 이적 {pendingChair.length}건은 회장이 승인하면 여기에 나타납니다.</p>}
            </section>

            <AdRequests ads={pendingAds} canDecide={canAds} onChanged={reloadAds} />

            <div className={styles.shortcuts}>
              {canSignup && <button type="button" onClick={() => go('account')}>회원 계정 만들어 주기</button>}
              <Link href="/admin/registrations">제출된 선수등록 명단 원본</Link>
              <Link href="/admin/notifications">알림함</Link>
              {isAdmin(viewer) && <Link href="/admin/members">회원 직책·상태 관리</Link>}
            </div>
          </>}

          {view === 'people' && <PeoplePanel people={people} filter={peopleFilter} onFilter={setPeopleFilter}
            paidKeys={seesFees ? paidKeys : null} year={feeYear} />}

          {view === 'fees' && seesFees && !feeError && <FeesPanel year={feeYear} years={feeYears} onYear={setFeeYear} fees={fees}
            payments={payments} rosterKeys={registeredKeys} canCheck={canCheckFees(viewer)} onSaved={setPayments} />}

          {view === 'roster' && <section className={styles.section}>
            <h3>선수등록 명단</h3>
            <p className={styles.sub}>동호회가 협회에 제출한 명단입니다.</p>
            {filterBar(true, filteredPlayers.length)}
            {filteredPlayers.length === 0 ? <p className={styles.empty}>해당하는 선수가 없습니다.</p> :
              <div className={styles.tableWrap}><table className={styles.table}>
                <thead><tr><th>번호</th><th>동호회</th><th>이름</th><th>성별</th><th>생년월일</th><th>부수</th><th>구분</th><th>연락처</th></tr></thead>
                <tbody>{filteredPlayers.map((p, i) => <tr key={p.club + (p.id ?? i)}>
                  <td className={styles.num}>{i + 1}</td><td>{p.club}</td><td className={styles.name}>{p.name}</td><td>{p.gender || '-'}</td>
                  <td>{p.birthDate || '-'}</td><td className={p.division === HOPE ? styles.hope : ''}>{p.division}</td>
                  <td>{p.registrationType || '-'}</td><td>{p.phone || '-'}</td>
                </tr>)}</tbody>
              </table></div>}
          </section>}

          {view === 'stats' && <section className={styles.section}>
            <h3>부수·동호회 현황</h3>
            <div className={styles.toolbar}>
              <span className={styles.sub}>숫자를 누르면 해당 선수 명단이 열립니다.</span>
              <div className={styles.filters}>{yearSelect}{genderSelect}</div>
            </div>
            {matrix.rowClubs.length === 0 ? <p className={styles.empty}>제출된 선수등록 명단이 없습니다.</p> :
              <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.matrix}>
                <thead><tr><th>동호회</th>{matrix.columns.map((col) => <th key={col} className={col === HOPE ? styles.hopeCol : ''}>{col}</th>)}<th>계</th></tr></thead>
                <tbody>{matrix.rowClubs.map((c) => <tr key={c}>
                  <td className={styles.clubCell}>{c}</td>
                  {matrix.columns.map((col) => { const n = matrix.count(c, col); return <td key={col} className={col === HOPE ? styles.hopeCol : ''}>
                    {n ? <button type="button" onClick={() => pick(c, col)}>{n}</button> : <span className={styles.zero}>-</span>}</td>; })}
                  <td className={styles.sum}><button type="button" onClick={() => pick(c, '')}>{matrix.count(c, null)}</button></td>
                </tr>)}</tbody>
                <tfoot><tr><td>계</td>{matrix.columns.map((col) => <td key={col} className={col === HOPE ? styles.hopeCol : ''}>
                  {matrix.count(null, col) ? <button type="button" onClick={() => pick('', col)}>{matrix.count(null, col)}</button> : <span className={styles.zero}>-</span>}</td>)}
                  <td className={styles.sum}>{matrix.count(null, null)}</td></tr></tfoot>
              </table></div>}
          </section>}

          {view === 'hope' && <>
            <section className={styles.section}>
              <h3>희망부 · 선수등록 <small>{hopePlayers.length}명</small></h3>
              <div className={styles.toolbar}><span className={styles.sub}>제출된 선수등록 명단 기준</span><div className={styles.filters}>{yearSelect}</div></div>
              {hopePlayers.length === 0 ? <p className={styles.empty}>희망부로 등록된 선수가 없습니다.</p> :
                <div className={styles.tableWrap}><table className={styles.table}>
                  <thead><tr><th>번호</th><th>동호회</th><th>이름</th><th>성별</th><th>생년월일</th><th>연락처</th></tr></thead>
                  <tbody>{hopePlayers.map((p, i) => <tr key={p.club + (p.id ?? i)}><td className={styles.num}>{i + 1}</td><td>{p.club}</td><td className={styles.name}>{p.name}</td><td>{p.gender || '-'}</td><td>{p.birthDate || '-'}</td><td>{p.phone || '-'}</td></tr>)}</tbody>
                </table></div>}
            </section>
            <section className={styles.section}>
              <h3>희망부 · 홈페이지 가입 <small>{hopeSite.length}명</small></h3>
              {hopeSite.length === 0 ? <p className={styles.empty}>희망부로 가입한 회원이 없습니다.</p> :
                <div className={styles.tableWrap}><table className={styles.table}>
                  <thead><tr><th>번호</th><th>소속</th><th>이름</th><th>성별</th><th>가입일</th><th>연락처</th></tr></thead>
                  <tbody>{hopeSite.map((m, i) => <tr key={m.id}><td className={styles.num}>{i + 1}</td><td>{m.club}</td><td className={styles.name}>{m.name}</td><td>{m.gender}</td><td>{dateText(m.createdAt)}</td><td>{m.phone}</td></tr>)}</tbody>
                </table></div>}
            </section>
          </>}

          {view === 'site' && <section className={styles.section}>
            <h3>홈페이지 회원</h3>
            <p className={styles.sub}>홈페이지에 가입한 회원입니다. 선수등록 명단과는 따로 관리됩니다.{isAdmin(viewer) ? ' [삭제]를 누르면 아이디가 완전히 지워지고 다시 가입할 수 있습니다. 재가입을 막으려면 관리자 대시보드에서 탈퇴 처리하세요.' : ' 회원 탈퇴는 홈페이지 관리자만 할 수 있습니다.'}</p>
            {filterBar(false, filteredSite.length)}
            {filteredSite.length === 0 ? <p className={styles.empty}>해당하는 회원이 없습니다.</p> :
              <div className={styles.tableWrap}><table className={styles.table}>
                <thead><tr><th>번호</th><th>소속</th><th>이름</th><th>성별</th><th>부수</th><th>직책</th><th>글쓰기</th><th>가입일</th><th>연락처</th>{isAdmin(viewer) && <th>처리</th>}</tr></thead>
                <tbody>{filteredSite.map((m, i) => { const d = divisionOf(m.rank); return <tr key={m.id}>
                  <td className={styles.num}>{i + 1}</td><td>{m.club}</td><td className={styles.name}>{m.name}</td><td>{m.gender}</td>
                  <td className={d === HOPE ? styles.hope : ''}>{d}</td>
                  <td>{[m.associationTitle && '협회 ' + m.associationTitle, m.position !== '회원' && m.position].filter(Boolean).join(', ') || '-'}</td>
                  <td className={m.signupStatus === 'pending' ? styles.wait : m.signupStatus === 'rejected' ? styles.no : ''}>{signupLabels[m.signupStatus ?? 'approved']}</td>
                  <td>{dateText(m.createdAt)}</td><td>{m.phone}</td>
                  {isAdmin(viewer) && <td><button type="button" className={styles.danger} disabled={!!deciding}
                    onClick={() => deleteMember(m)}>{deciding === m.id ? '삭제 중' : '삭제'}</button></td>}
                </tr>; })}</tbody>
              </table></div>}
          </section>}

          {view === 'transfer' && <section className={styles.section}>
            <h3>이적 현황</h3>
            <p className={styles.sub}>새 소속 회장 신청 → 기존 소속 회장 확인 → 협회 승인 순서로 진행됩니다.</p>
            <div className={styles.toolbar}>
              <span className={styles.total}>총 <b>{shownTransfers.length}</b>건</span>
              <div className={styles.filters}><select aria-label="이적 상태" value={transferStatus} onChange={(e) => setTransferStatus(e.target.value)}>
                <option value="">전체</option><option value="active">진행 중</option><option value="pending_source_chair">기존 회장 확인 중</option>
                <option value="pending_admin">협회 승인 대기</option><option value="approved">이적 완료</option><option value="rejected">반려</option>
              </select></div>
            </div>
            {shownTransfers.length === 0 ? <p className={styles.empty}>해당하는 이적이 없습니다.</p> :
              <div className={styles.tableWrap}><table className={styles.table}>
                <thead><tr><th>신청일</th><th>이름</th><th>부수</th><th>기존 소속</th><th>새 소속</th><th>상태</th><th>비고</th></tr></thead>
                <tbody>{shownTransfers.map((t) => <tr key={t.id}>
                  <td>{t.requestDate ? t.requestDate.replace(/-/g, '.') : dateText(t.requestedAt)}</td><td className={styles.name}>{t.memberName}</td><td>{divisionOf(t.rank)}</td>
                  <td>{t.fromClub}</td><td>{t.toClub}</td>
                  <td className={t.status === 'pending_admin' ? styles.wait : t.status === 'rejected' ? styles.no : ''}>{transferLabels[t.status] ?? t.status}</td>
                  <td className={styles.left}>{t.status === 'pending_admin' && canTransfer ? <Link href="/members/approvals" className={styles.primaryLink}>승인하기</Link> : t.adminNote || ''}</td>
                </tr>)}</tbody>
              </table></div>}
          </section>}

          {view === 'league' && <section className={styles.section}>
            <h3>동호인리그 선수등록</h3>
            <LeagueOfficerPanel />
          </section>}

          {view === 'ads' && <AdsPanel ads={ads} canDecide={canAds} onChanged={reloadAds} />}

          {view === 'account' && canSignup && <AccountForm onCreated={reloadMembers} />}
        </div>
      </div>
    </div>
  </>;
}
