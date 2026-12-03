import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/signup', '회원가입', '', { noindex: true });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
