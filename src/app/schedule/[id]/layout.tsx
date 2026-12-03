import type { Metadata } from 'next';
import { pageMetadata } from '@/lib/site';
import { getStaticTournament } from '@/lib/staticTournaments';
import { formatDayRange } from '@/lib/tournaments';

type Props = { params: Promise<{ id: string }>; children: React.ReactNode };

export async function generateMetadata({ params }: Pick<Props, 'params'>): Promise<Metadata> {
  const { id } = await params;
  const item = getStaticTournament(id);
  if (!item) return pageMetadata('/schedule/' + id, '대회 상세', '전북 탁구대회 일정과 요강입니다.');
  const when = formatDayRange(item.eventStartDate, item.eventEndDate);
  const reg = formatDayRange(item.registrationStartDate, item.registrationEndDate);
  const description = [
    when && '시합 ' + when,
    item.venue,
    reg && '접수 ' + reg,
    '종목·시작 시간·상금·점심·시합구·참가비 정리',
  ].filter(Boolean).join(' · ');
  // 상위 '대회일정' 제목이 템플릿을 덮으므로 협회 이름을 직접 붙인다.
  return { ...pageMetadata('/schedule/' + id, item.title, description), title: { absolute: item.title + ' | 군산시탁구협회' } };
}

export default function Layout({ children }: Props) {
  return children;
}
