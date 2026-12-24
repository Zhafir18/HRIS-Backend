import { wibDate } from 'src/common/wib-time';
import { Attendance, WorkMode } from 'src/entity/attendance.entity';
import { LeaveRequest, LeaveType } from 'src/entity/leave-request.entity';
import { OvertimeRequest } from 'src/entity/overtime-request.entity';
import { DatedSchedule, isLate, scheduleFor } from 'src/work-schedule/schedule';

const HOUR_MS = 60 * 60 * 1000;

export type RecapRecord = Pick<Attendance, 'log_in_time' | 'log_out_time' | 'work_mode'>;
export type RecapLeave = Pick<LeaveRequest, 'start_date' | 'end_date' | 'type'>;

export type RecapOvertime = Pick<OvertimeRequest, 'date' | 'hours'>;

export type DayStatus =
  | 'Present'
  | 'Late'
  | 'Absent'
  | 'Leave'
  | 'Weekend'
  | 'Holiday'
  | 'Worked on day off';

export interface RecapDay {
  date: string;
  status: DayStatus;
  check_in: Date | null;
  check_out: Date | null;
  hours: number | null;
  work_mode: WorkMode | null;
  leave_type: LeaveType | null;
  holiday: string | null;
  no_check_out: boolean;
}

export interface RecapSummary {
  work_days: number;
  /** Includes the late days. */
  present: number;
  late: number;
  wfo: number;
  wfh: number;
  leave: Record<LeaveType, number>;
  leave_total: number;
  absent: number;
  worked_days_off: number;
  no_check_out: number;
  hours: number;
  overtime_hours: number;
}

export interface RecapInput {
  /** YYYY-MM */
  month: string;
  /** Today in WIB. Later days have not happened, so they are left out. */
  today: string;
  /** First and last day this person counts as an employee. */
  from: string;
  until: string | null;
  /** Date to name. */
  holidays: Map<string, string>;
  records: RecapRecord[];
  /** Approved requests only. */
  leaves: RecapLeave[];
  schedules: DatedSchedule[];
  /** Approved requests only. */
  overtime: RecapOvertime[];
}

export function monthDates(month: string): string[] {
  const [year, number] = month.split('-').map(Number);
  const length = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return Array.from({ length }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`);
}

/** The months (YYYY-MM) that the days from one date to another are in. */
export function monthsBetween(from: string, to: string): string[] {
  const months: string[] = [];
  let [year, month] = from.split('-').map(Number);
  for (let current = from.slice(0, 7); current <= to.slice(0, 7); ) {
    months.push(current);
    [year, month] = month === 12 ? [year + 1, 1] : [year, month + 1];
    current = `${year}-${String(month).padStart(2, '0')}`;
  }
  return months;
}

const isWeekend = (date: string): boolean => [0, 6].includes(new Date(date).getUTCDay());

const round = (value: number): number => Math.round(value * 100) / 100;

/** Whether a date lies between someone's first and last day. */
export const isEmployedOn = (date: string, { from, until }: Pick<RecapInput, 'from' | 'until'>): boolean =>
  date >= from && (!until || date <= until);

export function recapDays(input: RecapInput): RecapDay[] {
  const { month, today, holidays, leaves, schedules } = input;
  const records = new Map<string, RecapRecord>();
  for (const record of input.records) {
    const date = wibDate(record.log_in_time);
    const known = records.get(date);
    if (!known || record.log_in_time < known.log_in_time) records.set(date, record);
  }

  const days: RecapDay[] = [];
  for (const date of monthDates(month)) {
    if (date > today) break;
    const record = records.get(date);
    if (!record && !isEmployedOn(date, input)) continue;

    const holiday = holidays.get(date) ?? null;
    const isDayOff = holiday !== null || isWeekend(date);
    const leave = isDayOff
      ? undefined
      : leaves.find(({ start_date, end_date }) => start_date <= date && date <= end_date);

    let status: DayStatus;
    if (record) {
      if (isDayOff) status = 'Worked on day off';
      // Taken from the time: the stored status of old records can be wrong.
      else status = isLate(record.log_in_time, scheduleFor(schedules, date)) ? 'Late' : 'Present';
    } else if (isDayOff) status = holiday !== null ? 'Holiday' : 'Weekend';
    else if (leave) status = 'Leave';
    else if (date === today) continue; // the day is not over yet
    else status = 'Absent';

    const checkOut = record?.log_out_time ?? null;
    days.push({
      date,
      status,
      check_in: record?.log_in_time ?? null,
      check_out: checkOut,
      hours: record && checkOut ? round((checkOut.getTime() - record.log_in_time.getTime()) / HOUR_MS) : null,
      work_mode: record?.work_mode ?? null,
      leave_type: leave?.type ?? null,
      holiday,
      no_check_out: Boolean(record) && !checkOut && date < today,
    });
  }
  return days;
}

export function summarize(
  days: RecapDay[],
  { month, today, overtime, ...period }: Pick<RecapInput, 'month' | 'today' | 'overtime' | 'from' | 'until'>,
): RecapSummary {
  const count = (matches: (day: RecapDay) => boolean) => days.filter(matches).length;
  const isPresent = ({ status }: RecapDay) => status === 'Present' || status === 'Late';
  const leaveOf = (type: LeaveType) => count((day) => day.status === 'Leave' && day.leave_type === type);

  // Like the days: approved ahead of time, it counts once the date is there.
  const worked = overtime.filter(
    ({ date }) => date.startsWith(month) && date <= today && isEmployedOn(date, period),
  );

  const present = count(isPresent);
  const leave_total = count(({ status }) => status === 'Leave');
  const absent = count(({ status }) => status === 'Absent');
  return {
    work_days: present + leave_total + absent,
    present,
    late: count(({ status }) => status === 'Late'),
    wfo: count((day) => isPresent(day) && day.work_mode === WorkMode.WFO),
    wfh: count((day) => isPresent(day) && day.work_mode === WorkMode.WFH),
    leave: {
      ANNUAL: leaveOf(LeaveType.ANNUAL),
      SICK: leaveOf(LeaveType.SICK),
      UNPAID: leaveOf(LeaveType.UNPAID),
      OTHER: leaveOf(LeaveType.OTHER),
    },
    leave_total,
    absent,
    worked_days_off: count(({ status }) => status === 'Worked on day off'),
    no_check_out: count((day) => day.no_check_out),
    hours: round(days.reduce((total, { hours }) => total + (hours ?? 0), 0)),
    overtime_hours: round(worked.reduce((total, { hours }) => total + hours, 0)),
  };
}
