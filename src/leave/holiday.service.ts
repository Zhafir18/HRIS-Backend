import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Holiday } from 'src/entity/holiday.entity';
import { SaveHolidayDto } from './dto/leave.dto';

const UNIQUE_VIOLATION = '23505';

@Injectable()
export class HolidayService {
  constructor(
    @InjectRepository(Holiday)
    private readonly holidays: Repository<Holiday>,
  ) {}

  findAll(): Promise<Holiday[]> {
    return this.holidays.find({ order: { date: 'ASC' } });
  }

  create({ date, name }: SaveHolidayDto): Promise<Holiday> {
    return this.save(this.holidays.create({ date, name }));
  }

  async update(id: string, { date, name }: SaveHolidayDto): Promise<Holiday> {
    const holiday = await this.holidays.findOne({ where: { id } });
    if (!holiday) throw new NotFoundException('Holiday not found');
    return this.save(Object.assign(holiday, { date, name }));
  }

  async remove(id: string): Promise<void> {
    const { affected } = await this.holidays.delete(id);
    if (!affected) throw new NotFoundException('Holiday not found');
  }

  private async save(holiday: Holiday): Promise<Holiday> {
    try {
      return await this.holidays.save(holiday);
    } catch (error) {
      if (error?.driverError?.code === UNIQUE_VIOLATION) {
        throw new ConflictException('There is already a holiday on this date');
      }
      throw error;
    }
  }
}
