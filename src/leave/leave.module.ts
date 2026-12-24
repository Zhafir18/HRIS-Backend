import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LeaveService } from './leave.service';
import { LeaveController } from './leave.controller';
import { LeaveBalanceService } from './leave-balance.service';
import { LeaveAllowanceController } from './leave-allowance.controller';
import { LeaveCalendarService } from './leave-calendar.service';
import { HolidayService } from './holiday.service';
import { HolidayController } from './holiday.controller';
import { LeaveRequest } from 'src/entity/leave-request.entity';
import { Department } from 'src/entity/department.entity';
import { Holiday } from 'src/entity/holiday.entity';
import { LeaveAllowance } from 'src/entity/leave-allowance.entity';
import { Users } from 'src/entity/users.entity';
import { NotificationModule } from 'src/notification/notification.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([LeaveRequest, Users, Department, Holiday, LeaveAllowance]),
    NotificationModule,
  ],
  controllers: [LeaveController, LeaveAllowanceController, HolidayController],
  providers: [LeaveService, LeaveBalanceService, LeaveCalendarService, HolidayService],
  exports: [LeaveService],
})
export class LeaveModule {}
