import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from 'src/auth/jwt-auth.guard';
import { TaskService } from './task.service';
import {
  CreateTaskAttachmentDto,
  CreateTaskCommentDto,
  SaveTaskDto,
  TaskBoardQueryDto,
  UpdateTaskStatusDto,
} from './dto/task.dto';

@UseGuards(JwtAuthGuard)
@Controller('tasks')
export class TaskController {
  constructor(private readonly taskService: TaskService) {}

  @Get()
  board(@Req() req: any, @Query() query: TaskBoardQueryDto) {
    return this.taskService.board(req.user, query);
  }

  @Get(':id')
  findOne(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.taskService.findOne(req.user, id);
  }

  @Post()
  create(@Req() req: any, @Body() data: SaveTaskDto) {
    return this.taskService.create(req.user, data);
  }

  @Put(':id')
  update(@Req() req: any, @Param('id', ParseUUIDPipe) id: string, @Body() data: SaveTaskDto) {
    return this.taskService.update(req.user, id, data);
  }

  @Patch(':id/status')
  changeStatus(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: UpdateTaskStatusDto,
  ) {
    return this.taskService.changeStatus(req.user, id, data.status);
  }

  @Delete(':id')
  remove(@Req() req: any, @Param('id', ParseUUIDPipe) id: string) {
    return this.taskService.remove(req.user, id);
  }

  @Post(':id/comments')
  addComment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: CreateTaskCommentDto,
  ) {
    return this.taskService.addComment(req.user, id, data.body);
  }

  @Post(':id/attachments')
  addAttachment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() data: CreateTaskAttachmentDto,
  ) {
    return this.taskService.addAttachment(req.user, id, data);
  }

  @Get(':id/attachments/:attachmentId')
  getAttachment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.taskService.getAttachment(req.user, id, attachmentId);
  }

  @Delete(':id/attachments/:attachmentId')
  removeAttachment(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.taskService.removeAttachment(req.user, id, attachmentId);
  }
}
