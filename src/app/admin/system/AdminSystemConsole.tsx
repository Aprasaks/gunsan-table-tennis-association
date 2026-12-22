'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ASSOCIATION_TITLES, CLUB_POSITIONS, clubPermissionLabels, defaultPermissions, isPersonalClub, PERMISSIONS, permissionsOf, SINGLE_ASSOCIATION_TITLES, type MvpUser, type PermissionKey, type Permissions } from '@/lib/mvpAuth';
import MemberPicker from './MemberPicker';
// 왼쪽 메뉴는 임원진 대시보드와 같은 모양을 쓴다
import dashboard from '@/app/association/association.module.css';
import styles from './system.module.css';

type View = 'overview' | 'officers' | 'roles' | 'withdraw';
type OfficerTitle = (typeof ASSOCIATION_TITLES)[number];
type MemberPatch = { associationTitle: string; position: string; memberStatus: 'active' | 'withdrawn'; permissions?: Permissions };
type RoleDraft = { associationTitle: string; position: string; permissions: Permissions };

function originalRole(user: MvpUser): RoleDraft {
  return { associationTitle: user.associationTitle ?? '', position: user.position, permissions: permissionsOf(user) };
}

function permissionSummary(permissions: Permissions) {
  const granted = PERMISSIONS.filter(({ key }) => permissions[key]).map(({ label }) => label);
  return granted.length ? granted.join(', ') : '없음';
}

/** 총무로 / 협회장으로 */
function withRo(title: OfficerTitle) {
  return title + (title === '총무' ? '로' : '으로');
}

function nameLabel(user: MvpUser) {
  return user.name + ' (' + user.club + ')';
}

