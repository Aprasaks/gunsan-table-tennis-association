import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/profile', '내 정보', '', { noindex: true });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
