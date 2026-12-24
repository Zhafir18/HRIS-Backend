import { ContractFilter, contractEndRange, contractProblem } from './profile-rules';

const check = (contract_type: any, contract_end: string | null, join_date: string | null = null) =>
  contractProblem({ contract_type, contract_end, join_date });

describe('contract rules', () => {
  it('allows an end date only for a contract or internship', () => {
    expect([check('CONTRACT', '2027-01-01'), check('INTERN', '2027-01-01')]).toEqual([null, null]);
    expect([check('PERMANENT', null), check(null, null), check('CONTRACT', null)]).toEqual([null, null, null]);
    expect(check('PERMANENT', '2027-01-01')).toMatch(/Only/);
    expect(check(null, '2027-01-01')).toMatch(/Only/);
  });

  it('does not end before the first day', () => {
    expect(check('CONTRACT', '2027-01-01', '2027-01-01')).toBeNull();
    expect(check('CONTRACT', '2026-12-31', '2027-01-01')).toMatch(/before/);
  });
});

describe('contractEndRange', () => {
  it.each([
    [ContractFilter.ATTENTION, { to: '2027-01-23' }],
    [ContractFilter.WITHIN_90_DAYS, { from: '2026-12-24', to: '2027-03-24' }],
    [ContractFilter.ENDED, { to: '2026-12-23' }],
  ])('%s', (filter, range) => {
    expect(contractEndRange(filter, '2026-12-24')).toEqual(range);
  });
});
