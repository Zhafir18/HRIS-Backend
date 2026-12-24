import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { NotificationModule } from 'src/notification/notification.module';
import { ApprovalService } from './approval.service';

@Module({
  imports: [TypeOrmModule.forFeature([Department, Users]), NotificationModule],
  providers: [ApprovalService],
  exports: [ApprovalService],
})
export class ApprovalModule {}
