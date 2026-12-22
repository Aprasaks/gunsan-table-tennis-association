'use client';

import Link from 'next/link';
import { FormEvent, useEffect, useState } from 'react';
import { refreshCurrentUser, type MvpUser } from '@/lib/mvpAuth';
import { AD_MAX_DAYS, AD_STATUS_LABELS, daysBetween, isShowing, todayKst, type Ad } from '@/lib/ads';
import auth from '../auth.module.css';
import styles from './ads.module.css';

const MAX_SIDE = 1080;

/** 고른 사진을 긴 변 1080px JPEG로 줄여 data URL로 만든다. */
async function shrinkImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.85, 0.75, 0.65]) {
    const url = canvas.toDataURL('image/jpeg', quality);
    if (url.length < 1_100_000) return url;
  }
  throw new Error('사진이 너무 큽니다. 다른 사진을 골라주세요.');
}

function addDays(date: string, days: number) {
  return new Date(Date.parse(date + 'T00:00:00Z') + days * 86400_000).toISOString().slice(0, 10);
}

const dot = (date: string) => date.replace(/-/g, '.');

export default function AdsPage() {
  const [user, setUser] = useState<MvpUser | null | undefined>(undefined);
  const [mine, setMine] = useState<Ad[]>([]);
  const today = todayKst();
  const [form, setForm] = useState({ title: '', linkUrl: '', startDate: today, endDate: addDays(today, 29), note: '' });
  const [image, setImage] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [saving, setSaving] = useState(false);

  async function loadMine() {
    const response = await fetch('/api/ads', { cache: 'no-store' }).catch(() => null);
    if (response?.ok) setMine(((await response.json()).ads ?? []) as Ad[]);
  }

  useEffect(() => {
    refreshCurrentUser().then((current) => {
      setUser(current);
      if (current && current.role !== 'admin') void loadMine();
    });
  }, []);

  async function pickImage(file: File | undefined) {
    setError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('사진 파일을 골라주세요.'); return; }
    try {
      setImage(await shrinkImage(file));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '사진을 읽지 못했습니다.');
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (!image) { setError('광고 사진을 올려주세요.'); return; }
    if (!form.title.trim()) { setError('광고 제목을 적어주세요.'); return; }
    if (form.endDate < form.startDate) { setError('끝나는 날이 시작일보다 빠릅니다.'); return; }
    if (daysBetween(form.startDate, form.endDate) > AD_MAX_DAYS) { setError('한 번에 최대 ' + AD_MAX_DAYS + '일까지 신청할 수 있습니다.'); return; }
    setSaving(true);
    try {
      const response = await fetch('/api/ads', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, image }),
      });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) throw new Error(result.message ?? '신청하지 못했습니다.');
      setDone(true);
      setImage('');
      setForm({ title: '', linkUrl: '', startDate: today, endDate: addDays(today, 29), note: '' });
      void loadMine();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '신청하지 못했습니다.');
    } finally {
      setSaving(false);
    }
  }

  return <>
    <h1 className="visuallyHidden">광고문의</h1>
    <div className={'siteShell pageContent ' + styles.page}>
      <section className={styles.guide}>
        <h2>광고문의</h2>
        <p>군산시탁구협회 홈페이지 첫 화면에 광고 팝업을 올릴 수 있습니다. 탁구장·레슨·용품점 홍보, 동호회 행사, 후원 안내 모두 신청할 수 있습니다.</p>
        <ol className={styles.steps}>
          <li><b>1</b><span>로그인 후 아래에서 사진과 게시 기간을 넣어 신청합니다.</span></li>
          <li><b>2</b><span>협회에서 내용을 확인하고 승인합니다. 광고비 등은 협회에서 따로 안내드립니다.</span></li>
          <li><b>3</b><span>게시 기간 동안 첫 화면에 팝업으로 보입니다.</span></li>
        </ol>
        <p className={styles.small}>사진은 세로로 긴 포스터(3:4 정도)가 가장 잘 보입니다. 사실과 다르거나 협회 취지에 맞지 않는 광고는 승인되지 않을 수 있습니다.</p>
      </section>

      {user === undefined ? <p className={styles.small}>확인 중입니다.</p> : !user ? <div className={styles.login}>
        <p>광고 신청은 홈페이지 회원만 할 수 있습니다.</p>
        <div><Link href="/login" className={auth.action}>로그인</Link><Link href="/signup">회원가입</Link></div>
      </div> : user.role === 'admin' ? <p className={styles.small}>관리자 계정은 임원진 대시보드 → 광고 관리에서 처리합니다.</p> : <>
        <form className={auth.wrap + ' ' + styles.form} onSubmit={submit}>
          <h2>광고 게재 신청</h2>
          {done && <p className={auth.success} role="status">신청했습니다. 협회에서 확인한 뒤 승인되면 첫 화면에 뜹니다.</p>}
          {error && <p className={auth.message} role="alert">{error}</p>}

          <div className={auth.row}>
            <label htmlFor="ad-image">광고 사진 <small>JPG·PNG, 자동으로 줄여 올립니다</small></label>
            <label className={styles.drop} htmlFor="ad-image">
              {image
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={image} alt="고른 광고 사진 미리보기" />
                : <span>여기를 눌러 사진 고르기</span>}
            </label>
            <input id="ad-image" className="visuallyHidden" type="file" accept="image/*" onChange={(e) => pickImage(e.target.files?.[0])} />
          </div>
          <div className={auth.row}>
            <label htmlFor="ad-title">광고 제목 <small>40자 이내</small></label>
            <input id="ad-title" maxLength={40} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="예: OO탁구장 신규 회원 모집" />
          </div>
          <div className={auth.row}>
            <label htmlFor="ad-link">눌렀을 때 갈 주소 <small>선택</small></label>
            <input id="ad-link" inputMode="url" value={form.linkUrl} onChange={(e) => setForm({ ...form, linkUrl: e.target.value })} placeholder="예: https://blog.naver.com/..." />
          </div>
          <div className={styles.dates}>
            <div className={auth.row}><label htmlFor="ad-start">시작일</label>
              <input id="ad-start" type="date" min={today} value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></div>
            <div className={auth.row}><label htmlFor="ad-end">끝나는 날</label>
              <input id="ad-end" type="date" min={form.startDate} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></div>
          </div>
          <div className={auth.row}>
            <label htmlFor="ad-note">협회에 남길 말 <small>선택</small></label>
            <input id="ad-note" maxLength={300} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="예: 후원 광고입니다 / 입금자명 홍길동" />
          </div>
          <button type="submit" className={auth.action} disabled={saving}>{saving ? '신청 중…' : '광고 신청하기'}</button>
        </form>

        {mine.length > 0 && <section className={styles.mine}>
          <h3>내 신청 내역</h3>
          <ul>{mine.map((ad) => <li key={ad.id}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={'/api/ads/' + ad.id + '/image'} alt="" loading="lazy" />
            <div>
              <strong>{ad.title}</strong>
              <span>{dot(ad.startDate)} ~ {dot(ad.endDate)}</span>
            </div>
            <em className={styles['s_' + (isShowing(ad, today) ? 'live' : ad.status)]}>
              {isShowing(ad, today) ? '게시 중' : ad.status === 'approved' && ad.endDate < today ? '기간 끝' : AD_STATUS_LABELS[ad.status]}
            </em>
          </li>)}</ul>
        </section>}
      </>}
    </div>
  </>;
}
