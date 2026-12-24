import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { PayrollSetting } from 'src/entity/payroll-setting.entity';
import { PayrollSettingsDto } from './overtime.dto';

const ONLY_ROW = 1;

@Injectable()
export class PayrollSettingService {
  constructor(
    @InjectRepository(PayrollSetting)
    private readonly settings: Repository<PayrollSetting>,
  ) {}

  async get(): Promise<{ overtime_rate: number }> {
    const row = await this.settings.findOneBy({ id: ONLY_ROW });
    return { overtime_rate: row?.overtime_rate ?? 0 };
  }

  async save({ overtime_rate }: PayrollSettingsDto): Promise<{ overtime_rate: number }> {
    await this.settings.upsert({ id: ONLY_ROW, overtime_rate }, ['id']);
    return this.get();
  }
}
