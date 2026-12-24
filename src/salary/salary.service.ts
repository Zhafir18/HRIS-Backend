import { BadRequestException, ConflictException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, LessThan, Repository } from 'typeorm';
import { AttendanceRecapService } from 'src/attendance/attendance-recap.service';
import { containsPattern } from 'src/common/like';
import { MAX_AMOUNT } from 'src/common/decimal';
import { PayrollSettingService } from 'src/overtime/payroll-setting.service';
import { ProfileService } from 'src/profile/profile.service';
import { Salary, SalaryAttendance, SalaryItem, SalaryStatus, SalaryTax } from '../entity/salary.entity';
import { Users } from '../entity/users.entity';
import {
  BulkDraftQueryDto,
  CreateBulkSalaryDto,
  CreateSalaryDto,
  PreviewSalaryDto,
  SalaryDraftQueryDto,
  SalaryItemDto,
  SalaryListQueryDto,
  UpdateSalaryStatusDto,
} from './dto/salary.dto';
import { PaginatedResult } from 'src/common/pagination.dto';
import { netAmount, suggestedItems, toCents } from './payslip';
import { payslipPdf } from './payslip-pdf';
import { EarlierSlip, StatutoryNotice, StatutoryProfile, StatutorySettings, statutoryOf } from './statutory';

const monthOf = (year: number, month: number) => `${year}-${String(month).padStart(2, '0')}`;

const toItems = (items: SalaryItemDto[]): SalaryItem[] =>
  items.map(({ type, label, amount, kind }) => ({ type, label, amount, ...(kind && { kind }) }));

type Period = Pick<SalaryDraftQueryDto, 'month' | 'year'>;

interface SlipContext {
  attendance: SalaryAttendance & { not_employed: number };
  profile: StatutoryProfile;
  first_day: string;
  settings: StatutorySettings & { overtime_rate: number };
  /** Slips of the same year from earlier months. */
  earlier: EarlierSlip[];
}

/** Everything of a slip that is calculated. The net and the attendance never come from the client. */
interface SlipContent {
  amount: number;
  base_salary: number;
  items: SalaryItem[];
  attendance: SalaryAttendance;
  tax: SalaryTax | null;
}

@Injectable()
export class SalaryService {
  private readonly logger = new Logger(SalaryService.name);

  constructor(
    @InjectRepository(Salary)
    private readonly salaryRepository: Repository<Salary>,
    private readonly recap: AttendanceRecapService,
    private readonly profiles: ProfileService,
    private readonly settings: PayrollSettingService,
  ) {}

  /** What a new slip could look like. Saves nothing. */
  async draft({ user_id, ...period }: SalaryDraftQueryDto) {
    const { contexts, has_holidays, month_finished } = await this.contextsOf([user_id], period);
    const { attendance, profile, settings } = this.contextOf(contexts, user_id);
    return {
      base_salary: profile.base_salary,
      items: suggestedItems(profile.base_salary ?? 0, settings.overtime_rate, attendance),
      attendance,
      overtime_rate: settings.overtime_rate,
      has_holidays,
      month_finished,
    };
  }

  /** The BPJS and PPh 21 lines for a slip as it is in the form. Saves nothing. */
  async preview({ user_id, month, year, base_salary, items, is_final }: PreviewSalaryDto) {
    const { contexts } = await this.contextsOf([user_id], { month, year });
    const context = this.contextOf(contexts, user_id);
    const { content, added, notices } = this.calculate(context, { month, year }, base_salary, toItems(items), is_final);
    return { items: added, net: content.amount, tax: content.tax, notices };
  }

  async create(data: CreateSalaryDto): Promise<Salary> {
    const { user_id, month, year, status = SalaryStatus.PENDING } = data;
    return this.insert({ ...(await this.contentOf(data)), user_id, month, year, status });
  }

