'use client';

import { useState } from 'react';
import type { MvpUser } from '@/lib/mvpAuth';
import styles from './system.module.css';

/**
 * 같은 클럽 안에서 이름이 겹칠 때만 구분할 정보를 붙인다.
 * 이름 → 성별 → 부수 → 전화 뒷자리 순서로, 구분이 되면 거기서 멈춘다.
 */
export function memberLabels(members: MvpUser[]) {
  const steps: Array<(member: MvpUser) => string> = [
    (member) => member.gender || '성별 없음',
    (member) => (member.rank ?? '').replace(/^(남|여)\s*/, '') || '부수 없음',
    (member) => '전화 끝 ' + member.phone.slice(-4),
  ];
  const labels = new Map(members.map((member) => [member.id, { name: member.name, extra: [] as string[] }]));
  const text = (id: string) => {
    const label = labels.get(id)!;
    return label.name + (label.extra.length ? ' (' + label.extra.join(' · ') + ')' : '');
  };
  for (const step of steps) {
    const counts = new Map<string, number>();
    for (const member of members) counts.set(text(member.id), (counts.get(text(member.id)) ?? 0) + 1);
    const same = members.filter((member) => counts.get(text(member.id))! > 1);
    for (const member of same) labels.get(member.id)!.extra.push(step(member));
  }
  return new Map(members.map((member) => [member.id, text(member.id)]));
}

type Props = {
  /** 고를 수 있는 가입 계정 */
  members: MvpUser[];
  purpose: string;
  button: string;
  danger?: boolean;
  disabled: boolean;
  note?: (member: MvpUser) => string;
  onPick: (member: MvpUser) => Promise<boolean>;
};

/** 클럽을 고르고 → 그 클럽의 가입 계정 이름을 고른다. */
export default function MemberPicker({ members, purpose, button, danger, disabled, note, onPick }: Props) {
  const [club, setClub] = useState('');
  const [memberId, setMemberId] = useState('');
  const clubs = [...new Set(members.map((member) => member.club))].sort((a, b) => a.localeCompare(b, 'ko'));
  const own = members.filter((member) => member.club === club).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const labels = memberLabels(own);
  const picked = own.find((member) => member.id === memberId);

  return <div className={styles.picker}>
    <select aria-label={purpose + ' 클럽'} value={clubs.includes(club) ? club : ''} disabled={disabled}
      onChange={(event) => { setClub(event.target.value); setMemberId(''); }}>
      <option value="">클럽 선택</option>
      {clubs.map((name) => <option key={name} value={name}>{name}</option>)}
    </select>
    <select aria-label={purpose + ' 이름'} value={picked ? memberId : ''} disabled={disabled || !own.length}
      onChange={(event) => setMemberId(event.target.value)}>
      <option value="">이름 선택</option>
      {own.map((member) => {
        const extra = note?.(member);
        return <option key={member.id} value={member.id}>{labels.get(member.id)}{extra ? ' - ' + extra : ''}</option>;
      })}
    </select>
    <button type="button" className={danger ? styles.dangerButton : styles.saveButton} disabled={disabled || !picked}
      onClick={async () => { if (picked && await onPick(picked)) { setClub(''); setMemberId(''); } }}>{button}</button>
  </div>;
}
