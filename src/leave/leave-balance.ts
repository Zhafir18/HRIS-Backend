export const FIRST_QUOTA_YEAR = 2027;
export const DEFAULT_QUOTA = 12;

// Old requests were saved without limits, so one mistyped year could otherwise
// keep the server counting for seconds. New requests are far shorter than this.
const MAX_DAYS_COUNTED = 3660;
const DAY_MS = 24 * 60 * 60 * 1000;

export type DateRange = { start_date: string; end_date: string };
export type AnnualLeave = DateRange & { approved: boolean };
export type Allowance = { year: number; quota: number; adjustment: number };

export interface BalanceInput {
  /** First year this employee has a quota. */
  firstYear: number;
  allowances: Allowance[];
  leaves: AnnualLeave[];
  holidays: Set<string>;
}

export interface LeaveBalance {
  year: number;
  quota: number;
  adjustment: number;
  carried: number;
  used: number;
  pending: number;
  remaining: number;
}

export const yearOf = (date: string): number => Number(date.slice(0, 4));

/** Dates from start to end, without weekends and holidays. */
export function workDays({ start_date, end_date }: DateRange, holidays: Set<string>): string[] {
  const days: string[] = [];
  const start = Date.parse(start_date);
  const end = Math.min(Date.parse(end_date), start + MAX_DAYS_COUNTED * DAY_MS);
  for (let time = start; time <= end; time += DAY_MS) {
    const day = new Date(time);
    const date = day.toISOString().slice(0, 10);
    const isWeekend = day.getUTCDay() === 0 || day.getUTCDay() === 6;
    if (!isWeekend && !holidays.has(date)) days.push(date);
  }
  return days;
}

function allowanceFor(year: number, allowances: Allowance[]): Allowance {
  let latest: Allowance | undefined;
  for (const item of allowances) {
    if (item.year <= year && (!latest || item.year > latest.year)) latest = item;
  }
  return {
    year,
    quota: latest?.quota ?? DEFAULT_QUOTA,
    adjustment: latest?.year === year ? latest.adjustment : 0,
  };
}

export function balanceFor(input: BalanceInput, year: number): LeaveBalance {
  const used = new Map<number, number>();
  const pending = new Map<number, number>();
  for (const leave of input.leaves) {
    const target = leave.approved ? used : pending;
    for (const date of workDays(leave, input.holidays)) {
      target.set(yearOf(date), (target.get(yearOf(date)) ?? 0) + 1);
    }
  }

  let carried = 0;
  for (let y = input.firstYear; ; y++) {
    const { quota, adjustment } = allowanceFor(y, input.allowances);
    const current = {
      year: y,
      quota,
      adjustment,
      carried,
      used: used.get(y) ?? 0,
      pending: pending.get(y) ?? 0,
    };
    const remaining = carried + quota + adjustment - current.used - current.pending;
    if (y >= year) return { ...current, remaining };
    carried = remaining;
  }
}

/**
 * The first year that would go below zero with this request added, or null.
 * Later years count too: days booked there may rely on what is carried over.
 */
export function findShortage(input: BalanceInput, request: DateRange): LeaveBalance | null {
  const dates = workDays(request, input.holidays).filter((date) => yearOf(date) >= input.firstYear);
  if (dates.length === 0) return null;

  const leaves = [...input.leaves, { ...request, approved: false }];
  const lastYear = Math.max(...leaves.map((leave) => yearOf(leave.end_date)));
  for (let year = yearOf(dates[0]); year <= lastYear; year++) {
    const balance = balanceFor({ ...input, leaves }, year);
    if (balance.remaining < 0) return balance;
  }
  return null;
}
