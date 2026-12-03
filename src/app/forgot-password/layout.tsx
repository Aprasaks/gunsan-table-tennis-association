import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/forgot-password', '비밀번호 찾기', '', { noindex: true });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
