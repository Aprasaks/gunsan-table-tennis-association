// 배포 후 실행: 사이트맵의 모든 주소를 IndexNow(네이버·Bing 등)에 "새로 바뀌었다"고 알린다.
// 사용법: node scripts/indexnow.mjs            → 사이트맵 전체
//         node scripts/indexnow.mjs /notice/12 → 지정한 주소만
import { readdirSync } from 'node:fs';

const HOST = 'xn--2e0bh898lcfp.com'; // 군산탁구.com
const SITE = 'https://' + HOST;
const keyFile = readdirSync(new URL('../public/', import.meta.url)).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error('public/ 에 IndexNow 키 파일이 없습니다.');
const key = keyFile.replace('.txt', '');

let urls = process.argv.slice(2).map((p) => (p.startsWith('http') ? p : SITE + p));
if (!urls.length) {
  const xml = await (await fetch(SITE + '/sitemap.xml')).text();
  urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
}

for (const endpoint of ['https://api.indexnow.org/indexnow', 'https://searchadvisor.naver.com/indexnow']) {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: HOST, key, keyLocation: SITE + '/' + keyFile, urlList: urls }),
  });
  console.log(endpoint, res.status, urls.length + '개');
}
