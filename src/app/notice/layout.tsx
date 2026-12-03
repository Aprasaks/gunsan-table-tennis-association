import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/notice', '공지사항', '군산시탁구협회(군산탁구) 공지사항입니다. 대회 안내, 회원 등록, 협회 소식을 확인하세요.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
