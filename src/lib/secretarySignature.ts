import { db } from '@/lib/mvpServer';

/** 이적·소속변경 신청서의 「사무국장 서명」 칸에 넣을 현재 사무국장 이름과 서명 */
export async function secretarySignature(): Promise<{ name: string; signatureDataUrl: string }> {
  const { data } = await db().from('mvp_members').select('name, signature_data_url, member_status')
    .eq('association_title', '사무국장').neq('member_status', 'withdrawn').limit(1).maybeSingle();
  return { name: data?.name ?? '', signatureDataUrl: data?.signature_data_url ?? '' };
}
