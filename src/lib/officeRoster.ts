import { SIGNUP_CLUBS } from './clubs';
import { isAdmin, isAssociationOfficer, type MvpUser } from './mvpAuth';

/** 임원진 대시보드: 클럽 회원명부 + 홈페이지 가입 명부 + 연회비 (화면·API 공통 규칙) */
export const CLUB_FEE = 50_000;
export const MEMBER_FEE = 5_000;
/** 연회비를 체크할 수 있는 협회 직책 */
export const FEE_TITLES = ['협회장', '총무', '사무국장'] as const;

export function canCheckFees(user: MvpUser | null | undefined) {
  return !isAdmin(user) && isAssociationOfficer(user) && FEE_TITLES.some((title) => title === user?.associationTitle);
}
/** 홈페이지 관리자는 보기만 한다. */
export function canViewFees(user: MvpUser | null | undefined) {
  return isAdmin(user) || canCheckFees(user);
}

export type RosterRow = { id?: string; name?: string; birthDate?: string; gender?: string; rank?: string; phone?: string };
export type SubmittedRoster = { club: string; submittedAt: string; members: RosterRow[] };

export type RosterPerson = {
  key: string; name: string; birthDate: string; gender: string; rank: string; phone: string; club: string;
};
export type FeePayment = {
  kind: 'club' | 'member'; key: string; name: string; club: string; amount: number; checkedBy: string; checkedAt: string;
};

function birth6(value: unknown) {
  const digits = String(value ?? '').replace(/\D/g, '');
  return digits.length === 8 ? digits.slice(2) : digits;
}

/** 같은 사람인지 보는 값: 이름 + 생년월일 6자리. 생년월일이 없으면 소속까지 붙여 남과 섞이지 않게 한다. */
export function personKey(name: unknown, birthDate: unknown, club: string) {
  const cleanName = String(name ?? '').replace(/\s/g, '');
  const birth = birth6(birthDate);
  return birth.length === 6 ? cleanName + '|' + birth : cleanName + '||' + club;
}

/** 제출 명부에서 사람을 한 번씩만 뽑는다. 이적으로 두 클럽에 다 있으면 나중에 제출한 쪽을 쓴다. */
export function rosterPeople(rosters: SubmittedRoster[]): RosterPerson[] {
  const people = new Map<string, RosterPerson>();
  const ordered = [...rosters].sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));
  for (const roster of ordered) {
    for (const row of roster.members) {
      const name = String(row?.name ?? '').trim();
      if (!name) continue;
      const key = personKey(name, row.birthDate, roster.club);
      if (people.has(key)) continue;
      people.set(key, {
        key, name, birthDate: birth6(row.birthDate), gender: String(row.gender ?? ''), rank: String(row.rank ?? ''),
        phone: String(row.phone ?? ''), club: roster.club,
      });
    }
  }
  return [...people.values()];
}

export type PersonState = 'both' | 'roster' | 'site';
export type MergedPerson = {
  key: string; name: string; birthDate: string; gender: string; club: string; rank: string; phone: string;
  state: PersonState;
  /** 두 명부에서 다른 점. 예: '소속: 명부 시티 / 가입 웰빙' */
  differences: string[];
};

const plainRank = (rank: string | undefined) => (rank ?? '').replace(/^(남|여)\s*/, '').trim();

/** 두 명부를 한 사람 한 줄로 합친다. 다른 점이 있으면 클럽이 제출한 명부 값을 보여 준다. */
export function mergePeople(roster: RosterPerson[], siteMembers: MvpUser[]): MergedPerson[] {
  const site = new Map<string, MvpUser>();
  for (const member of siteMembers) {
    if (member.memberStatus === 'withdrawn' || member.signupStatus === 'rejected') continue;
    const key = personKey(member.name, member.birthDate, member.club);
    if (!site.has(key)) site.set(key, member);
  }
  const merged: MergedPerson[] = roster.map((person) => {
    const member = site.get(person.key);
    site.delete(person.key);
    const differences: string[] = [];
    if (member && member.club !== person.club) differences.push(`소속: 명부 ${person.club} / 가입 ${member.club}`);
    if (member && plainRank(member.rank) !== plainRank(person.rank)) {
      differences.push(`부수: 명부 ${plainRank(person.rank) || '없음'} / 가입 ${plainRank(member.rank) || '없음'}`);
    }
    return { ...person, state: member ? 'both' : 'roster', differences };
  });
  for (const [key, member] of site) {
    merged.push({
      key, name: member.name, birthDate: birth6(member.birthDate), gender: member.gender, club: member.club,
      rank: member.rank ?? '', phone: member.phone, state: 'site', differences: [],
    });
  }
  return merged;
}

export type ClubFee = {
  club: string; submitted: boolean; people: RosterPerson[]; paidPeople: number;
  clubPaid: boolean; due: number; paid: number; remaining: number;
};

/** 클럽별로 낼 돈과 낸 돈. 명부를 내지 않은 클럽은 회원비를 알 수 없어 클럽비만 센다. */
export function clubFees(rosters: SubmittedRoster[], people: RosterPerson[], payments: FeePayment[]): ClubFee[] {
  const paidMembers = new Set(payments.filter((item) => item.kind === 'member').map((item) => item.key));
  const paidClubs = new Set(payments.filter((item) => item.kind === 'club').map((item) => item.key));
  const submitted = new Set(rosters.map((roster) => roster.club));
  const names = [...new Set<string>([...SIGNUP_CLUBS, ...submitted])].sort((a, b) => a.localeCompare(b, 'ko'));
  return names.map((club) => {
    const own = people.filter((person) => person.club === club);
    const paidPeople = own.filter((person) => paidMembers.has(person.key)).length;
    const clubPaid = paidClubs.has(club);
    const due = CLUB_FEE + own.length * MEMBER_FEE;
    const paid = (clubPaid ? CLUB_FEE : 0) + paidPeople * MEMBER_FEE;
    return { club, submitted: submitted.has(club), people: own, paidPeople, clubPaid, due, paid, remaining: due - paid };
  });
}

export function isFeeYear(value: number) {
  return Number.isInteger(value) && value >= 2020 && value <= 2100;
}
