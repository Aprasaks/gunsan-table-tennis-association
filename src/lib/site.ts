/** 사이트 기본 정보. 검색엔진·공유 미리보기·sitemap이 모두 이 값을 쓴다. */
export const SITE_URL = 'https://xn--2e0bh898lcfp.com'; // 군산탁구.com
export const SITE_NAME = '군산시탁구협회';
export const SITE_TITLE = '군산시탁구협회 | 군산탁구 공식 홈페이지';
export const SITE_DESCRIPTION =
  '군산시탁구협회(군산탁구) 공식 홈페이지입니다. 군산 탁구 동호인을 위한 공지사항, 전북 탁구대회 일정과 요강, 동호인리그·디비전리그, 회원등록과 이적을 안내합니다.';
export const SITE_KEYWORDS = [
  '군산시탁구협회', '군산탁구', '군산 탁구', '군산탁구협회', '군산시 탁구협회', '군산 탁구장', '군산 탁구 동호회', '군산 탁구클럽',
  '전북 탁구대회', '전라북도 탁구협회', '탁구대회 일정', '탁구대회 요강', '동호인 탁구대회', '생활체육 탁구',
];

/** 각 메뉴 페이지의 제목·설명·대표주소를 한 번에 만든다. */
export function pageMetadata(path: string, title: string, description: string, opts: { noindex?: boolean } = {}) {
  return {
    // 하위 페이지(/members/grade 등)에서도 「| 군산시탁구협회」가 붙도록 완성된 제목을 쓴다
    title: { absolute: title + ' | ' + SITE_NAME },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website' as const,
      locale: 'ko_KR',
      siteName: SITE_NAME,
      url: path,
      title: title + ' | ' + SITE_NAME,
      description,
      images: [{ url: '/images/og-image.jpg', width: 1200, height: 630 }],
    },
    ...(opts.noindex ? { robots: { index: false, follow: false } } : {}),
  };
}

/** 협회 SNS 주소. 비워 둔 곳은 첫 화면에 「준비 중」으로 나온다. */
export const SITE_SOCIAL: { key: 'band' | 'instagram' | 'facebook'; name: string; url: string; desc: string }[] = [
  { key: 'band', name: '밴드', url: 'https://www.band.us/band/82687308', desc: '대회·모임 소식' },
  { key: 'instagram', name: '인스타그램', url: 'https://www.instagram.com/gunsan_pingpong/', desc: '대회 사진·영상' },
  { key: 'facebook', name: '페이스북', url: 'https://www.facebook.com/groups/886644458775415/', desc: '협회 그룹' },
];
