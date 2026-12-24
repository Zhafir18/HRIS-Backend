import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, FindOptionsWhere, In, IsNull, LessThanOrEqual, MoreThanOrEqual, Not, Repository } from 'typeorm';
import { LeaveRequest, LeaveStatus, LeaveType } from 'src/entity/leave-request.entity';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { searchedUsers } from 'src/common/list-filter';
import { PaginatedResult } from 'src/common/pagination.dto';
import { NotificationService } from 'src/notification/notification.service';
import { CreateLeaveRequestDto, LeaveListQueryDto, LeavePeriodDto, UpdateLeaveStatusDto } from './dto/leave.dto';
import { alsoOff } from './also-off';
import { balanceFor, DateRange, findShortage, workDays, yearOf } from './leave-balance';
import { currentYear, LeaveBalanceService } from './leave-balance.service';

export interface LeaveActor {
  userId: string;
  department_id?: string | null;
  role?: { name: string } | null;
}

const plural = (days: number) => `${days} working day${days === 1 ? '' : 's'}`;

@Injectable()
export class LeaveService {
  private readonly logger = new Logger(LeaveService.name);

  constructor(
    @InjectRepository(LeaveRequest)
    private readonly leaves: Repository<LeaveRequest>,
    @InjectRepository(Users)
    private readonly users: Repository<Users>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    private readonly notifications: NotificationService,
    private readonly balances: LeaveBalanceService,
  ) {}

  async create(userId: string, data: CreateLeaveRequestDto): Promise<LeaveRequest> {
    const saved = await this.leaves.manager.transaction(async (manager) => {
      const user = await this.lockUser(manager, userId);
      await this.check(manager, user, data);
      return manager.save(
        manager.create(LeaveRequest, {
          start_date: data.start_date,
          end_date: data.end_date,
          type: data.type,
          reason: data.reason,
          user_id: userId,
          status: LeaveStatus.PENDING,
        }),
      );
    });

    const user = await this.users.findOne({ where: { id: userId } });
    await this.notify(
      await this.approverIds(user),
      'New Leave Request',
      `${user?.username || 'An employee'} has requested leave from ${data.start_date} to ${data.end_date}.`,
    );
    return saved;
  }

  /** What a request would cost, and why it would be refused. Saves nothing. */
  async preview(userId: string, data: LeavePeriodDto) {
    const user = await this.users.findOneOrFail({ where: { id: userId } });
    const periodProblem = this.periodProblem(data);
    if (periodProblem) return { work_days: 0, remaining_after: null, problem: periodProblem };

    const input = (await this.balances.load([user])).get(userId)!;
    let problem: string | null = null;
    try {
      await this.check(this.leaves.manager, user, data);
    } catch (error) {
      if (!(error instanceof BadRequestException)) throw error;
      problem = error.message;
    }

    const endYear = yearOf(data.end_date);
    const usesQuota = data.type === LeaveType.ANNUAL && endYear >= input.firstYear;
    const leaves = [...input.leaves, { ...data, approved: false }];
    return {
      work_days: workDays(data, input.holidays).length,
      remaining_after: usesQuota ? balanceFor({ ...input, leaves }, endYear).remaining : null,
      problem,
    };
  }

  findMyLeaves(userId: string, query: LeaveListQueryDto) {
    return this.list({ user_id: userId }, query);
  }

  async findAll(query: LeaveListQueryDto) {
    const { department_id } = query;
    return this.withAlsoOff(await this.list(department_id ? { user: { department_id } } : {}, query));
  }

  /** Requests with the same details as in a list, in any order. */
  async findByIds(ids: string[]): Promise<object[]> {
    if (ids.length === 0) return [];
    const rows = await this.leaves.find({ where: { id: In(ids) }, relations: ['user'] });
    return this.addAlsoOff(await this.addWorkDays(rows));
  }

  async findTeam(actor: LeaveActor, query: LeaveListQueryDto) {
    const department = await this.requireHead(actor);
    return this.withAlsoOff(await this.list({ user: this.membersOf(department, actor) }, query));
  }

