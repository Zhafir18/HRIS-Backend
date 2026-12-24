import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TypeOrmModule } from '@nestjs/typeorm';
import { databaseOptions } from './database/options';
import { EncryptionModule } from './encryption/encryption.module';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { DepartmentModule } from './department/department.module';
import { OfficeModule } from './office/office.module';
import { AttendanceModule } from './attendance/attendance.module';
import { AuthModule } from './auth/auth.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { LeaveModule } from './leave/leave.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { NotificationModule } from './notification/notification.module';
import { SalaryModule } from './salary/salary.module';
import { ChatbotModule } from './chatbot/chatbot.module';
import { TaskModule } from './task/task.module';
import { AnnouncementModule } from './announcement/announcement.module';
import { ProfileModule } from './profile/profile.module';
import { CorrectionModule } from './correction/correction.module';
import { OvertimeModule } from './overtime/overtime.module';
import { RequestInboxModule } from './request-inbox/request-inbox.module';
import { WorkScheduleModule } from './work-schedule/work-schedule.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => databaseOptions((name) => config.get<string>(name)),
    }),
    EncryptionModule,
    UsersModule,
    RolesModule,
    DepartmentModule,
    OfficeModule,
    AttendanceModule,
    AuthModule,
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'assets'),
      serveRoot: '/assets',
    }),
    LeaveModule,
    DashboardModule,
    NotificationModule,
    SalaryModule,
    ChatbotModule,
    TaskModule,
    WorkScheduleModule,
    CorrectionModule,
    OvertimeModule,
    RequestInboxModule,
    AnnouncementModule,
    ProfileModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
