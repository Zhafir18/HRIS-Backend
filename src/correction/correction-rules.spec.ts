import { correctionPeriod, correctionProblem } from './correction-rules';

const check = (changes: object) =>
  correctionProblem(
    { date: '2026-12-20', check_in: '08:00', check_out: '17:00', ...changes },
    { today: '2026-12-23', firstDay: '2026-01-01', ...changes },
  );

describe('correction rules', () => {
  it('accepts 31 days ago up to yesterday', () => {
    expect([check({}), check({ date: '2026-12-22' }), check({ date: '2026-11-22' })]).toEqual([null, null, null]);
    expect(check({ date: '2026-12-23' })).toMatch(/yesterday/);
    expect(check({ date: '2026-11-21' })).toMatch(/31 days/);
  });

  it('refuses days before the first day', () => {
    expect(check({ firstDay: '2026-12-20' })).toBeNull();
    expect(check({ firstDay: '2026-12-21' })).toMatch(/first day/);
  });

  it('needs a check-out after the check-in', () => {
    expect(check({ check_out: '08:01' })).toBeNull();
    expect(check({ check_out: '08:00' })).toMatch(/after/);
    expect(check({ check_out: '07:00' })).toMatch(/after/);
  });
});

describe('correctionPeriod', () => {
  it('runs from 31 days ago to yesterday, but not before the first day', () => {
    expect(correctionPeriod('2026-12-24', '2020-01-01')).toEqual({ from: '2026-11-23', to: '2026-12-23' });
    expect(correctionPeriod('2026-12-24', '2026-12-10')).toEqual({ from: '2026-12-10', to: '2026-12-23' });
  });
});
