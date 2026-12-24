import { Module } from '@nestjs/common';
import { AttendanceService } from './attendance.service';
import { AttendanceRecapService } from './attendance-recap.service';
import { AttendanceController } from './attendance.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Attendance } from 'src/entity/attendance.entity';
import { WorkScheduleModule } from 'src/work-schedule/work-schedule.module';
import { Office } from 'src/entity/office.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Attendance, Office]),
    WorkScheduleModule,
  ],
  providers: [AttendanceService, AttendanceRecapService],
  controllers: [AttendanceController],
  exports: [AttendanceRecapService],
})
export class AttendanceModule {}
