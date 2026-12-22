import { NextResponse } from 'next/server';
import { canApproveAssociation, canApproveSignup, isAssociationOfficer, isPersonalClub } from '@/lib/mvpAuth';
import { actor, db, logServerError } from '@/lib/mvpServer';
import type { OfficeAlert, OfficeAlertGroup } from '@/lib/officeAlerts';

// 부수조정(grade_request)은 부수조정 화면에서 따로 관리하므로 넣지 않는다.
const GROUPS: Record<string, OfficeAlertGroup> = {
  position_request: 'position', write_request: 'write', transfer: 'transfer', ad_request: 'ad',
  hope_signup: 'hope', hope_registration: 'hope',
};
/** 누가 처리해야 하는 신청인지. 여기에 없는 제목(승인 완료·반려 등)은 소식이다. */
const FINAL_TRANSFER = '이적 최종 승인 요청';
const CHAIR_TRANSFER = '이적 신청서 도착';

/**
 * 협회 임원의 알림 이력. 처리 여부는 알림을 읽었는지가 아니라 신청의 지금 상태로 정하므로,
 * 한 임원이 처리하면 모든 임원에게 '완료'으로 보인다. mine은 내가 처리할 신청 수(위쪽 숫자).
 */
export async function GET() {
  try {
    const current = await actor();
    if (!current || !(current.admin || isAssociationOfficer(current.user))) {
      return NextResponse.json({ message: '협회 임원만 볼 수 있습니다.' }, { status: 403 });
    }
    const client = db();
    const user = current.user;
    const chairClub = user && user.position === '회장' && !isPersonalClub(user.club) ? user.club : '';
    const alertQuery = client.from('mvp_alerts').select('id,kind,title,detail,created_at').in('kind', Object.keys(GROUPS));
    const [alerts, positions, writes, transfers, ads] = await Promise.all([
      (user ? alertQuery.or(`recipient_key.is.null,recipient_key.eq.${user.id}`) : alertQuery.is('recipient_key', null))
        .order('created_at', { ascending: false }).limit(200),
      client.from('mvp_members').select('name,club,position_request').eq('member_status', 'active').eq('position_request_status', 'pending').limit(200),
      client.from('mvp_members').select('name,club').eq('member_status', 'active').eq('signup_status', 'pending').limit(200),
      client.from('mvp_transfers').select('member_name,from_club,to_club,status').in('status', ['pending_admin', 'pending_source_chair']).limit(500),
      client.from('mvp_ads').select('applicant_name,title,start_date,end_date').eq('status', 'pending').limit(200),
    ]);
    const failed = [alerts, positions, writes, transfers, ads].find((result) => result.error);
    if (failed) throw failed.error;

    const requests = current.admin || canApproveSignup(user) ? '/association' : '';
    const approvals = !current.admin && canApproveAssociation(user) ? '/members/approvals' : '';
    // 아직 처리하지 않은 신청마다, 그 신청이 남긴 알림을 찾는 조건. 내용은 각 신청 API가 쓰는 형식과 같아야 한다.
    const dot = (date: string) => String(date).slice(0, 10).replace(/-/g, '.');
    type Row = { kind: string; title: string; detail: string };
    const waiting: { workUrl: string; matches: (row: Row) => boolean }[] = [
      ...(positions.data ?? []).filter((item) => item.position_request).map((item) => ({ workUrl: '/association', // 직책 신청은 모든 임원이 처리한다
        matches: (row: Row) => row.kind === 'position_request' && row.detail === `${item.name}: ${item.club} ${item.position_request}` })),
      ...(writes.data ?? []).map((item) => ({ workUrl: requests,
        matches: (row: Row) => row.kind === 'write_request' && row.detail === `${item.name} (${item.club})` })),
      ...(ads.data ?? []).map((item) => ({ workUrl: requests,
        matches: (row: Row) => row.kind === 'ad_request' && row.detail.startsWith(item.applicant_name + ' (') &&
          row.detail.endsWith(`): ${item.title} · ${dot(item.start_date)}~${dot(item.end_date)}`) })),
      ...(transfers.data ?? []).filter((item) => item.status === 'pending_admin' || item.from_club === chairClub).map((item) => ({
        workUrl: item.status === 'pending_admin' ? approvals : '/members/transfer',
        matches: (row: Row) => row.kind === 'transfer' && row.title === (item.status === 'pending_admin' ? FINAL_TRANSFER : CHAIR_TRANSFER) &&
          row.detail === `${item.member_name}: ${item.from_club} → ${item.to_club}`,
      })),
    ];
    const mine = waiting.filter((item) => item.workUrl).length;

    // 최신 알림부터 짝을 지어, 같은 사람이 다시 신청했을 때 예전 알림은 '완료'으로 둔다.
    const left = [...waiting];
    const history: OfficeAlert[] = (alerts.data ?? []).map((row) => {
      const group = GROUPS[row.kind];
      const isRequest = group !== 'hope' && (group !== 'transfer' || [FINAL_TRANSFER, CHAIR_TRANSFER].includes(row.title));
      const index = isRequest ? left.findIndex((item) => item.matches(row)) : -1;
      const match = index >= 0 ? left.splice(index, 1)[0] : null;
      return {
        id: row.id, group, title: row.title, detail: row.detail, createdAt: row.created_at,
        status: match ? 'waiting' : isRequest ? 'done' : '', workUrl: match?.workUrl ?? '',
      };
    });
    return NextResponse.json({ history, mine }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (cause) {
    logServerError('[api/mvp/alerts/history] failed', cause);
    return NextResponse.json({ message: '알림을 불러오지 못했습니다.' }, { status: 503 });
  }
}
