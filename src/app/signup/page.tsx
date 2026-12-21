'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import styles from '../auth.module.css';
import { normalizePhone } from '@/lib/mvpAuth';
import { SIGNUP_CLUBS, ranksFor } from '@/lib/clubs';
import SignatureModal from '../SignatureModal';
import PasswordInput from '../PasswordInput';

const clubs = SIGNUP_CLUBS;

export default function SignupPage() {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [signatureOpen, setSignatureOpen] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState('');
  const [sending, setSending] = useState(false);
  const [doneSignup, setDoneSignup] = useState<{ phone: string } | null>(null);
  const [form, setForm] = useState({
    name: '',
    birthDate: '',
    gender: '' as '' | '남' | '여',
    phone: '',
    club: '',
    rank: '',
    password: '',
    passwordConfirm: '',
    privacyAgreed: false,
  });

  const rankOptions = ranksFor(form.gender);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage('');

    const phone = normalizePhone(form.phone);
    if (!form.name.trim() || !form.birthDate || !form.gender || !phone || !form.club.trim() || !form.rank || !form.password) {
      setMessage('모든 필수 항목을 입력해주세요.');
      return;
    }
    if (!/^\d{6}$/.test(form.birthDate)) {
      setMessage('생년월일은 6자리 숫자로 입력해주세요. 예: 900101');
      return;
    }
    if (phone.length < 10 || phone.length > 11) {
      setMessage('휴대폰번호를 확인해주세요.');
      return;
    }
    if (form.password.length < 6) {
      setMessage('비밀번호는 6자 이상 입력해주세요.');
      return;
    }
    if (form.password !== form.passwordConfirm) {
      setMessage('비밀번호가 서로 다릅니다.');
      return;
    }
    if (!signatureDataUrl) {
      setMessage('본인 서명을 등록해주세요. 나중에 이적·회원등록 서류에 자동으로 들어갑니다.');
      setSignatureOpen(true);
      return;
    }
    if (!form.privacyAgreed) {
      setMessage('개인정보 수집·이용에 동의해주세요.');
      return;
    }

    if (sending) return;
    setSending(true);
    const response = await fetch('/api/mvp/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...form, phone, signatureDataUrl }) });
    const result = await response.json().catch(() => ({}));
    setSending(false);
    if (!response.ok) { setMessage(result.message ?? '가입하지 못했습니다.'); return; }
    setDoneSignup({ phone });
  }

  return (
    <>
      <h1 className="visuallyHidden">회원가입</h1>

      <div className="siteShell pageContent">
        <form className={styles.wrap} onSubmit={handleSubmit}>
          <h2>회원 기본정보</h2>
          {message && <p className={styles.message}>{message}</p>}

          <div className={styles.row}><label htmlFor="name">이름</label><input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="이름을 입력하세요" autoComplete="name" /></div>
          <div className={styles.row}><label htmlFor="birthDate">생년월일 <small>6자리</small></label><input id="birthDate" inputMode="numeric" maxLength={6} value={form.birthDate} onChange={(e) => setForm({ ...form, birthDate: e.target.value.replace(/[^0-9]/g, '').slice(0, 6) })} placeholder="예: 900101" autoComplete="bday" /></div>
          <div className={styles.row}><label htmlFor="gender">성별</label><select id="gender" value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value as '' | '남' | '여', rank: '' })}><option value="">성별을 선택하세요</option><option value="남">남</option><option value="여">여</option></select></div>
          <div className={styles.row}><label htmlFor="phone">핸드폰번호 <small>- 없이 숫자만</small></label><input id="phone" type="tel" inputMode="numeric" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value.replace(/[^0-9]/g, '').slice(0, 11) })} placeholder="예: 01012345678" autoComplete="tel" /></div>
          <div className={styles.row}><label htmlFor="club">소속</label><select id="club" value={form.club} onChange={(e) => setForm({ ...form, club: e.target.value })}><option value="">소속을 선택하세요</option>{clubs.map((club) => <option key={club} value={club}>{club}</option>)}</select></div>
          <div className={styles.row}><label htmlFor="rank">부수</label><select id="rank" value={form.rank} onChange={(e) => setForm({ ...form, rank: e.target.value })} disabled={!form.gender}><option value="">{form.gender ? '부수를 선택하세요' : '성별을 먼저 선택하세요'}</option>{rankOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></div>

          <p>협회 직책과 구장 직책은 가입 후 관리자가 부여합니다.</p>

          <div className={styles.row}><label htmlFor="password">비밀번호 <small>6자 이상 (영문 대소문자·숫자·특수기호 자유)</small></label><PasswordInput id="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="6자 이상 입력하세요" autoComplete="new-password" /></div>
          <div className={styles.row}><label htmlFor="password-confirm">비밀번호 확인</label><PasswordInput id="password-confirm" value={form.passwordConfirm} onChange={(e) => setForm({ ...form, passwordConfirm: e.target.value })} placeholder="비밀번호를 다시 입력하세요" autoComplete="new-password" /></div>

          <div className={styles.signatureBox}>
            <div>
              <strong>본인 서명 <small>(필수)</small></strong>
              <span>{signatureDataUrl ? '서명이 등록되었습니다. 이적·회원등록 서류에 자동으로 들어가서 다시 서명할 필요가 없습니다.' : '한 번만 서명해 두면 이적·회원등록 등 협회 서류에 자동으로 들어갑니다.'}</span>
            </div>
            {signatureDataUrl && <img src={signatureDataUrl} alt="등록한 본인 서명" />}
            <button type="button" onClick={() => setSignatureOpen(true)}>{signatureDataUrl ? '다시 서명' : '서명하기'}</button>
          </div>

          <label className={styles.consent}>
            <input type="checkbox" checked={form.privacyAgreed} onChange={(e) => setForm({ ...form, privacyAgreed: e.target.checked })} />
            <span><strong>[필수]</strong> 회원 관리, 회원등록·이적 및 협회 행정 처리를 위한 개인정보 수집·이용에 동의합니다. <Link href="/privacy">내용 보기</Link></span>
          </label>

          <button className={styles.action} type="submit" disabled={sending}>{sending ? '가입 중…' : '가입하기'}</button>
          <div className={styles.links}><Link href="/login">이미 회원이신가요? 로그인</Link></div>
        </form>
      </div>
      <SignatureModal open={signatureOpen} initialValue={signatureDataUrl} onClose={() => setSignatureOpen(false)} onSave={(value) => { setSignatureDataUrl(value); setMessage(''); }} />

      {doneSignup && (
        <div className={styles.confirmBackdrop} role="presentation">
          <section className={styles.confirmModal} role="dialog" aria-modal="true" aria-labelledby="signup-done-title">
            <strong id="signup-done-title">회원가입 완료</strong>
            <p>로그인 시에는 <b>휴대폰 번호</b>와 <b>비밀번호</b>를 입력하시면 됩니다.</p>
            <span className={styles.loginPhone} aria-label="로그인 휴대폰 번호">{doneSignup.phone}</span>
            <p>게시판 글쓰기는 협회 임원의 가입 승인 후 이용할 수 있습니다. (게시판·공지·대회일정 보기는 바로 가능합니다)</p>
            <button type="button" onClick={() => router.push('/login')}>로그인하러 가기</button>
          </section>
        </div>
      )}

    </>
  );
}
