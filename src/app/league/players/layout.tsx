import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/league/players', '동호인리그 선수등록', '군산시 탁구 동호인리그 출전 선수 등록 안내입니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
