import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Salary } from '../entity/salary.entity';
import { AttendanceModule } from '../attendance/attendance.module';
import { OvertimeModule } from '../overtime/overtime.module';
import { ProfileModule } from '../profile/profile.module';
import { SalaryService } from './salary.service';
import { SalaryController } from './salary.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Salary]), AttendanceModule, OvertimeModule, ProfileModule],
  controllers: [SalaryController],
  providers: [SalaryService],
})
export class SalaryModule {}
