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
}
