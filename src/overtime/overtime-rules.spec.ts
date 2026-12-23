import { overlaps, overtimeHours, overtimeProblem } from './overtime-rules';

const at = (date: string, start_time: string, end_time: string) => ({ date, start_time, end_time });

describe('overtime rules', () => {
  const today = '2026-12-23';
  const accountCreated = '2026-01-01';

  it.each([
    ['17:00', '19:30', 2.5],
    ['17:00', '17:20', 0.33],
    ['22:00', '02:00', 4],
    ['20:00', '00:00', 4],
    ['18:00', '06:00', 12],
    ['17:00', '17:00', 24],
  ])('%s to %s is %d hours', (start, end, hours) => {
    expect(overtimeHours(start, end)).toBe(hours);
  });

  it('allows at most 12 hours, by the minute', () => {
    expect(overtimeProblem(at(today, '18:00', '06:00'), { today, accountCreated })).toBeNull();
    expect(overtimeProblem(at(today, '18:00', '06:01'), { today, accountCreated })).toMatch(/12 hours/);
    expect(overtimeProblem(at(today, '17:00', '17:00'), { today, accountCreated })).toMatch(/12 hours/);
  });

  it('accepts 31 days back and ahead', () => {
    const problem = (date: string) => overtimeProblem(at(date, '17:00', '18:00'), { today, accountCreated });
    expect([problem('2026-11-22'), problem('2027-01-23')]).toEqual([null, null]);
    expect(problem('2026-11-21')).toMatch(/31 days/);
    expect(problem('2027-01-24')).toMatch(/31 days/);
  });

  it('refuses days before the account', () => {
    const problem = (date: string) =>
      overtimeProblem(at(date, '17:00', '18:00'), { today, accountCreated: '2026-12-20' });
    expect(problem('2026-12-20')).toBeNull();
    expect(problem('2026-12-19')).toMatch(/account/);
  });

  it('sees an overlap, also across midnight', () => {
    const night = at('2026-12-31', '22:00', '02:00');
    expect(overlaps(night, at('2026-12-31', '21:00', '22:30'))).toBe(true);
    expect(overlaps(night, at('2027-01-01', '01:00', '03:00'))).toBe(true);
    expect(overlaps(at('2027-01-01', '01:59', '03:00'), night)).toBe(true);
    expect(overlaps(night, at('2027-01-01', '02:00', '03:00'))).toBe(false);
    expect(overlaps(night, at('2026-12-31', '20:00', '22:00'))).toBe(false);
    expect(overlaps(night, at('2026-12-31', '01:00', '03:00'))).toBe(false);
    expect(overlaps(night, at('2027-01-01', '22:00', '02:00'))).toBe(false);
  });
});
