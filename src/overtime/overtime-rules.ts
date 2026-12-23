import { addDays } from 'src/common/wib-time';
import { minutesOf } from 'src/work-schedule/schedule';

export interface OvertimePeriod {
  /** WIB date of the start. */
  date: string;
  start_time: string;
  /** At or before the start means the next day. */
  end_time: string;
}

const MAX_MINUTES = 12 * 60;
const DAY_MINUTES = 24 * 60;

function minutes(start_time: string, end_time: string): number {
  const length = minutesOf(end_time) - minutesOf(start_time);
  return length > 0 ? length : length + DAY_MINUTES;
}

export const overtimeHours = (start_time: string, end_time: string): number =>
  Math.round((minutes(start_time, end_time) / 60) * 100) / 100;

/** Why a period is refused, or null. */
export function overtimeProblem(
  { date, start_time, end_time }: OvertimePeriod,
  { today, accountCreated }: { today: string; accountCreated: string },
): string | null {
  if (date < addDays(today, -31)) return 'Overtime can go back at most 31 days';
  if (date > addDays(today, 31)) return 'Overtime can be requested at most 31 days ahead';
  if (date < accountCreated) return 'This day is before your account was created';
  if (minutes(start_time, end_time) > MAX_MINUTES) return 'Overtime can be at most 12 hours';
  return null;
}

/** One ending exactly when the other starts is no overlap. */
export function overlaps(a: OvertimePeriod, b: OvertimePeriod): boolean {
  const [first, second] = [a, b].map(({ date, start_time, end_time }) => {
    const start = Date.parse(date) / 60_000 + minutesOf(start_time);
    return { start, end: start + minutes(start_time, end_time) };
  });
  return first.start < second.end && second.start < first.end;
}
