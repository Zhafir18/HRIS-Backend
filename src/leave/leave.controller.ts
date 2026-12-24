import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { CreateLeaveRequestDto, LeaveListQueryDto, LeavePeriodDto, UpdateLeaveStatusDto } from './dto/leave.dto';
import { LeaveBalanceService } from './leave-balance.service';
import { RecapQueryDto } from 'src/attendance/dto/recap-query.dto';
import { LeaveCalendarService } from './leave-calendar.service';
import { LeaveService } from './leave.service';

@Controller('leave-requests')
@UseGuards(JwtAuthGuard)
export class LeaveController {
  constructor(
    private readonly leaveService: LeaveService,
    private readonly balanceService: LeaveBalanceService,
    private readonly calendarService: LeaveCalendarService,
  ) {}

  @Post()
  create(@Req() req, @Body() data: CreateLeaveRequestDto) {
    return this.leaveService.create(req.user.userId, data);
  }

  @Get('my')
  findMyLeaves(@Req() req, @Query() query: LeaveListQueryDto) {
    return this.leaveService.findMyLeaves(req.user.userId, query);
  }

  @Get('balance')
  balance(@Req() req) {
    return this.balanceService.balanceOf(req.user.userId);
  }

  @Get('preview')
  preview(@Req() req, @Query() query: LeavePeriodDto) {
    return this.leaveService.preview(req.user.userId, query);
  }

  // Admins and department heads; the service checks which employees.
  @Get('calendar')
  calendar(@Req() req, @Query() query: RecapQueryDto) {
    return this.calendarService.month(req.user, query);
  }

  @Get('team')
  findTeam(@Req() req, @Query() query: LeaveListQueryDto) {
    return this.leaveService.findTeam(req.user, query);
  }

  @Get('team/balances')
  teamBalances(@Req() req) {
    return this.leaveService.teamBalances(req.user);
  }

  @Get('admin')
  @UseGuards(RolesGuard)
  @RolesDecorator('Admin')
  findAll(@Query() query: LeaveListQueryDto) {
    return this.leaveService.findAll(query);
  }

  // Admins and department heads; the service checks which requests.
  @Put(':id/status')
  updateStatus(@Req() req, @Param('id', ParseUUIDPipe) id: string, @Body() data: UpdateLeaveStatusDto) {
    return this.leaveService.updateStatus(req.user, id, data);
  }

  @Delete(':id')
  remove(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.leaveService.remove(id, req.user.userId);
  }
}
