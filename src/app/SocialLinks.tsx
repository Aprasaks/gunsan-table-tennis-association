import { SITE_SOCIAL } from '@/lib/site';
import styles from './SocialLinks.module.css';

function Icon({ kind }: { kind: 'band' | 'instagram' | 'facebook' }) {
  if (kind === 'band') return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><text x="12" y="17" textAnchor="middle" fontSize="15" fontWeight="900" fill="currentColor" fontFamily="Arial, sans-serif">b</text></svg>
  );
  if (kind === 'instagram') return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3.5" y="3.5" width="17" height="17" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.2" cy="6.8" r="1" fill="currentColor" stroke="none" /></svg>
  );
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.3h2.5l.4-2.9h-2.9V9c0-.8.3-1.4 1.5-1.4h1.5V5c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.1H8.1v2.9h2.5V21h2.9z" /></svg>
  );
}

/** 첫 화면 「협회 소식 채널」: 밴드·인스타그램·페이스북 바로가기 */
export default function SocialLinks({ headingClass }: { headingClass: string }) {
  return (
    <section className={styles.wrap} aria-labelledby="home-social-heading">
      <div className={headingClass}>
        <h2 id="home-social-heading">협회 소식 채널</h2>
      </div>
      <ul className={styles.list}>
        {SITE_SOCIAL.map((item) => (
          <li key={item.key}>
            {item.url ? (
              <a href={item.url} target="_blank" rel="noopener noreferrer" className={styles.card + ' ' + styles[item.key]}>
                <span className={styles.icon}><Icon kind={item.key} /></span>
                <span className={styles.text}><strong>{item.name}</strong><small>{item.desc}</small></span>
                <span className={styles.go} aria-hidden="true">바로가기 ›</span>
              </a>
            ) : (
              <div className={styles.card + ' ' + styles[item.key] + ' ' + styles.soon} aria-disabled="true">
                <span className={styles.icon}><Icon kind={item.key} /></span>
                <span className={styles.text}><strong>{item.name}</strong><small>{item.desc}</small></span>
                <span className={styles.go}>준비 중</span>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
