import { TaxStatus } from 'src/entity/employee-profile.entity';
import { TER_TABLES, TerCategory } from './ter-tables';

const FREE_INCOME: Record<TaxStatus, number> = {
  [TaxStatus.TK0]: 54_000_000,
  [TaxStatus.TK1]: 58_500_000,
  [TaxStatus.TK2]: 63_000_000,
  [TaxStatus.TK3]: 67_500_000,
  [TaxStatus.K0]: 58_500_000,
  [TaxStatus.K1]: 63_000_000,
  [TaxStatus.K2]: 67_500_000,
  [TaxStatus.K3]: 72_000_000,
};

/** Article 17: [up to this taxable income, percent]. */
const BRACKETS = [
  [60_000_000, 5],
  [250_000_000, 15],
  [500_000_000, 25],
  [5_000_000_000, 30],
  [Infinity, 35],
];

const MAX_POSITION_COSTS_A_MONTH = 500_000;

export function taxCategory(status: TaxStatus): TerCategory {
  const free = FREE_INCOME[status];
  if (free <= 58_500_000) return 'A';
  return free <= 67_500_000 ? 'B' : 'C';
}

/**
 * The tax of a month (January to November) when the company pays it. That payment is
 * income too, so this is the smallest T with T = rate(gross + T) x (gross + T).
 */
export function monthlyAllowance(gross: number, category: TerCategory): number {
  for (const [upTo, percent] of TER_TABLES[category]) {
    const rate = Math.round(percent * 100); // of 10,000, to calculate in whole numbers
    const tax = Math.round((gross * rate) / (10_000 - rate));
    if (gross + tax <= upTo) return tax;
  }
  throw new Error('The last bracket has no upper bound');
}

export interface TaxYear {
  gross: number;
  /** JHT and JP paid by the employee. */
  pension: number;
  months: number;
  status: TaxStatus;
}

export function yearlyTax({ gross, pension, months, status }: TaxYear): number {
  const positionCosts = Math.min(Math.floor(gross / 20), MAX_POSITION_COSTS_A_MONTH * months);
  const net = gross - positionCosts - pension - FREE_INCOME[status];
  const taxable = Math.max(0, Math.floor(net / 1000) * 1000);
  let from = 0;
  let tax = 0;
  for (const [upTo, percent] of BRACKETS) {
    tax += (Math.max(0, Math.min(taxable, upTo) - from) * percent) / 100;
    from = upTo;
  }
  return Math.round(tax);
}

/** What the company still pays at the end of the year, with the tax on that payment itself. */
export function yearlyAllowance(year: TaxYear, withheld: number): number {
  let allowance = 0;
  // Rises to the smallest answer: every extra rupiah costs at most 35 percent.
  for (;;) {
    const due = Math.max(0, yearlyTax({ ...year, gross: year.gross + allowance }) - withheld);
    if (due <= allowance) return allowance;
    allowance = due;
  }
}
