import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, MoreThan, Repository } from 'typeorm';
import { wibDate } from 'src/common/wib-time';
import { WorkSchedule } from 'src/entity/work-schedule.entity';
import { Schedule, scheduleFor } from './schedule';
import { SaveWorkScheduleDto } from './work-schedule.dto';

const toView = ({ id, effective_from, start_time, end_time, grace_minutes }: WorkSchedule) => ({
  id,
  effective_from,
  start_time,
  end_time,
  grace_minutes,
});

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
    if (data.effective_from < wibDate(new Date())) {
      throw new BadRequestException('Work hours can only change from today or later');
    }
    if (data.end_time <= data.start_time) {
      throw new BadRequestException('The end time must be after the start time');
    }
    // One statement, so two simultaneous saves for a date cannot clash.
    await this.schedules.upsert({ ...data }, ['effective_from']);
    return toView(await this.schedules.findOneByOrFail({ effective_from: data.effective_from }));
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
