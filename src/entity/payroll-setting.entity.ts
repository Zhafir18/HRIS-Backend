import { Column, Entity, PrimaryColumn } from 'typeorm';
import { decimalAsNumber } from 'src/common/decimal';

/** Always one row, with id 1. */
@Entity('payroll_setting')
export class PayrollSetting {
  @PrimaryColumn({ type: 'int' })
  id: number;

  /** Rupiah per hour, the same for everyone. */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 0, transformer: decimalAsNumber })
  overtime_rate: number;

  /** The highest monthly wage that counts for BPJS Kesehatan. */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 12_000_000, transformer: decimalAsNumber })
  health_wage_cap: number;

  /** The same for JP. BPJS changes it every March. */
  @Column({ type: 'decimal', precision: 12, scale: 2, default: 11_086_300, transformer: decimalAsNumber })
  pension_wage_cap: number;

  /** Percent the company pays for JKK, by its risk class. */
  @Column({ type: 'decimal', precision: 4, scale: 2, default: 0.24, transformer: decimalAsNumber })
  jkk_rate: number;
}
