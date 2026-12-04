'use client';

import { FormEvent, useState } from 'react';
import { normalizePhone } from '@/lib/mvpAuth';
import { ACCOUNT_CLUBS, ranksFor } from '@/lib/clubs';
import styles from './association.module.css';

const EMPTY = { name: '', birthDate: '', gender: '', phone: '', club: '', rank: '', password: '' };

/** 헷갈리는 글자(0/O, 1/l/I)를 뺀 8자리 처음 비밀번호 */
function generatePassword() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  const bytes = new Uint32Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (n) => chars[n % chars.length]).join('');
}

function formatPhone(phone: string) {
  return phone.length === 11 ? phone.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3') : phone.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
}

/** 협회관리 > 계정 등록: 직접 가입이 어려운 회원의 계정을 임원이 만들어 준다. */
export default function AccountForm({ onCreated }: { onCreated: () => void }) {
  const [form, setForm] = useState(EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [created, setCreated] = useState<{ name: string; phone: string; password: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const phone = normalizePhone(form.phone);
    if (!form.name.trim() || !/^\d{6}$/.test(form.birthDate) || !form.gender || !form.club || !form.rank) {
      setError('이름, 생년월일 6자리, 성별, 소속, 부수를 모두 입력해주세요.');
      return;
    }
    if (phone.length < 10 || phone.length > 11) { setError('휴대폰번호를 확인해주세요.'); return; }
    if (form.password.length < 8) { setError('처음 비밀번호는 8자 이상으로 정하거나 [자동 생성]을 눌러주세요.'); return; }
    if (!window.confirm(form.name.trim() + ' (' + form.club + ') 회원의 계정을 만드시겠습니까?\n아이디: ' + formatPhone(phone))) return;
    setSaving(true);
    try {
      const response = await fetch('/api/mvp/accounts', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, name: form.name.trim(), phone }),
      });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '계정을 등록하지 못했습니다.');
      setCreated({ name: form.name.trim(), phone: formatPhone(phone), password: form.password });
      setForm(EMPTY);
      onCreated();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '계정을 등록하지 못했습니다.');
    } finally {
      setSaving(false);
    }
  }

  return <section className={styles.panel}>
    <div className={styles.panelHead}><div>
      <h3>계정 등록</h3>
      <p className={styles.note}>직접 가입하기 어려운 회원의 계정을 대신 만들어 줍니다. 아이디는 휴대폰번호이고, 만든 계정은 바로 가입 승인 상태가 됩니다.</p>
    </div></div>

    {created && <div className={styles.created} role="status">
      <strong>{created.name} 회원 계정을 만들었습니다.</strong>
      <span>아이디(휴대폰번호) <b>{created.phone}</b></span>
      <span>처음 비밀번호 <b>{created.password}</b></span>
      <small>본인에게 알려주고, 로그인한 뒤 [정보수정]에서 비밀번호를 바꾸도록 안내해주세요. 이 화면을 벗어나면 비밀번호는 다시 볼 수 없습니다.</small>
      <button type="button" className={styles.reject} onClick={() => setCreated(null)}>확인</button>
    </div>}

    <form className={styles.formGrid} onSubmit={submit}>
      <label><span>이름</span><input value={form.name} maxLength={40} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="홍길동" /></label>
      <label><span>생년월일 <small>6자리</small></span><input inputMode="numeric" maxLength={6} value={form.birthDate}
        onChange={(e) => setForm({ ...form, birthDate: e.target.value.replace(/\D/g, '').slice(0, 6) })} placeholder="예: 650101" /></label>
      <label><span>성별</span><select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value, rank: '' })}>
        <option value="">선택</option><option value="남">남</option><option value="여">여</option></select></label>
      <label><span>휴대폰번호 <small>아이디</small></span><input type="tel" inputMode="numeric" value={form.phone}
        onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="010-0000-0000" /></label>
      <label><span>소속</span><select value={form.club} onChange={(e) => setForm({ ...form, club: e.target.value })}>
        <option value="">소속 선택</option>{ACCOUNT_CLUBS.map((club) => <option key={club} value={club}>{club}</option>)}</select></label>
      <label><span>부수</span><select value={form.rank} disabled={!form.gender} onChange={(e) => setForm({ ...form, rank: e.target.value })}>
        <option value="">{form.gender ? '부수 선택' : '성별 먼저'}</option>{ranksFor(form.gender).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label className={styles.formWide}><span>처음 비밀번호 <small>8자 이상</small></span>
        <span className={styles.inline}>
          <input value={form.password} maxLength={40} autoComplete="off" onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="직접 입력하거나 자동 생성" />
          <button type="button" className={styles.reject} onClick={() => setForm({ ...form, password: generatePassword() })}>자동 생성</button>
        </span>
      </label>
      {error && <p className={styles.error + ' ' + styles.formWide} role="alert">{error}</p>}
      <div className={styles.formWide}><button type="submit" className={styles.approve} disabled={saving}>{saving ? '등록 중…' : '계정 만들기'}</button></div>
    </form>
  </section>;
}
