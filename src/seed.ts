import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Roles } from './entity/roles.entity';
import { Department } from './entity/department.entity';
import { Users } from './entity/users.entity';
import { Office } from './entity/office.entity';
import { Attendance, AttendanceStatus, WorkMode } from './entity/attendance.entity';
import { LeaveRequest, LeaveStatus, LeaveType } from './entity/leave-request.entity';
import { Notification } from './entity/notification.entity';
import { Salary, SalaryStatus } from './entity/salary.entity';
import { Task, TaskPriority, TaskStatus } from './entity/task.entity';
import { TaskComment } from './entity/task-comment.entity';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';

// Password default hanya untuk pemakaian lokal. Saat seed ke database publik
// (mis. Neon untuk demo), wajib isi env SEED_PASSWORD dengan password yang kuat.
const DEFAULT_SEED_PASSWORD = 'password123';
const seedPassword =
  (process.env.SEED_PASSWORD || '').trim() || DEFAULT_SEED_PASSWORD;

// Foto absensi contoh (siluet abu-abu kecil) supaya tampil benar
// baik dengan PHOTO_STORAGE=database maupun disk.
const PLACEHOLDER_PHOTO =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCABgAGADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwDs6KKK1ICiiigAooqJ7mGM4aQZ9BzQIloqFbuBjgSj8eP51NQAUUUUDCiiigAooooAKKKiunMds7DrjA59eKBFO9u9+Yoj8v8AEw71RooqhBVqzuzCdj8xn/x2qtFAG+CCAQcg9DRVbT3L2wB/hOOtWakYUUUUDCiiigAqG8UtayAemfy5qaigRgUVavLQwnenMZ/8dqrVCCiirFrbNO3og6n+lAF3TlK22T/ExI/l/SrVIqhVCqMADApakYUUUUDCiiigAooqG4uUgA3cseiigRMQCCCMg9RVZ7GBzkAr/umqUt7NIThti+i/41Azs5y7Fj6k5p2C5prYQKcnc3sT/hVlVCjCgADsBWErFTlSQR3BqeO8nj/j3D0bmiwXNeiq9vdpOduNr+h71YpAFFFFAwoooJABJOAOpoArXlx5CYUje3T2HrWUSSSSck9TT5pWmlLt36D0HpUdUkSFFFFABRRRQAVp2NyZB5ch+YdD3NZlORmRgyHDDoaGBu0U2JxJErj+IZ606pKCobxitrIR6Y/PipqgvVLWkgA7Z/WgRj0UUVQgooooAKKKKACiiigDV05i1tg/wsQP5/1q1VXTVItiSOrEirVSxn//2Q==';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);

  const rolesRepository = app.get<Repository<Roles>>(getRepositoryToken(Roles));
  const departmentRepository = app.get<Repository<Department>>(getRepositoryToken(Department));
  const usersRepository = app.get<Repository<Users>>(getRepositoryToken(Users));
  const officeRepository = app.get<Repository<Office>>(getRepositoryToken(Office));
  const attendanceRepository = app.get<Repository<Attendance>>(getRepositoryToken(Attendance));
  const leaveRequestRepository = app.get<Repository<LeaveRequest>>(getRepositoryToken(LeaveRequest));
  const notificationRepository = app.get<Repository<Notification>>(getRepositoryToken(Notification));
  const salaryRepository = app.get<Repository<Salary>>(getRepositoryToken(Salary));
  const taskRepository = app.get<Repository<Task>>(getRepositoryToken(Task));
  const taskCommentRepository = app.get<Repository<TaskComment>>(getRepositoryToken(TaskComment));

  console.log('Seed started...');

  // 1. Seed Roles
  const roles = ['Admin', 'Employee'];
  const seededRoles: Record<string, Roles> = {};

  for (const roleName of roles) {
    let role = await rolesRepository.findOne({ where: { name: roleName } });
    if (!role) {
      role = rolesRepository.create({ name: roleName });
      role = await rolesRepository.save(role);
      console.log(`Role ${roleName} created.`);
    } else {
      console.log(`Role ${roleName} already exists.`);
    }
    seededRoles[roleName] = role;
  }

  // 2. Seed Departments
  const departments = [
    { name: 'IT', description: 'Information Technology' },
    { name: 'HR', description: 'Human Resources' },
    { name: 'Finance', description: 'Financial Department' },
    { name: 'Operations', description: 'Operations and Logistics' },
  ];
  const seededDepartments: Record<string, Department> = {};

  for (const deptData of departments) {
    let dept = await departmentRepository.findOne({ where: { name: deptData.name } });
    if (!dept) {
      dept = departmentRepository.create(deptData);
      dept = await departmentRepository.save(dept);
      console.log(`Department ${deptData.name} created.`);
    } else {
      console.log(`Department ${deptData.name} already exists.`);
    }
    seededDepartments[deptData.name] = dept;
  }

  // 3. Seed Offices
  const offices = [
    { name: 'Head Office', latitude: -6.2088, longitude: 106.8456, radius: 100 },
    { name: 'Branch Office A', latitude: -6.9175, longitude: 107.6191, radius: 50 },
  ];
  const seededOffices: Record<string, Office> = {};

  for (const officeData of offices) {
    let office = await officeRepository.findOne({ where: { name: officeData.name } });
    if (!office) {
      office = officeRepository.create(officeData);
      office = await officeRepository.save(office);
      console.log(`Office ${officeData.name} created.`);
    } else {
      console.log(`Office ${officeData.name} already exists.`);
    }
    seededOffices[officeData.name] = office;
  }

  // 4. Seed Users
  if (!(process.env.SEED_PASSWORD || '').trim()) {
    console.warn(
      'SEED_PASSWORD tidak diisi, memakai password default yang hanya layak untuk lokal. ' +
        'Isi SEED_PASSWORD dengan password kuat sebelum menjalankan seed ke database publik.',
    );
  }
  const password = await bcrypt.hash(seedPassword, 10);
  
  const usersData = [
    {
      username: 'admin',
      email: 'admin@hris.com',
      password,
      role_id: seededRoles['Admin'].id,
    },
    {
      username: 'johndoe',
      email: 'john@hris.com',
      password,
      role_id: seededRoles['Employee'].id,
      department_id: seededDepartments['IT'].id,
    },
    {
      username: 'janesmith',
      email: 'jane@hris.com',
      password,
      role_id: seededRoles['Employee'].id,
      department_id: seededDepartments['HR'].id,
    },
    {
      username: 'itlead',
      email: 'itlead@hris.com',
      password,
      role_id: seededRoles['Employee'].id,
      department_id: seededDepartments['IT'].id,
    },
    {
      username: 'rina',
      email: 'rina@hris.com',
      password,
      role_id: seededRoles['Employee'].id,
      department_id: seededDepartments['IT'].id,
    },
    {
      username: 'budi',
      email: 'budi@hris.com',
      password,
      role_id: seededRoles['Employee'].id,
      department_id: seededDepartments['HR'].id,
    },
  ];

  const seededUsers: Users[] = [];
  for (const userData of usersData) {
    let user = await usersRepository.findOne({ where: { email: userData.email } });
    if (!user) {
      user = usersRepository.create(userData);
      user = await usersRepository.save(user);
      console.log(`User ${userData.username} created.`);
    } else {
      console.log(`User ${userData.username} already exists.`);
    }
    seededUsers.push(user);
  }

  // 5. Seed Attendance
  for (const user of seededUsers) {
    const existingAttendance = await attendanceRepository.findOne({ where: { user_id: user.id } });
    if (!existingAttendance) {
      // Absensi contoh untuk KEMARIN, supaya check-in hari ini tetap bisa dicoba.
      const loginTime = new Date();
      loginTime.setDate(loginTime.getDate() - 1);
      loginTime.setHours(7, 55, 0, 0);
      const logoutTime = new Date(loginTime);
      logoutTime.setHours(17, 5, 0, 0);
      const attendance = attendanceRepository.create({
        user_id: user.id,
        log_in_time: loginTime,
        log_out_time: logoutTime,
        status: AttendanceStatus.TIDAK_TELAT,
        work_mode: WorkMode.WFO,
        location: 'Head Office',
        latitude: -6.2088,
        longitude: 106.8456,
        face_recognition: PLACEHOLDER_PHOTO,
      });
      await attendanceRepository.save(attendance);
      console.log(`Attendance for ${user.username} created.`);
    }
  }

  // 6. Seed Leave Requests
  for (const user of seededUsers) {
    if (user.username === 'admin') continue;
    const existingLeave = await leaveRequestRepository.findOne({ where: { user_id: user.id } });
    if (!existingLeave) {
      const leave = leaveRequestRepository.create({
        user_id: user.id,
        start_date: new Date().toISOString().split('T')[0],
        end_date: new Date().toISOString().split('T')[0],
        type: LeaveType.ANNUAL,
        reason: 'Vacation',
        status: LeaveStatus.PENDING,
      });
      await leaveRequestRepository.save(leave);
      console.log(`Leave Request for ${user.username} created.`);
    }
  }

  // 7. Seed Notifications
  for (const user of seededUsers) {
    const existingNotif = await notificationRepository.findOne({ where: { user_id: user.id, title: 'Welcome' } });
    if (!existingNotif) {
      const notif = notificationRepository.create({
        user_id: user.id,
        title: 'Welcome',
        message: `Welcome to HRIS, ${user.username}!`,
        is_read: false,
      });
      await notificationRepository.save(notif);
      console.log(`Notification for ${user.username} created.`);
    }
  }

  // 8. Seed Salary
  const currentMonth = new Date().getMonth() + 1;
  const currentYear = new Date().getFullYear();

  for (const user of seededUsers) {
    const existingSalary = await salaryRepository.findOne({ where: { user_id: user.id, month: currentMonth, year: currentYear } });
    if (!existingSalary) {
      const salary = salaryRepository.create({
        user_id: user.id,
        amount: user.username === 'admin' ? 10000000 : 5000000,
        month: currentMonth,
        year: currentYear,
        status: SalaryStatus.PAID,
      });
      await salaryRepository.save(salary);
      console.log(`Salary for ${user.username} created.`);
    }
  }

  // 9. Seed Task Board (head divisi, task, komentar)
  const userByEmail = (email: string) => seededUsers.find((u) => u.email === email)!;
  // Tanggal relatif terhadap hari seed, supaya contoh "Overdue" selalu ada.
  const dayFromNow = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() + days);
    return date.toLocaleDateString('en-CA');
  };

  const boards = [
    {
      department: seededDepartments['IT'],
      head: userByEmail('itlead@hris.com'),
      tasks: [
        { title: 'Siapkan laptop karyawan baru', to: 'john@hris.com', status: TaskStatus.TODO, priority: TaskPriority.MEDIUM, due: 3 },
        { title: 'Perbarui sertifikat SSL server', to: 'rina@hris.com', status: TaskStatus.TODO, priority: TaskPriority.HIGH, due: -1 },
        { title: 'Backup database mingguan', to: 'john@hris.com', status: TaskStatus.IN_PROGRESS, priority: TaskPriority.HIGH, due: 1, comment: 'Backup penuh sedang berjalan.' },
        { title: 'Dokumentasi API absensi', to: 'rina@hris.com', status: TaskStatus.REVIEW, priority: TaskPriority.LOW, due: 5, comment: 'Draf sudah siap dicek.' },
        { title: 'Pasang printer lantai 2', to: 'john@hris.com', status: TaskStatus.DONE, priority: TaskPriority.LOW, due: -3 },
      ],
    },
    {
      department: seededDepartments['HR'],
      head: userByEmail('jane@hris.com'),
      tasks: [
        { title: 'Jadwalkan interview kandidat', to: 'budi@hris.com', status: TaskStatus.TODO, priority: TaskPriority.HIGH, due: 2 },
        { title: 'Rekap cuti bulan ini', to: 'budi@hris.com', status: TaskStatus.IN_PROGRESS, priority: TaskPriority.MEDIUM, due: 4 },
        { title: 'Susun materi onboarding', to: 'budi@hris.com', status: TaskStatus.REVIEW, priority: TaskPriority.MEDIUM, due: -2 },
      ],
    },
  ];

  for (const { department, head, tasks } of boards) {
    // Akun lama bisa saja sudah dipindah departemen; jangan paksakan.
    if (head.department_id !== department.id) {
      console.warn(`Task board ${department.name} dilewati: ${head.username} bukan anggota.`);
      continue;
    }
    if (!department.head_id) {
      department.head_id = head.id;
      await departmentRepository.save(department);
      console.log(`${head.username} is now head of ${department.name}.`);
    }

    for (const { title, to, status, priority, due, comment } of tasks) {
      const assignee = userByEmail(to);
      if (assignee.department_id !== department.id) continue;
      const existing = await taskRepository.findOne({ where: { title, department_id: department.id } });
      if (existing) continue;

      const task = await taskRepository.save(
        taskRepository.create({
          title,
          description: `Contoh task untuk divisi ${department.name}.`,
          department_id: department.id,
          assignee_id: assignee.id,
          created_by: head.id,
          status,
          priority,
          due_date: dayFromNow(due),
          completed_at: status === TaskStatus.DONE ? new Date() : null,
        }),
      );
      if (comment) {
        await taskCommentRepository.save(
          taskCommentRepository.create({ task_id: task.id, user_id: assignee.id, body: comment }),
        );
      }
      console.log(`Task "${title}" created.`);
    }
  }

  console.log('Seed completed successfully.');
  await app.close();
}

bootstrap();

