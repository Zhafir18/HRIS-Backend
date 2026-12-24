import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Department } from './department.entity';
import { Users } from './users.entity';

@Entity('announcement')
export class Announcement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 150 })
  title: string;

  @Column({ type: 'text' })
  body: string;

  /** Null means everyone. */
  @Column({ type: 'uuid', nullable: true })
  department_id: string | null;

  // Goes with its department: emptying the column instead would show it to everyone.
  @ManyToOne(() => Department, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'department_id' })
  department: Department;

  @Column({ type: 'uuid' })
  created_by: string;

  @ManyToOne(() => Users)
  @JoinColumn({ name: 'created_by' })
  author: Users;

  @CreateDateColumn()
  created_at: Date;
}
