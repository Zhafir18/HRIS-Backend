import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { AllowanceListQueryDto, UpdateAllowanceDto } from './dto/leave.dto';
import { LeaveBalanceService } from './leave-balance.service';

@Controller('leave-allowances')
@UseGuards(JwtAuthGuard, RolesGuard)
@RolesDecorator('Admin')
export class LeaveAllowanceController {
  constructor(private readonly balanceService: LeaveBalanceService) {}

  @Get()
  findAll(@Query() query: AllowanceListQueryDto) {
    return this.balanceService.list(query);
  }

  @Put(':userId')
  update(@Param('userId', ParseUUIDPipe) userId: string, @Body() data: UpdateAllowanceDto) {
    return this.balanceService.update(userId, data);
  }
}
