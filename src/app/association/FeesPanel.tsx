'use client';

import { useState } from 'react';
import { CLUB_FEE, MEMBER_FEE, type ClubFee, type FeePayment } from '@/lib/officeRoster';
import styles from './association.module.css';

const won = (value: number) => value.toLocaleString('ko-KR') + '원';
const shortDate = (value: string) => {
  const d = new Date(value);
  return (d.getMonth() + 1) + '.' + d.getDate();
};

type Props = {
  year: number;
  years: number[];
  onYear: (year: number) => void;
  fees: ClubFee[];
  payments: FeePayment[] | null;
  rosterKeys: Set<string>;
  canCheck: boolean;
  onSaved: (payments: FeePayment[]) => void;
};

/** 연회비: 클럽비 5만원 + 회원 1인 5천원. 클럽이 한 번에 내든 본인이 내든 사람마다 체크한다. */
export default function FeesPanel({ year, years, onYear, fees, payments, rosterKeys, canCheck, onSaved }: Props) {
  const [openClub, setOpenClub] = useState('');
  const [unpaidOnly, setUnpaidOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const paidBy = new Map((payments ?? []).filter((item) => item.kind === 'member').map((item) => [item.key, item]));
  const clubPaidBy = new Map((payments ?? []).filter((item) => item.kind === 'club').map((item) => [item.key, item]));
  const orphans = (payments ?? []).filter((item) => item.kind === 'member' && !rosterKeys.has(item.key));
  const counted = fees.filter((fee) => fee.submitted || fee.clubPaid);
  const due = counted.reduce((sum, fee) => sum + fee.due, 0);
  const paid = counted.reduce((sum, fee) => sum + fee.paid, 0);
  const search = query.trim();

  async function save(kind: 'club' | 'member', keys: string[], nextPaid: boolean) {
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/mvp/fees', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ year, kind, keys, paid: nextPaid }),
      });
      const result = await response.json().catch(() => ({})) as { payments?: FeePayment[]; message?: string };
      if (!response.ok || !result.payments) throw new Error(result.message ?? '연회비를 저장하지 못했습니다.');
      onSaved(result.payments);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '연회비를 저장하지 못했습니다.');
    } finally { setSaving(false); }
  }

  function toggle(kind: 'club' | 'member', key: string, name: string, isPaid: boolean) {
    if (isPaid && !window.confirm(name + ' 납부 체크를 풀까요?')) return;
    void save(kind, [key], !isPaid);
  }

  function payAll(fee: ClubFee) {
    const unpaid = fee.people.filter((person) => !paidBy.has(person.key));
    if (!window.confirm(`${fee.club} 회원 ${unpaid.length}명 (${won(unpaid.length * MEMBER_FEE)})을 모두 납부로 체크할까요?`)) return;
    void save('member', unpaid.map((person) => person.key), true);
  }

  // 이름으로 찾으면 그 사람이 있는 클럽만, 미납만 보면 남은 금액이 있는 클럽만 보여 준다.
  const shown = fees.filter((fee) => (!unpaidOnly || fee.remaining > 0) &&
    (!search || fee.club.includes(search) || fee.people.some((person) => person.name.includes(search))))
    .sort((a, b) => Number(b.submitted) - Number(a.submitted)); // 명부를 낸 클럽 먼저

  return <section className={styles.section}>
    <h3>연회비 <small>{year}년</small></h3>
    <p className={styles.sub}>클럽비 {won(CLUB_FEE)} + 회원 1명당 {won(MEMBER_FEE)}. 클럽이 한 번에 냈으면 [전체 납부]를 누르고, 각자 냈으면 이름을 찾아 체크하세요.
      {!canCheck && ' 체크는 협회장·총무·사무국장만 할 수 있습니다.'}</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <div className={styles.toolbar}>
      <span className={styles.total}>걷힌 돈 <b>{won(paid)}</b> / {won(due)} · 남은 돈 <b>{won(due - paid)}</b></span>
      <div className={styles.filters}>
        <select aria-label="회비 연도" value={year} onChange={(e) => { setOpenClub(''); onYear(Number(e.target.value)); }}>
          {years.map((value) => <option key={value} value={value}>{value}년</option>)}
        </select>
        <input type="search" aria-label="이름이나 클럽 검색" placeholder="이름, 클럽" value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className={styles.check}><input type="checkbox" checked={unpaidOnly} onChange={(e) => setUnpaidOnly(e.target.checked)} /> 미납만</label>
      </div>
    </div>

    {!payments ? <p className={styles.empty}>연회비 기록을 불러오는 중입니다.</p> : shown.length === 0 ? <p className={styles.empty}>해당하는 클럽이나 회원이 없습니다.</p> :
      <div className={styles.feeList}>{shown.map((fee) => {
        const clubPayment = clubPaidBy.get(fee.club);
        const nameHit = Boolean(search) && !fee.club.includes(search);
        const open = openClub === fee.club || nameHit;
        const rows = fee.people.filter((person) => (!unpaidOnly || !paidBy.has(person.key)) && (!nameHit || person.name.includes(search)))
          .sort((a, b) => a.name.localeCompare(b.name, 'ko'));
        return <article key={fee.club} className={styles.fee}>
          <div className={styles.feeHead}>
            <button type="button" className={styles.feeName} aria-expanded={open} onClick={() => setOpenClub(openClub === fee.club ? '' : fee.club)}>
              <b>{fee.club}</b>
              <span>{fee.submitted ? `회원비 ${fee.paidPeople}/${fee.people.length}명` : '명부 미제출'}</span>
            </button>
            <label className={styles.check}>
              <input type="checkbox" checked={fee.clubPaid} disabled={!canCheck || saving} onChange={() => toggle('club', fee.club, fee.club + ' 클럽비', fee.clubPaid)} />
              클럽비{clubPayment && <small title={clubPayment.checkedBy + ' 체크'}>{shortDate(clubPayment.checkedAt)}</small>}
            </label>
            <span className={fee.remaining === 0 ? styles.ok : fee.submitted ? styles.wait : styles.no}>
              {!fee.submitted ? '-' : fee.remaining === 0 ? '완납' : won(fee.remaining) + ' 남음'}
            </span>
          </div>
          {open && <div className={styles.feeBody}>
            {fee.people.length === 0 ? <p className={styles.sub}>제출된 회원명부가 없어 회원비를 계산할 수 없습니다.</p> : <>
              {canCheck && !nameHit && fee.paidPeople < fee.people.length &&
                <button type="button" className={styles.primary} disabled={saving} onClick={() => payAll(fee)}>{saving ? '저장 중' : `남은 ${fee.people.length - fee.paidPeople}명 전체 납부`}</button>}
              <ul className={styles.feePeople}>{rows.map((person) => {
                const payment = paidBy.get(person.key);
                return <li key={person.key}><label className={styles.check}>
                  <input type="checkbox" checked={Boolean(payment)} disabled={!canCheck || saving} onChange={() => toggle('member', person.key, person.name + ' 회원비', Boolean(payment))} />
                  <b>{person.name}</b> {person.birthDate && <small>{person.birthDate}</small>}
                  {payment && <small className={styles.ok}>{shortDate(payment.checkedAt)} {payment.checkedBy}</small>}
                </label></li>;
              })}</ul>
            </>}
          </div>}
        </article>;
      })}</div>}

    {orphans.length > 0 && <div className={styles.feeOrphans}>
      <b>지금 명부에 없는 납부 기록 {orphans.length}명</b>
      <p className={styles.sub}>회비를 낸 뒤 명부에서 빠졌거나 이름·생년월일이 바뀐 사람입니다. 위 금액에는 들어 있지 않습니다.</p>
      <ul className={styles.feePeople}>{orphans.map((item) => <li key={item.key}><label className={styles.check}>
        <input type="checkbox" checked disabled={!canCheck || saving} onChange={() => toggle('member', item.key, item.name + ' 회원비', true)} />
        <b>{item.name}</b> <small>{item.club} · {shortDate(item.checkedAt)} {item.checkedBy}</small>
      </label></li>)}</ul>
    </div>}
  </section>;
}
