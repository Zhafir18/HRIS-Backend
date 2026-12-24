import { WorkMode } from 'src/entity/attendance.entity';
import { LeaveType } from 'src/entity/leave-request.entity';
import { monthsBetween, monthDates, RecapInput, recapDays, summarize } from './attendance-recap';

// December 2026: the 1st is a Tuesday, so it has 23 weekdays.
const wib = (value: string) => new Date(`${value}:00+07:00`);
const record = (date: string, from: string, to: string | null = '17:00', work_mode = WorkMode.WFO) => ({
  log_in_time: wib(`${date}T${from}`),
  log_out_time: (to ? wib(`${date}T${to}`) : null) as Date,
  work_mode,
});
const input = (changes: Partial<RecapInput> = {}): RecapInput => ({
  month: '2026-12',
  today: '2027-01-10',
  from: '2026-01-01',
  until: null,
  holidays: new Map([['2026-12-25', 'Natal']]),
  records: [],
  leaves: [],
  schedules: [],
  overtime: [],
  ...changes,
});
const statusOn = (date: string, changes: Partial<RecapInput>) =>
  recapDays(input(changes)).find((day) => day.date === date)?.status;
const summary = (changes: Partial<RecapInput>) => {
  const full = input(changes);
  return summarize(recapDays(full), full);
};

describe('monthsBetween', () => {
  it('gives every month the days touch', () => {
    expect(monthsBetween('2026-12-05', '2026-12-31')).toEqual(['2026-12']);
    expect(monthsBetween('2026-12-31', '2027-01-01')).toEqual(['2026-12', '2027-01']);
    // 31 days back from 3 March reaches January.
    expect(monthsBetween('2027-01-31', '2027-03-02')).toEqual(['2027-01', '2027-02', '2027-03']);
  });
});

describe('attendance recap', () => {
  it('knows the length of a month', () => {
    expect([monthDates('2026-02').length, monthDates('2028-02').length, monthDates('2026-12').length]).toEqual([28, 29, 31]);
  });

  it('counts weekdays without holidays as absent when nothing is recorded', () => {
    expect(summary({})).toMatchObject({ work_days: 22, present: 0, absent: 22, leave_total: 0 });
    expect(statusOn('2026-12-25', {})).toBe('Holiday');
    expect(statusOn('2026-12-26', {})).toBe('Weekend');
  });

  it.each([
    ['06:30', 'Present'],
    ['07:59', 'Present'],
    ['08:00', 'Late'],
  ])('marks a check-in at %s as %s', (time, status) => {
    expect(statusOn('2026-12-01', { records: [record('2026-12-01', time)] })).toBe(status);
  });

  it('uses the schedule of each date for lateness', () => {
    const schedules = [{ effective_from: '2026-12-02', start_time: '09:00', end_time: '18:00', grace_minutes: 10 }];
    const records = ['2026-12-01', '2026-12-02'].map((date) => record(date, '09:09'));
    expect(summary({ schedules, records })).toMatchObject({ present: 2, late: 1 });
    expect(statusOn('2026-12-03', { schedules, records: [record('2026-12-03', '09:10')] })).toBe('Late');
  });

  it('adds up overtime of the month until today', () => {
    const overtime = [
      { date: '2026-11-30', hours: 5 },
      { date: '2026-12-01', hours: 0.1 },
      { date: '2026-12-01', hours: 0.2 },
      { date: '2026-12-05', hours: 4 },
      { date: '2026-12-31', hours: 2 },
    ];
    expect(summary({ overtime }).overtime_hours).toBe(6.3);
    expect(summary({ overtime, today: '2026-12-05' }).overtime_hours).toBe(4.3);
  });

  it('leaves out overtime before the first and after the last day', () => {
    const overtime = ['2026-12-01', '2026-12-10', '2026-12-20'].map((date) => ({ date, hours: 1 }));
    expect(summary({ overtime, from: '2026-12-10' }).overtime_hours).toBe(2);
    expect(summary({ overtime, until: '2026-12-10' }).overtime_hours).toBe(2);
    expect(summary({ overtime, from: '2026-12-02', until: '2026-12-09' }).overtime_hours).toBe(0);
  });

  it('counts late days as present and adds up the hours', () => {
    const records = [record('2026-12-01', '07:30', '16:00'), record('2026-12-02', '09:00', '17:15', WorkMode.WFH)];
    expect(summary({ records })).toMatchObject({ present: 2, late: 1, wfo: 1, wfh: 1, absent: 20, hours: 16.75 });
  });

  it('counts only the part of a leave inside the month, on working days', () => {
    const leaves = [{ start_date: '2026-11-25', end_date: '2026-12-02', type: LeaveType.SICK },
      { start_date: '2026-12-24', end_date: '2027-01-05', type: LeaveType.ANNUAL }];
    expect(summary({ leaves })).toMatchObject({ leave_total: 7, leave: { SICK: 2, ANNUAL: 5 }, work_days: 22, absent: 15 });
  });

  it('counts a check-in during leave as present', () => {
    const leaves = [{ start_date: '2026-12-01', end_date: '2026-12-01', type: LeaveType.ANNUAL }];
    expect(summary({ leaves, records: [record('2026-12-01', '07:00')] })).toMatchObject({ present: 1, leave_total: 0 });
  });

  it('keeps work on days off apart', () => {
    const records = [record('2026-12-05', '09:00', '12:00'), record('2026-12-25', '09:00', '12:00')];
    expect(summary({ records })).toMatchObject({ worked_days_off: 2, present: 0, late: 0, work_days: 22, hours: 6 });
  });

  it('leaves out today until there is a check-in, and all later days', () => {
    const today = '2026-12-02';
    expect(summary({ today })).toMatchObject({ work_days: 1, absent: 1 });
    expect(summary({ today, records: [record(today, '07:00', null)] })).toMatchObject({ work_days: 2, present: 1, no_check_out: 0 });
    expect(recapDays(input({ today: '2026-11-30' }))).toEqual([]);
  });

  it('flags a missing check-out on past days', () => {
    expect(summary({ records: [record('2026-12-01', '07:00', null)] })).toMatchObject({ no_check_out: 1, present: 1, hours: 0 });
  });

  it('counts from the first to the last day of an account', () => {
    expect(summary({ from: '2026-12-29' }).work_days).toBe(3);
    expect(summary({ until: '2026-12-02' }).work_days).toBe(2);
    expect(summary({ from: '2026-12-29', records: [record('2026-12-01', '07:00')] })).toMatchObject({ work_days: 4, present: 1 });
  });

  it('uses the first check-in when a day has two', () => {
    const records = [record('2026-12-01', '09:00'), record('2026-12-01', '07:00')];
    expect(summary({ records })).toMatchObject({ present: 1, late: 0 });
  });
});
