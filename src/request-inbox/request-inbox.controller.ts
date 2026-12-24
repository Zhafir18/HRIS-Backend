import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { RequestInboxQueryDto } from './request-inbox.dto';
import { RequestInboxService } from './request-inbox.service';

@Controller('request-inbox')
@UseGuards(JwtAuthGuard, RolesGuard)
@RolesDecorator('Admin')
export class RequestInboxController {
  constructor(private readonly inbox: RequestInboxService) {}

  @Get()
  list(@Req() req, @Query() query: RequestInboxQueryDto) {
    return this.inbox.list(req.user.userId, query);
  }

  @Get('count')
  count(@Req() req) {
    return this.inbox.count(req.user.userId);
  }
}
