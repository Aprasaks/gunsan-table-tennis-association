export type TournamentStatus = '예정' | '접수중' | '마감' | '종료';
export type TournamentVisibility = 'public' | 'private';
export type TournamentFileKind = 'guideline_image' | 'attachment';

/** 전북탁구협회 게시글 주소에서 글 번호(wr_id)만 뽑는다. 주소 뒤에 page 같은 값이 붙어도 같은 글로 본다. */
export function jbttaPostId(url: string | null | undefined) {
  if (!url) return '';
  return url.match(/[?&]wr_id=(\d+)/)?.[1] ?? '';
}

export type TournamentFile = {
  id: string;
  fileName: string;
  fileType: string;
  mimeType: string | null;
  fileKind: TournamentFileKind;
  storagePath: string;
  publicUrl: string;
  sortOrder: number;
};

/** 요강에서 정리한 종목 한 줄 (예: 10.3 개인전 혼성 4~5부 10:00) */
export type TournamentEvent = {
  day: string; // YYYY-MM-DD
  kind: '개인전' | '단체전' | '복식';
  division: string; // 예: 혼성 4~5부
  eligibility?: string | null; // 참가 부수 설명
  startTime?: string | null; // HH:MM
  capacity?: string | null; // 예: 100명, 24팀
  place?: string | null; // 체육관이 여러 곳일 때
};

/** 요강을 읽고 사람이 확인해 채우는 상세 정보 */
export type TournamentDetails = {
  openingCeremony?: string | null;
  events: TournamentEvent[];
  prizes: { kind: string; first: string; second: string; third: string }[];
  prizeNote?: string | null;
  lunch: { provided: boolean | null; note?: string | null };
  ball?: string | null;
  fees: { kind: string; amount: string }[];
  registrationMethod?: string | null;
  notes?: string[];
};

export type Tournament = {
  id: string;
  title: string;
  eventStartDate: string;
  eventEndDate: string | null;
  registrationStartDate: string | null;
  registrationEndDate: string | null;
  venue: string;
  status: TournamentStatus;
  sourceUrl: string | null;
  visibility: TournamentVisibility;
  createdAt: string;
  updatedAt: string;
  files: TournamentFile[];
  details?: TournamentDetails | null;
};

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** '2026-10-03' → { md: '10.3', wd: '토' } */
export function dayParts(date: string) {
  const d = new Date(date + 'T00:00:00');
  return { md: (d.getMonth() + 1) + '.' + d.getDate(), wd: WEEKDAYS[d.getDay()], month: d.getMonth() + 1, day: d.getDate() };
}

/** 날짜 범위를 요일과 함께: '10.3 (토) ~ 10.4 (일)' */
export function formatDayRange(start: string | null, end: string | null) {
  if (!start && !end) return null;
  if (!start) return '~ ' + dayParts(end!).md + ' (' + dayParts(end!).wd + ')';
  const a = dayParts(start);
  if (!end || end === start) return a.md + ' (' + a.wd + ')';
  const b = dayParts(end);
  return a.md + ' (' + a.wd + ') ~ ' + b.md + ' (' + b.wd + ')';
}

export type ScheduleStage = '접수 예정' | '접수중' | '접수 마감' | '대회중' | '종료' | '예정';

/** 오늘 날짜로 대회 단계를 계산한다 (저장된 status보다 날짜를 우선). */
export function scheduleStage(item: Pick<Tournament, 'eventStartDate' | 'eventEndDate' | 'registrationStartDate' | 'registrationEndDate'>, today: string): ScheduleStage {
  const end = item.eventEndDate || item.eventStartDate;
  if (today > end) return '종료';
  if (today >= item.eventStartDate) return '대회중';
  const rs = item.registrationStartDate, re = item.registrationEndDate;
  if (rs && today < rs) return '접수 예정';
  if (re && today > re) return '접수 마감';
  if (rs || re) return '접수중';
  return '예정';
}

/** 대회까지 남은 날 수 (오늘이면 0) */
export function daysUntil(date: string, today: string) {
  return Math.round((new Date(date + 'T00:00:00').getTime() - new Date(today + 'T00:00:00').getTime()) / 86400000);
}

export function formatShortDateRange(start: string | null, end: string | null) {
  if (!start && !end) return '-';
  if (!start && end) {
    const endDate = new Date(end + 'T00:00:00');
    return '~ ' + String(endDate.getMonth() + 1).padStart(2, '0') + '.' + String(endDate.getDate()).padStart(2, '0');
  }
  if (!start) return '-';
  const startDate = new Date(start + 'T00:00:00');
  const endDate = end ? new Date(end + 'T00:00:00') : null;
  const startText = String(startDate.getMonth() + 1).padStart(2, '0') + '.' + String(startDate.getDate()).padStart(2, '0');
  if (!endDate || start === end) return startText;
  if (startDate.getMonth() === endDate.getMonth()) {
    return startText + ' ~ ' + String(endDate.getDate()).padStart(2, '0');
  }
  return startText + ' ~ ' + String(endDate.getMonth() + 1).padStart(2, '0') + '.' + String(endDate.getDate()).padStart(2, '0');
}

export function formatFullDateRange(start: string | null, end: string | null) {
  if (!start && !end) return '-';
  if (!start && end) return '~ ' + end;
  if (!start) return '-';
  if (!end || start === end) return start;
  return start + ' ~ ' + end;
}
