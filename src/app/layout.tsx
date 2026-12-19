import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import Script from 'next/script';
import SiteNavigation from './SiteNavigation';
import AuthStatus from './AuthStatus';
import VisitBeacon from './VisitBeacon';
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_TITLE, SITE_URL } from '@/lib/site';
import './globals.css';
import './readability.css';
import './sticky-footer.css';
import './notice.css';
import './board.css';
import './schedule.css';
import './admin-controls.css';
import './site-header.css';
import './association-theme.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: SITE_TITLE, template: '%s | 군산시탁구협회' },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    siteName: SITE_NAME,
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    images: [{ url: '/images/og-image.jpg', width: 1200, height: 630, alt: '2026 군산시 한마음 탁구대회 사진 모자이크' }],
  },
  twitter: { card: 'summary_large_image', title: SITE_TITLE, description: SITE_DESCRIPTION, images: ['/images/og-image.jpg'] },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
  // 구글 서치콘솔·네이버 서치어드바이저 소유확인 코드 (Vercel 환경변수로 넣는다)
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NAVER_SITE_VERIFICATION ? { 'naver-site-verification': process.env.NAVER_SITE_VERIFICATION } : undefined,
  },
};

/** 검색엔진이 '군산시탁구협회'를 하나의 단체로 알아보게 하는 구조화 데이터 */
const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SportsOrganization',
  name: SITE_NAME,
  alternateName: ['군산탁구', '군산탁구협회', '군산시 탁구협회', 'Gunsan Table Tennis Association'],
  url: SITE_URL,
  logo: SITE_URL + '/images/association-logo.png',
  sport: '탁구',
  description: SITE_DESCRIPTION,
  address: { '@type': 'PostalAddress', addressLocality: '군산시', addressRegion: '전북특별자치도', addressCountry: 'KR' },
};

function AssociationLogo() {
  return (
    <Image
      className="associationLogoImage"
      src="/images/association-logo-gtta.webp"
      alt="군산시탁구협회 로고"
      width={640}
      height={170}
      priority
    />
  );
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }} />
        {/* Google 애널리틱스 4 (속성 '군산탁구.com'). 개인정보처리방침 '방문 통계'에 적어 둠. */}
        <Script src="https://www.googletagmanager.com/gtag/js?id=G-RVR7PCH96X" strategy="afterInteractive" />
        <Script id="ga4" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','G-RVR7PCH96X');`}
        </Script>
        <a href="#main-content" className="skipToContent">본문 바로가기</a>
        <header className="siteHeader">
          <div className="utilityBar">
            <div className="siteShell utilityInner">
              <span className="utilityLabel">군산시 탁구 동호인 공식 홈페이지</span>
              <div className="utilityLinks">
                <AuthStatus />
              </div>
            </div>
          </div>

          <div className="brandArea">
            <div className="siteShell brandRow">
              <Link href="/" className="brandLogo" aria-label="군산시탁구협회 홈">
                <AssociationLogo />
              </Link>
              <div className="brandIdentity" aria-label="군산시탁구협회 홈페이지 안내">
                <span className="brandIdentityEyebrow">GUNSAN TABLE TENNIS ASSOCIATION</span>
                <strong>함께 즐기는 탁구, 함께 성장하는 군산</strong>
              </div>
            </div>
          </div>

        </header>

        <SiteNavigation />

        <main id="main-content">{children}</main>
        <VisitBeacon />

        <footer className="siteFooter">
          <div className="siteShell footerInner">
            <div className="footerBrand">
              <span className="footerEyebrow">GUNSAN TABLE TENNIS ASSOCIATION</span>
              <strong>군산시탁구협회</strong>
              <p>군산시 탁구 동호인을 위한 공지, 대회와 회원 업무를 안내합니다.</p>
            </div>
            <nav className="footerNav" aria-label="하단 메뉴">
              <Link href="/organization">협회소개</Link>
              <Link href="/notice">공지사항</Link>
              <Link href="/schedule">대회일정</Link>
              <Link href="/members">회원관리</Link>
              <Link href="/ads">광고문의</Link>
              <Link href="/privacy">개인정보 처리 안내</Link>
            </nav>
          </div>
          <div className="siteShell footerBottom">
            <span>© Gunsan Table Tennis Association</span>
            <span>군산시탁구협회</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
