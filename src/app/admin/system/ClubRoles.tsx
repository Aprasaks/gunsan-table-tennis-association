'use client';

import { clubPermissionLabels, type MvpUser } from '@/lib/mvpAuth';
import { memberLabels } from './MemberPicker';
import styles from './system.module.css';

export type ClubRole = '회장' | '총무';
const ROLES: ClubRole[] = ['회장', '총무'];

type Props = {
  clubs: string[];
  /** 활동 중인 가입 계정 */
  members: MvpUser[];
  disabled: boolean;
  onChange: (club: string, role: ClubRole, holders: MvpUser[], next: MvpUser | null) => void;
};

/** 동호회 전체를 한 줄씩 보여 주고 회장·총무를 그 자리에서 고른다. */
export default function ClubRoles({ clubs, members, disabled, onChange }: Props) {
  // 가입한 회원이 있어 바로 고를 수 있는 동호회를 위에 둔다
  const joined = new Set(members.map((member) => member.club));
  const ordered = [...clubs].sort((a, b) => Number(joined.has(b)) - Number(joined.has(a)));

  return <table className={styles.clubTable}>
    <thead><tr><th>동호회</th>{ROLES.map((role) => <th key={role}>{role}<small>{clubPermissionLabels(role, '').join(' · ')}</small></th>)}</tr></thead>
    <tbody>{ordered.map((club) => {
      const own = members.filter((member) => member.club === club).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
      const labels = memberLabels(own);
      return <tr key={club}>
        <td className={styles.primaryCell}>{club}<small>{own.length ? '가입 ' + own.length + '명' : '가입한 회원 없음'}</small></td>
        {ROLES.map((role) => {
          const holders = own.filter((member) => member.position === role);
          return <td key={role} data-label={role}>
            <select aria-label={club + ' ' + role} disabled={disabled || !own.length}
              className={holders.length ? styles.assigned : undefined}
              value={holders.length > 1 ? 'many' : holders[0]?.id ?? ''}
              onChange={(event) => onChange(club, role, holders, own.find((member) => member.id === event.target.value) ?? null)}>
              <option value="">미지정</option>
              {holders.length > 1 && <option value="many" disabled>{holders.length}명 - 1명만 골라주세요</option>}
              {own.filter((member) => member.signupStatus !== 'rejected' || member.position === role).map((member) => {
                const note = [member.position !== '회원' && member.position !== role && '현재 ' + member.position,
                  member.signupStatus === 'pending' && '가입 승인 대기'].filter(Boolean).join(', ');
                return <option key={member.id} value={member.id}>{labels.get(member.id)}{note ? ' - ' + note : ''}</option>;
              })}
            </select>
            {holders.length > 1 && <small className={styles.many}>{holders.map((member) => labels.get(member.id)).join(', ')}</small>}
          </td>;
        })}
      </tr>;
    })}</tbody>
  </table>;
}
