import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('work_schedule')
export class WorkSchedule {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'date', unique: true })
  effective_from: string;

  /** HH:mm in WIB, like every clock time stored as text. */
  @Column({ type: 'char', length: 5 })
  start_time: string;

  @Column({ type: 'char', length: 5 })
  end_time: string;

  @Column({ type: 'int', default: 0 })
  grace_minutes: number;

  @CreateDateColumn()
  created_at: Date;
}
