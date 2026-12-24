import {
  Column,
  CreateDateColumn,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Users } from 'src/entity/users.entity';
import { encrypted } from 'src/encryption/encrypted';

export enum RequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

/** Columns shared by everything an employee asks for and a head or Admin decides. */
export abstract class ApprovalRequest {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => Users)
  @JoinColumn({ name: 'user_id' })
  user: Users;

  /** WIB */
  @Column({ type: 'date' })
  date: string;

  @Column({ type: 'text', transformer: encrypted.text('request.reason') })
  reason: string;

  @Column({ type: 'varchar', length: 20, default: RequestStatus.PENDING })
  status: RequestStatus;

  @Column({ type: 'text', nullable: true, transformer: encrypted.text('request.review_notes') })
  review_notes: string | null;

  @Column({ type: 'uuid', nullable: true })
  reviewed_by: string | null;

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}
