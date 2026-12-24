import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { PageQueryDto } from 'src/common/pagination.dto';
import { CreateAnnouncementDto } from './announcement.dto';
import { AnnouncementService } from './announcement.service';

@Controller('announcements')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AnnouncementController {
  constructor(private readonly announcements: AnnouncementService) {}

  @Get()
  findMine(@Req() req, @Query() query: PageQueryDto) {
    return this.announcements.findMine(req.user.department_id, query);
  }

  @Get('admin')
  @RolesDecorator('Admin')
  findAll(@Query() query: PageQueryDto) {
    return this.announcements.findAll(query);
  }

  @Post()
  @RolesDecorator('Admin')
  create(@Req() req, @Body() data: CreateAnnouncementDto) {
    return this.announcements.create(req.user.userId, data);
  }

  @Delete(':id')
  @RolesDecorator('Admin')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.announcements.remove(id);
  }
}
