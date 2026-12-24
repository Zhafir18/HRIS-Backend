import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { DecideRequestDto, RequestListQueryDto } from 'src/approval/approval.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { CreateCorrectionDto } from './correction.dto';
import { CorrectionService } from './correction.service';

@Controller('attendance-corrections')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CorrectionController {
  constructor(private readonly corrections: CorrectionService) {}

  @Post()
  create(@Req() req, @Body() data: CreateCorrectionDto) {
    return this.corrections.create(req.user.userId, data);
  }

  @Get('my')
  findMine(@Req() req, @Query() query: RequestListQueryDto) {
    return this.corrections.findMine(req.user.userId, query);
  }

  /** Own attendance, to choose the day to correct. */
  @Get('days')
  findDays(@Req() req) {
    return this.corrections.days(req.user.userId);
  }

  // Department heads; the service checks which one.
  @Get('team')
  findTeam(@Req() req, @Query() query: RequestListQueryDto) {
    return this.corrections.findTeam(req.user, query);
  }

  @Get('admin')
  @RolesDecorator('Admin')
  findAll(@Query() query: RequestListQueryDto) {
    return this.corrections.findAll(query);
  }

  // Admins and department heads; the service checks which requests.
  @Put(':id/status')
  decide(@Req() req, @Param('id', ParseUUIDPipe) id: string, @Body() data: DecideRequestDto) {
    return this.corrections.decide(req.user, id, data);
  }

  @Delete(':id')
  remove(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.corrections.remove(req.user.userId, id);
  }
}
