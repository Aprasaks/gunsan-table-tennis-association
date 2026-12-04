'use client';

import { useState } from 'react';
import { isPersonalClub, type MvpUser } from '@/lib/mvpAuth';
import styles from '../auth.module.css';

/** 정보수정 > 동호회 회장·총무 직책 신청. 협회 임원이 승인하면 바뀐다. */
export default function PositionRequest({ user }: { user: MvpUser }) {
  const [request, setRequest] = useState(user.positionRequest ?? '');
  const [status, setStatus] = useState(user.positionRequestStatus ?? '');
  const [choice, setChoice] = useState('');
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');

  if (isPersonalClub(user.club)) return null;
  const options = (['회장', '총무'] as const).filter((item) => item !== user.position);

  async function send(body: Record<string, unknown>) {
    setWorking(true);
    setMessage('');
    try {
      const response = await fetch('/api/mvp/position-request', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '처리하지 못했습니다.');
      return true;
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '처리하지 못했습니다.');
      return false;
    } finally {
      setWorking(false);
    }
  }

  async function apply() {
    if (!choice) { setMessage('신청할 직책을 골라주세요.'); return; }
    if (!window.confirm(user.club + ' ' + choice + ' 직책을 신청할까요?\n협회에서 확인한 뒤 바뀝니다.')) return;
    if (await send({ position: choice })) { setRequest(choice as '회장' | '총무'); setStatus('pending'); setChoice(''); }
  }

  async function cancel() {
    if (!window.confirm(request + ' 직책 신청을 취소할까요?')) return;
    if (await send({ cancel: true })) { setRequest(''); setStatus(''); }
  }

  return <div className={styles.signatureBox}>
    <div>
      <strong>동호회 직책 신청</strong>
      {status === 'pending'
        ? <span>{user.club} <b>{request}</b> 신청 중입니다. 협회에서 확인하면 바뀝니다.</span>
        : <span>{status === 'rejected' ? request + ' 신청이 반려되었습니다. 협회에 문의해주세요. ' : ''}
          {user.club}의 회장·총무라면 신청해주세요. 승인되면 기존 {options.join('·')}은(는) 회원으로 바뀝니다.</span>}
      {message && <span className={styles.requestError}>{message}</span>}
    </div>
    {status === 'pending'
      ? <button type="button" disabled={working} onClick={cancel}>신청 취소</button>
      : <span className={styles.requestActions}>
        <select aria-label="신청할 직책" value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">직책 선택</option>{options.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <button type="button" disabled={working} onClick={apply}>{working ? '신청 중' : '신청'}</button>
      </span>}
  </div>;
}
