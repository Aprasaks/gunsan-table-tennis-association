import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/members', '회원관리', '군산시탁구협회 회원등록, 회원 이적, 부수조정 신청 안내입니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
