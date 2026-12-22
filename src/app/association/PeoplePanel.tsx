'use client';

import { useState } from 'react';
import type { MergedPerson } from '@/lib/officeRoster';
import styles from './association.module.css';

export type PeopleFilter = '' | 'both' | 'roster' | 'site' | 'different';

const STATE_LABEL = { both: '둘 다 있음', roster: '사이트 미가입', site: '명부에 없음' } as const;
const FILTERS: Array<[PeopleFilter, string]> = [
  ['', '전체'], ['both', '둘 다 있음'], ['roster', '사이트 미가입'], ['site', '명부에 없음'], ['different', '정보 다름'],
];

function matches(person: MergedPerson, filter: PeopleFilter) {
  return !filter || (filter === 'different' ? person.differences.length > 0 : person.state === filter);
}

type Props = {
  people: MergedPerson[];
  filter: PeopleFilter;
  onFilter: (filter: PeopleFilter) => void;
  /** 연회비를 볼 수 없는 임원에게는 null */
  paidKeys: Set<string> | null;
  year: number;
};

/** 통합 명부: 클럽이 제출한 회원명부와 홈페이지 가입 명부를 한 사람 한 줄로 합쳐 본다. */
export default function PeoplePanel({ people, filter, onFilter, paidKeys, year }: Props) {
  const [club, setClub] = useState('');
  const [query, setQuery] = useState('');
  const clubs = [...new Set(people.map((person) => person.club).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
  const shown = people.filter((person) => matches(person, filter) && (!club || person.club === club) &&
    (!query.trim() || person.name.includes(query.trim())))
    .sort((a, b) => a.club.localeCompare(b.club, 'ko') || a.name.localeCompare(b.name, 'ko'));

  return <section className={styles.section}>
    <h3>통합 명부</h3>
    <p className={styles.sub}>이름과 생년월일이 같으면 한 사람으로 봅니다. 소속·부수는 클럽이 제출한 명부를 먼저 보여 줍니다.</p>
    <div className={styles.chips} role="group" aria-label="명부 상태">{FILTERS.map(([value, label]) =>
      <button key={value} type="button" aria-pressed={filter === value} onClick={() => onFilter(value)}>
        {label} <b>{people.filter((person) => matches(person, value)).length}</b>
      </button>)}</div>
    <div className={styles.toolbar}>
      <span className={styles.total}>총 <b>{shown.length}</b>명</span>
      <div className={styles.filters}>
        <select aria-label="소속" value={club} onChange={(e) => setClub(e.target.value)}>
          <option value="">전체 소속</option>{clubs.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <input type="search" aria-label="이름 검색" placeholder="이름" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
    </div>
    {shown.length === 0 ? <p className={styles.empty}>해당하는 사람이 없습니다.</p> :
      <div className={styles.tableWrap}><table className={styles.table + ' ' + styles.stack}>
        <thead><tr><th>소속</th><th>이름</th><th>생년월일</th><th>부수</th><th>연락처</th><th>명부 상태</th>{paidKeys && <th>{year} 회비</th>}</tr></thead>
        <tbody>{shown.map((person) => <tr key={person.key}>
          <td data-label="소속">{person.club || '-'}</td>
          <td className={styles.name}>{person.name}</td>
          <td data-label="생년월일">{person.birthDate || '-'}</td>
          <td data-label="부수">{person.rank.replace(/^(남|여)\s*/, '') || '-'}</td>
          <td data-label="연락처">{person.phone || '-'}</td>
          <td data-label="상태" className={person.state === 'both' ? styles.ok : styles.wait}>
            {STATE_LABEL[person.state]}
            {person.differences.map((text) => <small key={text} className={styles.difference}>{text}</small>)}
          </td>
          {paidKeys && <td data-label="회비" className={paidKeys.has(person.key) ? styles.ok : styles.no}>
            {paidKeys.has(person.key) ? '납부' : person.state === 'site' ? '-' : '미납'}</td>}
        </tr>)}</tbody>
      </table></div>}
  </section>;
}
