import { canModerateBoard, canWriteBoard, canWriteNotice, isAssociationOfficer } from '@/lib/mvpAuth';
import { actor, db } from '@/lib/mvpServer';
import { authorKey } from '@/lib/mvpPostsServer';
import type { PostComment } from '@/lib/comments';

export type Actor = Awaited<ReturnType<typeof actor>>;

/** 글을 볼 수 있는 사람만 댓글을 보고 쓸 수 있다 (비공개 공지는 임원·관리자만). */
export async function visiblePost(postId: string, current: Actor) {
  if (!/^[0-9a-f-]{36}$/.test(postId)) return null;
  const { data } = await db().from('mvp_posts').select('id,kind,visibility').eq('id', postId).maybeSingle();
  if (!data) return null;
  if (data.visibility === 'private' && !(current?.admin || isAssociationOfficer(current?.user))) return null;
  return data as { id: string; kind: 'notice' | 'board'; visibility: string };
}

/** 댓글 지우기: 쓴 사람 본인, 관리자, 그리고 그 게시판을 관리하는 임원 */
export function canDeleteComment(current: Actor, kind: string, key: string) {
  if (!current) return false;
  if (current.admin || key === authorKey(current)) return true;
  return kind === 'notice' ? canWriteNotice(current.user) : canModerateBoard(current.user);
}

export function canWriteComment(current: Actor) {
  return Boolean(current && (current.admin || canWriteBoard(current.user)));
}

export function commentView(row: Record<string, any>, current: Actor, kind: string): PostComment {
  return {
    id: row.id,
    authorName: row.author_name,
    authorClub: row.author_club,
    body: row.body,
    createdAt: row.created_at,
    mine: Boolean(current && row.author_key === authorKey(current)),
    canDelete: canDeleteComment(current, kind, row.author_key),
  };
}
