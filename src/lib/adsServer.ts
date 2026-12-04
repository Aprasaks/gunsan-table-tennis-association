import type { Ad } from './ads';

/** 사진(image)은 빼고 돌려준다. 사진은 /api/ads/[id]/image 로 따로 받는다. */
export const AD_COLUMNS = 'id,member_id,applicant_name,applicant_phone,title,link_url,start_date,end_date,status,note,created_at,decided_at';

export function publicAd(row: Record<string, any>): Ad {
  return {
    id: row.id, memberId: row.member_id ?? null, applicantName: row.applicant_name ?? '',
    applicantPhone: row.applicant_phone ?? '', title: row.title, linkUrl: row.link_url ?? '',
    startDate: row.start_date, endDate: row.end_date, status: row.status, note: row.note ?? '',
    createdAt: row.created_at, decidedAt: row.decided_at ?? null,
  };
}
