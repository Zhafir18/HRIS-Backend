import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, Repository } from 'typeorm';
import { AttendanceRecapService } from 'src/attendance/attendance-recap.service';
import { RequestStatus } from 'src/approval/approval-request.entity';
import { ApprovalService } from 'src/approval/approval.service';
import { RequestService } from 'src/approval/request.service';
import { wibDate, wibDayRange, wibInstant, wibTime } from 'src/common/wib-time';
import { AttendanceCorrection } from 'src/entity/attendance-correction.entity';
import { Attendance, AttendanceStatus } from 'src/entity/attendance.entity';
import { Users } from 'src/entity/users.entity';
import { firstDayOf } from 'src/profile/employment';
import { isLate } from 'src/work-schedule/schedule';
import { WorkScheduleService } from 'src/work-schedule/work-schedule.service';
import { correctionPeriod, correctionProblem } from './correction-rules';
import { CreateCorrectionDto } from './correction.dto';

/** The attendance of one person on one WIB day. */
const onDay = (user_id: string, date: string) => {
  const { start, end } = wibDayRange(date);
  return { user_id, log_in_time: Between(start, end) };
};

@Injectable()
export class CorrectionService extends RequestService<AttendanceCorrection> {
  constructor(
    @InjectRepository(AttendanceCorrection)
    corrections: Repository<AttendanceCorrection>,
    approval: ApprovalService,
    private readonly schedules: WorkScheduleService,
    private readonly recaps: AttendanceRecapService,
  ) {
    super(corrections, approval, 'Attendance correction');
  }

  create(userId: string, data: CreateCorrectionDto): Promise<AttendanceCorrection> {
    return this.submit(userId, data);
  }

  /** The days this employee can ask a correction for, newest first. */
  async days(userId: string) {
    const { manager } = this.requests;
    const employee = await manager.findOneByOrFail(Users, { id: userId });
    const { from, to } = correctionPeriod(wibDate(new Date()), await firstDayOf(manager, employee));
    const [days, pending] = await Promise.all([
      this.recaps.daysOf(userId, from, to),
      manager.find(AttendanceCorrection, {
        select: { id: true, date: true },
        where: { user_id: userId, status: RequestStatus.PENDING, date: Between(from, to) },
      }),
    ]);
    const pendingDates = new Set(pending.map(({ date }) => date));
    return days.reverse().map(({ date, status, check_in, check_out, work_mode, holiday, no_check_out }) => ({
      date,
      status,
      check_in: check_in && wibTime(check_in),
      check_out: check_out && wibTime(check_out),
      work_mode,
      holiday,
      no_check_out,
      is_pending: pendingDates.has(date),
    }));
  }

  protected async check(manager: EntityManager, employee: Users, data: CreateCorrectionDto): Promise<void> {
    const problem = correctionProblem(data, {
      today: wibDate(new Date()),
      firstDay: await firstDayOf(manager, employee),
    });
    if (problem) throw new BadRequestException(problem);

    const hasPending = await manager.existsBy(AttendanceCorrection, {
      user_id: employee.id,
      date: data.date,
      status: RequestStatus.PENDING,
    });
    if (hasPending) throw new ConflictException('You already have a pending correction for this day');
  }

  protected async onApprove(manager: EntityManager, request: AttendanceCorrection): Promise<void> {
    const { user_id, date, work_mode } = request;
    const log_in_time = wibInstant(date, request.check_in);
    const schedule = await this.schedules.forDate(date, manager);
    const changes = {
      log_in_time,
      log_out_time: wibInstant(date, request.check_out),
      work_mode,
      status: isLate(log_in_time, schedule) ? AttendanceStatus.TELAT : AttendanceStatus.TIDAK_TELAT,
      updated_at: new Date(),
    };

    // Only these columns, so the photos and places stay. Old data can have two rows for
    // a day: both change, otherwise the other one could hide the correction.
    const { affected } = await manager.update(Attendance, onDay(user_id, date), changes);
    if (!affected) {
      await manager.insert(Attendance, { ...changes, user_id, location: 'Correction', face_recognition: '' });
    }
  }

  /** What the attendance of that day says now, for comparison. */
  protected async withDetails(requests: AttendanceCorrection[]): Promise<object[]> {
    const records = requests.length
      ? await this.requests.manager.find(Attendance, {
          select: { id: true, user_id: true, log_in_time: true, log_out_time: true },
          where: requests.map(({ user_id, date }) => onDay(user_id, date)),
          order: { log_in_time: 'ASC' },
        })
      : [];
    return requests.map((request) => {
      const record = records.find(
        ({ user_id, log_in_time }) => user_id === request.user_id && wibDate(log_in_time) === request.date,
      );
      const current = record && {
        check_in: wibTime(record.log_in_time),
        check_out: record.log_out_time ? wibTime(record.log_out_time) : null,
      };
      return { ...request, current: current ?? null };
    });
  }
}
