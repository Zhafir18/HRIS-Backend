import { balanceFor, BalanceInput, findShortage, workDays } from './leave-balance';

const none = new Set<string>();
const range = (start_date: string, end_date: string) => ({ start_date, end_date });
const approved = (start: string, end: string) => ({ ...range(start, end), approved: true });
const waiting = (start: string, end: string) => ({ ...range(start, end), approved: false });
const input = (data: Partial<BalanceInput> = {}): BalanceInput => ({
  firstYear: 2027,
  allowances: [],
  leaves: [],
  holidays: none,
  ...data,
});

describe('workDays', () => {
  it('skips weekends and holidays', () => {
    // Friday 1 January to Tuesday 5 January 2027
    expect(workDays(range('2027-01-01', '2027-01-05'), new Set(['2027-01-01']))).toEqual([
      '2027-01-04',
      '2027-01-05',
    ]);
  });

  it('is empty for a weekend or a reversed range', () => {
    expect(workDays(range('2027-01-02', '2027-01-03'), none)).toEqual([]);
    expect(workDays(range('2027-01-05', '2027-01-04'), none)).toEqual([]);
  });
});

describe('workDays limits', () => {
  it('stops counting after ten years for a mistyped date', () => {
    const days = workDays(range('2026-12-01', '9999-12-31'), none);
    expect(days.length).toBeLessThan(2700);
  });
});

describe('balanceFor', () => {
  it('starts with 12 days', () => {
    expect(balanceFor(input(), 2027)).toEqual({
      year: 2027, quota: 12, adjustment: 0, carried: 0, used: 0, pending: 0, remaining: 12,
    });
  });

  it('subtracts approved and pending days', () => {
    const leaves = [approved('2027-03-01', '2027-03-03'), waiting('2027-04-05', '2027-04-06')];
    expect(balanceFor(input({ leaves }), 2027)).toMatchObject({ used: 3, pending: 2, remaining: 7 });
  });

  it('carries everything over to later years', () => {
    const leaves = [approved('2027-03-01', '2027-03-05')];
    expect(balanceFor(input({ leaves }), 2028)).toMatchObject({ carried: 7, remaining: 19 });
    expect(balanceFor(input({ leaves }), 2029)).toMatchObject({ carried: 19, remaining: 31 });
  });

  it('ignores leave before the first year', () => {
    const leaves = [approved('2026-12-28', '2027-01-04')];
    // Friday 1 January and Monday 4 January
    expect(balanceFor(input({ leaves }), 2027)).toMatchObject({ used: 2, remaining: 10 });
  });

  it('keeps a changed quota for later years, but not the adjustment', () => {
    const allowances = [{ year: 2028, quota: 15, adjustment: 3 }];
    expect(balanceFor(input({ allowances }), 2027)).toMatchObject({ quota: 12, adjustment: 0 });
    expect(balanceFor(input({ allowances }), 2028)).toMatchObject({ quota: 15, adjustment: 3, remaining: 30 });
    expect(balanceFor(input({ allowances }), 2029)).toMatchObject({ quota: 15, adjustment: 0, remaining: 45 });
  });

  it('returns a day when a holiday is added', () => {
    const leaves = [approved('2027-03-01', '2027-03-03')];
    expect(balanceFor(input({ leaves, holidays: new Set(['2027-03-02']) }), 2027).used).toBe(2);
  });
});

describe('findShortage', () => {
  it('allows exactly the remaining days and no more', () => {
    // 12 and 13 working days from Monday 1 March 2027
    expect(findShortage(input(), range('2027-03-01', '2027-03-16'))).toBeNull();
    expect(findShortage(input(), range('2027-03-01', '2027-03-17'))).toMatchObject({ year: 2027, remaining: -1 });
  });

  it('does not limit leave before the first year', () => {
    expect(findShortage(input(), range('2026-11-02', '2026-12-31'))).toBeNull();
  });

  it('protects days already booked for the next year', () => {
    // 24 working days in 2028 use both years, so nothing is left in 2027.
    const leaves = [approved('2028-02-01', '2028-03-03')];
    expect(balanceFor(input({ leaves }), 2028).remaining).toBe(0);
    expect(findShortage(input({ leaves }), range('2027-03-01', '2027-03-01'))).toMatchObject({ year: 2028 });
  });

  it('splits a request over the new year', () => {
    // 5 working days in 2027 and 3 in 2028
    const request = range('2027-12-27', '2028-01-05');
    const allowances = [{ year: 2027, quota: 4, adjustment: 0 }];
    expect(findShortage(input({ allowances }), request)).toMatchObject({ year: 2027, remaining: -1 });
    expect(findShortage(input(), request)).toBeNull();
  });
});
