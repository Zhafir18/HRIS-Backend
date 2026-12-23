import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from 'src/entity/task.entity';
import { TaskComment } from 'src/entity/task-comment.entity';
import { TaskAttachment } from 'src/entity/task-attachment.entity';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { NotificationModule } from 'src/notification/notification.module';
import { TaskController } from './task.controller';
import { TaskService } from './task.service';
import { TaskReminderService } from './task-reminder.service';
import { ApprovalModule } from 'src/approval/approval.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Task, TaskComment, TaskAttachment, Department, Users]),
    NotificationModule,
    ApprovalModule,
  ],
  controllers: [TaskController],
  providers: [TaskService, TaskReminderService],
})
export class TaskModule {}
