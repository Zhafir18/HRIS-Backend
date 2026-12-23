import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalAsNumber } from 'src/common/decimal';
import { Users } from './users.entity';

export enum SalaryStatus {
  PENDING = 'PENDING',
  PAID = 'PAID',
}

export enum SalaryItemType {
  EARNING = 'EARNING',
  DEDUCTION = 'DEDUCTION',
}

export interface SalaryItem {
  type: SalaryItemType;
  label: string;
  amount: number;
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
  @Column({ type: 'decimal', precision: 12, scale: 2 })
  amount: number;

  // Slips from before these columns only have the net pay.
  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true, transformer: decimalAsNumber })
  base_salary: number | null;

  @Column({ type: 'jsonb', nullable: true })
  items: SalaryItem[] | null;

  @Column({ type: 'jsonb', nullable: true })
  attendance: SalaryAttendance | null;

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
