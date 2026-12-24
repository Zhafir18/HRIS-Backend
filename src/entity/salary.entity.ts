import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { encrypted } from 'src/encryption/encrypted';
import type { TaxStatus } from './employee-profile.entity';
import { Users } from './users.entity';

export enum SalaryStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
}

export enum SalaryItemType {
  EARNING = 'EARNING',
  DEDUCTION = 'DEDUCTION',
}

export enum SalaryItemKind {
  /** Pay not earned because of absence. Lowers the taxed income. */
  ATTENDANCE = 'ATTENDANCE',
  BPJS = 'BPJS',
  TAX = 'TAX',
}

export interface SalaryItem {
  type: SalaryItemType;
  label: string;
  amount: number;
  /** Missing for lines someone added by hand. */
  kind?: SalaryItemKind;
}

/** Kept for the yearly PPh 21 calculation at the end of the year. */
export interface SalaryTax {
  status: TaxStatus;
  is_final: boolean;
  /** With the tax allowance and the taxed company share of BPJS. */
  gross: number;
  /** JHT and JP paid by the employee. */
  pension: number;
  /** Below zero when tax was paid back. */
  withheld: number;
}

/** Attendance of the month as it was when the slip was made. */
export interface SalaryAttendance {
  work_days_in_month: number;
  /** Working days before the first or after the last day. Missing in older slips. */
  not_employed?: number;
  present: number;
  late: number;
  absent: number;
  unpaid_leave: number;
  leave_total: number;
  overtime_hours: number;
}

@Entity('salary')
export class Salary {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => Users)
  @JoinColumn({ name: 'user_id' })
  user: Users;

  /** Net pay. */
  @Column({ type: 'text', transformer: encrypted.decimal('salary.amount', 2) })
  amount: number;

  // Slips from before these columns only have the net pay.
  @Column({ type: 'text', nullable: true, transformer: encrypted.number('salary.base_salary', 2) })
  base_salary: number | null;

  @Column({ type: 'text', nullable: true, transformer: encrypted.json('salary.items') })
  items: SalaryItem[] | null;

  @Column({ type: 'text', nullable: true, transformer: encrypted.json('salary.attendance') })
  attendance: SalaryAttendance | null;

  /** Null when the tax was not calculated by the app. */
  @Column({ type: 'text', nullable: true, transformer: encrypted.json('salary.tax') })
  tax: SalaryTax | null;

  @Column({ type: 'timestamp', nullable: true })
  paid_at: Date | null;

  @Column({ type: 'int' })
  month: number;

  @Column({ type: 'int' })
  year: number;

  @Column({
    type: 'enum',
    enum: SalaryStatus,
    default: SalaryStatus.PENDING,
  })
  status: SalaryStatus;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
