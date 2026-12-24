import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApprovalModule } from 'src/approval/approval.module';
import { OvertimeRequest } from 'src/entity/overtime-request.entity';
import { PayrollSetting } from 'src/entity/payroll-setting.entity';
import { OvertimeController } from './overtime.controller';
import { OvertimeService } from './overtime.service';
import { PayrollSettingController } from './payroll-setting.controller';
import { PayrollSettingService } from './payroll-setting.service';

@Module({
  imports: [TypeOrmModule.forFeature([OvertimeRequest, PayrollSetting]), ApprovalModule],
  controllers: [OvertimeController, PayrollSettingController],
  providers: [OvertimeService, PayrollSettingService],
  exports: [OvertimeService, PayrollSettingService],
})
export class OvertimeModule {}
