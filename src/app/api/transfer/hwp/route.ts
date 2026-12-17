import { secretarySignature } from '@/lib/secretarySignature';
import { NextRequest, NextResponse } from 'next/server';
import { DocumentBuilder, FillKind, LineStyle, LineWidth, save, type BorderLine } from 'js-hwp';
import { actor, db, sameOrigin } from '@/lib/mvpServer';
import { isAssociationOfficer } from '@/lib/mvpAuth';
import { transferView } from '@/app/api/mvp/transfers/route';

type TransferPayload = {
  id: string;
  memberName: string;
  gender: '남' | '여';
  rank: string;
  phone: string;
  fromClub: string;
  toClub: string;
  sourceChairName: string;
  sourceChairSignatureDataUrl: string;
  requestDate: string;
};

type HwpRequest = { kind: 'consent' | 'application'; requestId: string };

function rankText(rank: string) { return rank.replace(/^(남|여)\s*/, '').replace(/부$/, '') || '-'; }

function phoneText(phone: string) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 11) return digits.replace(/(\d{3})(\d{4})(\d{4})/, '$1-$2-$3');
  if (digits.length === 10) return digits.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
  return phone;
}

function dateParts(value: string) {
  const parts = value.split('-');
  return { year: parts[0] || '', month: String(Number(parts[1] || '0')), day: String(Number(parts[2] || '0')) };
}

function signatureBytes(dataUrl: string) {
  const base64 = dataUrl.split(',')[1];
  return base64 ? new Uint8Array(Buffer.from(base64, 'base64')) : null;
}

const COLUMNS = ['성명', '성별', '부수', '기존동호회(클럽)', '이적동호회(클럽)', '연락처'];
const COLUMN_WIDTHS = ['18mm', '14mm', '14mm', '36mm', '36mm', '42mm'];

/** 선수 표: 머리글은 회색 바탕·굵게, 모든 칸 가운데 정렬, 칸 안쪽 여백 */
function playerTable(builder: DocumentBuilder, request: TransferPayload, blankRows: number, rowHeight: string) {
  const line = (width: LineWidth): BorderLine => ({ style: LineStyle.Solid, width, color: { r: 0, g: 0, b: 0, unknown: 0 } });
  const thin = line(LineWidth.W0_12mm);
  const bold = line(LineWidth.W0_4mm);
  const fillId = (top: BorderLine, bottom: BorderLine, shaded: boolean) => builder.resources.borderFill({
    left: thin, right: thin, top, bottom,
    fill: shaded ? { kind: FillKind.Color, background: { r: 228, g: 232, b: 237, unknown: 0 } } : { kind: FillKind.None },
  });
  const headerFill = fillId(bold, bold, true);
  const bodyFill = fillId(thin, thin, false);
  const lastFill = fillId(thin, bold, false);
  const member = [request.memberName, request.gender, rankText(request.rank), request.fromClub, request.toClub, phoneText(request.phone)];
  const rows = [COLUMNS, member, ...Array.from({ length: blankRows }, () => COLUMNS.map(() => ''))];
  const center = { align: 'center' as const };
  builder.table(rows, {
    header: true, width: '160mm', columnWidths: COLUMN_WIDTHS, rowHeight,
    cellMargins: { left: 425, right: 425, top: 141, bottom: 141 },
  }, (table) => {
    rows.forEach((values, row) => values.forEach((value, col) => {
      table.cell(row, col, value, {
        style: center,
        text: row === 0 ? { bold: true } : row === 1 ? { size: 10.5 } : undefined,
        borderFillId: row === 0 ? headerFill : row === rows.length - 1 ? lastFill : bodyFill,
      });
    }));
  });
}

/** 서명 그림을 "(인)" 바로 앞, 같은 줄에 넣는다. 서명이 없으면 글자만 둔다. */
function signLine(builder: DocumentBuilder, label: string, dataUrl: string, size: { width: string; height: string }, spaceAfter: string) {
  const marker = '\u2063SIGN\u2063';
  builder.paragraph(label + '   ' + marker + '   (인)', { align: 'right', spaceAfter });
  const bytes = signatureBytes(dataUrl);
  if (!bytes) return;
  builder.image(bytes, { format: 'png', ...size, alt: label + ' 서명' });
}

