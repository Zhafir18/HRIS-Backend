import { addDays, wibInstant, wibTime } from './wib-time';

describe('wib time', () => {
  it('reads and builds clock times in WIB', () => {
    expect(wibTime(new Date('2026-12-22T17:05:59Z'))).toBe('00:05');
    expect(wibInstant('2026-12-23', '00:05')).toEqual(new Date('2026-12-22T17:05:00Z'));
  });

  it('adds days across months and years', () => {
    expect([addDays('2026-12-23', 31), addDays('2027-03-01', -1), addDays('2028-03-01', -1)]).toEqual([
      '2027-01-23',
      '2027-02-28',
      '2028-02-29',
    ]);
  });
});
