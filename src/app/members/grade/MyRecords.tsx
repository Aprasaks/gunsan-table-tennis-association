'use client';

import { useMemo, useState } from 'react';
import type { PlayerRecord } from '@/lib/playerRecords';
import styles from '../transfer/transfer.module.css';
import grade from './grade.module.css';

type Found = PlayerRecord & { mine: boolean; matchedClub: string };
type Result = { name: string; club: string; checkedAt: string; clubs: Array<{ club: string; note: string }>; records: Found[]; links: Array<{ label: string; url: string }> };

function ymd(date: Date) {
  return date.toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
}

/** 회원 본인 이름으로 바깥 사이트(뉴티티플레이)의 전국·시도대회 출전 기록을 모아 본다. */
export default function MyRecords({ onUseInReason }: { onUseInReason?: (text: string) => void }) {
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [year, setYear] = useState('');

  async function search() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/mvp/grade-requests/records', { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message ?? '대회 기록을 찾지 못했습니다.');
      setResult(data as Result);
      const years = [...new Set((data as Result).records.filter((item) => item.mine).map((item) => item.startDate.slice(0, 4)))].sort().reverse();
      setYear(years[0] ?? String(new Date().getFullYear()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '대회 기록을 찾지 못했습니다.');
    } finally { setBusy(false); }
  }

  const view = useMemo(() => {
    if (!result) return null;
    const mine = result.records.filter((item) => item.mine);
    const others = result.records.filter((item) => !item.mine);
    const years = [...new Set(mine.map((item) => item.startDate.slice(0, 4)))].sort().reverse();
    const today = new Date();
    const from = new Date(today); from.setFullYear(today.getFullYear() - 1);
    const recent = mine.filter((item) => item.startDate >= ymd(from) && item.startDate <= ymd(today));
    const counted = recent.filter((item) => !item.excludedReason);
    const podiums = counted.filter((item) => item.events.some((event) => event.podium));
    return { mine, others, years, from: ymd(from), to: ymd(today), counted, podiums, skipped: recent.length - counted.length };
  }, [result]);

  const shown = view?.mine.filter((item) => item.startDate.startsWith(year)) ?? [];

  function reasonText() {
    if (!view) return '';
    const list = view.counted.map((item) => `${item.startDate} ${item.title}`).join(', ');
    return `최근 1년(${view.from}~${view.to}) 도 대회 이상 출전 ${view.counted.length}회, 입상 ${view.podiums.length}회 (뉴티티플레이 기록): ${list}`;
  }

  return (
    <div className={grade.records}>
      <div className={grade.recordsHead}>
        <div>
          <h3>내 대회 출전 기록</h3>
          <p>로그인한 내 이름으로 탁구 대회 사이트를 찾아, 도 대회 이상(전국·시도대회) 출전 기록을 모아 보여줍니다.</p>
        </div>
        <button type="button" className={styles.secondary} disabled={busy} onClick={search}>{busy ? '찾는 중… (10초쯤)' : result ? '다시 찾기' : '내 기록 찾기'}</button>
      </div>
      {error && <p role="alert" className={styles.error}>{error}</p>}

      {result && view && <>
        <dl className={grade.recordSummary}>
          <div><dt>최근 1년 출전</dt><dd>{view.counted.length}회<small>{view.from} ~ 오늘 · 도 대회 이상만{view.skipped > 0 ? ` (${view.skipped}건 뺌)` : ''}</small></dd></div>
          <div><dt>최근 1년 입상</dt><dd>{view.podiums.length}회<small>우승·준우승·3위·4강</small></dd></div>
          <div><dt>찾은 소속</dt><dd>{result.clubs.length ? result.clubs.map((item) => item.club).join(' · ') : '-'}<small>지금 소속과 우리 협회 이적 신청에 나온 소속의 기록만 셉니다</small></dd></div>
        </dl>

        {view.years.length > 0 && <div className={grade.filters}>
          {view.years.map((value) => (
            <button type="button" key={value} className={year === value ? grade.filterOn : ''} onClick={() => setYear(value)}>
              {value}년 {view.mine.filter((item) => item.startDate.startsWith(value)).length}
            </button>
          ))}
        </div>}

        {shown.length === 0 ? <p className={styles.empty}>내 소속으로 찾은 도 대회 이상 기록이 없습니다.</p> : <ul className={grade.recordList}>
          {shown.map((item) => <RecordRow key={item.title + item.startDate + item.club} item={item} current={result.club} />)}
        </ul>}

        {onUseInReason && view.counted.length > 0 && <div className={styles.actions}>
          <button type="button" className={styles.secondary} onClick={() => onUseInReason(reasonText())}>이 기록을 조정 사유에 넣기</button>
        </div>}

        {view.others.length > 0 && <details className={grade.others}>
          <summary>소속이 다른 같은 이름 기록 {view.others.length}건 (동명이인일 수 있음)</summary>
          <p className={styles.helper}>협회 이적 신청 없이 소속을 옮겼거나 클럽 이름을 다르게 적었다면 내 기록일 수 있습니다. 위 횟수에는 넣지 않았습니다.</p>
          <ul className={grade.recordList}>{view.others.map((item) => <RecordRow key={item.title + item.startDate + item.club} item={item} current={result.club} />)}</ul>
        </details>}

        <p className={styles.helper}>
          뉴티티플레이에 올라온 대회만 셉니다. 다른 사이트에서 직접 확인:{' '}
          {result.links.map((link, index) => <span key={link.label}>{index > 0 && ' · '}<a href={link.url} target="_blank" rel="noopener noreferrer">{link.label}</a></span>)}
        </p>
      </>}
    </div>
  );
}

function RecordRow({ item, current }: { item: Found; current: string }) {
  const before = item.mine && item.matchedClub && item.matchedClub !== current;
  return (
    <li className={item.excludedReason ? grade.recordExcluded : ''}>
      <div className={grade.recordTop}>
        <span className={grade.level}>{item.level}</span>
        <strong>{item.title}</strong>
        {item.excludedReason && <span className={grade.recordReason}>횟수에서 뺌 · {item.excludedReason}</span>}
      </div>
      <p className={styles.meta}>{item.startDate}{item.endDate !== item.startDate ? ` ~ ${item.endDate}` : ''} · {item.club}{before ? ` · 이적 신청 기록의 소속(${item.matchedClub})` : ''}</p>
      {item.events.map((event) => (
        <p key={event.url} className={grade.recordEvent}>
          <a href={event.url} target="_blank" rel="noopener noreferrer">{event.match} · {event.division}</a>
          {event.result && <span className={event.podium ? grade.podium : ''}>{event.result}</span>}
        </p>
      ))}
    </li>
  );
}
