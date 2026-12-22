'use client';

import Link from 'next/link';
import { useEffect, useState, type FormEvent } from 'react';
import { COMMENT_MAX, type CommentViewer, type PostComment } from '@/lib/comments';
import { askWritePermission } from '@/lib/writeRequest';
import styles from './PostComments.module.css';

function when(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

export default function PostComments({ postId }: { postId: string }) {
  const [comments, setComments] = useState<PostComment[] | null>(null);
  const [viewer, setViewer] = useState<CommentViewer>({ loggedIn: false, canWrite: false });
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/mvp/posts/' + postId + '/comments', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        const result = await response.json().catch(() => null) as { comments?: PostComment[]; viewer?: CommentViewer; message?: string } | null;
        if (!response.ok) throw new Error(result?.message ?? '댓글을 불러오지 못했습니다.');
        setComments(result?.comments ?? []);
        if (result?.viewer) setViewer(result.viewer);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setComments([]);
        setError(cause instanceof Error ? cause.message : '댓글을 불러오지 못했습니다.');
      });
    return () => controller.abort();
  }, [postId]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setError('');
    try {
      const response = await fetch('/api/mvp/posts/' + postId + '/comments', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body }),
      });
      const result = await response.json().catch(() => null) as { comment?: PostComment; message?: string } | null;
      if (!response.ok || !result?.comment) throw new Error(result?.message ?? '댓글을 등록하지 못했습니다.');
      setComments((list) => [...(list ?? []), result.comment!]);
      setText('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '댓글을 등록하지 못했습니다.');
    } finally {
      setSending(false);
    }
  }

  async function requestWrite() {
    if (await askWritePermission(viewer.writeStatus)) setViewer((current) => ({ ...current, writeStatus: 'pending' }));
  }

  async function remove(comment: PostComment) {
    if (!window.confirm('이 댓글을 삭제할까요?')) return;
    setError('');
    const response = await fetch('/api/mvp/comments/' + comment.id, { method: 'DELETE' });
    const result = await response.json().catch(() => null) as { message?: string } | null;
    if (!response.ok) { setError(result?.message ?? '댓글을 삭제하지 못했습니다.'); return; }
    setComments((list) => (list ?? []).filter((item) => item.id !== comment.id));
  }

  return (
    <section className={styles.wrap} aria-label="댓글">
      <h2 className={styles.title}>댓글 <span>{comments?.length ?? 0}</span></h2>

      {comments === null ? <p className={styles.empty} role="status">댓글을 불러오고 있습니다.</p>
        : comments.length === 0 ? <p className={styles.empty}>아직 댓글이 없습니다.</p>
        : (
          <ul className={styles.list}>
            {comments.map((comment) => (
              <li key={comment.id} className={styles.item}>
                <div className={styles.meta}>
                  <strong>{comment.authorName}</strong>
                  {comment.authorClub && <span className={styles.club}>{comment.authorClub}</span>}
                  <time dateTime={comment.createdAt}>{when(comment.createdAt)}</time>
                  {comment.canDelete && <button type="button" className={styles.delete} onClick={() => remove(comment)}>삭제</button>}
                </div>
                <p className={styles.body}>{comment.body}</p>
              </li>
            ))}
          </ul>
        )}

      {error && <p className={styles.error} role="alert">{error}</p>}

      {viewer.canWrite ? (
        <form className={styles.form} onSubmit={submit}>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, COMMENT_MAX))}
            placeholder="댓글을 남겨 주세요."
            rows={3}
            maxLength={COMMENT_MAX}
            aria-label="댓글 내용"
          />
          <div className={styles.formFoot}>
            <span>{text.length}/{COMMENT_MAX}</span>
            <button type="submit" disabled={sending || !text.trim()}>{sending ? '등록 중…' : '댓글 등록'}</button>
          </div>
        </form>
      ) : viewer.loggedIn ? (
        <p className={styles.notice}>
          {viewer.writeStatus === 'pending' ? '글쓰기 권한을 요청했습니다. 협회에서 승인하면 댓글을 쓸 수 있습니다.' : <>
            댓글은 글쓰기 권한을 받은 뒤 쓸 수 있습니다. <button type="button" onClick={requestWrite}>글쓰기 권한 요청</button></>}
        </p>
      ) : (
        <p className={styles.notice}><Link href="/login">로그인</Link>하면 댓글을 쓸 수 있습니다.</p>
      )}
    </section>
  );
}
