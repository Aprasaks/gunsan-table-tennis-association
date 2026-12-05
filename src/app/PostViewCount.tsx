'use client';

import { useEffect, useState } from 'react';

/** 글 상세 화면의 「조회」 — 화면을 열면 한 번 기록하고 최신 숫자를 보여 준다. */
export default function PostViewCount({ postId, initial = 0 }: { postId: string; initial?: number }) {
  const [count, setCount] = useState(initial);
  useEffect(() => {
    let alive = true;
    fetch('/api/mvp/posts/' + postId + '/view', { method: 'POST' })
      .then((response) => response.ok ? response.json() : null)
      .then((result: { viewCount?: number } | null) => {
        if (alive && typeof result?.viewCount === 'number') setCount(result.viewCount);
      })
      .catch(() => {});
    return () => { alive = false; };
  }, [postId]);
  return <span><strong>조회</strong> {count.toLocaleString('ko-KR')}</span>;
}
