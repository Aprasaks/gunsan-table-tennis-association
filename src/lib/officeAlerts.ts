/** 임원 알림 이력 한 줄 (화면과 API가 함께 쓰는 모양) */
export type OfficeAlertGroup = 'position' | 'write' | 'transfer' | 'ad' | 'hope';
export type OfficeAlert = {
  id: string;
  group: OfficeAlertGroup;
  title: string;
  detail: string;
  createdAt: string;
  /** waiting 아직 처리 전, done 처리했거나 취소됨, '' 처리할 것이 없는 소식 */
  status: 'waiting' | 'done' | '';
  /** 처리 전일 때, 보고 있는 임원이 처리하러 갈 화면. 권한이 없으면 빈 값 */
  workUrl: string;
};
