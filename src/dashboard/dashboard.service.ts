import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, IsNull, LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { Users } from '../entity/users.entity';
import { Attendance, AttendanceStatus } from '../entity/attendance.entity';
import { LeaveRequest, LeaveStatus } from '../entity/leave-request.entity';
import { wibDate, wibDayRange } from '../common/wib-time';

@Injectable()
export class DashboardService {
  constructor(
    @InjectRepository(Users)
    private readonly usersRepository: Repository<Users>,
    @InjectRepository(Attendance)
    private readonly attendanceRepository: Repository<Attendance>,
    @InjectRepository(LeaveRequest)
    private readonly leaveRequestRepository: Repository<LeaveRequest>,
  ) {}

  async getDashboardStats() {
    const today = wibDate(new Date());
    const { start, end } = wibDayRange(today);
    const active = { deleted_at: IsNull() };

    const [totalEmployees, records, leaves] = await Promise.all([
      this.usersRepository.count({ where: active }),
      // Without the photos, which are large.
      this.attendanceRepository.find({
        select: { id: true, user_id: true, log_in_time: true, status: true },
        where: { log_in_time: Between(start, end), user: active },
        order: { log_in_time: 'DESC' },
      }),
      this.leaveRequestRepository.find({
        select: { id: true, user_id: true },
        where: {
          status: LeaveStatus.APPROVED,
          start_date: LessThanOrEqual(today),
          end_date: MoreThanOrEqual(today),
          user: active,
        },
      }),
    ]);

    // One per employee; the first check-in of the day comes last, so it stays.
    const firstCheckIns = [...new Map(records.map((record) => [record.user_id, record])).values()];
    return {
      totalEmployees,
      presentToday: firstCheckIns.length,
      lateArrival: firstCheckIns.filter(({ status }) => status === AttendanceStatus.TELAT).length,
      onLeave: new Set(leaves.map(({ user_id }) => user_id)).size,
    };
  }
}
