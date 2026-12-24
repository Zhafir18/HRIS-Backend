import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { SaveWorkScheduleDto } from './work-schedule.dto';
import { WorkScheduleService } from './work-schedule.service';

@Controller('work-schedule')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkScheduleController {
  constructor(private readonly schedules: WorkScheduleService) {}

  @Get()
  overview() {
    return this.schedules.overview();
  }

  @Put()
  @RolesDecorator('Admin')
  save(@Body() data: SaveWorkScheduleDto) {
    return this.schedules.save(data);
  }

  @Delete(':id')
  @RolesDecorator('Admin')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.schedules.remove(id);
  }
}
