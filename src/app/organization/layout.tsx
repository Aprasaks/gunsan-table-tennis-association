import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/organization', '협회소개', '군산시탁구협회 회장 인사말, 임원과 조직, 협회 연혁을 소개합니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
