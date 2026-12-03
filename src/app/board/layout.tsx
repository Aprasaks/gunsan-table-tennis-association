import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/board', '게시판', '군산 탁구 동호인 자유게시판입니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
