import { MALE_RANKS, FEMALE_RANKS } from '@/lib/clubs';

/** 이번 부수조정(정기) 일정. 해마다 이 값만 바꾸면 된다. */
export const GRADE_SEASON = {
  season: '2026',
  title: '2026년 부수조정(정기)',
  /** 도 협회 신청기간 */
  opensAt: '2026-12-01',
  closesAt: '2026-12-24',
  /** 바뀐 부수 적용일 */
  appliesFrom: '2027-01-01',
  /** 나이 기준 연도: 이 해의 만 나이로 본다 */
  baseYear: 2026,
};

export type GradeKind = 'down' | 'up' | 'keep';
export type GradeStatus = 'pending' | 'forwarded' | 'approved' | 'rejected';

export const GRADE_KIND_LABEL: Record<GradeKind, string> = {
  down: '부수 내리기 (하향)',
  up: '부수 올리기 (상향)',
  keep: '지금 부수 유지 (만 70세 이상)',
};

export const GRADE_STATUS_LABEL: Record<GradeStatus, string> = {
  pending: '협회 접수 대기',
  forwarded: '도 협회 제출',
  approved: '승인 · 부수 변경',
  rejected: '반려',
};

export type GradeRequest = {
  id: string;
  season: string;
  memberId: string;
  memberName: string;
  club: string;
  gender: string;
  birthDate: string;
  phone: string;
  kind: GradeKind;
  fromRank: string;
  toRank: string;
  reason: string;
  signatureDataUrl: string;
  status: GradeStatus;
  adminNote: string;
  processedBy: string;
  processedAt: string | null;
  createdAt: string;
};

/** 숫자 부수만 순서대로 (선수부·희망부 제외). 앞쪽이 높은 부수. */
function ladder(gender: string) {
  const ranks = gender === '남' ? MALE_RANKS : gender === '여' ? FEMALE_RANKS : [];
  return ranks.map(([value]) => value).filter((value) => /\d부$/.test(value));
}

/** 생년월일 6자리(YYMMDD) → 출생 연도 */
export function birthYear(birthDate: string | undefined, baseYear = GRADE_SEASON.baseYear) {
  const digits = String(birthDate ?? '').replace(/\D/g, '');
  if (digits.length === 8) return Number(digits.slice(0, 4));
  if (digits.length !== 6) return null;
  const yy = Number(digits.slice(0, 2));
  return yy > baseYear % 100 ? 1900 + yy : 2000 + yy;
}

/** 기준 연도의 만 나이(그해 12월 31일 기준: 안내문의 '○○년 12월 31일 이전 출생'과 같다) */
export function seasonAge(birthDate: string | undefined, baseYear = GRADE_SEASON.baseYear) {
  const year = birthYear(birthDate, baseYear);
  return year === null ? null : baseYear - year;
}

/** 이 회원이 고를 수 있는 신청 종류와 바뀔 부수. 고를 수 없으면 reason에 이유. */
export function gradeOptions(gender: string, rank: string | undefined, birthDate: string | undefined) {
  const steps = ladder(gender);
  const index = steps.indexOf(String(rank ?? ''));
  const age = seasonAge(birthDate);
  const result: Partial<Record<GradeKind, { toRank: string; note: string }>> = {};
  let blocked = '';
  if (!steps.length) blocked = '프로필에 성별이 없습니다. 내 정보에서 성별을 먼저 입력해주세요.';
  else if (index < 0) blocked = '선수부·희망부는 여기서 신청할 수 없습니다. 협회 사무국에 문의해주세요.';
  if (blocked) return { age, options: result, blocked };

  // 하향: 1~5부만, 한 번에 1단계. 만 55세 이상.
  const number = Number(String(rank).replace(/\D/g, ''));
  if (number >= 1 && number <= 5 && age !== null && age >= 55) {
    result.down = {
      toRank: steps[index + 1],
      note: age >= 60 ? '만 60세 이상: 원하면 조건 없이 신청할 수 있습니다.' :
        '만 55~59세: 최근 1년 도 대회 이상 입상이 없고, 3회 이상 출전한 경우만 신청할 수 있습니다.',
    };
  }
  // 상향: 한 단계 위로
  if (index > 0) result.up = { toRank: steps[index - 1], note: '지금 부수 2회 이상 입상, 또는 2년 넘게 연 6회 이상 개인전 출전 등 근거를 적어주세요.' };
  // 유지: 만 70세 이상
  if (age !== null && age >= 70) result.keep = { toRank: String(rank), note: '승급 대상이 되더라도 심의를 거쳐 지금 부수를 유지합니다.' };

  return { age, options: result, blocked: '' };
}

export function seasonOpen(now = new Date()) {
  const today = now.toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' });
  return today >= GRADE_SEASON.opensAt && today <= GRADE_SEASON.closesAt;
}

export function gradeView(row: Record<string, any>): GradeRequest {
  return {
    id: row.id, season: row.season, memberId: row.member_id, memberName: row.member_name,
    club: row.club, gender: row.gender, birthDate: row.birth_date ?? '', phone: row.phone ?? '',
    kind: row.kind, fromRank: row.from_rank, toRank: row.to_rank, reason: row.reason ?? '',
    signatureDataUrl: row.signature_data_url ?? '', status: row.status, adminNote: row.admin_note ?? '',
    processedBy: row.processed_by ?? '', processedAt: row.processed_at ?? null, createdAt: row.created_at,
  };
}
