'use client';

import { useState } from 'react';
import { AD_STATUS_LABELS, isShowing, todayKst, type Ad } from '@/lib/ads';
import styles from './association.module.css';

const dot = (date: string) => date.replace(/-/g, '.');

async function decide(id: string, action: 'approve' | 'reject' | 'end', dates?: { startDate: string; endDate: string }) {
  const response = await fetch('/api/ads/manage', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, action, ...dates }),
  });
  const result = await response.json().catch(() => ({})) as { message?: string };
  if (!response.ok) throw new Error(result.message ?? '처리하지 못했습니다.');
}

function Thumb({ ad }: { ad: Ad }) {
  const src = '/api/ads/' + ad.id + '/image';
  return <a href={src} target="_blank" rel="noreferrer" className={styles.adThumb} title="사진 크게 보기">
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={src} alt={ad.title + ' 광고 사진'} loading="lazy" />
  </a>;
}

/** 처리할 일 > 광고 게재 신청: 사진을 보고 기간을 고쳐 승인하거나 반려한다. */
export function AdRequests({ ads, canDecide, onChanged }: { ads: Ad[]; canDecide: boolean; onChanged: () => Promise<void> | void }) {
  const [dates, setDates] = useState<Record<string, { startDate: string; endDate: string }>>({});
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');

  async function run(ad: Ad, action: 'approve' | 'reject') {
    const range = dates[ad.id] ?? { startDate: ad.startDate, endDate: ad.endDate };
    const question = action === 'approve'
      ? '「' + ad.title + '」 광고를 승인할까요?\n게시 기간: ' + dot(range.startDate) + ' ~ ' + dot(range.endDate)
      : '「' + ad.title + '」 광고 신청을 반려할까요?';
    if (!window.confirm(question)) return;
    setWorking(ad.id);
    setError('');
    try {
      await decide(ad.id, action, action === 'approve' ? range : undefined);
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '처리하지 못했습니다.');
    } finally {
      setWorking('');
    }
  }

  return <section className={styles.section}>
    <h3>광고 게재 신청 <small>{ads.length}건</small></h3>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {!canDecide ? <p className={styles.empty}>회원 요청 승인 권한이 있는 임원(협회장·총무)이 처리합니다.</p> :
      ads.length === 0 ? <p className={styles.empty}>처리할 광고 신청이 없습니다.</p> :
      <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.stack}>
        <thead><tr><th>사진</th><th>광고</th><th>신청자</th><th>게시 기간</th><th>처리</th></tr></thead>
        <tbody>{ads.map((ad) => {
          const range = dates[ad.id] ?? { startDate: ad.startDate, endDate: ad.endDate };
          const set = (patch: Partial<typeof range>) => setDates({ ...dates, [ad.id]: { ...range, ...patch } });
          return <tr key={ad.id}>
            <td data-label="사진"><Thumb ad={ad} /></td>
            <td data-label="광고" className={styles.left}>
              <b>{ad.title}</b>
              {ad.linkUrl && <><br /><a href={ad.linkUrl} target="_blank" rel="noreferrer noopener" className={styles.adLink}>{ad.linkUrl}</a></>}
              {ad.note && <><br /><small className={styles.adNote}>“{ad.note}”</small></>}
            </td>
            <td data-label="신청자">{ad.applicantName}<br /><small>{ad.applicantPhone}</small></td>
            <td data-label="기간">
              <span className={styles.adDates}>
                <input type="date" aria-label="시작일" value={range.startDate} onChange={(e) => set({ startDate: e.target.value })} />
                <input type="date" aria-label="끝나는 날" value={range.endDate} min={range.startDate} onChange={(e) => set({ endDate: e.target.value })} />
              </span>
            </td>
            <td className={styles.actions}>
              <button type="button" className={styles.primary} disabled={!!working} onClick={() => run(ad, 'approve')}>{working === ad.id ? '처리 중' : '승인'}</button>
              <button type="button" className={styles.plain} disabled={!!working} onClick={() => run(ad, 'reject')}>반려</button>
            </td>
          </tr>; })}</tbody>
      </table></div>}
  </section>;
}

/** 광고 관리: 전체 광고 목록과 게시 중인 광고 내리기 */
export default function AdsPanel({ ads, canDecide, onChanged }: { ads: Ad[]; canDecide: boolean; onChanged: () => Promise<void> | void }) {
  const [filter, setFilter] = useState('');
  const [working, setWorking] = useState('');
  const [error, setError] = useState('');
  const today = todayKst();
  const stateOf = (ad: Ad) => isShowing(ad, today) ? 'live'
    : ad.status === 'approved' ? (ad.endDate < today ? 'over' : 'soon') : ad.status;
  const labels: Record<string, string> = { ...AD_STATUS_LABELS, live: '게시 중', soon: '게시 예정', over: '기간 끝' };
  const shown = ads.filter((ad) => !filter || stateOf(ad) === filter);

  async function takeDown(ad: Ad) {
    if (!window.confirm('「' + ad.title + '」 광고를 지금 내릴까요?\n첫 화면에서 바로 사라집니다.')) return;
    setWorking(ad.id);
    setError('');
    try {
      await decide(ad.id, 'end');
      await onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '처리하지 못했습니다.');
    } finally {
      setWorking('');
    }
  }

  return <section className={styles.section}>
    <h3>광고 관리</h3>
    <p className={styles.sub}>회원이 [광고문의]에서 신청한 광고입니다. 승인한 광고는 게시 기간 동안 첫 화면 팝업으로 뜹니다. 신청 승인은 [처리할 일]에서 합니다.</p>
    {error && <p role="alert" className={styles.error}>{error}</p>}
    <div className={styles.toolbar}>
      <span className={styles.total}>총 <b>{shown.length}</b>건</span>
      <div className={styles.filters}><select aria-label="광고 상태" value={filter} onChange={(e) => setFilter(e.target.value)}>
        <option value="">전체</option><option value="live">게시 중</option><option value="soon">게시 예정</option>
        <option value="pending">승인 대기</option><option value="over">기간 끝</option><option value="ended">게시 종료</option><option value="rejected">반려</option>
      </select></div>
    </div>
    {shown.length === 0 ? <p className={styles.empty}>해당하는 광고가 없습니다.</p> :
      <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.stack}>
        <thead><tr><th>사진</th><th>광고</th><th>신청자</th><th>게시 기간</th><th>상태</th><th>처리</th></tr></thead>
        <tbody>{shown.map((ad) => { const state = stateOf(ad); return <tr key={ad.id}>
          <td data-label="사진"><Thumb ad={ad} /></td>
          <td data-label="광고" className={styles.left}><b>{ad.title}</b>
            {ad.linkUrl && <><br /><a href={ad.linkUrl} target="_blank" rel="noreferrer noopener" className={styles.adLink}>{ad.linkUrl}</a></>}</td>
          <td data-label="신청자">{ad.applicantName}</td>
          <td data-label="기간">{dot(ad.startDate)} ~ {dot(ad.endDate)}</td>
          <td data-label="상태" className={state === 'live' ? styles.ok : state === 'pending' ? styles.wait : state === 'rejected' ? styles.no : ''}>{labels[state]}</td>
          <td className={styles.actions}>{canDecide && (state === 'live' || state === 'soon')
            ? <button type="button" className={styles.plain} disabled={!!working} onClick={() => takeDown(ad)}>{working === ad.id ? '처리 중' : '내리기'}</button>
            : <span className={styles.zero}>-</span>}</td>
        </tr>; })}</tbody>
      </table></div>}
  </section>;
}
