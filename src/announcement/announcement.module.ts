import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Announcement } from 'src/entity/announcement.entity';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { NotificationModule } from 'src/notification/notification.module';
import { AnnouncementController } from './announcement.controller';
import { AnnouncementService } from './announcement.service';

@Module({
  imports: [TypeOrmModule.forFeature([Announcement, Department, Users]), NotificationModule],
  controllers: [AnnouncementController],
  providers: [AnnouncementService],
})
export class AnnouncementModule {}
