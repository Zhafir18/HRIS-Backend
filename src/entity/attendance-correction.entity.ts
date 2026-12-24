import { Column, Entity } from 'typeorm';
import { ApprovalRequest } from 'src/approval/approval-request.entity';
import { WorkMode } from './attendance.entity';

@Entity('attendance_correction')
export class AttendanceCorrection extends ApprovalRequest {
  @Column({ type: 'char', length: 5 })
  check_in: string;

  @Column({ type: 'char', length: 5 })
  check_out: string;

  @Column({ type: 'varchar', length: 10 })
  work_mode: WorkMode;
}
