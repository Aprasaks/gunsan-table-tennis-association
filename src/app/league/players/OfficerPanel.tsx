'use client';

import { useEffect, useState } from 'react';
import { todayKst } from '@/lib/ads';
import { deadlineText } from '@/lib/league';
import ui from './players.module.css';

type Settings = { season: string; closesOn: string | null; closed: boolean; teamCount: number; clubCount: number };

/** 협회 임원용: 선수등록 마감일 정하기와 전체 명단 엑셀 받기 (선수등록 화면과 임원진 대시보드에서 같이 쓴다) */
export default function OfficerPanel({ onChanged }: { onChanged?: () => void }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState<'' | 'save' | 'download'>('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  function show(next: Settings) { setSettings(next); setDate(next.closesOn ?? ''); }

  useEffect(() => {
    fetch('/api/mvp/league/settings', { cache: 'no-store' }).then(async (response) => {
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message);
      show(result);
    }).catch((cause) => setError((cause instanceof Error && cause.message) || '마감일을 불러오지 못했습니다.'));
  }, []);

  async function save(closesOn: string | null) {
    const question = !closesOn ? '마감일을 없앨까요?\n다시 정할 때까지 계속 등록할 수 있습니다.'
      : closesOn < todayKst() ? '지난 날짜입니다. 저장하면 선수등록이 바로 마감됩니다.\n저장할까요?'
      : deadlineText(closesOn) + '까지 등록할 수 있게 할까요?\n그 뒤에는 팀을 만들거나 고치거나 지울 수 없습니다.';
    if (!window.confirm(question)) return;
    setBusy('save'); setMessage(''); setError('');
    try {
      const response = await fetch('/api/mvp/league/settings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ closesOn }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.message);
      show(result);
      setMessage(closesOn ? '마감일을 저장했습니다.' : '마감일을 없앴습니다.');
      onChanged?.();
    } catch (cause) {
      setError((cause instanceof Error && cause.message) || '마감일을 저장하지 못했습니다.');
    } finally { setBusy(''); }
  }

  async function download() {
    if (settings && !settings.closed && !window.confirm('아직 마감 전이라 명단이 바뀔 수 있습니다.\n지금까지 등록된 명단을 받을까요?')) return;
    setBusy('download'); setMessage(''); setError('');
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
      setError(cause instanceof Error ? cause.message : '명단을 내려받지 못했습니다.');
    } finally { setBusy(''); }
  }

  return <section className={ui.officer} aria-label="협회 임원 메뉴">
    <div className={ui.officerHead}>
      <strong>협회 임원 메뉴</strong>
      {settings && <span className={settings.closed ? ui.closedTag : ui.openTag}>
        {settings.closed ? '마감됨' : settings.closesOn ? '접수 중' : '접수 중 · 마감일 없음'}</span>}
      {settings && <span>등록된 팀 {settings.teamCount}개 · 클럽 {settings.clubCount}곳</span>}
    </div>
    <div className={ui.officerRow}>
      <label><span>선수등록 마감일</span>
        <input type="date" value={date} disabled={!settings} onChange={(event) => setDate(event.target.value)} /></label>
      <button type="button" disabled={!settings || !!busy || !date || date === settings.closesOn} onClick={() => save(date)}>
        {busy === 'save' ? '저장 중…' : '마감일 저장'}</button>
      {settings?.closesOn && <button type="button" className={ui.officerPlain} disabled={!!busy} onClick={() => save(null)}>마감일 없애기</button>}
      <button type="button" className={ui.officerDownload} disabled={!!busy} onClick={download}>
        {busy === 'download' ? '만드는 중…' : '엑셀 명단 받기'}</button>
    </div>
    <p>마감일 밤 12시까지 등록할 수 있고, 그 뒤에는 자동으로 막힙니다. 날짜를 뒤로 바꾸면 다시 열립니다.</p>
    {message && <p className={ui.officerOk} role="status">{message}</p>}
    {error && <p className={ui.officerError} role="alert">{error}</p>}
  </section>;
}
