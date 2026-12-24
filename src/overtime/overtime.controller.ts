import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { DecideRequestDto, RequestListQueryDto } from 'src/approval/approval.dto';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { CreateOvertimeDto } from './overtime.dto';
import { OvertimeService } from './overtime.service';

@Controller('overtime')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OvertimeController {
  constructor(private readonly overtime: OvertimeService) {}

  @Post()
  create(@Req() req, @Body() data: CreateOvertimeDto) {
    return this.overtime.create(req.user.userId, data);
  }

  @Get('my')
  findMine(@Req() req, @Query() query: RequestListQueryDto) {
    return this.overtime.findMine(req.user.userId, query);
  }

  // Department heads; the service checks which one.
  @Get('team')
  findTeam(@Req() req, @Query() query: RequestListQueryDto) {
    return this.overtime.findTeam(req.user, query);
  }

  @Get('admin')
  @RolesDecorator('Admin')
  findAll(@Query() query: RequestListQueryDto) {
    return this.overtime.findAll(query);
  }

  // Admins and department heads; the service checks which requests.
  @Put(':id/status')
  decide(@Req() req, @Param('id', ParseUUIDPipe) id: string, @Body() data: DecideRequestDto) {
    return this.overtime.decide(req.user, id, data);
  }

  @Delete(':id')
  remove(@Req() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.overtime.remove(req.user.userId, id);
  }
}
