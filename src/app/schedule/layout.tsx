import { pageMetadata } from '@/lib/site';

export const metadata = pageMetadata('/schedule', '대회일정', '전북 탁구대회 일정과 요강을 한눈에. 대회별 시합 날짜, 접수 기간, 종목·부수, 시작 시간, 상금, 점심, 시합구, 참가비를 정리했습니다.');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
