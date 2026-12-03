import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/members', '회원등록 · 이적', '군산시탁구협회 회원 등록과 클럽 이적 신청 안내입니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
