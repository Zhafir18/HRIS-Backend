import { Column, Entity } from 'typeorm';
import { ApprovalRequest } from 'src/approval/approval-request.entity';
import { decimalAsNumber } from 'src/common/decimal';

@Entity('overtime_request')
export class OvertimeRequest extends ApprovalRequest {
  @Column({ type: 'char', length: 5 })
  start_time: string;

  /** At or before the start means the next day. */
  @Column({ type: 'char', length: 5 })
  end_time: string;

  @Column({ type: 'decimal', precision: 4, scale: 2, transformer: decimalAsNumber })
  hours: number;
}
