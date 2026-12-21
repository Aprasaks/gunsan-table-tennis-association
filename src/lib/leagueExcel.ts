import ExcelJS from 'exceljs';
import { LEAGUE_SEASON } from '@/lib/league';

/**
 * 동호인리그 선수등록 명단 엑셀 (협회 임원용).
 * ※ 지금은 임시 양식이다. 협회가 정식 양식을 주면 이 파일만 고치면 된다.
 *   (API·화면은 buildLeagueWorkbook 이 돌려주는 파일을 그대로 내려준다)
 */

export type LeagueExportPlayer = {
  name: string;
  birthDate: string; // 6자리 (900101)
  rank: string; // '남 3부'
  role: '선수' | '후보';
  slot: number;
};

export type LeagueExportTeam = {
  club: string;
  gender: '남' | '여';
  letter: string;
  name: string; // 시티A
  coachName: string;
  players: LeagueExportPlayer[];
};

const DIVISIONS: { gender: '남' | '여'; sheet: string }[] = [
  { gender: '남', sheet: '남자부' },
  { gender: '여', sheet: '여자부' },
];

const HEADERS = ['연번', '클럽', '팀명', '감독', '구분', '번호', '성명', '생년월일', '부수'];
const WIDTHS = [6, 16, 12, 10, 7, 6, 10, 10, 9];
const thin = { style: 'thin' } as const;

export async function buildLeagueWorkbook(teams: LeagueExportTeam[]) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = '군산시탁구협회';

  for (const division of DIVISIONS) {
    const sheet = workbook.addWorksheet(division.sheet);
    const lastCol = String.fromCharCode(64 + HEADERS.length);
    sheet.mergeCells(`A1:${lastCol}1`);
    const title = sheet.getCell('A1');
    title.value = `${LEAGUE_SEASON} 군산시 동호인리그 선수등록 명단 (${division.sheet})`;
    title.font = { name: '맑은 고딕', bold: true, size: 15 };
    title.alignment = { horizontal: 'center' };
    sheet.addRow([]);

    const header = sheet.addRow(HEADERS);
    header.eachCell((cell) => {
      cell.font = { name: '맑은 고딕', bold: true };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD9E1F2' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });

    let no = 0;
    const divisionTeams = teams.filter((team) => team.gender === division.gender);
    for (const team of divisionTeams) {
      const players = [...team.players].sort((a, b) => (a.role === b.role ? a.slot - b.slot : a.role === '선수' ? -1 : 1));
      let starter = 0;
      let sub = 0;
      for (const player of players) {
        no += 1;
        const number = player.role === '선수' ? ++starter : ++sub;
        const row = sheet.addRow([no, team.club, team.name, team.coachName, player.role, number, player.name,
          player.birthDate, player.rank.replace(/^[남여]\s*/, '')]);
        if (player.role === '후보') {
          row.eachCell((cell) => { cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } }; });
        }
      }
    }
    if (!divisionTeams.length) sheet.addRow(['', '등록된 팀이 없습니다.']);

    WIDTHS.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
    for (let r = 3; r <= sheet.rowCount; r += 1) {
      sheet.getRow(r).eachCell({ includeEmpty: true }, (cell) => {
        cell.border = { top: thin, left: thin, bottom: thin, right: thin };
        if (r > 3) {
          cell.font = { name: '맑은 고딕', ...(cell.font ?? {}) };
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
        }
      });
    }
    sheet.views = [{ state: 'frozen', ySplit: 3 }];
  }

  return workbook.xlsx.writeBuffer();
}

export function leagueExportFilename() {
  return `군산시탁구협회_${LEAGUE_SEASON}_동호인리그_선수등록명단.xlsx`;
}
