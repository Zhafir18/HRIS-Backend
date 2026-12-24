import { TaxStatus } from 'src/entity/employee-profile.entity';
import { monthlyAllowance, taxCategory, yearlyAllowance, yearlyTax } from './income-tax';
import { TER_TABLES, TerCategory } from './ter-tables';

const categories: TerCategory[] = ['A', 'B', 'C'];
const rateOf = (total: number, category: TerCategory) => TER_TABLES[category].find(([upTo]) => total <= upTo)![1];

describe('PPh 21', () => {
  it('has complete tables', () => {
    expect(categories.map((c) => TER_TABLES[c].length)).toEqual([44, 40, 41]);
    expect(categories.map((c) => TER_TABLES[c][0])).toEqual([[5_400_000, 0], [6_200_000, 0], [6_600_000, 0]]);
    for (const c of categories) {
      expect(TER_TABLES[c].at(-1)).toEqual([Infinity, 34]);
      TER_TABLES[c].slice(1).forEach(([upTo, rate], i) => {
        expect(upTo).toBeGreaterThan(TER_TABLES[c][i][0]);
        expect(rate).toBeGreaterThan(TER_TABLES[c][i][1]);
      });
    }
  });

  it('puts each status in its category', () => {
    const { TK0, TK1, TK2, TK3, K0, K1, K2, K3 } = TaxStatus;
    expect([TK0, TK1, K0, TK2, TK3, K1, K2, K3].map(taxCategory).join('')).toBe('AAABBBBC');
  });

  it('pays exactly the tax on the pay with the allowance', () => {
    expect(monthlyAllowance(5_400_000, 'A')).toBe(0);
    // 2.25% of 10,230,179. Without the allowance it would be 2% of 10,000,000.
    expect(monthlyAllowance(10_000_000, 'A')).toBe(230_179);
    for (const c of categories) {
      for (let gross = 0; gross < 2_000_000_000; gross = Math.ceil(gross * 1.003) + 9_973) {
        const tax = monthlyAllowance(gross, c);
        const total = gross + tax;
        if (Math.round((total * Math.round(rateOf(total, c) * 100)) / 10_000) !== tax) throw new Error(`${c} ${gross}`);
      }
    }
  });

  it('calculates the tax of a year', () => {
    const year = { gross: 120_000_000, pension: 0, months: 12, status: TaxStatus.TK0 };
    // 120,000,000 - 6,000,000 - 54,000,000 = 60,000,000 at 5%.
    expect(yearlyTax(year)).toBe(3_000_000);
    expect(yearlyTax({ ...year, pension: 3_600_000 })).toBe(2_820_000);
    expect(yearlyTax({ ...year, status: TaxStatus.K3 })).toBe(2_100_000);
    // 5% of 120,000,000 is more than 6 x 500,000.
    expect(yearlyTax({ ...year, months: 6 })).toBe(3_450_000);
    // Example in PMK 168/2023: 15,500,000 a month from September on.
    expect(yearlyTax({ gross: 62_000_000, pension: 400_000, months: 4, status: TaxStatus.TK0 })).toBe(280_000);
    expect(yearlyTax({ ...year, gross: 54_000_000 })).toBe(0);
    // 6,000,000,000 taxable: 3,000,000 + 28,500,000 + 62,500,000 + 1,350,000,000 + 350,000,000.
    expect(yearlyTax({ ...year, gross: 6_060_000_000 })).toBe(1_794_000_000);
  });

  it('settles the year including the tax on the last allowance', () => {
    for (let gross = 50_000_000; gross < 9_000_000_000; gross = Math.ceil(gross * 1.07)) {
      const year = { gross, pension: 1_234_567, months: 12, status: TaxStatus.K1 };
      const withheld = Math.floor(yearlyTax(year) * 0.8);
      const last = yearlyAllowance(year, withheld);
      expect(yearlyTax({ ...year, gross: gross + last }) - withheld).toBe(last);
    }
  });
});
