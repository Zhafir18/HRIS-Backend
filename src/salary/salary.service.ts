import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AttendanceRecapService } from 'src/attendance/attendance-recap.service';
import { MAX_AMOUNT } from 'src/common/decimal';
import { PayrollSettingService } from 'src/overtime/payroll-setting.service';
import { ProfileService } from 'src/profile/profile.service';
import { Salary, SalaryAttendance, SalaryStatus } from '../entity/salary.entity';
import { Users } from '../entity/users.entity';
import { CreateSalaryDto, SalaryDraftQueryDto, UpdateSalaryStatusDto } from './dto/salary.dto';
import { PaginatedResult } from 'src/common/pagination.dto';
import { netAmount, suggestedItems } from './payslip';
import { payslipPdf } from './payslip-pdf';

const monthOf = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

@Injectable()
export class SalaryService {
  constructor(
    @InjectRepository(Salary)
    private readonly salaryRepository: Repository<Salary>,
    private readonly recap: AttendanceRecapService,
    private readonly profiles: ProfileService,
    private readonly settings: PayrollSettingService,
  ) {}

  /** What a new slip could look like. Saves nothing. */
  async draft({ user_id, month, year }: SalaryDraftQueryDto) {
    const { attendance, has_holidays, month_finished } = await this.attendanceOf(user_id, year, month);
    const { base_salary } = await this.profiles.find(user_id);
    const { overtime_rate } = await this.settings.get();
    return {
      base_salary,
      items: suggestedItems(base_salary ?? 0, overtime_rate, attendance),
      attendance,
      overtime_rate,
      has_holidays,
      month_finished,
    };
  }

  async create(data: CreateSalaryDto): Promise<Salary> {
    const { user_id, month, year, status = SalaryStatus.PENDING } = data;
    const content = await this.contentOf(data);

    return this.salaryRepository.manager.transaction(async (manager) => {
      // Locking the employee makes a second slip for the month wait, and then be refused.
      const user = await manager.findOne(Users, { where: { id: user_id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException('Employee not found');
      if (await manager.existsBy(Salary, { user_id, month, year })) {
        throw new ConflictException('This employee already has a payslip for this month');
      }
      const paid_at = status === SalaryStatus.PAID ? new Date() : null;
      return manager.save(manager.create(Salary, { ...content, user_id, month, year, status, paid_at }));
    });
  }

  async findAll(page: number = 1, limit: number = 10, userId?: string): Promise<PaginatedResult<Salary>> {
    const skip = (page - 1) * limit;
    const qb = this.salaryRepository
      .createQueryBuilder('salary')
      .leftJoinAndSelect('salary.user', 'user')
      .orderBy('salary.year', 'DESC')
      .addOrderBy('salary.month', 'DESC')
      // Without it, slips of one month could change places between pages.
      .addOrderBy('salary.id', 'ASC');

    if (userId) {
      qb.where('salary.user_id = :userId', { userId });
    }

    const [data, total] = await qb.skip(skip).take(limit).getManyAndCount();

    return {
      data,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /** Pass an ownerId to hide slips that belong to someone else. */
  async findOne(id: string, ownerId?: string): Promise<Salary> {
    const salary = await this.salaryRepository.findOne({
      where: ownerId ? { id, user_id: ownerId } : { id },
      relations: ['user', 'user.department'],
    });
    if (!salary) throw new NotFoundException('Salary record not found');
    return salary;
  }

  async pdf(id: string, ownerId?: string): Promise<{ name: string; file: Buffer }> {
    const slip = await this.findOne(id, ownerId);
    return { name: `payslip-${monthOf(slip.year, slip.month)}.pdf`, file: await payslipPdf(slip) };
  }

  async updateStatus(id: string, data: UpdateSalaryStatusDto): Promise<Salary> {
    const salary = await this.findOne(id);
    if (data.status !== SalaryStatus.PAID) salary.paid_at = null;
    else if (salary.status !== SalaryStatus.PAID) salary.paid_at = new Date();
    salary.status = data.status;
    return this.salaryRepository.save(salary);
  }

  async remove(id: string): Promise<void> {
    const salary = await this.findOne(id);
    await this.salaryRepository.remove(salary);
  }

  /** The money side of a slip. The net and the attendance never come from the client. */
  private async contentOf({ user_id, month, year, amount, base_salary, items }: CreateSalaryDto) {
    if (base_salary === undefined || items === undefined) return { amount };
    if (amount !== undefined) {
      throw new BadRequestException('Send either an amount, or a base salary with items');
    }

    const net = netAmount(base_salary, items);
    if (net < 0) throw new BadRequestException('The deductions are higher than the pay');
    if (net > MAX_AMOUNT) throw new BadRequestException('The net pay is too high');
    const { attendance } = await this.attendanceOf(user_id, year, month);
    if (attendance.not_employed >= attendance.work_days_in_month) {
      throw new BadRequestException('This employee did not work here in this month');
    }
    return {
      amount: net,
      base_salary,
      items: items.map(({ type, label, amount }) => ({ type, label, amount })),
      attendance,
    };
  }

  private async attendanceOf(userId: string, year: number, month: number) {
    const recap = await this.recap.ofEmployee(userId, monthOf(year, month));
    if (!recap) throw new NotFoundException('Employee not found');
    const { summary, work_days_in_month, not_employed, has_holidays, month_finished } = recap;
    const attendance: SalaryAttendance & { not_employed: number } = {
      work_days_in_month,
      not_employed,
      present: summary.present,
      late: summary.late,
      absent: summary.absent,
      unpaid_leave: summary.leave.UNPAID,
      leave_total: summary.leave_total,
      overtime_hours: summary.overtime_hours,
    };
    return { attendance, has_holidays, month_finished };
  }
}
