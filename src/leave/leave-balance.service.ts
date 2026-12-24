import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectEntityManager } from '@nestjs/typeorm';
import { EntityManager, In, IsNull, Not } from 'typeorm';
import { searchedUsers } from 'src/common/list-filter';
import { wibDate } from 'src/common/wib-time';
import { Holiday } from 'src/entity/holiday.entity';
import { LeaveAllowance } from 'src/entity/leave-allowance.entity';
import { LeaveRequest, LeaveStatus, LeaveType } from 'src/entity/leave-request.entity';
import { Users } from 'src/entity/users.entity';
import { balanceFor, BalanceInput, FIRST_QUOTA_YEAR, LeaveBalance, yearOf } from './leave-balance';
import { AllowanceListQueryDto, UpdateAllowanceDto } from './dto/leave.dto';

type Employee = Pick<Users, 'id' | 'created_at'>;

export const currentYear = (): number => yearOf(wibDate(new Date()));

/** Before quotas start, the first year is shown so it can be prepared. */
const shownYear = (firstYear: number): number => Math.max(currentYear(), firstYear);

@Injectable()
export class LeaveBalanceService {
  constructor(@InjectEntityManager() private readonly manager: EntityManager) {}

  async holidayDates(manager = this.manager): Promise<Set<string>> {
    const holidays = await manager.find(Holiday);
    return new Set(holidays.map(({ date }) => date));
  }

  /** Everything needed to calculate balances. Pass the manager inside a transaction. */
  async load(
    employees: Employee[],
    manager = this.manager,
    exceptLeaveId?: string,
  ): Promise<Map<string, BalanceInput>> {
    const ids = employees.map(({ id }) => id);
    const holidays = await this.holidayDates(manager);
    const allowances = await manager.find(LeaveAllowance, { where: { user_id: In(ids) } });
    const leaves = await manager.find(LeaveRequest, {
      where: {
        user_id: In(ids),
        type: LeaveType.ANNUAL,
        status: In([LeaveStatus.PENDING, LeaveStatus.APPROVED]),
        ...(exceptLeaveId ? { id: Not(exceptLeaveId) } : {}),
      },
    });

    return new Map(
      employees.map(({ id, created_at }) => [
        id,
        {
          firstYear: Math.max(FIRST_QUOTA_YEAR, yearOf(wibDate(new Date(created_at)))),
          holidays,
          allowances: allowances.filter((item) => item.user_id === id),
          leaves: leaves
            .filter((leave) => leave.user_id === id)
            .map(({ start_date, end_date, status }) => ({
              start_date,
              end_date,
              approved: status === LeaveStatus.APPROVED,
            })),
        },
      ]),
    );
  }

  async balances(employees: Employee[]): Promise<Map<string, LeaveBalance>> {
    const inputs = await this.load(employees);
    return new Map([...inputs].map(([id, input]) => [id, balanceFor(input, shownYear(input.firstYear))]));
  }

  async balanceOf(userId: string): Promise<LeaveBalance> {
    const user = await this.findEmployee(userId);
    return (await this.balances([user])).get(userId)!;
  }

  async list({ page, limit, search, department_id }: AllowanceListQueryDto) {
    const [users, total] = await this.manager.findAndCount(Users, {
      where: searchedUsers(search).map((user) => ({
        ...user,
        deleted_at: IsNull(),
        ...(department_id && { department_id }),
      })),
      relations: ['department'],
      order: { username: 'ASC', id: 'ASC' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return {
      data: await this.withBalances(users),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async withBalances(users: Users[]) {
    const balances = await this.balances(users);
    return users.map((user) => ({
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        department: user.department?.name ?? null,
      },
      balance: balances.get(user.id)!,
    }));
  }

  async update(userId: string, { quota, adjustment }: UpdateAllowanceDto): Promise<LeaveBalance> {
    const { year } = await this.balanceOf(userId);
    await this.manager.upsert(LeaveAllowance, { user_id: userId, year, quota, adjustment }, ['user_id', 'year']);
    return this.balanceOf(userId);
  }

  private async findEmployee(id: string): Promise<Users> {
    const user = await this.manager.findOne(Users, { where: { id, deleted_at: IsNull() } });
    if (!user) throw new NotFoundException('Employee not found');
    return user;
  }
}
