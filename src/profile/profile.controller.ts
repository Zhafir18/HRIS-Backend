import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { UpdateMyProfileDto, UpdateProfileDto } from './profile.dto';
import { ProfileService } from './profile.service';

@Controller('profiles')
@UseGuards(JwtAuthGuard, RolesGuard)
export class ProfileController {
  constructor(private readonly profiles: ProfileService) {}

  @Get('me')
  findMine(@Req() req) {
    return this.profiles.find(req.user.userId);
  }

  @Put('me')
  saveMine(@Req() req, @Body() data: UpdateMyProfileDto) {
    return this.profiles.save(req.user.userId, data);
  }

  @Get('contracts-ending')
  @RolesDecorator('Admin')
  contractsEnding() {
    return this.profiles.contractsEnding();
  }

  @Get(':userId')
  @RolesDecorator('Admin')
  findOne(@Param('userId', ParseUUIDPipe) userId: string) {
    return this.profiles.find(userId);
  }

  @Put(':userId')
  @RolesDecorator('Admin')
  save(@Param('userId', ParseUUIDPipe) userId: string, @Body() data: UpdateProfileDto) {
    return this.profiles.save(userId, data);
  }
}
