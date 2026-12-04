import Link from 'next/link';
import { hasAdminSession } from '@/lib/adminSession';
import { createAdminServerSupabase, createPublicServerSupabase } from '@/lib/supabase/server';
import {
  dayParts, daysUntil, formatDayRange, jbttaPostId, scheduleStage,
  type Tournament, type TournamentStatus, type TournamentVisibility,
} from '@/lib/tournaments';
import { staticTournaments } from '@/lib/staticTournaments';
import styles from './schedule.module.css';

type TournamentRow = {
  id: string;
  title: string;
  event_start_date: string;
  event_end_date: string | null;
  registration_start_date: string | null;
  registration_end_date: string | null;
  venue: string;
  status: TournamentStatus;
  source_url: string | null;
  visibility: TournamentVisibility;
  created_at: string;
  updated_at: string;
};

export const dynamic = 'force-dynamic';

function normalize(row: TournamentRow): Tournament {
  return {
    id: row.id,
    title: row.title,
    eventStartDate: row.event_start_date,
    eventEndDate: row.event_end_date,
    registrationStartDate: row.registration_start_date,
    registrationEndDate: row.registration_end_date,
    venue: row.venue,
    status: row.status,
    sourceUrl: row.source_url,
    visibility: row.visibility,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    files: [],
  };
}

/** 날짜 칸: '12월' / '5~6' / '토·일' (달이 바뀌면 '10.31~11.1') */
function DateBox({ item, today, past }: { item: Tournament; today: string; past: boolean }) {
  const a = dayParts(item.eventStartDate);
  const b = item.eventEndDate && item.eventEndDate !== item.eventStartDate ? dayParts(item.eventEndDate) : null;
  const sameMonth = !b || b.month === a.month;
  const days = !b ? String(a.day) : sameMonth ? a.day + '~' + b.day : a.md + '~' + b.md;
  const left = daysUntil(item.eventStartDate, today);
  return (
    <div className={styles.dateBox}>
      {sameMonth && <span className={styles.dateMonth}>{a.month}월</span>}
      <span className={styles.dateDays}>{days}</span>
      <span className={styles.dateWeek}>{b ? a.wd + '·' + b.wd : a.wd + '요일'}</span>
      {!past && left > 0 && <span className={styles.dday}>D-{left}</span>}
    </div>
  );
}

/** 접수 단계별 요약 (목록 오른쪽 칸) */
function stageLabel(item: Tournament, today: string) {
  const stage = scheduleStage(item, today);
  if (stage === '접수중' && item.registrationEndDate) {
    const left = daysUntil(item.registrationEndDate, today);
    return { stage, text: left === 0 ? '오늘 접수 마감' : '접수중 · 마감 D-' + left };
  }
  return { stage, text: stage };
}

function Card({ item, today, past, admin }: { item: Tournament; today: string; past: boolean; admin: boolean }) {
  const reg = formatDayRange(item.registrationStartDate, item.registrationEndDate);
  const { stage, text } = stageLabel(item, today);
  const events = item.details?.events ?? [];
  const individual = events.filter((e) => e.kind === '개인전').length;
  const team = events.filter((e) => e.kind === '단체전').length;
  return (
    <li>
      <Link href={'/schedule/' + item.id} className={styles.card}>
        <DateBox item={item} today={today} past={past} />
        <div className={styles.main}>
          <h3 className={styles.title}>{item.title}</h3>
          {item.venue && <p className={styles.venue}>{item.venue}</p>}
          {(events.length > 0 || (admin && item.visibility === 'private')) && (
            <div className={styles.tags}>
              {individual > 0 && <span className={styles.tag}>개인전 {individual}종목</span>}
              {team > 0 && <span className={styles.tag}>단체전 {team}종목</span>}
              {item.details?.lunch.provided === true && <span className={styles.tag}>점심 제공</span>}
              {admin && item.visibility === 'private' && <span className={styles.tag}>비공개</span>}
            </div>
          )}
        </div>
        <div className={styles.reg}>
          <span className={styles.regLabel}>접수 기간</span>
          {reg ? <span className={styles.regDates}>{reg}</span> : <span className={styles.regNone}>요강 확인 필요</span>}
          <span className={styles.stage + ' ' + styles['stage-' + stage.replace(' ', '')]}>{text}</span>
        </div>
      </Link>
    </li>
  );
}

export default async function SchedulePage() {
  const admin = await hasAdminSession();
  const supabase = admin ? createAdminServerSupabase() : createPublicServerSupabase();
  let items: Tournament[] = [...staticTournaments];

  if (supabase) {
    let query = supabase
      .from('tournaments')
      .select('id,title,event_start_date,event_end_date,registration_start_date,registration_end_date,venue,status,source_url,visibility,created_at,updated_at')
      .order('event_start_date', { ascending: true })
      .order('created_at', { ascending: false });

    if (!admin) query = query.eq('visibility', 'public');

    const { data, error } = await query;
    if (!error && data) {
      const databaseItems = (data as TournamentRow[]).map(normalize);
      // 같은 원문 글(wr_id)이면 정리된 목록만 남긴다. 주소 뒤 page 값은 무시한다.
      const postIds = new Set(staticTournaments.map((item) => jbttaPostId(item.sourceUrl)).filter(Boolean));
      items = [...staticTournaments, ...databaseItems.filter((item) => !postIds.has(jbttaPostId(item.sourceUrl)))];
    }
  }

  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' });
  const upcoming = items
    .filter((item) => (item.eventEndDate || item.eventStartDate) >= today)
    .sort((a, b) => a.eventStartDate.localeCompare(b.eventStartDate));
  const past = items
    .filter((item) => (item.eventEndDate || item.eventStartDate) < today)
    .sort((a, b) => b.eventStartDate.localeCompare(a.eventStartDate));

  return <>
    <h1 className="visuallyHidden">대회일정</h1>

    <div className={'siteShell pageContent ' + styles.page}>
      {admin && (
        <div className="contentAdminToolbar">
          <Link href="/admin/schedule/new" className="contentAdminButton">대회정보 직접 등록</Link>
        </div>
      )}

      <section aria-labelledby="schedule-upcoming">
        <div className={styles.groupHead}>
          <h2 id="schedule-upcoming">다가오는 대회</h2>
          <span>{upcoming.length}개</span>
        </div>
        {upcoming.length === 0
          ? <p className={styles.empty}>예정된 대회가 아직 없습니다.</p>
          : <ul className={styles.list}>{upcoming.map((item) => <Card key={item.id} item={item} today={today} past={false} admin={admin} />)}</ul>}
      </section>

      {past.length > 0 && (
        <section aria-labelledby="schedule-past" className={styles.past}>
          <div className={styles.groupHead}>
            <h2 id="schedule-past">지난 대회</h2>
            <span>{past.length}개</span>
          </div>
          <ul className={styles.list}>{past.map((item) => <Card key={item.id} item={item} today={today} past admin={admin} />)}</ul>
        </section>
      )}
    </div>
  </>;
}
