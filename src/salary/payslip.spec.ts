import { netAmount, rupiah, suggestedItems } from './payslip';
import { SalaryItemType } from 'src/entity/salary.entity';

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
      { type: DEDUCTION, label: 'Absent (2 days)', amount: 454_545 },
      { type: DEDUCTION, label: 'Unpaid leave (1 day)', amount: 227_273 },
      { type: EARNING, label: 'Overtime (2.5 hours)', amount: 75_000 },
    ]);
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