  async teamBalances(actor: LeaveActor) {
    const department = await this.requireHead(actor);
    const members = await this.users.find({
      where: this.membersOf(department, actor),
      order: { username: 'ASC', id: 'ASC' },
    });
    return this.balances.withBalances(members);
  }

  async updateStatus(actor: LeaveActor, id: string, data: UpdateLeaveStatusDto): Promise<LeaveRequest> {
    const isAdmin = actor.role?.name === 'Admin';
    const { saved, changed } = await this.leaves.manager.transaction(async (manager) => {
      const found = await manager.findOne(LeaveRequest, { where: { id } });
      if (!found) throw new NotFoundException('Leave request not found');

      // Same lock as a new request, so decisions and requests run one by one.
      const user = await this.lockUser(manager, found.user_id);
      // Locking the request too makes a cancellation wait, or be seen here.
      const leave = await manager.findOne(LeaveRequest, {
        where: { id },
        lock: { mode: 'pessimistic_write' },
      });
      if (!leave) throw new NotFoundException('Leave request not found');
      if (data.expected_status && data.expected_status !== leave.status) {
        throw new ConflictException('This request has already been decided');
      }

      if (!isAdmin) {
        await this.requireHeadOf(manager, user, actor);
        if (leave.status !== LeaveStatus.PENDING) {
          throw new ConflictException('This request has already been decided');
        }
      }

      const previous = leave.status;
      if (previous !== LeaveStatus.APPROVED && data.status === LeaveStatus.APPROVED) {
        // The quota, holidays or other requests may have changed since it was sent.
        await this.check(manager, user, leave, leave.id);
      }
      leave.status = data.status;
      if (data.admin_notes) leave.admin_notes = data.admin_notes;
      return { saved: await manager.save(leave), changed: previous !== data.status };
    });

    if (changed) {
      const decision = data.status.toLowerCase();
      await this.notify(
        [saved.user_id],
        `Leave Request ${data.status.charAt(0)}${decision.slice(1)}`,
        `Your leave request from ${saved.start_date} to ${saved.end_date} has been ${decision}.${data.admin_notes ? ` Notes: ${data.admin_notes}` : ''}`,
      );
    }
    return saved;
  }

  async remove(id: string, userId: string): Promise<void> {
    const { affected } = await this.leaves.delete({ id, user_id: userId, status: LeaveStatus.PENDING });
    if (affected) return;
    if (await this.leaves.findOne({ where: { id, user_id: userId } })) {
      throw new BadRequestException('Only pending leave requests can be deleted');
    }
    throw new NotFoundException('Leave request not found or unauthorized');
  }

  private async check(
    manager: EntityManager,
    user: Users,
    { start_date, end_date, type }: DateRange & { type: LeaveType },
    ownId?: string,
  ): Promise<void> {
    const periodProblem = this.periodProblem({ start_date, end_date });
    if (periodProblem) throw new BadRequestException(periodProblem);

    const input = (await this.balances.load([user], manager, ownId)).get(user.id)!;
    if (workDays({ start_date, end_date }, input.holidays).length === 0) {
      throw new BadRequestException('These dates have no working days');
    }

    const overlap = await manager.findOne(LeaveRequest, {
      where: {
        user_id: user.id,
        ...(ownId ? { id: Not(ownId) } : {}),
        status: In([LeaveStatus.PENDING, LeaveStatus.APPROVED]),
        start_date: LessThanOrEqual(end_date),
        end_date: MoreThanOrEqual(start_date),
      },
    });
    if (overlap) {
      throw new BadRequestException(
        `This overlaps another leave request (${overlap.start_date} to ${overlap.end_date})`,
      );
    }

    if (type !== LeaveType.ANNUAL) return;
    const shortage = findShortage(input, { start_date, end_date });
    if (shortage) {
      throw new BadRequestException(
        `Not enough annual leave: ${plural(-shortage.remaining)} over the ${shortage.year} balance`,
      );
    }
  }

