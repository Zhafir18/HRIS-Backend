import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, In, Repository } from 'typeorm';
import { RequestStatus } from 'src/approval/approval-request.entity';
import { ApprovalService } from 'src/approval/approval.service';
import { RequestService } from 'src/approval/request.service';
import { addDays, wibDate } from 'src/common/wib-time';
import { OvertimeRequest } from 'src/entity/overtime-request.entity';
import { Users } from 'src/entity/users.entity';
import { firstDayOf } from 'src/profile/employment';
import { overlaps, overtimeHours, overtimeProblem } from './overtime-rules';
import { CreateOvertimeDto } from './overtime.dto';

@Injectable()
export class OvertimeService extends RequestService<OvertimeRequest> {
  protected readonly canRevoke = true;

  constructor(
    @InjectRepository(OvertimeRequest)
    requests: Repository<OvertimeRequest>,
    approval: ApprovalService,
  ) {
    super(requests, approval, 'Overtime request');
  }

  create(userId: string, data: CreateOvertimeDto): Promise<OvertimeRequest> {
    return this.submit(userId, { ...data, hours: overtimeHours(data.start_time, data.end_time) });
  }

  protected async check(manager: EntityManager, employee: Users, data: CreateOvertimeDto): Promise<void> {
    const problem = overtimeProblem(data, {
      today: wibDate(new Date()),
      firstDay: await firstDayOf(manager, employee),
    });
    if (problem) throw new BadRequestException(problem);

    // The days around it too: overtime can run past midnight.
    const nearby = await manager.findBy(OvertimeRequest, {
      user_id: employee.id,
      date: Between(addDays(data.date, -1), addDays(data.date, 1)),
      status: In([RequestStatus.PENDING, RequestStatus.APPROVED]),
    });
    const clash = nearby.find((other) => overlaps(other, data));
    if (clash) {
      throw new ConflictException(
        `This overlaps other overtime (${clash.date}, ${clash.start_time} to ${clash.end_time})`,
      );
    }
  }
}
