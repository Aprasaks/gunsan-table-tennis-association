import { redirect } from 'next/navigation';

/** 예전 협회 업무 현황. 임원진 대시보드 하나로 합쳤다. */
export default function AdminPage() {
  redirect('/association');
}
