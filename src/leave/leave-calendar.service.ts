import { Injectable } from '@nestjs/common';
import { InjectEntityManager } from '@nestjs/typeorm';
import { Between, EntityManager, In, IsNull, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import type { Actor } from 'src/approval/approval.service';
import { visibleDepartment } from 'src/approval/department-scope';
import { monthDates } from 'src/attendance/attendance-recap';
import { RecapQueryDto } from 'src/attendance/dto/recap-query.dto';
import { Holiday } from 'src/entity/holiday.entity';
import { LeaveRequest, LeaveStatus } from 'src/entity/leave-request.entity';

@Injectable()
export class LeaveCalendarService {
  constructor(@InjectEntityManager() private readonly manager: EntityManager) {}

  async month(actor: Actor, query: RecapQueryDto) {
    const department_id = await visibleDepartment(this.manager, actor, query);
    const dates = monthDates(query.month);
    const [first, last] = [dates[0], dates[dates.length - 1]];

    const [holidays, leaves] = await Promise.all([
      this.manager.find(Holiday, { where: { date: Between(first, last) }, order: { date: 'ASC' } }),
      this.manager.find(LeaveRequest, {
        where: {
          status: In([LeaveStatus.PENDING, LeaveStatus.APPROVED]),
          start_date: LessThanOrEqual(last),
          end_date: MoreThanOrEqual(first),
          user: { deleted_at: IsNull(), ...(department_id ? { department_id } : {}) },
        },
        relations: ['user'],
        order: { start_date: 'ASC', user: { username: 'ASC' }, id: 'ASC' },
      }),
    ]);
    return {
      month: query.month,
      holidays: holidays.map(({ date, name }) => ({ date, name })),
      // Without the reason: a calendar does not need it, and it can be private.
      leaves: leaves.map(({ id, start_date, end_date, type, status, user }) => ({
        id,
        start_date,
        end_date,
        type,
        status,
        user: { id: user.id, username: user.username },
      })),
    };
  }
}
