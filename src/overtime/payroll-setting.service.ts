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

  async get() {
    // A row that was not saved yet has the defaults of the columns.
    if (!(await this.settings.existsBy({ id: ONLY_ROW }))) {
      await this.settings.createQueryBuilder().insert().values({ id: ONLY_ROW }).orIgnore().execute();
    }
    const { overtime_rate, health_wage_cap, pension_wage_cap, jkk_rate } = await this.settings.findOneByOrFail({
      id: ONLY_ROW,
    });
    return { overtime_rate, health_wage_cap, pension_wage_cap, jkk_rate };
  }

  /** Settings that are left out keep their value. */
  async save(changes: PayrollSettingsDto) {
    await this.settings.upsert({ id: ONLY_ROW, ...changes }, ['id']);
    return this.get();
  }
}
