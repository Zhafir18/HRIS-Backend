import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Put,
  Delete,
  Query,
  UseGuards,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { AttendanceRecapService } from './attendance-recap.service';
import { AttendanceService } from './attendance.service';
import { Attendance } from 'src/entity/attendance.entity';
import { PaginatedResult } from 'src/common/pagination.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesGuard } from 'src/auth/roles.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RecapQueryDto } from './dto/recap-query.dto';
import { CheckInDto } from './dto/check-in.dto';
import { CheckOutDto } from './dto/check-out.dto';

@Controller('attendance')
export class AttendanceController {
  constructor(
    private readonly attendanceService: AttendanceService,
    private readonly recapService: AttendanceRecapService,
  ) {}

  @UseGuards(JwtAuthGuard)
  @Get()
  findAll(
    @Req() req,
    @Query()
    query: {
      username?: string;
      userId?: string;
      user_id?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
      date?: string;
      page?: string;
      limit?: string;
    },
  ): Promise<PaginatedResult<Attendance>> {
    const page = parseInt(query.page || '1', 10);
    const limit = parseInt(query.limit || '10', 10);

    if (
      query.username ||
      query.userId ||
      query.user_id ||
      query.status ||
      query.startDate ||
      query.endDate ||
      query.date
    ) {
      return this.attendanceService.findFiltered(
        query,
        req.user.userId,
        page,
        limit,
      );
    }

    return this.attendanceService.findAll(req.user.userId, page, limit);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @RolesDecorator('Admin')
  @Get('all')
  findAllAttendance(
    @Query()
    query: {
      search?: string;
      username?: string;
      userId?: string;
      user_id?: string;
      status?: string;
      startDate?: string;
      endDate?: string;
      date?: string;
      page?: string;
      limit?: string;
    },
  ): Promise<PaginatedResult<Attendance>> {
    const page = parseInt(query.page || '1', 10);
    const limit = parseInt(query.limit || '10', 10);

    return this.attendanceService.findFiltered(query, undefined, page, limit);
  }

  // Admins and department heads; the service checks which employees.
  @UseGuards(JwtAuthGuard)
  @Get('recap')
  recap(@Req() req, @Query() query: RecapQueryDto) {
    return this.recapService.recap(req.user, query);
  }

  @UseGuards(JwtAuthGuard)
  @Get('recap/export')
  async exportRecap(@Req() req, @Query() query: RecapQueryDto, @Res() res: Response) {
    const file = await this.recapService.workbook(req.user, query);
    res
      .type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .attachment(`attendance-${query.month}.xlsx`)
      .send(file);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  findOne(@Req() req, @Param('id') id: string): Promise<Attendance> {
    const isAdmin = req.user.role?.name === 'Admin';
    return this.attendanceService.findOne(id, isAdmin ? undefined : req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('check-in')
  checkIn(@Req() req, @Body() body: CheckInDto) {
    return this.attendanceService.checkIn(req.user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('check-out')
  checkOut(@Req() req, @Body() body?: CheckOutDto) {
    return this.attendanceService.checkOut(req.user.userId, body);
  }
}
