import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, In, MoreThan, Repository } from 'typeorm';
import { wibDate, wibDayRange } from 'src/common/wib-time';
import { Attendance, AttendanceStatus } from 'src/entity/attendance.entity';
import { WorkSchedule } from 'src/entity/work-schedule.entity';
import { isLate, Schedule, scheduleFor } from './schedule';
import { SaveWorkScheduleDto } from './work-schedule.dto';

const toView = ({ id, effective_from, start_time, end_time, grace_minutes }: WorkSchedule) => ({
  id,
  effective_from,
  start_time,
  end_time,
  grace_minutes,
});

// Any fixed number will do, as long as no other advisory lock uses it.
const SCHEDULE_LOCK = 7_201_002;

@Injectable()
export class WorkScheduleService {
  constructor(
    @InjectRepository(WorkSchedule)
    private readonly schedules: Repository<WorkSchedule>,
  ) {}

  /** The schedule in force on a WIB date. Inside a transaction, pass its manager. */
  async forDate(date: string, manager: EntityManager = this.schedules.manager): Promise<Schedule> {
    return scheduleFor(await manager.find(WorkSchedule), date);
  }

  /**
   * Like forDate, but new hours cannot be saved until the transaction ends. Otherwise a
   * check-in could store a status from the old hours just after save() updated that day.
   */
  async forDateLocked(date: string, manager: EntityManager): Promise<Schedule> {
    await manager.query('SELECT pg_advisory_xact_lock_shared($1)', [SCHEDULE_LOCK]);
    return this.forDate(date, manager);
  }

  async overview() {
    const history = (await this.schedules.find({ order: { effective_from: 'DESC' } })).map(toView);
    const today = wibDate(new Date());
    return {
      current: { id: null, effective_from: null, ...scheduleFor(history, today) },
      upcoming: history.filter(({ effective_from }) => effective_from > today).at(-1) ?? null,
      history,
    };
  }

  async save(data: SaveWorkScheduleDto) {
    const today = wibDate(new Date());
    if (data.effective_from < today) {
      throw new BadRequestException('Work hours can only change from today or later');
    }
    if (data.end_time <= data.start_time) {
      throw new BadRequestException('The end time must be after the start time');
    }
    return this.schedules.manager.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock($1)', [SCHEDULE_LOCK]);
      // One statement, so two simultaneous saves for a date cannot clash.
      await manager.upsert(WorkSchedule, { ...data }, ['effective_from']);
      if (data.effective_from === today) await this.recheckDay(manager, today, data);
      return toView(await manager.findOneByOrFail(WorkSchedule, { effective_from: data.effective_from }));
    });
  }

  /** People who checked in before the hours of their day changed get the matching status. */
  private async recheckDay(manager: EntityManager, date: string, schedule: Schedule): Promise<void> {
    const { start, end } = wibDayRange(date);
    const records = await manager.find(Attendance, {
      select: { id: true, log_in_time: true },
      where: { log_in_time: Between(start, end) },
    });
    for (const status of [AttendanceStatus.TELAT, AttendanceStatus.TIDAK_TELAT]) {
      const ids = records
        .filter(({ log_in_time }) => isLate(log_in_time, schedule) === (status === AttendanceStatus.TELAT))
        .map(({ id }) => id);
      if (ids.length) await manager.update(Attendance, { id: In(ids) }, { status });
    }
  }

  async remove(id: string): Promise<void> {
    const { affected } = await this.schedules.delete({ id, effective_from: MoreThan(wibDate(new Date())) });
    if (affected) return;
    if (await this.schedules.existsBy({ id })) {
      throw new BadRequestException('Only future work hours can be deleted');
    }
    throw new NotFoundException('Work hours not found');
  }
}
