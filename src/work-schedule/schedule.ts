import { wibTime } from 'src/common/wib-time';
import { WorkSchedule } from 'src/entity/work-schedule.entity';

export type Schedule = Pick<WorkSchedule, 'start_time' | 'end_time' | 'grace_minutes'>;
export type DatedSchedule = Schedule & Pick<WorkSchedule, 'effective_from'>;

export const DEFAULT_SCHEDULE: Schedule = { start_time: '08:00', end_time: '17:00', grace_minutes: 0 };

/** The row in force on a date: the latest one that started on or before it. */
export function scheduleFor<T extends DatedSchedule>(rows: T[], date: string): T | Schedule {
  let latest: T | undefined;
  for (const row of rows) {
    if (row.effective_from <= date && (!latest || row.effective_from > latest.effective_from)) latest = row;
  }
  return latest ?? DEFAULT_SCHEDULE;
}

export const minutesOf = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const isLate = (checkIn: Date, { start_time, grace_minutes }: Schedule): boolean =>
  minutesOf(wibTime(checkIn)) >= minutesOf(start_time) + grace_minutes;
