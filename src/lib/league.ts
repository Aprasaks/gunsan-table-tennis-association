/** 동호인리그 선수등록 공통 규칙 (화면·API가 같이 쓴다) */
export const LEAGUE_SEASON = '2027';
export const LEAGUE_PLAYERS = 6; // 출전 선수 (필수)
export const LEAGUE_SUBS = 2; // 후보 (선택, 최대)

export type LeagueGender = '남' | '여';

/** 회원명부의 한 사람 (화면에 보여 줄 만큼만: 연락처·주소는 보내지 않는다) */
export type LeagueRosterMember = {
  rowId: string;
  name: string;
  gender: string;
  rank: string;
  birthYear: string; // 예: '90' (동명이인 구별용)
};

export type LeaguePlayer = {
  rowId: string;
  name: string;
  gender: string;
  rank: string;
  role: '선수' | '후보';
  slot: number;
};

export type LeagueTeam = {
  id: string;
  club: string;
  gender: LeagueGender;
  letter: string;
  name: string; // 예: 웰빙A
  coachRowId: string;
  coachName: string;
  players: LeaguePlayer[];
  canEdit: boolean;
  updatedAt: string;
};

export function teamName(club: string, letter: string) {
  return club + letter;
}

/** 회원명부 한 줄의 고유값. 예전 명부에 id가 없으면 이름+생년월일로 대신한다. */
export function rosterRowId(row: { id?: unknown; name?: unknown; birthDate?: unknown }) {
  const id = String(row.id ?? '').trim();
  if (id) return id.slice(0, 100);
  return ('nb:' + String(row.name ?? '').replace(/\s/g, '') + '|' + String(row.birthDate ?? '').replace(/\D/g, '')).slice(0, 100);
}

/** '2027-01-31' → '1월 31일(일) 밤 12시' */
export function deadlineText(closesOn: string) {
  const [year, month, day] = closesOn.split('-').map(Number);
  const weekday = '일월화수목금토'[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return `${month}월 ${day}일(${weekday}) 밤 12시`;
}