/** signLine이 남긴 표시 자리에 바로 다음 문단의 서명 그림을 옮겨 넣는다. */
function placeSignatures(doc: ReturnType<DocumentBuilder['build']>) {
  const marker = '\u2063SIGN\u2063';
  const paragraphs = doc.sections[0].paragraphs;
  // 표 칸 안쪽 여백을 칸마다도 적어 둔다 (표 기본값만 두면 0으로 보이는 경우가 있다).
  for (const paragraph of paragraphs) for (const run of paragraph.runs) for (const item of run.items) {
    if (item.type !== 'table') continue;
    for (const row of item.rows) for (const cell of row.cells) cell.margins = { ...item.cellMargins };
  }
  for (let index = 0; index < paragraphs.length; index += 1) {
    const paragraph = paragraphs[index];
    for (const run of paragraph.runs) {
      const at = run.items.findIndex((item) => item.type === 'text' && item.value.includes(marker));
      if (at < 0) continue;
      const textItem = run.items[at] as { type: 'text'; value: string };
      const [before, after] = textItem.value.split(marker);
      const next = paragraphs[index + 1];
      const picture = next?.runs.length === 1 && next.runs[0].items.length === 1 && next.runs[0].items[0].type === 'picture' ? next.runs[0].items[0] : null;
      const replacement: typeof run.items = [{ ...textItem, value: before }];
      if (picture) { replacement.push(picture); paragraphs.splice(index + 1, 1); }
      replacement.push({ ...textItem, value: picture ? after : after.trimStart() === '(인)' ? '      (인)' : after });
      run.items.splice(at, 1, ...replacement);
    }
  }
  return doc;
}

function buildConsent(request: TransferPayload) {
  const date = dateParts(request.requestDate);
  const builder = new DocumentBuilder().meta({ title: request.memberName + ' 이적동의서', author: '군산시탁구협회' }).page({ paper: 'A4', margins: { left: '25mm', right: '25mm', top: '24mm', bottom: '24mm' } }).defaultTextStyle({ size: 10, font: '맑은 고딕' });

  builder.paragraph((p) => p.bold('동호회(클럽) 이적동의서', { size: 20 }), { align: 'center', spaceAfter: '9mm' });
  playerTable(builder, request, 8, '8mm');
  builder.paragraph('상기와 같이 동호회 이적(소속변경)을 동의 합니다.', { align: 'center', spaceBefore: '12mm', spaceAfter: '8mm' });
  builder.paragraph((p) => p.text(date.year + '년   ' + date.month + '월   ' + date.day + '일', { size: 11 }), { align: 'center', spaceAfter: '10mm' });
  signLine(builder, '클럽 회장   ' + request.sourceChairName, request.sourceChairSignatureDataUrl, { width: '30mm', height: '11mm' }, '2mm');
  builder.paragraph((p) => p.bold('군 산 시 탁 구 협 회 귀중', { size: 13 }), { align: 'center', spaceBefore: '16mm' });
  return save(placeSignatures(builder.build()), 'hwp');
}