  private periodProblem({ start_date, end_date }: DateRange): string | null {
    if (end_date < start_date) return 'The end date must be on or after the start date';
    const lastYear = currentYear() + 1;
    if (yearOf(end_date) > lastYear) return `Leave can be requested up to 31 December ${lastYear}`;
    const isTooLong = Date.parse(end_date) - Date.parse(start_date) > 366 * 24 * 60 * 60 * 1000;
    return isTooLong ? 'A request can cover at most one year' : null;
  }

  private async lockUser(manager: EntityManager, id: string): Promise<Users> {
    const user = await manager.findOne(Users, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!user) throw new NotFoundException('Employee not found');
    return user;
  }

  private async list(
    where: { user_id?: string; user?: FindOptionsWhere<Users> },
    { page, limit, status, type, search, from, to }: LeaveListQueryDto,
  ): Promise<PaginatedResult<LeaveRequest & { work_days: number }>> {
    const [rows, total] = await this.leaves.findAndCount({
      where: searchedUsers(search).map((user) => ({
        ...where,
        ...(status && { status }),
        ...(type && { type }),
        ...(to && { start_date: LessThanOrEqual(to) }),
        ...(from && { end_date: MoreThanOrEqual(from) }),
        user: { ...where.user, ...user },
      })),
      relations: ['user'],
      order: { created_at: 'DESC', id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      data: await this.addWorkDays(rows),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private async addWorkDays(leaves: LeaveRequest[]) {
    const holidays = await this.balances.holidayDates();
    return leaves.map((leave) => Object.assign(leave, { work_days: workDays(leave, holidays).length }));
  }

  private async withAlsoOff<T extends LeaveRequest>(page: PaginatedResult<T>) {
    return { ...page, data: await this.addAlsoOff(page.data) };
  }

  /** Adds who else of the department is off, in one query for all of them. */
  private async addAlsoOff<T extends LeaveRequest>(leaves: T[]) {
    const requests = leaves.filter(({ user }) => user.department_id);
    const approved = requests.length
      ? await this.leaves.find({
          where: requests.map(({ start_date, end_date, user }) => ({
            status: LeaveStatus.APPROVED,
            start_date: LessThanOrEqual(end_date),
            end_date: MoreThanOrEqual(start_date),
            user: { id: Not(user.id), department_id: user.department_id, deleted_at: IsNull() },
          })),
          relations: ['user'],
        })
      : [];
    return leaves.map((leave) => Object.assign(leave, { also_off: alsoOff(leave, approved) }));
  }

  private membersOf(department: Department, actor: LeaveActor) {
    return { department_id: department.id, id: Not(actor.userId), deleted_at: IsNull() };
  }

  private async requireHead(actor: LeaveActor): Promise<Department> {
    const department = actor.department_id
      ? await this.departments.findOne({ where: { id: actor.department_id, head_id: actor.userId } })
      : null;
    if (!department) throw new ForbiddenException('Only a department head can do this');
    return department;
  }

  private async requireHeadOf(manager: EntityManager, user: Users, actor: LeaveActor): Promise<void> {
    const isOwn = user.id === actor.userId;
    const sameDepartment = !!user.department_id && user.department_id === actor.department_id;
    const department =
      !isOwn && sameDepartment && !user.deleted_at
        ? await manager.findOne(Department, { where: { id: user.department_id, head_id: actor.userId } })
        : null;
    if (!department) throw new ForbiddenException('You cannot decide this request');
  }

  /** The active head of the employee's department, or every active Admin. */
  private async approverIds(user: Users | null): Promise<string[]> {
    if (user?.department_id) {
      const department = await this.departments.findOne({ where: { id: user.department_id } });
      if (department?.head_id && department.head_id !== user.id) {
        const head = await this.users.findOne({
          where: { id: department.head_id, department_id: department.id, deleted_at: IsNull() },
        });
        if (head) return [head.id];
      }
    }
    const admins = await this.users.find({ where: { role: { name: 'Admin' }, deleted_at: IsNull() } });
    return admins.map(({ id }) => id);
  }

  // The request is already saved, so a failed notification must not fail it.
  private async notify(userIds: string[], title: string, message: string): Promise<void> {
    for (const id of userIds) {
      try {
        await this.notifications.create(id, title, message);
      } catch (error) {
        this.logger.warn(`Could not notify ${id}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
}
