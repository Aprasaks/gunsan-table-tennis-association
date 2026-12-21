import Link from 'next/link';
import styles from '../league.module.css';

export default function LeaguePlayersPage() {
  return (
    <>
      <h1 className="visuallyHidden">2026 군산시 동호인리그 선수등록</h1>
      <div className="siteShell pageContent">
        <Link href="/league" className={styles.back}>← 동호인리그 처음으로</Link>
        <div className={styles.ready}>
          <strong>선수등록 준비 중</strong>
          동호인리그 선수등록은 곧 열립니다.
        </div>
      </div>
    </>
  );
}