function buildApplication(request: TransferPayload, secretary: { name: string; signatureDataUrl: string }) {
  const date = dateParts(request.requestDate);
  const builder = new DocumentBuilder().meta({ title: request.memberName + ' 이적 소속변경 신청서', author: '군산시탁구협회' }).page({ paper: 'A4', margins: { left: '25mm', right: '25mm', top: '20mm', bottom: '20mm' } }).defaultTextStyle({ size: 9.5, font: '맑은 고딕' });

  builder.paragraph((p) => p.bold('동호회(클럽) 이적, 소속변경 신청서', { size: 18 }), { align: 'center', spaceAfter: '8mm' });
  playerTable(builder, request, 4, '7.5mm');

  const rule = { marginLeft: '3mm', lineHeight: 150 };
  builder.paragraph((p) => p.bold('[주의사항]', { size: 10 }), { spaceBefore: '8mm', spaceAfter: '1.5mm' });
  builder.paragraph('1. 본 탁구협회는 무분별한 이적을 지양합니다.', rule);
  builder.paragraph('2. 단순 대회 참가목적으로 이적하는 행위는 절대 삼가 해주십시오.', { ...rule, spaceAfter: '5mm' });
  builder.paragraph((p) => p.bold('[회원관리규정-제6조 3항]', { size: 10 }), { spaceAfter: '1.5mm' });
  builder.paragraph('1. 회원이 소속을 이적하고자 할 때는 「이적, 소속변경신청서」를 제출해야 한다.', rule);
  builder.paragraph('2. 이적,소속변경 후 대회 출전자격 및 기간은 다음과 같다.', rule);
  builder.paragraph(' - 도내 협회 (주최. 주관)대회에 단체전 3개월간 출전할 수 없으며, 개인전 출전 가능함.', { ...rule, marginLeft: '7mm' });
  builder.paragraph('3. 동호회 이적(소속변경)은 년 1회로 한정한다.', rule);
  builder.paragraph('4. 단, 동호회의 파산이나 분산.[직장&이사] 이동 등.. 인하여 발생된 2,3항 위반의 경우, 생활체육운영위원에서 심의하여 구제할 수 있다.', { ...rule, indent: '-3.5mm', marginLeft: '6.5mm' });
  builder.paragraph('5. 동호회 등록을 2년 이상 하지 않았을 경우 이적 신청서 없이 등록이 가능하다. 단, 기 가입된 동호회가 등록된 경우에는 반드시 이적 신청서가 첨부되어야 한다.', { ...rule, indent: '-3.5mm', marginLeft: '6.5mm', spaceAfter: '8mm' });
  builder.paragraph('상기와 같이 동호회 이적(소속변경)을 신청 합니다.', { align: 'center', spaceAfter: '6mm' });
  builder.paragraph((p) => p.text(date.year + '년   ' + date.month + '월   ' + date.day + '일', { size: 10.5 }), { align: 'center', spaceAfter: '8mm' });
  signLine(builder, '사무국장   ' + (secretary.name || '          '), secretary.signatureDataUrl, { width: '28mm', height: '10mm' }, '3mm');
  builder.paragraph('(시,군)탁구협회장                      (인)', { align: 'right', spaceAfter: '12mm' });
  builder.paragraph((p) => p.bold('전 라 북 도 탁 구 협 회 귀중', { size: 13 }), { align: 'center' });
  return save(placeSignatures(builder.build()), 'hwp');
}

export async function POST(request: NextRequest) {
  try {
    if (!sameOrigin(request)) return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 403 });
    const current = await actor();
    if (!current || !(current.admin || isAssociationOfficer(current.user))) {
      return NextResponse.json({ error: '협회 담당자 권한이 필요합니다.' }, { status: 403 });
    }
    const body = await request.json() as HwpRequest;
    if (!body?.requestId || (body.kind !== 'consent' && body.kind !== 'application')) return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });
    const { data, error } = await db().from('mvp_transfers').select('*').eq('id', body.requestId).single();
    if (error || !data) return NextResponse.json({ error: '신청을 찾을 수 없습니다.' }, { status: 404 });
    if (['pending_source_chair', 'pending_destination'].includes(data.status)) {
      return NextResponse.json({ error: '기존 동호회 회장이 승인한 후 다운로드할 수 있습니다.' }, { status: 409 });
    }
    // 승인 당시 서명이 없었으면 기존 소속 회장의 현재 프로필 서명을 넣는다.
    if (!data.source_chair_signature_data_url && data.source_chair_user_id) {
      const { data: chair } = await db().from('mvp_members').select('signature_data_url').eq('id', data.source_chair_user_id).maybeSingle();
      if (chair?.signature_data_url) data.source_chair_signature_data_url = chair.signature_data_url;
    }
    const transfer = transferView(data) as TransferPayload;

    const bytes = body.kind === 'consent' ? buildConsent(transfer) : buildApplication(transfer, await secretarySignature().catch(() => ({ name: '', signatureDataUrl: '' })));
    const filename = body.kind === 'consent' ? transfer.memberName + '_이적동의서.hwp' : transfer.memberName + '_이적_소속변경신청서.hwp';

    return new NextResponse(Buffer.from(bytes), {
      headers: {
        'Content-Type': 'application/x-hwp',
        'Content-Disposition': "attachment; filename*=UTF-8''" + encodeURIComponent(filename),
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ error: '한글파일 생성 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
