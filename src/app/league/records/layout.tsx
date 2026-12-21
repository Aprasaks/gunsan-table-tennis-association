import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/league/records', '동호인리그 전적표', '군산시 탁구 동호인리그 팀 전적과 경기 결과입니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
