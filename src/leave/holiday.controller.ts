import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { SaveHolidayDto } from './dto/leave.dto';
import { HolidayService } from './holiday.service';

@Controller('holidays')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HolidayController {
  constructor(private readonly holidayService: HolidayService) {}

  @Get()
  findAll() {
    return this.holidayService.findAll();
  }

  @Post()
  @RolesDecorator('Admin')
  create(@Body() data: SaveHolidayDto) {
    return this.holidayService.create(data);
  }

  @Put(':id')
  @RolesDecorator('Admin')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() data: SaveHolidayDto) {
    return this.holidayService.update(id, data);
  }

  @Delete(':id')
  @RolesDecorator('Admin')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.holidayService.remove(id);
  }
}
