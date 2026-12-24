import { TaxStatus } from 'src/entity/employee-profile.entity';
import { SalaryItemKind, SalaryItemType, SalaryTax } from 'src/entity/salary.entity';
import { StatutoryInput, statutoryOf } from './statutory';

const { EARNING, DEDUCTION } = SalaryItemType;
const settings = { health_wage_cap: 12_000_000, pension_wage_cap: 11_086_300, jkk_rate: 0.24 };
const profile = {
  base_salary: null,
  tax_status: TaxStatus.TK0,
  bpjs_health: true,
  bpjs_employment: true,
  bpjs_pension: true,
};
const noBpjs = { ...profile, bpjs_health: false, bpjs_employment: false, bpjs_pension: false };
const slip = (changes: Partial<StatutoryInput> = {}): StatutoryInput => ({
  year: 2027,
  month: 5,
  base: 10_000_000,
  items: [],
  isFinal: false,
  profile,
  settings,
  firstDay: '2020-01-01',
  earlier: [],
  ...changes,
});
const lines = (input: StatutoryInput) => statutoryOf(input).items.map(({ label, amount }) => [label, amount]);
const tax = (changes: Partial<SalaryTax> = {}): SalaryTax => ({
  status: TaxStatus.TK0,
  is_final: false,
  gross: 10_000_000,
  pension: 0,
  withheld: 200_000,
  ...changes,
});
const months = (count: number, changes: Partial<SalaryTax> = {}) =>
  Array.from({ length: count }, (_, i) => ({ month: i + 1, tax: tax(changes) }));

describe('BPJS and PPh 21 of a slip', () => {
  it('deducts the employee share and taxes the company share', () => {
    const result = statutoryOf(slip());
    expect(result.items.slice(0, 3).map(({ type, label, amount }) => [type, label, amount])).toEqual([
      [DEDUCTION, 'BPJS Kesehatan (1%)', 100_000],
      [DEDUCTION, 'BPJS JHT (2%)', 200_000],
      [DEDUCTION, 'BPJS JP (1%)', 100_000],
    ]);
    // 10,000,000 + 400,000 + 24,000 + 30,000, and the allowance on top.
    expect(result.tax!.gross - result.tax!.withheld).toBe(10_454_000);
    expect(result.tax!.pension).toBe(300_000);
    const [allowance, deduction] = result.items.slice(3);
    expect([allowance.type, deduction.type]).toEqual([EARNING, DEDUCTION]);
    expect(allowance.amount).toBe(deduction.amount);
  });

  it('stops at the wage caps', () => {
    expect(lines(slip({ base: 20_000_000 })).slice(0, 3)).toEqual([
      ['BPJS Kesehatan (1%)', 120_000],
      ['BPJS JHT (2%)', 400_000],
      ['BPJS JP (1%)', 110_863],
    ]);
  });

  it('leaves out what is turned off', () => {
    expect(lines(slip({ profile: noBpjs, base: 5_000_000 }))).toEqual([]);
    expect(lines(slip({ profile: { ...noBpjs, bpjs_health: true }, base: 5_000_000 }))).toEqual([
      ['BPJS Kesehatan (1%)', 50_000],
    ]);
  });

  it('lowers the taxed income only for absence', () => {
    const line = (type: SalaryItemType, amount: number, kind?: SalaryItemKind) => ({ type, label: 'x', amount, kind });
    const gross = (items: StatutoryInput['items']) => {
      const { tax } = statutoryOf(slip({ profile: noBpjs, items }));
      return tax!.gross - tax!.withheld;
    };
    expect(gross([line(DEDUCTION, 1_000_000, SalaryItemKind.ATTENDANCE)])).toBe(9_000_000);
    expect(gross([line(DEDUCTION, 1_000_000)])).toBe(10_000_000);
    expect(gross([line(EARNING, 1_000_000)])).toBe(11_000_000);
  });

  it('settles the year in December', () => {
    const { items, tax: result } = statutoryOf(slip({ month: 12, profile: noBpjs, earlier: months(11) }));
    // 60,941,000 taxable with the allowance: 3,000,000 + 15% of 941,000, minus 2,200,000 withheld.
    expect(items.map(({ label, amount }) => [label, amount])).toEqual([
      ['Tax allowance (PPh 21)', 941_150],
      ['PPh 21', 941_150],
    ]);
    expect(result).toMatchObject({ is_final: true, withheld: 941_150, gross: 10_941_150 });
  });

  it('pays back what was withheld too much', () => {
    const { items, tax: result } = statutoryOf(
      slip({ month: 12, profile: noBpjs, earlier: months(11, { withheld: 300_000 }) }),
    );
    expect(items).toEqual([{ type: EARNING, label: 'PPh 21 refund', amount: 300_000, kind: SalaryItemKind.TAX }]);
    expect(result).toMatchObject({ withheld: -300_000, gross: 10_000_000 });
  });

  it('settles earlier for someone who leaves', () => {
    const { items } = statutoryOf(slip({ month: 3, isFinal: true, profile: noBpjs, earlier: months(2) }));
    // 30,000,000 is below the free income: all 400,000 comes back.
    expect(items.map(({ label, amount }) => [label, amount])).toEqual([['PPh 21 refund', 400_000]]);
  });

  it('makes no tax line when earlier months have no tax data', () => {
    const earlier = [...months(9), { month: 10, tax: null }];
    const december = slip({ month: 12, earlier });
    const result = statutoryOf(december);
    expect(result.tax).toBeNull();
    expect(result.items.map(({ kind }) => kind)).toEqual(Array(3).fill(SalaryItemKind.BPJS));
    expect(result.notices).toEqual([{ code: 'TAX_MONTHS_MISSING', months: [10, 11] }]);

    const missing = (firstDay: string) => statutoryOf({ ...december, firstDay, earlier: [] }).notices;
    expect(missing('2027-12-10')).toEqual([]);
    expect(missing('2027-10-29')).toEqual([{ code: 'TAX_MONTHS_MISSING', months: [10, 11] }]);
    // A Saturday: the first working day is in November.
    expect(missing('2027-10-30')).toEqual([{ code: 'TAX_MONTHS_MISSING', months: [11] }]);
  });

  it('takes no BPJS from a month without pay', () => {
    const absence = { type: DEDUCTION, label: 'x', amount: 10_000_000, kind: SalaryItemKind.ATTENDANCE };
    const result = statutoryOf(slip({ items: [absence] }));
    expect(result).toMatchObject({ items: [], notices: [{ code: 'NO_BPJS' }], tax: { gross: 0, withheld: 0 } });
  });

  it('says when the tax status changed during the year', () => {
    const earlier = months(11, { status: TaxStatus.K1 });
    expect(statutoryOf(slip({ month: 12, earlier })).notices).toEqual([{ code: 'TAX_STATUS_CHANGED' }]);
  });

  it('calculates without a tax status as TK/0 and says so', () => {
    const result = statutoryOf(slip({ profile: { ...profile, tax_status: null } }));
    expect(result.notices).toEqual([{ code: 'NO_TAX_STATUS' }]);
    expect(result.items).toEqual(statutoryOf(slip()).items);
  });
});
