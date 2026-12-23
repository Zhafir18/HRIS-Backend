import PDFDocument from 'pdfkit';
import { wibDate } from 'src/common/wib-time';
import { Salary, SalaryItemType, SalaryStatus } from 'src/entity/salary.entity';
import { rupiah } from './payslip';

const REGULAR = 'Helvetica';
const BOLD = 'Helvetica-Bold';
const INK = '#1f2937';
const MUTED = '#6b7280';
const LINE = '#d1d5db';

const MARGIN = 48;
const AMOUNT_WIDTH = 130;
const GAP = 12;
const NET_HEIGHT = 44;

// The built-in fonts know Latin-1 and these. They need no font file of our own.
const EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
const isPrintable = (char: string) => /^[\x20-\x7e\xa0-\xff]$/.test(char) || EXTRA.has(char);

/** Text the font can show: accents it lacks are dropped, anything else becomes "?". */
export function printable(text: string): string {
  return [...text.normalize('NFC')]
    .map((char) => {
      if (isPrintable(char)) return char;
      if (/\p{Cc}/u.test(char)) return ' ';
      const plain = char.normalize('NFD').replace(/\p{M}/gu, '');
      return plain && [...plain].every(isPrintable) ? plain : '?';
    })
    .join('');
}

export function payslipPdf(slip: Salary): Promise<Buffer> {
  const month = new Date(Date.UTC(slip.year, slip.month - 1)).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  // No bottom margin: everything has its own place, so nothing may start a second page.
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: MARGIN, left: MARGIN, right: MARGIN, bottom: 0 },
    info: { Title: `Payslip ${month}` },
  });
  const file = new Promise<Buffer>((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  const width = doc.page.width - 2 * MARGIN;
  const bottom = doc.page.height - MARGIN;
  const labelWidth = width - AMOUNT_WIDTH - GAP;
  let y = MARGIN;

  const rule = () => {
    doc.moveTo(MARGIN, y).lineTo(MARGIN + width, y).lineWidth(0.5).strokeColor(LINE).stroke();
  };
  /** One line; what does not fit ends in "...". */
  const line = (text: string, size: number, font = REGULAR, color = INK) => {
    const height = doc.font(font).fontSize(size).currentLineHeight(true);
    doc.fillColor(color).text(printable(text), MARGIN, y, { width, height, ellipsis: true, lineBreak: true });
    y += height + 3;
  };

  line('Payslip', 20, BOLD);
  line(month, 12, REGULAR, MUTED);
  y += 8;
  rule();
  y += 10;

  const { username, email, department } = slip.user;
  // A name may take two lines; longer ones are cut.
  const name = printable(username);
  doc.font(BOLD).fontSize(12);
  const nameHeight = Math.min(doc.heightOfString(name, { width }), 2 * doc.currentLineHeight(true));
  doc.fillColor(INK).text(name, MARGIN, y, { width, height: nameHeight, ellipsis: true });
  y += nameHeight + 3;
  line(email, 9, REGULAR, MUTED);
  if (department) line(`Department: ${department.name}`, 9, REGULAR, MUTED);
  const paid = slip.paid_at ? `Paid on ${wibDate(slip.paid_at)}` : 'Paid';
  line(`Status: ${slip.status === SalaryStatus.PAID ? paid : 'Pending'}`, 9, REGULAR, MUTED);

  if (slip.attendance) {
    const a = slip.attendance;
    y += 6;
    line(
      `Working days: ${a.work_days_in_month}   Present: ${a.present}   Late: ${a.late}   Absent: ${a.absent}   ` +
        `Leave: ${a.leave_total} (unpaid: ${a.unpaid_leave})   Overtime: ${a.overtime_hours} hours` +
        (a.not_employed ? `   Not employed: ${a.not_employed}` : ''),
      9,
    );
  }
  y += 8;
  rule();
  y += 8;

  const rows =
    slip.base_salary === null
      ? []
      : [
          { label: 'Base salary', amount: rupiah(slip.base_salary) },
          ...(slip.items ?? []).map(({ type, label, amount }) => ({
            label: printable(label),
            amount: `${type === SalaryItemType.DEDUCTION ? '- ' : ''}${rupiah(amount)}`,
          })),
        ];

  // The largest size at which every line fits the page, long labels wrapped.
  const room = bottom - NET_HEIGHT - y;
  const heights = (size: number) => {
    doc.font(REGULAR).fontSize(size);
    return rows.map(({ label }) => doc.heightOfString(label, { width: labelWidth }) + size * 0.4);
  };
  const sizes = [10, 9, 8, 7, 6, 5];
  const size = sizes.find((s) => heights(s).reduce((sum, h) => sum + h, 0) <= room) ?? sizes[sizes.length - 1];
  const rowHeights = heights(size);
  rows.forEach(({ label, amount }, i) => {
    doc.fillColor(INK).text(label, MARGIN, y, { width: labelWidth });
    doc.text(amount, MARGIN + width - AMOUNT_WIDTH, y, { width: AMOUNT_WIDTH, align: 'right', lineBreak: false });
    y += rowHeights[i];
  });

  y += 6;
  rule();
  y += 10;
  doc.font(BOLD).fontSize(13).fillColor(INK);
  doc.text('Net pay', MARGIN, y, { width: width / 2, lineBreak: false });
  doc.text(rupiah(Number(slip.amount)), MARGIN + width / 2, y, { width: width / 2, align: 'right', lineBreak: false });

  doc.end();
  return file;
}
