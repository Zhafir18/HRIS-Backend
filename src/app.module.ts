import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { TypeOrmModule, TypeOrmModuleOptions } from '@nestjs/typeorm';
import { Users } from './entity/users.entity';
import { UsersModule } from './users/users.module';
import { RolesModule } from './roles/roles.module';
import { DepartmentModule } from './department/department.module';
import { OfficeModule } from './office/office.module';
import { Roles } from './entity/roles.entity';
import { AttendanceModule } from './attendance/attendance.module';
import { Attendance } from './entity/attendance.entity';
import { Department } from './entity/department.entity';
import { Task } from './entity/task.entity';
import { TaskComment } from './entity/task-comment.entity';
import { TaskAttachment } from './entity/task-attachment.entity';
import { Office } from './entity/office.entity';
import { AuthModule } from './auth/auth.module';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { LeaveModule } from './leave/leave.module';
import { LeaveRequest } from './entity/leave-request.entity';
import { DashboardModule } from './dashboard/dashboard.module';
import { LeaveAllowance } from './entity/leave-allowance.entity';
import { Holiday } from './entity/holiday.entity';
import { Notification } from './entity/notification.entity';
import { NotificationModule } from './notification/notification.module';
import { Salary } from './entity/salary.entity';
import { SalaryModule } from './salary/salary.module';
import { ChatbotModule } from './chatbot/chatbot.module';
import { TaskModule } from './task/task.module';
import { AttendanceCorrection } from './entity/attendance-correction.entity';
import { OvertimeRequest } from './entity/overtime-request.entity';
import { PayrollSetting } from './entity/payroll-setting.entity';
import { Announcement } from './entity/announcement.entity';
import { EmployeeProfile } from './entity/employee-profile.entity';
import { WorkSchedule } from './entity/work-schedule.entity';
import { AnnouncementModule } from './announcement/announcement.module';
import { ProfileModule } from './profile/profile.module';
import { CorrectionModule } from './correction/correction.module';
import { OvertimeModule } from './overtime/overtime.module';
import { RequestInboxModule } from './request-inbox/request-inbox.module';
import { WorkScheduleModule } from './work-schedule/work-schedule.module';

// Nilai env selalu berupa string, sehingga "false" harus dipetakan ke false.
const isEnvTrue = (value?: string): boolean =>
  String(value ?? '')
    .trim()
    .toLowerCase() === 'true';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService): TypeOrmModuleOptions => ({
        type: (configService.get<string>('DB_TYPE') || 'postgres') as 'postgres',
        host: configService.get<string>('DB_HOST'),
        port: Number(configService.get<string>('DB_PORT')) || 5432,
        username: configService.get<string>('DB_USERNAME'),
        password: configService.get<string>('DB_PASSWORD'),
        database: configService.get<string>('DB_DATABASE'),
        entities: [Users, Roles, Attendance, Department, Office, LeaveRequest, Notification, Salary, Task, TaskComment, TaskAttachment, LeaveAllowance, Holiday, WorkSchedule, AttendanceCorrection, OvertimeRequest, PayrollSetting, Announcement, EmployeeProfile],
        synchronize: isEnvTrue(configService.get<string>('DB_SYNCHRONIZE')),
        // Neon (dan sebagian besar Postgres terkelola) mewajibkan SSL.
        // rejectUnauthorized: false dipakai khusus untuk lingkungan demo karena
        // menonaktifkan verifikasi sertifikat TLS (rawan MITM). Untuk produksi
        // nyata, sebaiknya sertifikat diverifikasi (mis. pakai CA Neon).
        ssl: isEnvTrue(configService.get<string>('DB_SSL'))
          ? { rejectUnauthorized: false }
          : undefined,
      }),
    }),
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
