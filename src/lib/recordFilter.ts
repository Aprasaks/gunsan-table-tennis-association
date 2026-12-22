/** 부수조정 '도 대회 이상' 횟수에 넣을지 정한다. 대회 사이트의 '시·도' 구분에는 시 대회와 도 대회가 섞여 있다. */
type Contest = { title: string; startDate: string; endDate: string };
export type ScheduleItem = { title: string; eventStartDate: string; eventEndDate: string | null };

const NOT_CONTEST = /기념티|기념품|티셔츠|유니폼|참가\s*신청|신청$/;
const RULED_OUT: Array<[RegExp, string]> = [
  [/도민체전|도민체육/, '도민체전'], [/왕중왕/, '왕중왕전'], [/디비전/, '디비전리그'], [/주말리그/, '주말리그'],
];
const PROVINCE = /전북|전라북도|도지사|전국|오픈/;
/** '2026 군산시 한마음 탁구대회'처럼 시·군 이름으로 시작하는 대회 */
const CITY = /^(?:20\d{2}년?\s*)?(?:제\s*\d+회\s*)?([가-힣]{2,4}[시군])\s/;
const COMMON = /^(20\d{2}년?|제?\d+회|탁구|탁구대회|대회|동호인|생활체육|어르신|유소년|및|[가-힣]{2,4}[시군])$/;

function keywords(title: string) {
  return title.replace(/[[\]()（）·-]/g, ' ').split(/\s+/).filter((word) => word.length >= 3 && !COMMON.test(word));
}

/** 전북탁구협회 일정에 있는 대회인지: 날짜가 겹치고 대회 이름의 핵심 낱말이 같다. */
function onSchedule(contest: Contest, schedule: ScheduleItem[]) {
  const title = contest.title.replace(/\s+/g, '');
  return schedule.some((item) => item.eventStartDate <= contest.endDate && (item.eventEndDate ?? item.eventStartDate) >= contest.startDate &&
    keywords(item.title).some((word) => !PROVINCE.test(word) && title.includes(word)));
}

/** 횟수에서 빼는 이유. 세어도 되는 대회면 빈 값. */
export function excludeReason(contest: Contest, level: '전국' | '시·도', schedule: ScheduleItem[]) {
  const { title } = contest;
  if (NOT_CONTEST.test(title)) return '대회가 아님 (신청·기념품 접수)';
  const ruledOut = RULED_OUT.find(([pattern]) => pattern.test(title));
  if (ruledOut) return '규정에서 빼는 대회 (' + ruledOut[1] + ')';
  if (level === '전국' || PROVINCE.test(title) || onSchedule(contest, schedule)) return '';
  const city = title.match(CITY)?.[1];
  return city ? '도 대회 아님 (' + city + ' 대회)' : '도 대회인지 확인 안 됨 (전북협회 일정에 없음)';
}
