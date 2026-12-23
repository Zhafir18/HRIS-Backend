import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { RolesDecorator } from 'src/auth/roles.decorator';
import { RolesGuard } from 'src/auth/roles.guard';
import { PayrollSettingsDto } from './overtime.dto';
import { PayrollSettingService } from './payroll-setting.service';

@Controller('payroll-settings')
@UseGuards(JwtAuthGuard, RolesGuard)
@RolesDecorator('Admin')
export class PayrollSettingController {
  constructor(private readonly settings: PayrollSettingService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Put()
  save(@Body() data: PayrollSettingsDto) {
    return this.settings.save(data);
  }
}
