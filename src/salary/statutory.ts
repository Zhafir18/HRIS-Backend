import { SalaryItem, SalaryItemKind, SalaryItemType, SalaryTax } from 'src/entity/salary.entity';
import { TaxStatus } from 'src/entity/employee-profile.entity';
import { monthlyAllowance, taxCategory, yearlyAllowance, yearlyTax } from './income-tax';
import { toCents } from './payslip';

export interface StatutoryProfile {
  base_salary: number | null;
  tax_status: TaxStatus | null;
  bpjs_health: boolean;
  bpjs_employment: boolean;
  bpjs_pension: boolean;
}

export interface StatutorySettings {
  health_wage_cap: number;
  pension_wage_cap: number;
  /** Percent; depends on the risk class of the company. */
  jkk_rate: number;
}

export interface EarlierSlip {
  month: number;
  tax: SalaryTax | null;
}

export interface StatutoryInput {
  year: number;
  month: number;
  base: number;
  items: SalaryItem[];
  /** The last slip of someone who leaves. December always counts as final. */
  isFinal: boolean;
  profile: StatutoryProfile;
  settings: StatutorySettings;
  /** YYYY-MM-DD from which the employee earned money here. */
  firstDay: string;
  /** Slips of the same year and earlier months. */
  earlier: EarlierSlip[];
}

export interface Statutory {
  items: SalaryItem[];
  /** Null when the tax could not be calculated. */
  tax: SalaryTax | null;
  notices: StatutoryNotice[];
}

export type StatutoryNotice =
  | { code: 'NO_TAX_STATUS' | 'TAX_STATUS_CHANGED' | 'NO_BPJS' }
  | { code: 'TAX_MONTHS_MISSING'; months: number[] };

const { EARNING, DEDUCTION } = SalaryItemType;
const { ATTENDANCE, BPJS, TAX } = SalaryItemKind;
const DECEMBER = 12;

/** Whole rupiah. */
const percentOf = (amount: number, percent: number) =>
  Math.round((toCents(amount) * Math.round(percent * 100)) / 1_000_000);

function bpjsOf(base: number, profile: StatutoryProfile, settings: StatutorySettings) {
  const health = profile.bpjs_health ? Math.min(base, settings.health_wage_cap) : 0;
  const employment = profile.bpjs_employment ? base : 0;
  const pension = profile.bpjs_pension ? Math.min(base, settings.pension_wage_cap) : 0;

  const oldAge = percentOf(employment, 2);
  const pensionShare = percentOf(pension, 1);
  const deduction = (label: string, amount: number): SalaryItem => ({ type: DEDUCTION, label, amount, kind: BPJS });
  return {
    items: [
      deduction('BPJS Kesehatan (1%)', percentOf(health, 1)),
      deduction('BPJS JHT (2%)', oldAge),
      deduction('BPJS JP (1%)', pensionShare),
    ].filter(({ amount }) => amount > 0),
    /** Paid by the company and taxed as income: health, JKK and JKM. */
    taxedCompanyShare: percentOf(health, 4) + percentOf(employment, settings.jkk_rate) + percentOf(employment, 0.3),
    /** Paid by the employee and deducted from the yearly income. */
    pension: oldAge + pensionShare,
  };
}

/** Earlier months of this year that the employee worked but that have no tax data. */
function missingMonths({ year, month, firstDay, earlier }: StatutoryInput): number[] {
  // Someone who starts on the last weekend of a month has no slip for that month.
  const start = new Date(firstDay);
  while ([0, 6].includes(start.getUTCDay())) start.setUTCDate(start.getUTCDate() + 1);
  const first = start.getUTCFullYear() < year ? 1 : start.getUTCMonth() + 1;
  const known = new Set(earlier.filter(({ tax }) => tax).map((slip) => slip.month));
  return Array.from({ length: month - 1 }, (_, i) => i + 1).filter((m) => m >= first && !known.has(m));
}

/** BPJS and PPh 21 lines of a slip. The company pays the tax, through an allowance of the same amount. */
export function statutoryOf(input: StatutoryInput): Statutory {
  const { base, items, profile, settings, earlier } = input;
  const isFinal = input.isFinal || input.month === DECEMBER;
  const status = profile.tax_status ?? TaxStatus.TK0;
  const notices: StatutoryNotice[] = profile.tax_status ? [] : [{ code: 'NO_TAX_STATUS' }];

  const paid = items.reduce((total, { type, amount, kind }) => {
    if (type === EARNING) return total + toCents(amount);
    return kind === ATTENDANCE ? total - toCents(amount) : total;
  }, toCents(base));
  const fullBpjs = bpjsOf(base, profile, settings);
  const share = fullBpjs.items.reduce((total, { amount }) => total + toCents(amount), 0);
  // After a month of unpaid leave there is nothing to take the share from.
  const isTooLow = share > 0 && paid < share;
  const bpjs = isTooLow ? { items: [], taxedCompanyShare: 0, pension: 0 } : fullBpjs;
  if (isTooLow) notices.push({ code: 'NO_BPJS' });
  const gross = Math.max(0, Math.floor(paid / 100) + bpjs.taxedCompanyShare);

  const result = (allowance: number, refund = 0): Statutory => ({
    items: [
      ...bpjs.items,
      { type: EARNING, label: 'Tax allowance (PPh 21)', amount: allowance, kind: TAX },
      { type: DEDUCTION, label: 'PPh 21', amount: allowance, kind: TAX },
      { type: EARNING, label: 'PPh 21 refund', amount: refund, kind: TAX },
    ].filter(({ amount }) => amount > 0),
    tax: {
      status,
      is_final: isFinal,
      gross: gross + allowance,
      pension: bpjs.pension,
      withheld: allowance - refund,
    },
    notices,
  });

  if (!isFinal) return result(monthlyAllowance(gross, taxCategory(status)));

  const months = missingMonths(input);
  if (months.length > 0) {
    return { items: bpjs.items, tax: null, notices: [...notices, { code: 'TAX_MONTHS_MISSING', months }] };
  }
  const known = earlier.flatMap(({ tax }) => (tax ? [tax] : []));
  // The status of 1 January counts for the whole year.
  if (known.some((tax) => tax.status !== status)) notices.push({ code: 'TAX_STATUS_CHANGED' });
  const sum = (key: 'gross' | 'pension' | 'withheld') => known.reduce((total, tax) => total + tax[key], 0);
  const year = {
    gross: sum('gross') + gross,
    pension: sum('pension') + bpjs.pension,
    months: known.length + 1,
    status,
  };
  const withheld = sum('withheld');
  const refund = Math.max(0, withheld - yearlyTax(year));
  return result(refund > 0 ? 0 : yearlyAllowance(year, withheld), refund);
}
