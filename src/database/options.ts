import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import { Announcement } from 'src/entity/announcement.entity';
import { AttendanceCorrection } from 'src/entity/attendance-correction.entity';
import { Attendance } from 'src/entity/attendance.entity';
import { Department } from 'src/entity/department.entity';
import { EmployeeProfile } from 'src/entity/employee-profile.entity';
import { Holiday } from 'src/entity/holiday.entity';
import { LeaveAllowance } from 'src/entity/leave-allowance.entity';
import { LeaveRequest } from 'src/entity/leave-request.entity';
import { Notification } from 'src/entity/notification.entity';
import { Office } from 'src/entity/office.entity';
import { OvertimeRequest } from 'src/entity/overtime-request.entity';
import { PayrollSetting } from 'src/entity/payroll-setting.entity';
import { Roles } from 'src/entity/roles.entity';
import { Salary } from 'src/entity/salary.entity';
import { TaskAttachment } from 'src/entity/task-attachment.entity';
import { TaskComment } from 'src/entity/task-comment.entity';
import { Task } from 'src/entity/task.entity';
import { Users } from 'src/entity/users.entity';
import { WorkSchedule } from 'src/entity/work-schedule.entity';
import { keyring } from 'src/encryption/cipher';
import { MIGRATIONS } from './migrations';

export const ENTITIES = [
  Users,
  Roles,
  Attendance,
  Department,
  Office,
  LeaveRequest,
  Notification,
  Salary,
  Task,
  TaskComment,
  TaskAttachment,
  LeaveAllowance,
  Holiday,
  WorkSchedule,
  AttendanceCorrection,
  OvertimeRequest,
  PayrollSetting,
  Announcement,
  EmployeeProfile,
];

// Nilai env selalu berupa string, sehingga "false" harus dipetakan ke false.
const isEnvTrue = (value?: string): boolean => (value ?? '').trim().toLowerCase() === 'true';

/**
 * The connection for the app and for the TypeORM command line. The tables only change
 * through the migrations, which run when the app starts. TypeORM can also make the
 * tables follow the entities by itself, but it does so by dropping and creating
 * columns, with the data in them. DB_SYNCHRONIZE is therefore no longer read.
 */
export const databaseOptions = (env: (name: string) => string | undefined): PostgresConnectionOptions => {
  // Before connecting: without the key a migration would leave data that nobody can read or write.
  keyring();
  return {
    type: 'postgres',
    host: env('DB_HOST'),
    port: Number(env('DB_PORT')) || 5432,
    username: env('DB_USERNAME'),
    password: env('DB_PASSWORD'),
    database: env('DB_DATABASE'),
    entities: ENTITIES,
    synchronize: false,
    migrations: MIGRATIONS,
    migrationsRun: true,
    // Neon (dan sebagian besar Postgres terkelola) mewajibkan SSL.
    // rejectUnauthorized: false dipakai khusus untuk lingkungan demo karena
    // menonaktifkan verifikasi sertifikat TLS (rawan MITM). Untuk produksi
    // nyata, sebaiknya sertifikat diverifikasi (mis. pakai CA Neon).
    ssl: isEnvTrue(env('DB_SSL')) ? { rejectUnauthorized: false } : undefined,
  };
};
