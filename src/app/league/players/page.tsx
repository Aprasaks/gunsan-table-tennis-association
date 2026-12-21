'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import styles from '../league.module.css';
import ui from './players.module.css';
import {
  LEAGUE_PLAYERS, LEAGUE_SUBS, teamName,
  type LeagueGender, type LeagueRosterMember, type LeagueTeam,
} from '@/lib/league';
import { canReviewAssociation, refreshCurrentUser } from '@/lib/mvpAuth';

type LoadState =
  | { kind: 'loading' }
  | { kind: 'login' }
  | { kind: 'blocked'; message: string }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; season: string; club: string; rosterExists: boolean; roster: LeagueRosterMember[]; teams: LeagueTeam[] };

type Editor = {
  id: string | null; // null이면 새 팀
  gender: LeagueGender;
  name: string;
  coachRowId: string;
  starters: string[]; // 6칸
  subs: string[]; // 2칸
};

const GENDER_LABEL: Record<LeagueGender, string> = { 남: '남자부', 여: '여자부' };
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

function memberLabel(member: LeagueRosterMember) {
  const rank = member.rank.replace(/^[남여]\s*/, '');
  return member.name + ' (' + [rank, member.birthYear ? member.birthYear + '년생' : ''].filter(Boolean).join(', ') + ')';
}

