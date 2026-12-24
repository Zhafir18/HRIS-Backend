import { SalaryAttendance, SalaryItem, SalaryItemKind, SalaryItemType } from 'src/entity/salary.entity';

const count = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;

/** Amounts have at most 2 decimals; whole cents add up exactly, fractions do not. */
export const toCents = (amount: number): number => Math.round(amount * 100);

/** Lines to start from, in whole rupiah. The Admin can change them before saving. */
export function suggestedItems(base: number, overtimeRate: number, attendance: SalaryAttendance): SalaryItem[] {
  const { work_days_in_month, not_employed = 0, absent, unpaid_leave, overtime_hours } = attendance;
  const { EARNING, DEDUCTION } = SalaryItemType;

  // Rounded on the running total, not per line: three lines each rounded up could
  // together be more than the base. The frontend calculates it the same way.
  const upTo = (days: number) =>
    work_days_in_month > 0 ? Math.round((toCents(base) * days) / (work_days_in_month * 100)) : 0;
  let counted = 0;
  const deduction = (label: string, days: number): SalaryItem => {
    const before = upTo(counted);
    counted += days;
    return { type: DEDUCTION, label: `${label} (${count(days, 'day')})`, amount: upTo(counted) - before, kind: SalaryItemKind.ATTENDANCE };
  };

  return [
    deduction('Not employed', not_employed),
    deduction('Absent', absent),
    deduction('Unpaid leave', unpaid_leave),
    {
      type: EARNING,
      label: `Overtime (${count(overtime_hours, 'hour')})`,
      amount: Math.round((toCents(overtime_hours) * toCents(overtimeRate)) / 10_000),
    },
  ].filter(({ amount }) => amount > 0);
}

export function netAmount(base: number, items: SalaryItem[]): number {
  const cents = items.reduce(
    (total, { type, amount }) => total + (type === SalaryItemType.EARNING ? 1 : -1) * toCents(amount),
    toCents(base),
  );
  return cents / 100;
}

/** Rp 1.234.567, with cents only when there are any. */
export function rupiah(amount: number): string {
  const [whole, cents] = amount.toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+$)/g, '.');
  return `Rp ${grouped}${cents === '00' ? '' : `,${cents}`}`;
}
