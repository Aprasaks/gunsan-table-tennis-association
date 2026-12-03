import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/privacy', '개인정보 처리 안내', '군산시탁구협회 홈페이지 개인정보 처리 안내입니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
