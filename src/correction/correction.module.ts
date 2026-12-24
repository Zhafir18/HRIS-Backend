import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApprovalModule } from 'src/approval/approval.module';
import { AttendanceModule } from 'src/attendance/attendance.module';
import { AttendanceCorrection } from 'src/entity/attendance-correction.entity';
import { WorkScheduleModule } from 'src/work-schedule/work-schedule.module';
import { CorrectionController } from './correction.controller';
import { CorrectionService } from './correction.service';

@Module({
  imports: [TypeOrmModule.forFeature([AttendanceCorrection]), ApprovalModule, AttendanceModule, WorkScheduleModule],
  controllers: [CorrectionController],
  providers: [CorrectionService],
  exports: [CorrectionService],
})
export class CorrectionModule {}
