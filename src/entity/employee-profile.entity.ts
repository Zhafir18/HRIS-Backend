import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { decimalAsNumber } from 'src/common/decimal';
import { Users } from './users.entity';

export enum ContractType {
  PERMANENT = 'PERMANENT',
  CONTRACT = 'CONTRACT',
  INTERN = 'INTERN',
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

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  emergency_name: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  emergency_phone: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  contract_type: ContractType | null;

  @Column({ type: 'date', nullable: true })
  contract_end: string | null;

  @Column({ type: 'decimal', precision: 12, scale: 2, nullable: true, transformer: decimalAsNumber })
  base_salary: number | null;
}