export default function AdminSystemConsole() {
  const [view, setView] = useState<View>('overview');
  const [members, setMembers] = useState<MvpUser[]>([]);
  const [drafts, setDrafts] = useState<Record<string, RoleDraft>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [query, setQuery] = useState('');
  const [clubFilter, setClubFilter] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const response = await fetch('/api/mvp/members', { cache: 'no-store' });
        const result = await response.json() as { users?: MvpUser[]; message?: string };
        if (!response.ok) throw new Error(result.message ?? '계정 정보를 가져오지 못했습니다.');
        if (!cancelled) setMembers(result.users ?? []);
      } catch (cause) {
        if (!cancelled) setError(cause instanceof Error ? cause.message : '계정 정보를 가져오지 못했습니다.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  const active = useMemo(() => members.filter((member) => member.memberStatus !== 'withdrawn'), [members]);
  const withdrawn = members.filter((member) => member.memberStatus === 'withdrawn');
  const namedClubs = useMemo(() =>
    [...new Set(members.map((member) => member.club).filter((club) => club && !isPersonalClub(club)))]
      .sort((a, b) => a.localeCompare(b, 'ko')), [members]);

  const filtered = useMemo(() => {
    const word = query.trim().toLocaleLowerCase();
    return members.filter((member) =>
      (!clubFilter || member.club === clubFilter) &&
      (!word || [member.name, member.phone, member.club].some((value) => value.toLocaleLowerCase().includes(word)))
    );
  }, [clubFilter, members, query]);

  function roleChanged(user: MvpUser, role: RoleDraft) {
    const original = originalRole(user);
    return role.associationTitle !== original.associationTitle || role.position !== original.position ||
      (Boolean(role.associationTitle) && PERMISSIONS.some(({ key }) => role.permissions[key] !== original.permissions[key]));
  }

  function roleFor(user: MvpUser) {
    return drafts[user.id] ?? originalRole(user);
  }

  function changeRole(user: MvpUser, field: 'associationTitle' | 'position', value: string) {
    setNotice('');
    setError('');
    setDrafts((current) => {
      const base = current[user.id] ?? originalRole(user);
      // 협회 직책을 바꾸면 그 직책의 기본 권한으로 체크를 다시 맞춘다 (협회장·총무 = 모두)
      const next = field === 'associationTitle'
        ? { ...base, associationTitle: value, permissions: value === (user.associationTitle ?? '') ? permissionsOf(user) : defaultPermissions(value) }
        : { ...base, position: value };
      return { ...current, [user.id]: next };
    });
  }

  function togglePermission(user: MvpUser, key: PermissionKey, value: boolean) {
    setNotice('');
    setError('');
    setDrafts((current) => {
      const base = current[user.id] ?? originalRole(user);
      return { ...current, [user.id]: { ...base, permissions: { ...base.permissions, [key]: value } } };
    });
  }

  async function saveRole(user: MvpUser) {
    const role = roleFor(user);
    if (!roleChanged(user, role)) return;
    const granted = role.associationTitle ? permissionSummary(role.permissions) : '없음';
    if (!window.confirm(nameLabel(user) + ' 계정의 직책을 변경하시겠습니까?\n\n협회 직책: ' + (role.associationTitle || '없음') + '\n업무 권한: ' + granted + '\n동호회 직책: ' + role.position)) return;
    await patchMember(user, {
      associationTitle: role.associationTitle,
      position: role.position,
      memberStatus: user.memberStatus ?? 'active',
      ...(role.associationTitle ? { permissions: role.permissions } : {}),
    }, user.name + ' 계정의 직책을 저장했습니다.');
  }

  async function patchMember(user: MvpUser, body: MemberPatch, done: string) {
    setSaving(user.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/mvp/members/' + user.id, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({})) as { user?: MvpUser; message?: string };
      if (!response.ok || !result.user) throw new Error(result.message ?? '저장하지 못했습니다.');
      setMembers((current) => current.map((item) => item.id === user.id ? result.user! : item));
      setDrafts((current) => {
        const next = { ...current };
        delete next[user.id];
        return next;
      });
      setNotice(done);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '저장하지 못했습니다.');
      return false;
    } finally {
      setSaving('');
    }
  }

  /** 협회 임원 지정. 업무 권한은 서버가 그 직책의 기본값으로 넣는다. */
  async function assignOfficer(user: MvpUser, title: OfficerTitle) {
    const before = user.associationTitle ? '\n지금 맡은 ' + user.associationTitle + ' 직책은 ' + withRo(title) + ' 바뀝니다.' : '';
    if (!window.confirm(nameLabel(user) + ' 회원을 ' + withRo(title) + ' 지정할까요?' + before)) return false;
    return patchMember(user, { associationTitle: title, position: user.position, memberStatus: 'active' },
      nameLabel(user) + ' 회원을 ' + withRo(title) + ' 지정했습니다.');
  }

  async function releaseOfficer(user: MvpUser) {
    if (!window.confirm(nameLabel(user) + ' 회원의 ' + user.associationTitle + ' 직책을 해제할까요?\n업무 권한도 함께 없어집니다.')) return;
    await patchMember(user, { associationTitle: '', position: user.position, memberStatus: 'active' },
      nameLabel(user) + ' 회원의 ' + user.associationTitle + ' 직책을 해제했습니다.');
  }

  /** 탈퇴: 로그인을 막고 직책을 모두 내린다. 계정 기록은 남아 되살릴 수 있다. */
  async function withdraw(user: MvpUser) {
    const roles = [user.associationTitle, user.position !== '회원' ? '동호회 ' + user.position : ''].filter(Boolean).join(', ');
    if (!window.confirm(nameLabel(user) + ' 회원을 탈퇴 처리할까요?\n전화번호: ' + user.phone +
      '\n\n바로 로그인할 수 없고, 다시 가입할 수도 없습니다.' + (roles ? '\n맡은 직책(' + roles + ')도 해제됩니다.' : '') + '\n아래 탈퇴 회원 목록에서 되살릴 수 있습니다.')) return false;
    return patchMember(user, { associationTitle: '', position: '회원', memberStatus: 'withdrawn' },
      nameLabel(user) + ' 회원을 탈퇴 처리했습니다.');
  }

  async function restore(user: MvpUser) {
    if (!window.confirm(nameLabel(user) + ' 회원을 되살릴까요?\n다시 로그인할 수 있고, 직책은 없는 상태입니다.')) return;
    await patchMember(user, { associationTitle: '', position: '회원', memberStatus: 'active' }, nameLabel(user) + ' 회원을 되살렸습니다.');
  }

  const officerCount = active.filter((member) => ASSOCIATION_TITLES.some((title) => title === member.associationTitle)).length;
  const menu: Array<{ key: View; label: string; count?: number }> = [
    { key: 'overview', label: '현황' },
    { key: 'officers', label: '협회 임원 지정', count: officerCount },
    { key: 'roles', label: '직책·권한 설정', count: members.length },
    { key: 'withdraw', label: '회원 탈퇴', count: withdrawn.length },
  ];

  function go(next: View) {
    setView(next);
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="siteShell pageContent">
      <div className={styles.top}>
        <div>
          <p className={styles.eyebrow}>GUNSAN TABLE TENNIS ASSOCIATION / SYSTEM ADMIN</p>
          <h1 className="visuallyHidden">관리자 대시보드</h1>
          <p>홈페이지 계정에 협회 임원·동호회 직책을 부여하고 운영 권한을 관리합니다.</p>
        </div>
        <Link className={styles.secondaryLink} href="/association">임원진 대시보드 보기 →</Link>
      </div>

      <div className={dashboard.layout}>
        <nav className={dashboard.menu} aria-label="관리자 대시보드 메뉴">
          {menu.map((item) => <button key={item.key} type="button" aria-current={view === item.key ? 'page' : undefined} onClick={() => go(item.key)}>
            <span>{item.label}</span>
            {!loading && item.count !== undefined && <span className={dashboard.count}>{item.count}</span>}
          </button>)}
        </nav>

        <div className={styles.content}>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {notice && <p className={styles.success} role="status">{notice}</p>}
          {loading && <p role="status" className={styles.muted}>관리 대상 계정을 불러오는 중입니다.</p>}

          {!loading && <>
            {view === 'overview' && <>
            <div className={styles.stats}>
              <div className={styles.stat}><span>홈페이지 가입 계정</span><strong>{members.length}</strong><small>활동 {active.length}명</small></div>
              <div className={styles.stat}><span>협회 임원 계정</span><strong>{officerCount}</strong><small>협회장 · 총무 · 사무국장 · 운영지원</small></div>
              <div className={styles.stat}><span>동호회 회장 계정</span><strong>{active.filter((member) => member.position === '회장' && !isPersonalClub(member.club)).length}</strong><small>동호회별 직책 기준</small></div>
              <div className={styles.stat}><span>동호회 총무 계정</span><strong>{active.filter((member) => member.position === '총무' && !isPersonalClub(member.club)).length}</strong><small>동호회별 직책 기준</small></div>
            </div>

            <section className={styles.section}>
              <div className={styles.sectionHeading}>
                <div><h2>동호회 직책 현황</h2><p>현재 홈페이지에 가입한 계정 기준입니다. 공식 선수명부 전체 인원과는 다릅니다.</p></div>
              </div>
              <div className={styles.tableScroll}>
                <table className={styles.summaryTable}>
                  <thead><tr><th>동호회</th><th>회장</th><th>총무</th><th>가입 계정</th></tr></thead>
                  <tbody>
                    {namedClubs.map((club) => {
                      const clubMembers = active.filter((member) => member.club === club);
                      return (
                        <tr key={club}>
                          <td className={styles.primaryCell}>{club}</td>
                          <td>{clubMembers.filter((member) => member.position === '회장').map((member) => member.name).join(', ') || '미지정'}</td>
                          <td>{clubMembers.filter((member) => member.position === '총무').map((member) => member.name).join(', ') || '미지정'}</td>
                          <td>{clubMembers.length}명</td>
                        </tr>
                      );
                    })}
                    {!namedClubs.length && <tr><td colSpan={4} className={styles.empty}>동호회 소속 가입 계정이 없습니다.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
            </>}

            {view === 'officers' && <>
            <section className={styles.section}>
              <div className={styles.sectionHeading}>
                <div><h2>협회 임원 지정</h2><p>홈페이지에 가입한 계정에서만 고를 수 있습니다. 협회장·총무·사무국장은 1명씩이라, 바꾸려면 먼저 해제해주세요. 협회장·총무는 모든 업무 권한을, 다른 임원은 공지사항·게시판 관리 권한을 받습니다.</p></div>
                <button type="button" className={styles.textLink} onClick={() => go('roles')}>업무 권한 바꾸기 →</button>
              </div>
              <div className={styles.officerRows}>
                {ASSOCIATION_TITLES.map((title) => {
                  const assigned = active.filter((member) => member.associationTitle === title);
                  const single = SINGLE_ASSOCIATION_TITLES.some((value) => value === title);
                  return (
                    <div className={styles.officerRow} key={title}>
                      <strong>{title}</strong>
                      <div className={styles.officerCell}>
                        {assigned.map((member) => <div className={styles.officer} key={member.id}>
                          <span><b>{member.club} {member.name}</b><small>권한: {permissionSummary(permissionsOf(member))}</small></span>
                          <button type="button" className={styles.plainButton} disabled={!!saving}
                            aria-label={member.name + ' ' + title + ' 해제'} onClick={() => releaseOfficer(member)}>해제</button>
                        </div>)}
                        {(!single || !assigned.length) && <MemberPicker purpose={title} button="지정" disabled={!!saving}
                          members={active.filter((member) => member.associationTitle !== title && member.signupStatus !== 'rejected')}
                          note={(member) => [member.associationTitle && '현재 ' + member.associationTitle, member.signupStatus === 'pending' && '가입 승인 대기'].filter(Boolean).join(', ')}
                          onPick={(member) => assignOfficer(member, title)} />}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
            </>}

            {view === 'roles' && <>
            <section className={styles.section}>
              <div className={styles.sectionHeading}>
                <div><h2>직책·권한 설정</h2><p>해당 회원의 직책을 선택하고 ‘저장’을 눌러야 권한이 변경됩니다.</p></div>
                <Link className={styles.textLink} href="/admin/members">전체 회원 관리 →</Link>
              </div>
              <div className={styles.filters}>
                <label>회원 검색
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="이름 · 전화번호 · 소속" />
                </label>
                <label>소속
                  <select value={clubFilter} onChange={(event) => setClubFilter(event.target.value)}>
                    <option value="">전체 소속</option>
                    {[...new Set(members.map((member) => member.club))].sort((a, b) => a.localeCompare(b, 'ko')).map((club) => <option key={club} value={club}>{club}</option>)}
                  </select>
                </label>
                <span>검색 결과 {filtered.length}명</span>
              </div>
              <div className={styles.tableScroll}>
                <table className={styles.roleTable}>
                  <thead><tr><th>이름</th><th>소속</th><th>협회 직책</th><th>업무 권한</th><th>동호회 직책</th><th>적용</th></tr></thead>
                  <tbody>
                    {filtered.map((member) => {
                      const draft = roleFor(member);
                      const inactive = member.memberStatus === 'withdrawn';
                      const isSaving = saving === member.id;
                      const changed = roleChanged(member, draft);
                      return (
                        <tr key={member.id}>
                          <td className={styles.primaryCell}>{member.name}{inactive && ' (탈퇴)'}<small>{member.phone}</small></td>
                          <td>{member.club}</td>
                          <td>
                            <select aria-label={member.name + ' 협회 직책'} value={draft.associationTitle}
                              disabled={inactive || !!saving}
                              onChange={(event) => changeRole(member, 'associationTitle', event.target.value)}>
                              <option value="">없음</option>
                              {ASSOCIATION_TITLES.map((title) => {
                                const holder = SINGLE_ASSOCIATION_TITLES.some((single) => single === title)
                                  ? active.find((other) => other.id !== member.id && other.associationTitle === title) : undefined;
                                return <option key={title} value={title} disabled={!!holder}>{holder ? title + ' (' + holder.name + ' 지정됨)' : title}</option>;
                              })}
                            </select>
                          </td>
                          <td>
                            {!draft.associationTitle ? <span className={styles.muted}>협회 직책을 먼저 지정</span>
                              : <div className={styles.permissionGrid}>
                                  {PERMISSIONS.map(({ key, label }) => <label className={styles.approvalToggle} key={key}>
                                    <input type="checkbox" checked={draft.permissions[key]} disabled={inactive || !!saving}
                                      onChange={(event) => togglePermission(member, key, event.target.checked)} />
                                    {label}
                                  </label>)}
                                </div>}
                          </td>
                          <td>
                            <select aria-label={member.name + ' 동호회 직책'} value={draft.position}
                              disabled={inactive || isPersonalClub(member.club) || !!saving}
                              onChange={(event) => changeRole(member, 'position', event.target.value)}>
                              {CLUB_POSITIONS.map((position) => <option key={position} value={position}>{position}</option>)}
                            </select>
                            {clubPermissionLabels(draft.position, member.club).length > 0 &&
                              <small className={styles.clubPermissions}>{clubPermissionLabels(draft.position, member.club).join(' · ')}</small>}
                          </td>
                          <td><button className={styles.saveButton} type="button" disabled={!changed || inactive || !!saving}
                            onClick={() => saveRole(member)}>{isSaving ? '저장 중' : changed ? '변경 저장' : '저장됨'}</button></td>
                        </tr>
                      );
                    })}
                    {!filtered.length && <tr><td colSpan={6} className={styles.empty}>조건에 맞는 가입 계정이 없습니다.</td></tr>}
                  </tbody>
                </table>
              </div>
              <p className={styles.footnote}>‘개인’과 ‘개인(타지역)’ 계정에는 동호회 회장·총무 직책을 줄 수 없습니다. 동호회 권한은 동호회 직책에 따라 정해집니다: 회장은 이적 신청(보내는 쪽 결재·받는 쪽 확인)과 회원등록, 총무는 회원등록을 할 수 있습니다. 이적 최종 승인·가입 승인·공지사항 작성·게시판 글 삭제는 해당 업무 권한이 체크된 임원만 할 수 있습니다.</p>
            </section>
            </>}

            {view === 'withdraw' && <>
            <section className={styles.section}>
              <div className={styles.sectionHeading}>
                <div><h2>회원 탈퇴</h2><p>탈퇴 처리하면 바로 로그인할 수 없고 맡은 직책이 해제됩니다. 탈퇴한 사람은 번호를 바꿔도 다시 가입할 수 없고, 여기서 되살려야 합니다. 클럽이 제출한 회원명부에서는 빠지지 않습니다.</p></div>
              </div>
              <div className={styles.officerRows}>
                <div className={styles.officerRow}>
                  <strong>탈퇴할 회원</strong>
                  <MemberPicker purpose="탈퇴할 회원" button="탈퇴 처리" danger disabled={!!saving} members={active}
                    note={(member) => member.associationTitle ?? ''} onPick={withdraw} />
                </div>
                <div className={styles.officerRow}>
                  <strong>탈퇴 회원 {withdrawn.length}명</strong>
                  <div className={styles.officerCell}>
                    {!withdrawn.length && <span>없음</span>}
                    {withdrawn.map((member) => <div className={styles.officer} key={member.id}>
                      <span><b>{member.club} {member.name}</b><small>{member.phone}</small></span>
                      <button type="button" className={styles.plainButton} disabled={!!saving}
                        aria-label={member.name + ' 되살리기'} onClick={() => restore(member)}>되살리기</button>
                    </div>)}
                  </div>
                </div>
              </div>
            </section>
            </>}
          </>}
        </div>
      </div>
    </div>
  );
}
