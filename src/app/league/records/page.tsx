import Link from 'next/link';
import styles from '../league.module.css';

// 팀 전적: [클럽, 경기, 승, 패, 승률]
const teams = [
  ['웰빙탁구클럽', '8', '6', '2', '75.0%'],
  ['A클럽', '8', '5', '3', '62.5%'],
  ['B클럽', '7', '4', '3', '57.1%'],
  ['C클럽', '7', '3', '4', '42.9%'],
];

// 최근 경기 결과: [날짜, 홈 클럽, 점수, 원정 클럽]
const games = [
  ['09.10', '웰빙탁구클럽', '4 : 2', 'A클럽'],
  ['09.08', 'B클럽', '3 : 3', 'C클럽'],
  ['09.05', 'D클럽', '1 : 5', '웰빙탁구클럽'],
  ['09.03', 'A클럽', '4 : 2', 'B클럽'],
];

export default function LeagueRecordsPage() {
  return (
    <>
      <h1 className="visuallyHidden">2026 군산시 동호인리그 전적표</h1>

      <div className="siteShell pageContent">
        <Link href="/league" className={styles.back}>← 동호인리그 처음으로</Link>

        <div className="subTabs">
          <button className="active">팀 전적</button>
          <button>경기 결과</button>
          <button>선수 전적</button>
        </div>

        <table className="dataTable">
          <thead>
            <tr>
              <th>클럽</th>
              <th>경기</th>
              <th>승</th>
              <th>패</th>
              <th>승률</th>
            </tr>
          </thead>
          <tbody>
            {teams.map((team) => (
              <tr key={team[0]}>
                {team.map((value, i) => (
                  <td key={value + i}>{i === 0 ? <strong>{value}</strong> : value}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ height: 40 }} />

        <div className="sectionBar">
          <h2>최근 경기 결과</h2>
          <span>최종 등록 기준</span>
        </div>

        <div className="matchBoard">
          {games.map((game) => (
            <div className="matchBoardRow" key={game[0] + game[1]}>
              <time>{game[0]}</time>
              <strong>{game[1]}</strong>
              <b>{game[2]}</b>
              <strong>{game[3]}</strong>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
