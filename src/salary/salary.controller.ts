import {
  Controller,
  Get,
  HttpCode,
  Post,
  Body,
  Patch,
  Param,
  ParseUUIDPipe,
  Delete,
  UseGuards,
  Query,
  Request,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import { SalaryService } from './salary.service';
import {
  BulkDraftQueryDto,
  CreateBulkSalaryDto,
  CreateSalaryDto,
  PreviewSalaryDto,
  SalaryDraftQueryDto,
  UpdateSalaryStatusDto,
} from './dto/salary.dto';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { RolesDecorator } from '../auth/roles.decorator';

@Controller('salary')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SalaryController {
  constructor(private readonly salaryService: SalaryService) {}

  @Post()
  @RolesDecorator('Admin')
  create(@Body() createSalaryDto: CreateSalaryDto) {
    return this.salaryService.create(createSalaryDto);
  }

  @Get()
  findAll(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 10,
    @Query('userId') userId?: string,
    @Request() req?,
  ) {
    // If not Admin, only allow viewing own salary
    if (req.user.role?.name !== 'Admin') {
      return this.salaryService.findAll(page, limit, req.user.id);
    }
    return this.salaryService.findAll(page, limit, userId);
  }

  @Get('draft')
  @RolesDecorator('Admin')
  draft(@Query() query: SalaryDraftQueryDto) {
    return this.salaryService.draft(query);
  }

  @Post('preview')
  @HttpCode(200)
  @RolesDecorator('Admin')
  preview(@Body() data: PreviewSalaryDto) {
    return this.salaryService.preview(data);
  }

  @Get('bulk-draft')
  @RolesDecorator('Admin')
  bulkDraft(@Query() query: BulkDraftQueryDto) {
    return this.salaryService.bulkDraft(query);
  }

  @Post('bulk')
  @RolesDecorator('Admin')
  createBulk(@Body() data: CreateBulkSalaryDto) {
    return this.salaryService.createBulk(data);
  }

  @Get(':id/pdf')
  async pdf(@Request() req, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const isAdmin = req.user.role?.name === 'Admin';
    const { name, file } = await this.salaryService.pdf(id, isAdmin ? undefined : req.user.userId);
    res.type('application/pdf').attachment(name).send(file);
  }

  @Get(':id')
  findOne(@Request() req, @Param('id', ParseUUIDPipe) id: string) {
    const isAdmin = req.user.role?.name === 'Admin';
    return this.salaryService.findOne(id, isAdmin ? undefined : req.user.userId);
  }

  @Patch(':id/status')
  @RolesDecorator('Admin')
  updateStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() updateSalaryStatusDto: UpdateSalaryStatusDto,
  ) {
    return this.salaryService.updateStatus(id, updateSalaryStatusDto);
  }

  @Delete(':id')
  @RolesDecorator('Admin')
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.salaryService.remove(id);
  }
}
