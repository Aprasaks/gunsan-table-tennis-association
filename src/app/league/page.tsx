import Link from 'next/link';
import styles from './league.module.css';

/** 동호인리그 첫 화면 — 키오스크처럼 「전적표」「선수등록」 두 개만 크게 보여 준다 */
export default function LeaguePage() {
  return (
    <>
      <h1 className="visuallyHidden">2026 군산시 동호인리그</h1>
      <div className="siteShell pageContent">
        <p className={styles.lead}>원하시는 메뉴를 눌러 주세요.</p>
        <nav className={styles.kiosk} aria-label="동호인리그 메뉴">
          <Link href="/league/records" className={styles.tile}>
            <i className={styles.icon} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="3" y="3" width="18" height="18" rx="2" />
                <path d="M3 9h18M3 15h18M9 3v18" />
              </svg>
            </i>
            <div>
              <strong>전적표</strong>
              <span>팀 전적과 경기 결과 보기</span>
            </div>
          </Link>
          <Link href="/league/players" className={`${styles.tile} ${styles.tilePlayers}`}>
            <i className={styles.icon} aria-hidden="true">
              <svg viewBox="0 0 24 24" width="60" height="60" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="8" r="4" />
                <path d="M2 21v-1a6 6 0 0 1 6-6h2a6 6 0 0 1 6 6v1" />
                <path d="M19 8v6M16 11h6" />
              </svg>
            </i>
            <div>
              <strong>선수등록</strong>
              <span>리그 출전 선수 등록하기</span>
            </div>
          </Link>
        </nav>
      </div>
    </>
  );
}
