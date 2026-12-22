import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  // Health check untuk Render. Publik (tanpa guard) dan tidak menyentuh database.
  @Get('health')
  getHealth(): { status: string } {
    return { status: 'ok' };
  }
}