export default function LeaguePlayersPage() {
  const [state, setState] = useState<LoadState>({ kind: 'loading' });
  const [gender, setGender] = useState<LeagueGender>('남');
  const [editor, setEditor] = useState<Editor | null>(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  // 협회 임원(관리자 포함)에게만 전체 명단 엑셀 받기를 보여 준다
  const [officer, setOfficer] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  async function load() {
    const response = await fetch('/api/mvp/league/teams', { cache: 'no-store' }).catch(() => null);
    if (!response) { setState({ kind: 'error', message: '선수등록 내역을 불러오지 못했습니다.' }); return; }
    const result = await response.json().catch(() => ({}));
    if (response.status === 401) { setState({ kind: 'login' }); return; }
    if (response.status === 403) { setState({ kind: 'blocked', message: result.message ?? '선수등록을 이용할 수 없습니다.' }); return; }
    if (!response.ok) { setState({ kind: 'error', message: result.message ?? '선수등록 내역을 불러오지 못했습니다.' }); return; }
    setState({ kind: 'ready', ...result });
  }

  useEffect(() => {
    load();
    refreshCurrentUser().then((user) => setOfficer(canReviewAssociation(user))).catch(() => {});
  }, []);

  async function downloadExcel() {
    setDownloading(true); setDownloadError('');
    try {
      const response = await fetch('/api/mvp/league/teams/export', { cache: 'no-store' });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).message ?? '명단을 내려받지 못했습니다.');
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const name = decodeURIComponent(disposition.match(/filename\*=UTF-8''([^;]+)/)?.[1] ?? '동호인리그_선수등록명단.xlsx');
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = name;
      document.body.appendChild(anchor); anchor.click(); anchor.remove(); URL.revokeObjectURL(url);
    } catch (cause) {
      setDownloadError(cause instanceof Error ? cause.message : '명단을 내려받지 못했습니다.');
    } finally { setDownloading(false); }
  }

  const ready = state.kind === 'ready' ? state : null;
  const teamsOfGender = (ready?.teams ?? []).filter((team) => team.gender === gender);

  // 다른 팀에 들어가 있는 사람: rowId → 팀 이름 (지금 고치는 팀은 뺀다)
  const takenAsPlayer = useMemo(() => {
    const map = new Map<string, string>();
    for (const team of ready?.teams ?? []) {
      if (team.id === editor?.id) continue;
      for (const player of team.players) map.set(player.rowId, team.name);
    }
    return map;
  }, [ready, editor?.id]);
  const coachRowIds = useMemo(() => {
    const set = new Set<string>();
    for (const team of ready?.teams ?? []) if (team.id !== editor?.id) set.add(team.coachRowId);
    return set;
  }, [ready, editor?.id]);

  function nextLetter(target: LeagueGender) {
    const used = new Set((ready?.teams ?? []).filter((team) => team.gender === target).map((team) => team.letter));
    return LETTERS.find((letter) => !used.has(letter)) ?? '';
  }

  function openNew() {
    if (!ready) return;
    setMessage(''); setError('');
    setEditor({
      id: null, gender, name: teamName(ready.club, nextLetter(gender)), coachRowId: '',
      starters: Array(LEAGUE_PLAYERS).fill(''), subs: Array(LEAGUE_SUBS).fill(''),
    });
  }

  function openEdit(team: LeagueTeam) {
    setMessage(''); setError('');
    const starters = team.players.filter((player) => player.role === '선수').map((player) => player.rowId);
    const subs = team.players.filter((player) => player.role === '후보').map((player) => player.rowId);
    setEditor({
      id: team.id, gender: team.gender, name: team.name, coachRowId: team.coachRowId,
      starters: [...starters, ...Array(LEAGUE_PLAYERS).fill('')].slice(0, LEAGUE_PLAYERS),
      subs: [...subs, ...Array(LEAGUE_SUBS).fill('')].slice(0, LEAGUE_SUBS),
    });
  }

  async function removeTeam(team: LeagueTeam) {
    if (!confirm(team.name + ' 팀을 지울까요? 등록한 선수 명단도 함께 지워집니다.')) return;
    setMessage(''); setError('');
    const response = await fetch('/api/mvp/league/teams?id=' + team.id, { method: 'DELETE' }).catch(() => null);
    const result = await response?.json().catch(() => ({})) ?? {};
    if (!response?.ok) { setError(result.message ?? '팀을 지우지 못했습니다.'); return; }
    if (ready) setState({ ...ready, teams: result.teams });
    setMessage(team.name + ' 팀을 지웠습니다.');
  }

  async function save() {
    if (!editor || saving) return;
    setError('');
    if (!editor.coachRowId) { setError('감독을 골라주세요.'); return; }
    if (editor.starters.some((rowId) => !rowId)) { setError(`출전 선수 ${LEAGUE_PLAYERS}명을 모두 골라주세요.`); return; }
    const players = [
      ...editor.starters.map((rowId) => ({ rowId, role: '선수' })),
      ...editor.subs.filter(Boolean).map((rowId) => ({ rowId, role: '후보' })),
    ];
    setSaving(true);
    const response = await fetch('/api/mvp/league/teams', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: editor.id, gender: editor.gender, coachRowId: editor.coachRowId, players }),
    }).catch(() => null);
    const result = await response?.json().catch(() => ({})) ?? {};
    setSaving(false);
    if (!response?.ok) { setError(result.message ?? '팀을 저장하지 못했습니다.'); return; }
    if (ready) setState({ ...ready, teams: result.teams });
    setEditor(null);
    setMessage(result.name + ' 팀을 저장했습니다.');
  }

  /** 선수 칸 하나의 고를 수 있는 사람들 */
  function playerOptions(current: string) {
    if (!editor || !ready) return [];
    const chosen = new Set([...editor.starters, ...editor.subs].filter((rowId) => rowId && rowId !== current));
    return ready.roster.filter((member) => member.gender === editor.gender).map((member) => {
      const otherTeam = takenAsPlayer.get(member.rowId);
      const reason = otherTeam ? otherTeam + ' 등록됨'
        : coachRowIds.has(member.rowId) || member.rowId === editor.coachRowId ? '감독'
        : chosen.has(member.rowId) ? '이 팀에 선택됨' : '';
      return { member, reason };
    });
  }

  function setSlot(kind: 'starters' | 'subs', index: number, rowId: string) {
    if (!editor) return;
    const next = [...editor[kind]];
    next[index] = rowId;
    setEditor({ ...editor, [kind]: next });
  }

  function slotSelect(kind: 'starters' | 'subs', index: number) {
    if (!editor) return null;
    const value = editor[kind][index];
    const label = kind === 'starters' ? `선수 ${index + 1}` : `후보 ${index + 1}`;
    return (
      <label className={ui.slot} key={kind + index}>
        <span>{label}{kind === 'subs' && <small> (선택)</small>}</span>
        <select value={value} onChange={(e) => setSlot(kind, index, e.target.value)}>
          <option value="">{kind === 'starters' ? '선수를 고르세요' : '없음'}</option>
          {playerOptions(value).map(({ member, reason }) => (
            <option key={member.rowId} value={member.rowId} disabled={Boolean(reason)}>
              {memberLabel(member)}{reason ? ' — ' + reason : ''}
            </option>
          ))}
        </select>
      </label>
    );
  }

  return (
    <>
      <h1 className="visuallyHidden">동호인리그 선수등록</h1>
      <div className="siteShell pageContent">
        <Link href="/league" className={styles.back}>← 동호인리그 처음으로</Link>

        {officer && (
          <div className={ui.officerBar}>
            <div>
              <strong>협회 임원 메뉴</strong>
              <span>전체 클럽의 선수등록 명단을 엑셀로 받습니다. (임시 양식)</span>
            </div>
            <button type="button" onClick={downloadExcel} disabled={downloading}>{downloading ? '만드는 중…' : '엑셀 명단 받기'}</button>
            {downloadError && <p role="alert">{downloadError}</p>}
          </div>
        )}

        {state.kind === 'loading' && <p className={ui.status} role="status">불러오는 중입니다…</p>}
        {state.kind === 'login' && (
          <div className={styles.ready}>
            <strong>로그인이 필요합니다</strong>
            선수등록은 우리 클럽 회원으로 로그인해야 할 수 있습니다.
            <p><Link href="/login" className={ui.primary}>로그인하러 가기</Link></p>
          </div>
        )}
        {((state.kind === 'blocked' && !officer) || state.kind === 'error') && (
          <div className={styles.ready}><strong>선수등록을 이용할 수 없습니다</strong>{state.message}</div>
        )}

        {ready && (
          <>
            <header className={ui.head}>
              <div>
                <span className={ui.season}>{ready.season} 동호인리그 선수등록</span>
                <h2>{ready.club}</h2>
              </div>
              <ul className={ui.rules}>
                <li>출전 {LEAGUE_PLAYERS}명 · 후보 {LEAGUE_SUBS}명까지</li>
                <li>선수·후보는 한 팀에만</li>
                <li>감독은 여러 팀 겸임 가능 (선수로는 못 뜀)</li>
              </ul>
            </header>

            {!ready.rosterExists && (
              <p className={ui.warn}>아직 {ready.club} 회원명부가 없습니다. 회장·총무가 회원관리 → 회원등록에서 명단을 먼저 올려야 선수를 고를 수 있습니다.</p>
            )}
            {message && <p className={ui.ok} role="status">{message}</p>}
            {error && !editor && <p className={ui.warn} role="alert">{error}</p>}

            {!editor && (
              <>
                <div className={ui.tabs} role="tablist" aria-label="남자부·여자부">
                  {(['남', '여'] as LeagueGender[]).map((value) => (
                    <button key={value} type="button" role="tab" aria-selected={gender === value}
                      className={gender === value ? ui.tabActive : ''} onClick={() => setGender(value)}>
                      {GENDER_LABEL[value]} <small>{ready.teams.filter((team) => team.gender === value).length}팀</small>
                    </button>
                  ))}
                </div>

                <div className={ui.teamGrid}>
                  {teamsOfGender.map((team) => (
                    <article className={ui.team} key={team.id}>
                      <header>
                        <h3>{team.name}</h3>
                        <span>감독 <b>{team.coachName}</b></span>
                      </header>
                      <ol>
                        {team.players.filter((player) => player.role === '선수').map((player) => (
                          <li key={player.rowId}>{player.name} <em>{player.rank.replace(/^[남여]\s*/, '')}</em></li>
                        ))}
                      </ol>
                      {team.players.some((player) => player.role === '후보') && (
                        <p className={ui.subs}>후보 · {team.players.filter((player) => player.role === '후보').map((player) => player.name).join(', ')}</p>
                      )}
                      {team.canEdit && (
                        <div className={ui.teamActions}>
                          <button type="button" onClick={() => openEdit(team)}>수정</button>
                          <button type="button" className={ui.danger} onClick={() => removeTeam(team)}>삭제</button>
                        </div>
                      )}
                    </article>
                  ))}
                  <button type="button" className={ui.newTeam} onClick={openNew} disabled={!ready.rosterExists || !nextLetter(gender)}>
                    <b>＋</b>
                    <span>새 팀 만들기</span>
                    <small>{teamName(ready.club, nextLetter(gender))} · {GENDER_LABEL[gender]}</small>
                  </button>
                </div>
              </>
            )}

            {editor && (
              <section className={ui.editor} aria-labelledby="team-editor-title">
                <h3 id="team-editor-title">{editor.name} <small>{GENDER_LABEL[editor.gender]} · {editor.id ? '수정' : '새 팀'}</small></h3>
                {error && <p className={ui.warn} role="alert">{error}</p>}

                <label className={ui.slot}>
                  <span>감독</span>
                  <select value={editor.coachRowId} onChange={(e) => setEditor({ ...editor, coachRowId: e.target.value })}>
                    <option value="">감독을 고르세요</option>
                    {ready.roster.map((member) => {
                      const otherTeam = takenAsPlayer.get(member.rowId);
                      const inThisTeam = [...editor.starters, ...editor.subs].includes(member.rowId);
                      const reason = otherTeam ? otherTeam + ' 선수' : inThisTeam ? '이 팀 선수' : '';
                      return <option key={member.rowId} value={member.rowId} disabled={Boolean(reason)}>{memberLabel(member)}{reason ? ' — ' + reason : ''}</option>;
                    })}
                  </select>
                </label>

                <h4>출전 선수 <small>{LEAGUE_PLAYERS}명 모두</small></h4>
                <div className={ui.slots}>{editor.starters.map((_, index) => slotSelect('starters', index))}</div>

                <h4>후보 <small>최대 {LEAGUE_SUBS}명, 없어도 됩니다</small></h4>
                <div className={ui.slots}>{editor.subs.map((_, index) => slotSelect('subs', index))}</div>

                <p className={ui.hint}>회원명부({ready.club})에 있는 {editor.gender === '남' ? '남자' : '여자'} 회원만 나옵니다. 회색 이름은 이미 다른 팀에 들어갔거나 감독인 사람입니다.</p>

                <div className={ui.editorActions}>
                  <button type="button" onClick={() => { setEditor(null); setError(''); }}>취소</button>
                  <button type="button" className={ui.primary} onClick={save} disabled={saving}>{saving ? '저장 중…' : '팀 저장하기'}</button>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </>
  );
}

