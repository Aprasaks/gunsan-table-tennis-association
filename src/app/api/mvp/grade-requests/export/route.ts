import ExcelJS from 'exceljs';
import { NextResponse } from 'next/server';
import { isAssociationOfficer } from '@/lib/mvpAuth';
import { actor, db, logServerError } from '@/lib/mvpServer';
import { GRADE_KIND_LABEL, GRADE_SEASON, GRADE_STATUS_LABEL, gradeView, type GradeKind, type GradeStatus } from '@/lib/gradeAdjust';

export const runtime = 'nodejs';

/** 도 협회에 낼 일괄 신청 명단(양식 1에 옮겨 적기 쉬운 순서). 반려 건은 뺀다. */
export async function GET() {
  try {
    const current = await actor();
    if (!current || !(current.admin || isAssociationOfficer(current.user))) {
      return NextResponse.json({ message: '협회 임원만 내려받을 수 있습니다.' }, { status: 403 });
    }
    const { data, error } = await db().from('mvp_grade_requests').select('*').eq('season', GRADE_SEASON.season)
      .neq('status', 'rejected').order('club').order('member_name');
    if (error) throw error;
    const rows = (data ?? []).map(gradeView);

    const workbook = new ExcelJS.Workbook();
    workbook.creator = '군산시탁구협회';
    const sheet = workbook.addWorksheet('부수조정 신청명단');
    sheet.mergeCells('A1:L1');
    sheet.getCell('A1').value = `${GRADE_SEASON.title} 신청명단 [군산시탁구협회]`;
    sheet.getCell('A1').font = { bold: true, size: 15 };
    sheet.getCell('A1').alignment = { horizontal: 'center' };
    sheet.addRow([]);
    const header = sheet.addRow(['연번', '성명', '소속', '성별', '생년월일', '만 나이', '현재부수', '조정부수', '구분', '연락처', '조정 사유', '진행 상태']);
    header.font = { bold: true };
    header.eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFEFEF' } };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
    });
    rows.forEach((row, index) => {
      const digits = row.birthDate.replace(/\D/g, '');
      const yy = Number(digits.slice(0, 2));
      const year = digits.length === 6 ? (yy > GRADE_SEASON.baseYear % 100 ? 1900 : 2000) + yy : null;
      const phone = row.phone.replace(/\D/g, '').replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3');
      sheet.addRow([index + 1, row.memberName, row.club, row.gender, row.birthDate, year ? GRADE_SEASON.baseYear - year : '',
        row.fromRank, row.toRank, GRADE_KIND_LABEL[row.kind as GradeKind], phone, row.reason, GRADE_STATUS_LABEL[row.status as GradeStatus]]);
    });
    const widths = [6, 10, 16, 6, 10, 8, 10, 10, 26, 15, 40, 14];
    widths.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });
    for (let r = 3; r <= sheet.rowCount; r += 1) {
      sheet.getRow(r).eachCell({ includeEmpty: true }, (cell) => {
        cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
        if (r > 3) cell.alignment = { vertical: 'middle', wrapText: true };
      });
    }
    const buffer = await workbook.xlsx.writeBuffer();
    const filename = encodeURIComponent(`군산시탁구협회_${GRADE_SEASON.season}_부수조정_신청명단.xlsx`);
    return new NextResponse(buffer as ArrayBuffer, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename*=UTF-8''${filename}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (cause) {
    logServerError('[api/mvp/grade-requests/export] failed', cause);
    return NextResponse.json({ message: '명단을 만들지 못했습니다.' }, { status: 503 });
  }
}
