/**
 * 바깥 탁구 사이트에서 회원 본인의 대회 출전 기록을 모은다. (서버 전용)
 * 지금은 뉴티티플레이 '탁구인검색'만 읽는다: 전국대회·시도대회 기록이 가장 잘 정리돼 있다.
 * 이름으로만 찾으므로 동명이인이 섞인다. 소속이 회원 프로필과 맞는지로 나눠서 보여준다.
 */

import jbttaSchedule from '@/data/jbtta-2026.json';
import { excludeReason } from './recordFilter';

export type RecordLevel = '전국' | '시·도';

export type RecordEvent = {
  /** 예: 여자단체 */
  match: string;
  /** 예: 여자1~6부 */
  division: string;
  /** 예: 본선 32강 (없으면 빈 값) */
  result: string;
  /** 같이 나간 사람: 이진(2),박준이(2) */
  members: string;
  /** 입상(우승·준우승·3위·4강)으로 보이는지 */
  podium: boolean;
  url: string;
};

export type PlayerRecord = {
  source: '뉴티티플레이';
  level: RecordLevel;
  name: string;
  club: string;
  title: string;
  startDate: string;
  endDate: string;
  /** 부수조정 '도 대회 이상' 횟수에서 빼는 이유 (세는 대회면 빈 값) */
  excludedReason: string;
  events: RecordEvent[];
};

const NEWTT = 'https://www.newttplay.co.kr/bbs/board.php?bo_table=member_search';
const LEVELS: Array<[RecordLevel, string]> = [['전국', '1'], ['시·도', '2']];
const MAX_PAGES = 8;
const PODIUM = /우승|준우승|(^|[^0-9])[1-3]\s*위|(^|[^0-9])4\s*강/;

function text(fragment: string) {
  return fragment
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function parseEvents(cell: string): RecordEvent[] {
  const events: RecordEvent[] = [];
  for (const [, href, inner] of cell.matchAll(/<a\s+href=['"]([^'"]+)['"][^>]*>([\s\S]*?)<\/a>/gi)) {
    const match = text(inner.match(/<font color=['"]blue['"]>([\s\S]*?)<\/font>/i)?.[1] ?? '').replace(/^\[|\]$/g, '');
    const result = text(inner.match(/<font color=['"]red['"]>([\s\S]*?)<\/font>/i)?.[1] ?? '');
    const lines = text(inner.replace(/<font[\s\S]*?<\/font>/gi, '\n')).split('\n').map((line) => line.trim()).filter(Boolean);
    events.push({
      match, division: lines[0] ?? '', result, members: lines.slice(1).join(' '),
      podium: PODIUM.test(result),
      url: new URL(href.replace(/&amp;/g, '&'), 'https://www.newttplay.co.kr/bbs/').toString(),
    });
  }
  return events;
}

function parsePage(html: string, level: RecordLevel): PlayerRecord[] {
  const start = html.indexOf('<tbody>');
  const end = html.indexOf('</tbody>', start);
  if (start < 0 || end < 0) return [];
  const body = html.slice(start, end);
  const records: PlayerRecord[] = [];
  for (const [row] of body.matchAll(/<tr[\s\S]*?<\/tr>/gi)) {
    const cells = [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map((cell) => cell[1]);
    if (cells.length < 6) continue;
    const [startDate = '', endDate = ''] = text(cells[4]).split('~').map((part) => part.trim());
    const title = text(cells[3]);
    records.push({
      source: '뉴티티플레이', level, name: text(cells[1]), club: text(cells[2]), title,
      startDate, endDate: endDate || startDate,
      excludedReason: excludeReason({ title, startDate, endDate: endDate || startDate }, level, jbttaSchedule), events: parseEvents(cells[5]),
    });
  }
  return records;
}

async function fetchPage(name: string, scale: string, page: number) {
  const form = new URLSearchParams({ bo_table: 'member_search', sfl: 'wr_subject', stx: name, cup_scale: scale });
  const response = await fetch(`${NEWTT}&page=${page}`, {
    method: 'POST', body: form, cache: 'no-store',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'Mozilla/5.0 (gunsan-tta record lookup)' },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`newttplay ${response.status}`);
  return response.text();
}

/** 뉴티티플레이에서 이 이름의 전국·시도대회 기록을 전부 가져온다. 같은 대회·종목은 한 번만. */
export async function newttRecords(name: string): Promise<PlayerRecord[]> {
  const all: PlayerRecord[] = [];
  const seen = new Set<string>();
  for (const [level, scale] of LEVELS) {
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const rows = parsePage(await fetchPage(name, scale, page), level);
      if (!rows.length) break;
      for (const row of rows) {
        const key = [row.title, row.startDate, row.club, row.events.map((event) => event.url).join()].join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        all.push(row);
      }
    }
  }
  return all.sort((a, b) => a.startDate.localeCompare(b.startDate));
}

/** 소속 이름 비교용: 공백·'탁구'·'동호회'·'클럽' 등을 떼고 본다. */
export function clubKey(club: string) {
  return club.toLowerCase().replace(/\s+/g, '').replace(/탁구장|탁구교실|탁구|동호회|동우회|클럽|club|구락부|\(.*?\)|[.·]/g, '');
}

/**
 * 대회 사이트에는 '군산웰빙탁구'처럼 지역을 앞에 붙여 적기도 한다. 지역을 뗀 이름까지 같이 비교한다.
 * '군산시티'는 '군산+시티'일 수도 '군산시+티'일 수도 있어 두 가지를 모두 둔다.
 * 다른 지역('전주웰빙')은 떼지 않으므로 우리 클럽과 섞이지 않는다.
 */
function clubNames(key: string) {
  const local = key.replace(/^(전라북도|전북특별자치도|전북)(?=군산)/, '');
  return [key, local.replace(/^군산/, ''), local.replace(/^군산시/, '')].filter(Boolean);
}

export function sameClub(a: string, b: string) {
  const x = clubKey(a);
  const y = clubKey(b);
  if (!x || !y) return false;
  const names = clubNames(y);
  if (clubNames(x).some((name) => names.includes(name))) return true;
  // '군산'처럼 짧은 이름은 군산 모든 클럽에 걸리므로 3글자 이상일 때만 포함 관계로 본다.
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 3 && long.includes(short);
}

/** 다른 사이트는 이름으로 검색된 화면을 바로 연다. */
export function otherSiteLinks(name: string) {
  const q = encodeURIComponent(name);
  return [
    { label: '뉴티티플레이', url: NEWTT },
    { label: '슈퍼스타탁구', url: `http://superstar.kr/open/Do.jsp?urlSeq=302&userNm=${q}` },
    { label: 'MODU TT', url: `https://modutt.kr/busu/search?q=${q}` },
  ];
}
