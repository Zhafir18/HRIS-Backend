import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { encrypted } from 'src/encryption/encrypted';
import { Users } from './users.entity';

export enum ContractType {
  PERMANENT = 'PERMANENT',
  CONTRACT = 'CONTRACT',
  INTERN = 'INTERN',
}

/** Married (K) or not (TK), with the number of dependants. */
export enum TaxStatus {
  TK0 = 'TK/0',
  TK1 = 'TK/1',
  TK2 = 'TK/2',
  TK3 = 'TK/3',
  K0 = 'K/0',
  K1 = 'K/1',
  K2 = 'K/2',
  K3 = 'K/3',
}

/**
 * Private: only for an Admin and the person themself. Users has no relation to this
 * on purpose, so it cannot come along with a `user` in another answer.
 */
@Entity('employee_profile')
export class EmployeeProfile {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid', unique: true })
  user_id: string;

  @ManyToOne(() => Users)
  @JoinColumn({ name: 'user_id' })
  user: Users;

  @Column({ type: 'varchar', length: 100, nullable: true })
  position: string | null;

  @Column({ type: 'date', nullable: true })
  join_date: string | null;

  @Column({ type: 'text', nullable: true, transformer: encrypted.text('employee_profile.phone') })
  phone: string | null;

  @Column({ type: 'text', nullable: true, transformer: encrypted.text('employee_profile.emergency_name') })
  emergency_name: string | null;

  @Column({ type: 'text', nullable: true, transformer: encrypted.text('employee_profile.emergency_phone') })
  emergency_phone: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  contract_type: ContractType | null;

  @Column({ type: 'date', nullable: true })
  contract_end: string | null;

  @Column({ type: 'text', nullable: true, transformer: encrypted.number('employee_profile.base_salary', 2) })
  base_salary: number | null;

  @Column({ type: 'text', nullable: true, transformer: encrypted.text('employee_profile.tax_status') })
  tax_status: TaxStatus | null;

  @Column({ type: 'boolean', default: true })
  bpjs_health: boolean;

  /** JHT, JKK and JKM. */
  @Column({ type: 'boolean', default: true })
  bpjs_employment: boolean;

  @Column({ type: 'boolean', default: true })
  bpjs_pension: boolean;
}
