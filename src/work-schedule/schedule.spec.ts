import { DEFAULT_SCHEDULE, isLate, scheduleFor } from './schedule';

const row = (effective_from: string, start_time: string, grace_minutes = 0) => ({
  effective_from,
  start_time,
  end_time: '17:00',
  grace_minutes,
});
const wib = (time: string) => new Date(`2026-12-23T${time}+07:00`);

describe('work schedule', () => {
  it('uses the latest row on or before the date, in any row order', () => {
    const rows = [row('2027-02-01', '10:00'), row('2026-12-01', '07:00'), row('2027-01-01', '09:00')];
    const start = (date: string) => scheduleFor(rows, date).start_time;
    expect(start('2026-11-30')).toBe('08:00');
    expect(start('2026-12-01')).toBe('07:00');
    expect(start('2026-12-31')).toBe('07:00');
    expect(start('2027-01-01')).toBe('09:00');
    expect(start('2028-01-01')).toBe('10:00');
    expect(scheduleFor([], '2026-12-01')).toBe(DEFAULT_SCHEDULE);
  });

  it.each([
    ['07:59:59', false],
    ['08:00:00', true],
    ['00:10:00', false],
    ['23:59:00', true],
  ])('default: a check-in at %s is late: %s', (time, late) => {
    expect(isLate(wib(time), DEFAULT_SCHEDULE)).toBe(late);
  });

  it.each([
    ['08:44:59', false],
    ['08:45:00', true],
  ])('08:30 with 15 minutes grace: %s is late: %s', (time, late) => {
    expect(isLate(wib(time), row('2026-01-01', '08:30', 15))).toBe(late);
  });
});
