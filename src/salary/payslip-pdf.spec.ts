import { payslipPdf, printable } from './payslip-pdf';
import { SalaryItemType, SalaryStatus } from 'src/entity/salary.entity';

const pages = (file: Buffer) => file.toString('latin1').match(/\/Type \/Page\b/g)?.length;
const slip = (changes: object = {}): any => ({
  month: 1,
  year: 2027,
  amount: '5000000.00',
  status: SalaryStatus.PENDING,
  base_salary: null,
  items: null,
  attendance: null,
  paid_at: null,
  user: { username: 'budi', email: 'budi@example.com', department: null },
  ...changes,
});

describe('payslip PDF', () => {
  it('replaces only what the font cannot show', () => {
    expect(printable('Ren\u00e9 \u20ac \u201cx\u201d \u2013')).toBe('Ren\u00e9 \u20ac \u201cx\u201d \u2013');
    expect(printable('\u015etefan \u0101')).toBe('Stefan a');
    expect(printable('\u5f20\u4e09 \u{1f600}')).toBe('?? ?');
    expect(printable('a\nb\tc\u0000')).toBe('a b c ');
  });

  it('makes one page for an old slip without details', async () => {
    const file = await payslipPdf(slip());
    expect(file.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pages(file)).toBe(1);
  });

  it.each(['W', 'Long words here ', '\u5f20'])('fits 30 long lines and a long name on one page (%s)', async (text) => {
    const label = text.repeat(100).slice(0, 100);
    const items = Array.from({ length: 30 }, (_, i) => ({
      type: i % 2 ? SalaryItemType.EARNING : SalaryItemType.DEDUCTION,
      label,
      amount: 9_999_999_999.99,
    }));
    const user = { username: text.repeat(255).slice(0, 255), email: `${'a'.repeat(240)}@example.com`, department: { name: label } };
    const attendance = { work_days_in_month: 22, present: 1, late: 1, absent: 1, unpaid_leave: 1, leave_total: 1, overtime_hours: 1.5 };
    const file = await payslipPdf(slip({ items, user, attendance, base_salary: 1, paid_at: new Date(), status: SalaryStatus.PAID }));
    expect(pages(file)).toBe(1);
  });
});
