import { Injectable } from '@nestjs/common';
import { InjectEntityManager } from '@nestjs/typeorm';
import { Between, EntityManager, In, IsNull, LessThanOrEqual, MoreThanOrEqual, Not } from 'typeorm';
import { wibDate, wibRange } from 'src/common/wib-time';
import { Attendance } from 'src/entity/attendance.entity';
import { EmployeeProfile } from 'src/entity/employee-profile.entity';
import { Holiday } from 'src/entity/holiday.entity';
import { LeaveRequest, LeaveStatus } from 'src/entity/leave-request.entity';
import { OvertimeRequest } from 'src/entity/overtime-request.entity';
import { Users } from 'src/entity/users.entity';
import { WorkSchedule } from 'src/entity/work-schedule.entity';
import { RequestStatus } from 'src/approval/approval-request.entity';
import type { Actor } from 'src/approval/approval.service';
import { visibleDepartment } from 'src/approval/department-scope';
import { monthDates, recapDays, RecapInput, summarize } from './attendance-recap';
import { buildWorkbook, RecapEmployee } from './attendance-workbook';
import { RecapQueryDto } from './dto/recap-query.dto';

@Injectable()
export class AttendanceRecapService {
  constructor(@InjectEntityManager() private readonly manager: EntityManager) {}

  async recap(actor: Actor, query: RecapQueryDto) {
    const { employees, hasHolidays } = await this.load(actor, query);
    return {
      month: query.month,
      has_holidays: hasHolidays,
      rows: employees.map(({ user, summary }) => ({ user, ...summary })),
    };
  }

  async workbook(actor: Actor, query: RecapQueryDto): Promise<Buffer> {
    return buildWorkbook((await this.load(actor, query)).employees);
  }

  private async load(actor: Actor, query: RecapQueryDto) {
    const { month } = query;
    const departmentId = await visibleDepartment(this.manager, actor, query);
    const dates = monthDates(month);
    const [first, last] = [dates[0], dates[dates.length - 1]];

    const users = await this.manager.find(Users, {
      where: departmentId ? { department_id: departmentId } : {},
      relations: ['department'],
      order: { username: 'ASC', id: 'ASC' },
    });
    const ids = users.map(({ id }) => id);
    const { start, end } = wibRange(first, last);
    const [records, leaves, holidays, schedules, overtime, profiles] = await Promise.all([
      // Without the photos: a month of them would not fit in memory.
      this.manager.find(Attendance, {
        select: { id: true, user_id: true, log_in_time: true, log_out_time: true, work_mode: true },
        where: { user_id: In(ids), log_in_time: Between(start, end) },
      }),
      this.manager.find(LeaveRequest, {
        where: {
          user_id: In(ids),
          status: LeaveStatus.APPROVED,
          start_date: LessThanOrEqual(last),
          end_date: MoreThanOrEqual(first),
        },
      }),
      this.manager.find(Holiday, { where: { date: Between(first, last) } }),
      this.manager.find(WorkSchedule),
      this.manager.find(OvertimeRequest, {
        where: { user_id: In(ids), status: RequestStatus.APPROVED, date: Between(first, last) },
      }),
      // Nothing else of the profile: this recap is not only for Admins.
      this.manager.find(EmployeeProfile, {
        select: { id: true, user_id: true, join_date: true },
        where: { user_id: In(ids), join_date: Not(IsNull()) },
      }),
    ]);

    const recordsOf = groupByUser(records);
    const leavesOf = groupByUser(leaves);
    const overtimeOf = groupByUser(overtime);
    const joinDates = new Map(profiles.map(({ user_id, join_date }) => [user_id, join_date!]));
    const holidayNames = new Map(holidays.map(({ date, name }) => [date, name]));
    const today = wibDate(new Date());

    const employees: RecapEmployee[] = [];
    for (const user of users) {
      // Whichever is later: nobody could check in before having an account.
      const from = [wibDate(user.created_at), joinDates.get(user.id) ?? ''].sort()[1];
      const until = user.deleted_at ? wibDate(user.deleted_at) : null;
      const own = recordsOf.get(user.id) ?? [];
      const wasEmployed = from <= last && (!until || until >= first);
      if (!wasEmployed && own.length === 0) continue;

      const input: RecapInput = {
        month,
        today,
        from,
        until,
        holidays: holidayNames,
        records: own,
        leaves: leavesOf.get(user.id) ?? [],
        schedules,
        overtime: overtimeOf.get(user.id) ?? [],
      };
      const days = recapDays(input);
      employees.push({
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          department: user.department?.name ?? null,
        },
        summary: summarize(days, input),
        days,
      });
    }
    return { employees, hasHolidays: holidays.length > 0 };
  }
}

function groupByUser<T extends { user_id: string }>(items: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const group = groups.get(item.user_id);
    if (group) group.push(item);
    else groups.set(item.user_id, [item]);
  }
  return groups;
}
