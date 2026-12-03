'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getCurrentUser, isAdmin } from '@/lib/mvpAuth';
import { dayParts, daysUntil, formatDayRange, scheduleStage, type Tournament } from '@/lib/tournaments';
import styles from '../schedule.module.css';
import { getStaticTournament } from '@/lib/staticTournaments';

export default function ScheduleDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const staticItem = useMemo(() => getStaticTournament(params.id), [params.id]);
  const [item, setItem] = useState<Tournament | null | undefined>(staticItem ?? undefined);
  const [admin, setAdmin] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const currentAdmin = isAdmin(getCurrentUser());
    setAdmin(currentAdmin);
    if (staticItem) {
      setItem(staticItem);
      return;
    }
    fetch('/api/tournaments/' + params.id + (currentAdmin ? '?include_private=1' : ''), { cache: 'no-store' })
      .then(async (response) => {
        const result = await response.json() as { item?: Tournament; error?: string };
        if (!response.ok || !result.item) throw new Error(result.error ?? '대회정보를 찾을 수 없습니다.');
        setItem(result.item);
      })
      .catch((reason: unknown) => {
        setError(reason instanceof Error ? reason.message : '대회정보를 찾을 수 없습니다.');
        setItem(null);
      });
  }, [params.id, staticItem]);

  async function remove() {
    if (!item || staticItem || !admin || !confirm('이 대회정보를 삭제하시겠습니까?')) return;
    const response = await fetch('/api/tournaments/' + item.id, { method: 'DELETE' });
    if (!response.ok) {
      const result = await response.json().catch(() => ({ error: '삭제하지 못했습니다.' })) as { error?: string };
      alert(result.error ?? '삭제하지 못했습니다.');
      return;
    }
    router.push('/schedule');
  }

  if (item === undefined) return <div className="siteShell pageContent">대회정보를 불러오고 있습니다.</div>;
  if (!item) return <div className="siteShell pageContent">{error || '대회정보를 찾을 수 없습니다.'}</div>;

  const images = item.files.filter((file) => file.fileKind === 'guideline_image');
  const attachments = item.files.filter((file) => file.fileKind === 'attachment');
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const stage = scheduleStage(item, today);
  const left = daysUntil(item.eventStartDate, today);
  const d = item.details;
  const days = d ? Array.from(new Set(d.events.map((e) => e.day))).sort() : [];
  const fee = (kind: string) => d?.fees.find((f) => f.kind === kind)?.amount;
  /** 구분 이름에 kind가 들어간 줄의 우승 상금. 금액이 여러 개면 가장 큰 것에 '최대'를 붙인다. */
  const firstPrize = (kind: string) => {
    const rows = (d?.prizes ?? []).filter((p) => p.kind.includes(kind.slice(0, 2)));
    if (!rows.length) return undefined;
    const won = (s: string) => Number(s.replace(/[^0-9]/g, '')) || 0;
    const best = rows.reduce((a, b) => (won(b.first) > won(a.first) ? b : a));
    return new Set(rows.map((r) => r.first)).size > 1 ? '최대 ' + best.first : best.first;
  };

  return <>
    <h1 className="visuallyHidden">대회일정</h1>

    <div className={'siteShell pageContent'}>
      <article className={styles.detail}>
        <Link href="/schedule" className={styles.back}>‹ 대회일정 목록</Link>

        <header className={styles.detailHead}>
          <div className={styles.headBadges}>
            <span className={styles.stage + ' ' + styles['stage-' + stage.replace(' ', '')]}>{stage}</span>
            {left > 0 && <span className={styles.ddayText}>대회까지 D-{left}</span>}
          </div>
          <h2>{item.title}</h2>
        </header>

        <dl className={styles.keyFacts}>
          <div className={styles.fact + ' ' + styles.factMain}><dt>시합 날짜</dt><dd>{formatDayRange(item.eventStartDate, item.eventEndDate)}</dd></div>
          <div className={styles.fact}><dt>접수 기간</dt><dd>{formatDayRange(item.registrationStartDate, item.registrationEndDate) ?? '요강 확인 필요'}</dd></div>
          <div className={styles.fact}><dt>장소</dt><dd>{item.venue || '-'}</dd></div>
        </dl>

        {d && (
          <dl className={styles.glance}>
            <div className={styles.tile}>
              <dt>점심</dt>
              <dd className={d.lunch.provided === true ? styles.yes : d.lunch.provided === false ? styles.no : ''}>
                {d.lunch.provided === true ? '제공' : d.lunch.provided === false ? '제공 안 함' : '요강 확인'}
                {d.lunch.note && <small>{d.lunch.note}</small>}
              </dd>
            </div>
            <div className={styles.tile}><dt>시합구</dt><dd>{d.ball || '요강 확인'}</dd></div>
            <div className={styles.tile}>
              <dt>참가비</dt>
              <dd>{d.fees.length ? d.fees.map((f) => <span key={f.kind} style={{ display: 'block' }}>{f.kind} {f.amount}</span>) : '요강 확인'}</dd>
            </div>
            <div className={styles.tile}>
              <dt>우승 상금</dt>
              <dd>
                {firstPrize('개인전') && <span style={{ display: 'block' }}>개인 {firstPrize('개인전')}</span>}
                {firstPrize('단체전') && <span style={{ display: 'block' }}>단체 {firstPrize('단체전')}</span>}
                {!d.prizes.length && '요강 확인'}
              </dd>
            </div>
          </dl>
        )}

        {d && d.events.length > 0 && (
          <section className={styles.section} aria-labelledby="events-heading">
            <h3 id="events-heading">종목 · 시작 시간</h3>
            {d.openingCeremony && <p className={styles.sectionNote}>개회식 {d.openingCeremony}</p>}
            {days.map((day) => {
              const p = dayParts(day);
              const rows = d.events.filter((e) => e.day === day)
                .sort((a, b) => (a.startTime ?? '99').localeCompare(b.startTime ?? '99') || a.kind.localeCompare(b.kind));
              return (
                <div key={day} className={styles.dayBlock}>
                  <h4 className={styles.dayTitle}>{p.month}월 {p.day}일 ({p.wd})</h4>
                  <table className={styles.eventTable}>
                    <thead><tr><th className={styles.time}>시작</th><th className={styles.kind}>구분</th><th>종목 · 참가 부수</th><th className={styles.cap}>정원</th></tr></thead>
                    <tbody>
                      {rows.map((e, i) => (
                        <tr key={i}>
                          <td className={styles.time}>{e.startTime ?? '-'}</td>
                          <td className={styles.kind}><span className={styles.kindTag + ' ' + styles['kind-' + e.kind]}>{e.kind}</span></td>
                          <td className={styles.division}>
                            <span className={styles.mobileKind}>{e.kind} · </span>{e.division}
                            {(e.eligibility || e.place) && <small>{[e.eligibility, e.place].filter(Boolean).join(' · ')}</small>}
                          </td>
                          <td className={styles.cap}>{e.capacity ?? '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })}
            <p className={styles.sectionNote}>경기 시간은 현장 상황에 따라 늦어질 수 있습니다.</p>
          </section>
        )}

        {d && d.prizes.length > 0 && (
          <section className={styles.section} aria-labelledby="prize-heading">
            <h3 id="prize-heading">상금</h3>
            <table className={styles.prizeTable}>
              <thead><tr><th scope="col">구분</th><th scope="col">우승</th><th scope="col">준우승</th><th scope="col">3위</th></tr></thead>
              <tbody>
                {d.prizes.map((p) => (
                  <tr key={p.kind}><th scope="row">{p.kind}</th><td className={styles.prizeFirst}>{p.first}</td><td>{p.second}</td><td>{p.third}</td></tr>
                ))}
              </tbody>
            </table>
            {d.prizeNote && <p className={styles.sectionNote}>※ {d.prizeNote}</p>}
          </section>
        )}

        {d && (d.registrationMethod || (d.notes && d.notes.length > 0)) && (
          <section className={styles.section} aria-labelledby="apply-heading">
            <h3 id="apply-heading">참가 신청 · 알아둘 점</h3>
            <ul className={styles.notes}>
              {d.registrationMethod && <li>{d.registrationMethod}</li>}
              {fee('개인전') && fee('단체전') && <li>참가비 개인전 {fee('개인전')} · 단체전 {fee('단체전')}</li>}
              {d.notes?.map((n) => <li key={n}>{n}</li>)}
            </ul>
          </section>
        )}

        {images.length > 0 && (
          <section className={styles.section} aria-labelledby="yogang-heading">
            <h3 id="yogang-heading">대회 요강 원본</h3>
            <details className={styles.yogangToggle} open={!d}>
              <summary>요강 이미지 {images.length}장 {d ? '펼쳐 보기' : ''}</summary>
              <div className={styles.yogang}>
                {images.map((file, i) => <img key={file.id} src={file.publicUrl} alt={item.title + ' 요강 ' + (i + 1) + '쪽'} loading="lazy" />)}
              </div>
            </details>
          </section>
        )}

        {attachments.length > 0 && (
          <section className={styles.section} aria-labelledby="files-heading">
            <h3 id="files-heading">첨부파일</h3>
            <ul className={styles.files}>{attachments.map((file) => <li key={file.id}><a href={file.publicUrl} download>{file.fileName}</a></li>)}</ul>
          </section>
        )}

        <div className={styles.sourceBox}>
          <span>{d ? '위 내용은 대회 요강을 보기 쉽게 정리한 것입니다. 정확한 내용은 원문을 확인하세요.' : '이 대회는 요강 정리 전입니다.'}</span>
          {item.sourceUrl && <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer">전북탁구협회 원문 보기 ↗</a>}
        </div>

        {admin && !staticItem && (
          <div className="scheduleDetailActions">
            <Link href={'/admin/schedule/' + item.id + '/edit'} className="scheduleActionButton scheduleEditButton">수정</Link>
            <button type="button" className="scheduleActionButton scheduleDeleteButton" onClick={remove}>삭제</button>
          </div>
        )}
      </article>
    </div>
  </>;
}
