import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApprovalModule } from 'src/approval/approval.module';
import { AttendanceCorrection } from 'src/entity/attendance-correction.entity';
import { WorkScheduleModule } from 'src/work-schedule/work-schedule.module';
import { CorrectionController } from './correction.controller';
import { CorrectionService } from './correction.service';

@Module({
  imports: [TypeOrmModule.forFeature([AttendanceCorrection]), ApprovalModule, WorkScheduleModule],
  controllers: [CorrectionController],
  providers: [CorrectionService],
})
export class CorrectionModule {}
