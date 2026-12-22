import type { WriteStatus } from './mvpAuth';

/** 글쓰기 권한이 없는 회원에게 요청할지 묻고 보낸다. 요청이 들어가 있으면 true. */
export async function askWritePermission(status: WriteStatus | undefined): Promise<boolean> {
  if (status === 'pending') {
    window.alert('글쓰기 권한을 요청해 두었습니다.\n협회에서 승인하면 글과 댓글을 쓸 수 있습니다.');
    return true;
  }
  const question = (status === 'rejected' ? '지난 글쓰기 권한 요청은 거절되었습니다.\n다시 요청할까요?'
    : '광고글을 막기 위해 처음 한 번만 협회의 승인을 받습니다.\n글쓰기 권한을 요청할까요?');
  if (!window.confirm(question)) return false;
  const response = await fetch('/api/mvp/write-request', { method: 'POST' }).catch(() => null);
  if (!response?.ok) {
    const result = await response?.json().catch(() => null) as { message?: string } | null | undefined;
    window.alert(result?.message ?? '글쓰기 권한을 요청하지 못했습니다. 잠시 후 다시 시도해주세요.');
    return false;
  }
  window.alert('글쓰기 권한을 요청했습니다.\n협회에서 승인하면 글과 댓글을 쓸 수 있습니다.');
  return true;
}
