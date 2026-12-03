import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/admin', '관리자', '', { noindex: true });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
