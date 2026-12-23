import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, Unique } from 'typeorm';
import { Users } from './users.entity';

// Only exists for years an Admin has changed; other years follow the last quota.
@Entity('leave_allowance')
@Unique(['user_id', 'year'])
export class LeaveAllowance {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => Users)
  @JoinColumn({ name: 'user_id' })
  user: Users;

  @Column({ type: 'int' })
  year: number;

  /** Days per year, from this year on. */
  @Column({ type: 'int' })
  quota: number;

  /** One-off correction for this year only. */
  @Column({ type: 'int', default: 0 })
  adjustment: number;
}
