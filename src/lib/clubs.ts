/** 회원가입에서 고르는 소속. 개인 가입은 받지 않는다(기존 '개인(타지역)' 회원은 그대로 둔다). */
export const SIGNUP_CLUBS = [
  '코리아',
  '최강탁구클럽',
  '미룡탁구클럽',
  '박승기 탁구클럽',
  '자유탁구클럽',
  '티엘탁구클럽',
  '더원탁구클럽',
  'JK탁구동호회',
  '드림허브',
  '탁구1번지 동호회',
  '부부탁구클럽',
  '웰빙 탁구 동호회',
  '행복탁구클럽',
  '스타탁구장',
  '시티탁구클럽',
  '온리원 탁구클럽',
  '더샾 탁구',
  '금강노인복지관 한마음 탁구동우회',
  '중앙노인복지관',
  '나운사회복지관 신바람 탁구동우회',
  '오성탁구클럽',
  '이영출탁구클럽',
  '에이스탁구동호회',
  '오탁구 클럽',
] as const;

export const MALE_RANKS: Array<[string, string]> = [
  ['남 Ace', '선수부 (Ace)'], ['남 1부', '1부'], ['남 2부', '2부'], ['남 3부', '3부'], ['남 4부', '4부'],
  ['남 5부', '5부'], ['남 6부', '6부'], ['남 7부', '7부'], ['남 희망부', '희망부'],
];

export const FEMALE_RANKS: Array<[string, string]> = [
  ['여 Ace', '선수부 (Ace)'], ['여 1부', '1부'], ['여 2부', '2부'], ['여 3부', '3부'], ['여 4부', '4부'],
  ['여 5부', '5부'], ['여 6부', '6부'], ['여 희망부', '희망부'],
];

export function ranksFor(gender: string) {
  return gender === '남' ? MALE_RANKS : gender === '여' ? FEMALE_RANKS : [];
}

/** 동호회 소속이 없는 협회 임원용. 관리자·임원이 계정을 직접 만들 때만 고를 수 있다. */
export const ASSOCIATION_CLUB = '협회';
export const ACCOUNT_CLUBS = [ASSOCIATION_CLUB, ...SIGNUP_CLUBS] as const;

export function isAccountClub(club: string) {
  return club === ASSOCIATION_CLUB || isSignupClub(club);
}

export function isSignupClub(club: string) {
  return SIGNUP_CLUBS.some((value) => value === club);
}
