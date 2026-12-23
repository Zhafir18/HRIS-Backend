import { correctionProblem } from './correction-rules';

const check = (changes: object) =>
  correctionProblem(
    { date: '2026-12-20', check_in: '08:00', check_out: '17:00', ...changes },
    { today: '2026-12-23', accountCreated: '2026-01-01', ...changes },
  );

describe('correction rules', () => {
  it('accepts 31 days ago up to yesterday', () => {
    expect([check({}), check({ date: '2026-12-22' }), check({ date: '2026-11-22' })]).toEqual([null, null, null]);
    expect(check({ date: '2026-12-23' })).toMatch(/yesterday/);
    expect(check({ date: '2026-11-21' })).toMatch(/31 days/);
  });

  it('refuses days before the account', () => {
    expect(check({ accountCreated: '2026-12-20' })).toBeNull();
    expect(check({ accountCreated: '2026-12-21' })).toMatch(/account/);
  });

  it('needs a check-out after the check-in', () => {
    expect(check({ check_out: '08:01' })).toBeNull();
    expect(check({ check_out: '08:00' })).toMatch(/after/);
    expect(check({ check_out: '07:00' })).toMatch(/after/);
  });
});
