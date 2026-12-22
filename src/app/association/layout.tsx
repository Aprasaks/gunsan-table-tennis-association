import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/association', '임원진 대시보드', '협회 임원진 전용 관리 화면', { noindex: true });

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
