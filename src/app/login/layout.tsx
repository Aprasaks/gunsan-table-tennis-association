import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/login', '로그인', '', { noindex: true });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