  /** What the slips of a department, or of everyone, would be. Saves nothing. */
  async bulkDraft({ department_id, ...period }: BulkDraftQueryDto) {
    const users = await this.salaryRepository.manager.find(Users, {
      select: { id: true, username: true, email: true },
      where: { deleted_at: IsNull(), ...(department_id && { department_id }) },
      order: { username: 'ASC', id: 'ASC' },
    });
    const ids = users.map(({ id }) => id);
    const { contexts, has_holidays, month_finished } = await this.contextsOf(ids, period);
    const existing = await this.salaryRepository.find({
      select: { id: true, user_id: true },
      where: { user_id: In(ids), ...period },
    });
    const done = new Set(existing.map((slip) => slip.user_id));

    const rows = users.map(({ id, username, email }) => {
      const user = { id, username, email };
      if (done.has(id)) return { user, net: null, tax: null, problem: 'Already has a payslip for this month', notices: [] };
      try {
        const { content, notices } = this.suggested(this.contextOf(contexts, id), period);
        return { user, net: content.amount, tax: content.tax?.withheld ?? null, problem: null, notices };
      } catch (error) {
        if (!(error instanceof HttpException)) throw error;
        return { user, net: null, tax: null, problem: error.message, notices: [] };
      }
    });
    return { has_holidays, month_finished, rows };
  }

  /** Makes the slips one by one: a refused one does not stop the others. */
  async createBulk({ rows, ...period }: CreateBulkSalaryDto) {
    const { contexts } = await this.contextsOf(rows.map(({ user_id }) => user_id), period);
    const created: string[] = [];
    const failed: { user_id: string; reason: string }[] = [];
    for (const { user_id, expected_net, expected_tax } of rows) {
      try {
        const { content } = this.suggested(this.contextOf(contexts, user_id), period);
        this.checkSeen(content, expected_net, expected_tax);
        await this.insert({ ...content, ...period, user_id, status: SalaryStatus.PENDING });
        created.push(user_id);
      } catch (error) {
        const isRefused = error instanceof HttpException;
        if (!isRefused) this.logger.error('Could not save a payslip', error instanceof Error ? error.stack : error);
        failed.push({ user_id, reason: isRefused ? error.message : 'Could not save this payslip' });
      }
    }
    return { created, failed };
  }

