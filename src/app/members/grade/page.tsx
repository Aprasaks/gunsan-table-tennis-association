'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import { isAdmin, refreshCurrentUser, type MvpUser } from '@/lib/mvpAuth';
import {
  GRADE_KIND_LABEL, GRADE_SEASON, GRADE_STATUS_LABEL, birthYear, gradeOptions, seasonOpen,
  type GradeKind, type GradeRequest, type GradeStatus,
} from '@/lib/gradeAdjust';
import styles from '../transfer/transfer.module.css';
import grade from './grade.module.css';
import MyRecords from './MyRecords';

function koreanDate(value: string) {
  const [y, m, d] = value.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

/** 회원가입·회원등록 때 적은 생년월일(YYMMDD)을 '1992년 5월 3일생'으로 */
function birthLabel(birthDate: string | undefined) {
  const digits = String(birthDate ?? '').replace(/\D/g, '');
  const year = birthYear(birthDate);
  if (!year) return '생년월일 없음';
  const rest = digits.slice(-4);
  return `${year}년 ${Number(rest.slice(0, 2))}월 ${Number(rest.slice(2))}일생`;
}

const badgeClass: Record<GradeStatus, string> = {
  pending: styles.badge, forwarded: styles.badge, approved: styles.badge + ' ' + styles.badgeDone, rejected: styles.badge + ' ' + styles.badgeRejected,
};

export default function GradePage() {
  const [user, setUser] = useState<MvpUser | null>(null);
  const [checked, setChecked] = useState(false);
  const [officer, setOfficer] = useState(false);
  const [requests, setRequests] = useState<GradeRequest[]>([]);
  const [kind, setKind] = useState<GradeKind | ''>('');
  const [reason, setReason] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<GradeStatus | 'all'>('all');
  const open = seasonOpen();

  const load = useCallback(async () => {
    const response = await fetch('/api/mvp/grade-requests', { cache: 'no-store' });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.message ?? '부수조정 신청을 불러오지 못했습니다.');
    setOfficer(Boolean(result.officer));
    setRequests(result.requests as GradeRequest[]);
  }, []);

  useEffect(() => {
    refreshCurrentUser().then(async (current) => {
      setUser(current);
      setChecked(true);
      if (current) await load().catch((cause) => setError(cause instanceof Error ? cause.message : String(cause)));
    }).catch(() => setChecked(true));
  }, [load]);

  const admin = isAdmin(user);
  const mine = useMemo(() => requests.filter((item) => item.memberId === user?.id), [requests, user]);
  const active = mine.find((item) => item.status === 'pending' || item.status === 'forwarded');
  const eligibility = user && !admin ? gradeOptions(user.gender, user.rank, user.birthDate) : null;
  const choice = kind && eligibility ? eligibility.options[kind] : undefined;
  const shown = filter === 'all' ? requests : requests.filter((item) => item.status === filter);
  const counts = useMemo(() => requests.reduce<Record<string, number>>((acc, item) => { acc[item.status] = (acc[item.status] ?? 0) + 1; return acc; }, {}), [requests]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!kind || !choice || !user) return;
    if (!window.confirm(`${user.rank} → ${choice.toRank}\n${GRADE_KIND_LABEL[kind]}\n\n프로필의 본인 서명이 신청서에 자동으로 들어갑니다. 신청할까요?`)) return;
    setBusy('submit'); setError(''); setMessage('');
    try {
      const response = await fetch('/api/mvp/grade-requests', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind, reason, conditionsConfirmed: confirmed }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message ?? '신청하지 못했습니다.');
      setMessage('부수조정 신청이 협회에 접수되었습니다. 진행 상황은 이 화면에서 볼 수 있습니다.');
      setKind(''); setReason(''); setConfirmed(false);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '신청하지 못했습니다.');
    } finally { setBusy(''); }
  }

  async function cancel(item: GradeRequest) {
    if (!window.confirm('부수조정 신청을 취소할까요?')) return;
    setBusy(item.id); setError(''); setMessage('');
    try {
      const response = await fetch('/api/mvp/grade-requests/' + item.id, { method: 'DELETE' });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message ?? '취소하지 못했습니다.');
      setMessage('신청을 취소했습니다.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '취소하지 못했습니다.');
    } finally { setBusy(''); }
  }

  async function decide(item: GradeRequest, action: 'forward' | 'approve' | 'reject' | 'reopen') {
    let note = '';
    if (action === 'reject') {
      note = window.prompt(`${item.memberName} 신청을 반려합니다. 반려 사유를 적어주세요.`)?.trim() ?? '';
      if (!note) return;
    } else {
      const label = { forward: '도 협회에 제출한 것으로 표시할까요?', approve: item.kind === 'keep' ? '승인할까요? (부수 유지)' : `승인하면 회원 부수가 ${item.toRank}(으)로 바로 바뀝니다. 승인할까요?`, reopen: '접수 대기로 되돌릴까요?' }[action];
      if (!window.confirm(`${item.memberName} (${item.club})\n${item.fromRank} → ${item.toRank}\n\n${label}`)) return;
    }
    setBusy(item.id); setError(''); setMessage('');
    try {
      const response = await fetch('/api/mvp/grade-requests/' + item.id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, note }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message ?? '처리하지 못했습니다.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '처리하지 못했습니다.');
    } finally { setBusy(''); }
  }

  async function download() {
    setBusy('export'); setError('');
    try {
      const response = await fetch('/api/mvp/grade-requests/export', { cache: 'no-store' });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message ?? '명단을 내려받지 못했습니다.');
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `군산시탁구협회_${GRADE_SEASON.season}_부수조정_신청명단.xlsx`;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '명단을 내려받지 못했습니다.');
    } finally { setBusy(''); }
  }

  return (
    <>
      <h1 className="visuallyHidden">부수조정</h1>
      <section className="siteShell pageContent">
        <div className={styles.panel}>
          <div className={styles.head}>
            <div>
              <h2>{GRADE_SEASON.title} 신청</h2>
              <p>1년에 한 번, 내 부수를 내리거나 올려 달라고 신청합니다. 종이 신청서 없이 여기서 신청하면 본인 서명이 자동으로 들어갑니다.</p>
            </div>
            <span className={open ? grade.openBadge : grade.closedBadge}>{open ? '신청 받는 중' : '신청기간 아님'}</span>
          </div>
          <dl className={grade.dates}>
            <div><dt>신청기간</dt><dd>{koreanDate(GRADE_SEASON.opensAt)} ~ {koreanDate(GRADE_SEASON.closesAt)}<small>도 협회 마감 기준</small></dd></div>
            <div><dt>바뀐 부수 적용</dt><dd>{koreanDate(GRADE_SEASON.appliesFrom)}부터</dd></div>
            <div><dt>결정</dt><dd>부수조정위원회 심의<small>지금까지 쌓인 승급 포인트는 없어집니다</small></dd></div>
          </dl>
          <div className={grade.rules}>
            <article>
              <h3>① 부수 내리기</h3>
              <p>지금 <strong>남 1~5부, 여 1~5부</strong>만, <strong>한 번에 1단계</strong>만 내려갑니다.</p>
              <ul>
                <li><strong>만 60세 이상</strong> (1966년 이전 출생): 원하면 조건 없이 신청</li>
                <li><strong>만 55세 이상</strong> (1971년 이전 출생): 최근 1년 도 대회 이상 <strong>입상 없음</strong> + <strong>3회 이상 출전</strong> 둘 다 해당 (도민체전·왕중왕전·디비전리그·주말리그 제외)</li>
              </ul>
            </article>
            <article>
              <h3>② 부수 올리기</h3>
              <ul>
                <li>지금 부수에서 <strong>2회 이상 입상</strong> (개인전 포함)</li>
                <li>지금 부수로 2년 넘게 도 대회 이상 개인전 <strong>연 6회 이상</strong> 출전</li>
                <li>위원회가 실력을 인정한 경우</li>
              </ul>
            </article>
            <article>
              <h3>③ 만 70세 이상</h3>
              <ul>
                <li>승급 대상이 되더라도 심의를 거쳐 <strong>지금 부수 유지</strong> 가능</li>
                <li>원하면 가장 낮은 부수(남 7부·여 6부)로 출전 가능 (희망부 제외)</li>
              </ul>
            </article>
          </div>
          <p className={styles.helper}>헷갈리면 소속 동호회 회장이나 군산시탁구협회 사무국장에게 먼저 물어보세요.</p>
        </div>

        <div className={styles.panel + ' ' + styles.sectionGap}>
          <div className={styles.head}><div><h2>내 부수조정 신청</h2><p>로그인한 회원 정보로 신청서가 자동으로 채워집니다.</p></div></div>
          {!checked && <p role="status">회원 정보를 확인하고 있습니다.</p>}
          {checked && !user && <div className={styles.empty}>부수조정 신청은 로그인한 회원만 할 수 있습니다.<div className={styles.actions} style={{ justifyContent: 'center' }}><Link className={styles.primary + ' ' + grade.linkButton} href="/login">로그인</Link><Link className={styles.secondary} href="/signup">회원가입</Link></div></div>}
          {user && admin && <p className={styles.notice}>관리자 계정은 신청 대신 아래 협회 접수 목록에서 처리합니다.</p>}

          {user && !admin && <>
            {mine.length > 0 && <div className={styles.list}>{mine.map((item) => (
              <article className={styles.item} key={item.id}>
                <div className={styles.itemTop}>
                  <div><h3>{item.fromRank} → {item.toRank}</h3><p className={styles.meta}>{GRADE_KIND_LABEL[item.kind]} · {new Date(item.createdAt).toLocaleDateString('ko-KR')} 신청</p></div>
                  <span className={badgeClass[item.status]}>{GRADE_STATUS_LABEL[item.status]}</span>
                </div>
                {item.reason && <p className={styles.route}>{item.reason}</p>}
                {item.adminNote && <p className={styles.meta}>협회 메모: {item.adminNote}</p>}
                {item.status === 'pending' && <div className={styles.itemActions}><button type="button" disabled={!!busy} onClick={() => cancel(item)}>{busy === item.id ? '취소 중…' : '신청 취소'}</button></div>}
              </article>
            ))}</div>}

            <MyRecords onUseInReason={open && !active ? (text) => setReason((prev) => (prev.trim() ? prev.trim() + '\n' : '') + text) : undefined} />

            {!active && (!open ? <p className={styles.empty}>지금은 신청기간이 아닙니다.</p> :
              eligibility?.blocked ? <p className={styles.notice}>{eligibility.blocked}</p> :
              !user.signatureDataUrl ? <p className={styles.notice}>본인 서명이 없습니다. <Link href="/profile">내 정보</Link>에서 서명을 먼저 등록하면 신청서에 자동으로 들어갑니다.</p> :
              Object.keys(eligibility?.options ?? {}).length === 0 ? <p className={styles.notice}>회원님의 나이(만 {eligibility?.age ?? '?'}세)와 부수({user.rank})로는 이번에 신청할 수 있는 조정이 없습니다. 생년월일·부수가 틀렸다면 협회 사무국에 알려주세요.</p> :
              <form onSubmit={submit} className={mine.length ? styles.sectionGap : ''}>
                <div className={styles.grid}>
                  <div className={styles.field}><span className={grade.fixedLabel}>이름 · 소속</span><p className={grade.fixed}>{user.name} · {user.club}</p></div>
                  <div className={styles.field}><span className={grade.fixedLabel}>지금 부수 · 생년월일</span>
                    <p className={grade.fixed}>{user.rank ?? ''} · {birthLabel(user.birthDate)} (만 {eligibility?.age ?? '?'}세)
                    </p></div>
                  <p className={styles.helper + ' ' + styles.fieldWide}>이름·소속·부수·생년월일이 틀렸다면 협회 사무국에 알려주세요.</p>
                  <div className={styles.field + ' ' + styles.fieldWide}>
                    <label>무엇을 신청하나요?</label>
                    <div className={grade.kinds}>
                      {(['down', 'up', 'keep'] as GradeKind[]).map((value) => {
                        const option = eligibility?.options[value];
                        return <label key={value} className={grade.kind + (kind === value ? ' ' + grade.kindOn : '') + (!option ? ' ' + grade.kindOff : '')}>
                          <input type="radio" name="kind" value={value} disabled={!option} checked={kind === value} onChange={() => { setKind(value); setConfirmed(false); }} />
                          <strong>{GRADE_KIND_LABEL[value]}</strong>
                          <span>{option ? `${user.rank} → ${option.toRank}` : value === 'down' ? '만 55세 이상, 1~5부만' : value === 'up' ? '더 올라갈 부수가 없습니다' : '만 70세 이상만'}</span>
                        </label>;
                      })}
                    </div>
                    {choice && <p className={styles.helper}>{choice.note}</p>}
                  </div>
                  {kind === 'down' && (eligibility?.age ?? 0) < 60 && <label className={grade.confirm + ' ' + styles.fieldWide}>
                    <input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} />
                    <span>최근 1년 동안 도 대회 이상에서 입상한 적이 없고, 도 대회 이상에 3회 이상 출전했습니다.</span>
                  </label>}
                  {kind && kind !== 'keep' && <div className={styles.field + ' ' + styles.fieldWide}>
                    <label htmlFor="grade-reason">조정 사유 {kind === 'up' ? '(입상·출전 근거)' : ''}</label>
                    <textarea id="grade-reason" className={grade.textarea} maxLength={500} rows={4} value={reason} onChange={(event) => setReason(event.target.value)}
                      placeholder={kind === 'up' ? '예: 2026 ○○배 개인전 3위, 2026 ○○대회 단체 2위' : '예: 나이·체력으로 지금 부수 경기가 어렵습니다. 최근 1년 출전 ○회, 입상 없음'} />
                  </div>}
                  {kind && <div className={styles.signaturePreview}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={user.signatureDataUrl} alt="등록된 본인 서명" />
                    <div><strong>본인 서명 자동 첨부</strong><span>내 정보에 등록한 서명이 신청서에 들어갑니다.</span></div>
                  </div>}
                </div>
                <div className={styles.actions}>
                  <button className={styles.primary} type="submit" disabled={!kind || !!busy || (kind !== 'keep' && reason.trim().length < 2) || (kind === 'down' && (eligibility?.age ?? 0) < 60 && !confirmed)}>
                    {busy === 'submit' ? '신청하는 중…' : '부수조정 신청하기'}
                  </button>
                </div>
              </form>)}
          </>}
          {message && <p role="status" className={styles.message}>{message}</p>}
          {error && <p role="alert" className={styles.error}>{error}</p>}
        </div>

        {officer && <div className={styles.panel + ' ' + styles.sectionGap}>
          <div className={styles.head}>
            <div><h2>협회 접수 목록 <small className={grade.count}>{requests.length}건</small></h2><p>접수 대기 → 도 협회 제출 → 승인(회원 부수 자동 변경) 순서로 처리합니다. 명단 엑셀은 도 협회 양식 1에 옮겨 적기 좋게 정리됩니다.</p></div>
            <button type="button" className={styles.secondary} disabled={!!busy || !requests.length} onClick={download}>{busy === 'export' ? '만드는 중…' : '신청명단 엑셀 받기'}</button>
          </div>
          <div className={grade.filters}>
            {(['all', 'pending', 'forwarded', 'approved', 'rejected'] as const).map((value) => (
              <button type="button" key={value} className={filter === value ? grade.filterOn : ''} onClick={() => setFilter(value)}>
                {value === 'all' ? '전체' : GRADE_STATUS_LABEL[value]} {value === 'all' ? requests.length : counts[value] ?? 0}
              </button>
            ))}
          </div>
          {shown.length === 0 ? <p className={styles.empty}>신청이 없습니다.</p> : <div className={styles.list}>{shown.map((item) => (
            <article className={styles.item} key={item.id}>
              <div className={styles.itemTop}>
                <div><h3>{item.memberName} <small className={grade.club}>{item.club}</small></h3>
                  <p className={styles.meta}>{item.gender} · {item.birthDate} · {item.phone.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3')} · {new Date(item.createdAt).toLocaleDateString('ko-KR')} 신청</p></div>
                <span className={badgeClass[item.status]}>{GRADE_STATUS_LABEL[item.status]}</span>
              </div>
              <p className={styles.route}>{item.fromRank} → {item.toRank} · {GRADE_KIND_LABEL[item.kind]}</p>
              {item.reason && <p className={styles.meta}>사유: {item.reason}</p>}
              {item.adminNote && <p className={styles.meta}>메모: {item.adminNote}</p>}
              {item.processedBy && <p className={styles.meta}>처리: {item.processedBy}{item.processedAt ? ' · ' + new Date(item.processedAt).toLocaleDateString('ko-KR') : ''}</p>}
              <div className={styles.itemActions}>
                {item.status === 'pending' && <button type="button" className={styles.approve} disabled={!!busy} onClick={() => decide(item, 'forward')}>도 협회 제출함</button>}
                {(item.status === 'pending' || item.status === 'forwarded') && <>
                  <button type="button" className={item.status === 'forwarded' ? styles.approve : ''} disabled={!!busy} onClick={() => decide(item, 'approve')}>승인 (부수 변경)</button>
                  <button type="button" className={styles.reject} disabled={!!busy} onClick={() => decide(item, 'reject')}>반려</button>
                </>}
                {(item.status === 'forwarded' || item.status === 'rejected') && <button type="button" disabled={!!busy} onClick={() => decide(item, 'reopen')}>접수 대기로 되돌리기</button>}
              </div>
            </article>
          ))}</div>}
        </div>}
      </section>
    </>
  );
}
