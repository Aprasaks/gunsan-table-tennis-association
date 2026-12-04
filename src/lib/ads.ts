/** 광고 팝업 공통: 상태 이름, 날짜, 링크 검사 */
export type AdStatus = 'pending' | 'approved' | 'rejected' | 'ended';

export type Ad = {
  id: string;
  memberId: string | null;
  applicantName: string;
  applicantPhone: string;
  title: string;
  linkUrl: string;
  startDate: string;
  endDate: string;
  status: AdStatus;
  note: string;
  createdAt: string;
  decidedAt: string | null;
};

export type ActiveAd = { id: string; title: string; linkUrl: string; version: string };

export const AD_STATUS_LABELS: Record<AdStatus, string> = {
  pending: '승인 대기', approved: '승인', rejected: '반려', ended: '게시 종료',
};

export const AD_MAX_DAYS = 92;
/** 줄인 사진(data URL) 최대 길이. 약 0.9MB */
export const AD_IMAGE_MAX = 1_200_000;

/** 한국 시간 기준 오늘 'YYYY-MM-DD' */
export function todayKst() {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function isDateText(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z'));
}

export function daysBetween(start: string, end: string) {
  return Math.round((Date.parse(end + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / 86400_000) + 1;
}

/** http(s) 주소만 받는다. 빈 값은 링크 없음. */
export function cleanLink(value: unknown) {
  const text = String(value ?? '').trim();
  if (!text) return '';
  try {
    const url = new URL(/^https?:\/\//i.test(text) ? text : 'https://' + text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

/** 지금 실제로 첫 화면에 뜨는 중인지 */
export function isShowing(ad: Pick<Ad, 'status' | 'startDate' | 'endDate'>, today = todayKst()) {
  return ad.status === 'approved' && ad.startDate <= today && today <= ad.endDate;
}