  async findAll(query: SalaryListQueryDto): Promise<PaginatedResult<Salary>> {
    const { page, limit, userId, search, department_id, month, year, status } = query;
    const skip = (page - 1) * limit;
    const qb = this.salaryRepository
      .createQueryBuilder('salary')
      .leftJoinAndSelect('salary.user', 'user')
      .orderBy('salary.year', 'DESC')
      .addOrderBy('salary.month', 'DESC')
      // Without it, slips of one month could change places between pages.
      .addOrderBy('salary.id', 'ASC');

    if (userId) qb.andWhere('salary.user_id = :userId', { userId });
    if (department_id) qb.andWhere('user.department_id = :department_id', { department_id });
    if (month) qb.andWhere('salary.month = :month', { month });
    if (year) qb.andWhere('salary.year = :year', { year });
    if (status) qb.andWhere('salary.status = :status', { status });
    if (search) {
      qb.andWhere('(user.username ILIKE :search OR user.email ILIKE :search)', { search: containsPattern(search) });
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

  private insert(slip: Pick<Salary, 'user_id' | 'month' | 'year' | 'status'> & Partial<Salary>): Promise<Salary> {
    const { user_id, month, year, status } = slip;
    return this.salaryRepository.manager.transaction(async (manager) => {
      // Locking the employee makes a second slip for the month wait, and then be refused.
      const user = await manager.findOne(Users, { where: { id: user_id }, lock: { mode: 'pessimistic_write' } });
      if (!user) throw new NotFoundException('Employee not found');
      if (await manager.existsBy(Salary, { user_id, month, year })) {
        throw new ConflictException('This employee already has a payslip for this month');
      }
      const paid_at = status === SalaryStatus.PAID ? new Date() : null;
      return manager.save(manager.create(Salary, { ...slip, paid_at }));
    });
  }

  private async contentOf(data: CreateSalaryDto): Promise<{ amount?: number } | SlipContent> {
    const { user_id, month, year, amount, base_salary, items, auto_statutory, is_final } = data;
    const { expected_net, expected_tax } = data;
    if (!auto_statutory && (is_final || expected_net !== undefined || expected_tax !== undefined)) {
      throw new BadRequestException('These options need auto_statutory');
    }
    if (base_salary === undefined || items === undefined) {
      if (auto_statutory) throw new BadRequestException('Send a base salary with items');
      return { amount };
    }
    if (amount !== undefined) {
      throw new BadRequestException('Send either an amount, or a base salary with items');
    }

    const { contexts } = await this.contextsOf([user_id], { month, year });
    const context = this.contextOf(contexts, user_id);
    const own = toItems(items);
    const content = auto_statutory
      ? this.calculate(context, { month, year }, base_salary, own, is_final).content
      : { amount: netAmount(base_salary, own), base_salary, items: own, attendance: context.attendance, tax: null };
    this.checkContent(content, context);
    if (expected_net !== undefined) this.checkSeen(content, expected_net, expected_tax ?? null);
    return content;
  }

  /** The slip of someone's own base salary, with every line the app can suggest. */
  private suggested(context: SlipContext, period: Period) {
    const { profile, settings, attendance } = context;
    if (!profile.base_salary) throw new BadRequestException('No base salary yet');
    const items = suggestedItems(profile.base_salary, settings.overtime_rate, attendance);
    const result = this.calculate(context, period, profile.base_salary, items);
    this.checkContent(result.content, context);
    return result;
  }

  private calculate(
    { attendance, profile, settings, earlier, first_day }: SlipContext,
    { month, year }: Period,
    base: number,
    items: SalaryItem[],
    isFinal = false,
  ): { content: SlipContent; added: SalaryItem[]; notices: StatutoryNotice[] } {
    const statutory = statutoryOf({
      month,
      year,
      base,
      items,
      isFinal,
      profile,
      settings,
      earlier,
      firstDay: first_day,
    });
    const all = [...items, ...statutory.items];
    return {
      content: { amount: netAmount(base, all), base_salary: base, items: all, attendance, tax: statutory.tax },
      added: statutory.items,
      notices: statutory.notices,
    };
  }

  private checkContent({ amount }: SlipContent, { attendance }: SlipContext) {
    if (attendance.not_employed >= attendance.work_days_in_month) {
      throw new BadRequestException('This employee did not work here in this month');
    }
    if (amount < 0) throw new BadRequestException('The deductions are higher than the pay');
    if (amount > MAX_AMOUNT) throw new BadRequestException('The net pay is too high');
  }

  private checkSeen({ amount, tax }: SlipContent, net: number, withheld: number | null) {
    if (toCents(amount) !== toCents(net) || (tax?.withheld ?? null) !== withheld) {
      throw new ConflictException('The figures have changed since you opened this. Check the new ones and try again');
    }
  }

  private contextOf(contexts: Map<string, SlipContext>, userId: string): SlipContext {
    const context = contexts.get(userId);
    if (!context) throw new NotFoundException('Employee not found');
    return context;
  }

  private async contextsOf(userIds: string[], { month, year }: Period) {
    const [recap, profiles, settings, earlier] = await Promise.all([
      this.recap.ofEmployees(userIds, monthOf(year, month)),
      this.profiles.findMany(userIds),
      this.settings.get(),
      this.salaryRepository.find({
        select: { id: true, user_id: true, month: true, tax: true },
        where: { user_id: In(userIds), year, month: LessThan(month) },
      }),
    ]);
    const contexts = new Map<string, SlipContext>();
    for (const [id, { summary, work_days_in_month, not_employed, first_day }] of recap.employees) {
      contexts.set(id, {
        attendance: {
          work_days_in_month,
          not_employed,
          present: summary.present,
          late: summary.late,
          absent: summary.absent,
          unpaid_leave: summary.leave.UNPAID,
          leave_total: summary.leave_total,
          overtime_hours: summary.overtime_hours,
        },
        profile: profiles.get(id)!,
        // A join date before the account counts: the months in between were paid too.
        first_day: profiles.get(id)!.join_date ?? first_day,
        settings,
        earlier: earlier.filter((slip) => slip.user_id === id),
      });
    }
    return { contexts, has_holidays: recap.has_holidays, month_finished: recap.month_finished };
  }
}
