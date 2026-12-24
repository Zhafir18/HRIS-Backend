import { netAmount, rupiah, suggestedItems } from './payslip';
import { SalaryItemKind, SalaryItemType } from 'src/entity/salary.entity';

const { EARNING, DEDUCTION } = SalaryItemType;
const attendance = (changes: object = {}) => ({
  work_days_in_month: 22,
  present: 0,
  late: 0,
  absent: 0,
  unpaid_leave: 0,
  leave_total: 0,
  overtime_hours: 0,
  ...changes,
});

describe('payslip', () => {
  it('suggests a line only when it is above zero', () => {
    expect(suggestedItems(5_000_000, 30_000, attendance({ late: 3 }))).toEqual([]);
    expect(suggestedItems(0, 0, attendance({ absent: 2, overtime_hours: 3 }))).toEqual([]);
    expect(suggestedItems(5_000_000, 30_000, attendance({ absent: 2, unpaid_leave: 1, overtime_hours: 2.5 }))).toEqual([
      { type: DEDUCTION, label: 'Absent (2 days)', amount: 454_545, kind: SalaryItemKind.ATTENDANCE },
      { type: DEDUCTION, label: 'Unpaid leave (1 day)', amount: 227_273, kind: SalaryItemKind.ATTENDANCE },
      { type: EARNING, label: 'Overtime (2.5 hours)', amount: 75_000 },
    ]);
  });

  it('rounds the running total, so the lines never add up to more than the base', () => {
    const lines = (base: number, changes: object) =>
      suggestedItems(base, 0, attendance(changes)).map(({ label, amount }) => [label, amount]);
    // 100 / 6 = 16.67 a day; rounded one by one, six days would be 102.
    expect(lines(100, { work_days_in_month: 6, not_employed: 1, absent: 1, unpaid_leave: 4 })).toEqual([
      ['Not employed (1 day)', 17],
      ['Absent (1 day)', 16],
      ['Unpaid leave (4 days)', 67],
    ]);
    expect(lines(1, { work_days_in_month: 3, not_employed: 1, absent: 1, unpaid_leave: 1 })).toEqual([['Absent (1 day)', 1]]);

    for (const base of [1, 100, 5_000_001, 9_999_999_999]) {
      for (let w = 1; w <= 23; w++) {
        for (let a = 0; a <= w; a++) {
          const parts = { work_days_in_month: w, not_employed: a, absent: Math.floor((w - a) / 2), unpaid_leave: Math.ceil((w - a) / 2) };
          const total = lines(base, parts).reduce((sum, [, amount]) => sum + Number(amount), 0);
          if (total !== base) throw new Error(`${base} ${JSON.stringify(parts)}: ${total}`);
        }
      }
    }
  });

  it('does not divide by zero in a month without working days', () => {
    expect(suggestedItems(5_000_000, 0, attendance({ work_days_in_month: 0, absent: 1 }))).toEqual([]);
  });

  it('adds up without floating point drift', () => {
    const item = (type: SalaryItemType, amount: number) => ({ type, label: 'x', amount });
    expect(netAmount(0, Array.from({ length: 30 }, () => item(EARNING, 0.1)))).toBe(3);
    expect(netAmount(0.3, [item(DEDUCTION, 0.1), item(DEDUCTION, 0.2)])).toBe(0);
    expect(netAmount(9_999_999_999.98, [item(EARNING, 0.01)])).toBe(9_999_999_999.99);
    expect(netAmount(100, [item(DEDUCTION, 100.01)])).toBe(-0.01);
  });

  it('writes rupiah the Indonesian way', () => {
    expect([rupiah(0), rupiah(999), rupiah(1_234_567), rupiah(1_234_567.5)]).toEqual([
      'Rp 0',
      'Rp 999',
      'Rp 1.234.567',
      'Rp 1.234.567,50',
    ]);
  });
});
