import { Injectable } from '@nestjs/common';
import { EntityManager, EntityTarget, FindManyOptions, In, IsNull, Not } from 'typeorm';
import { RequestStatus } from 'src/approval/approval-request.entity';
import { PaginatedResult } from 'src/common/pagination.dto';
import { wibDate } from 'src/common/wib-time';
import { CorrectionService } from 'src/correction/correction.service';
import { AttendanceCorrection } from 'src/entity/attendance-correction.entity';
import { Department } from 'src/entity/department.entity';
import { LeaveRequest } from 'src/entity/leave-request.entity';
import { OvertimeRequest } from 'src/entity/overtime-request.entity';
import { Users } from 'src/entity/users.entity';
import { LeaveService } from 'src/leave/leave.service';
import { OvertimeService } from 'src/overtime/overtime.service';
import { inInboxOrder, isLeftByHead, isUrgent, waitingDays, waitsForHead } from './inbox-rules';
import { REQUEST_KINDS, RequestInboxQueryDto, RequestKind } from './request-inbox.dto';

const ENTITIES: Record<RequestKind, EntityTarget<PendingRow>> = {
  leave: LeaveRequest,
  corrections: AttendanceCorrection,
  overtime: OvertimeRequest,
};

interface PendingRow {
  id: string;
  created_at: Date;
  status: string;
  start_date?: string;
  user: Users;
}

interface Pending extends PendingRow {
  kind: RequestKind;
  urgent: boolean;
  waiting_days: number;
  /** A head should decide, and still has time to. */
  forHead: boolean;
  /** A head should have decided by now. */
  head_is_late: boolean;
}

/** Everything that waits for a decision, of every kind. Read from the requests themselves. */
@Injectable()
export class RequestInboxService {
  constructor(
    private readonly manager: EntityManager,
    private readonly leaves: LeaveService,
    private readonly corrections: CorrectionService,
    private readonly overtime: OvertimeService,
  ) {}

  async count(adminId: string) {
    const pending = await this.pending(adminId, REQUEST_KINDS);
    const heads = pending.filter(({ forHead }) => forHead).length;
    return { mine: pending.length - heads, heads };
  }

  async list(
    adminId: string,
    { scope, kind, search, page, limit }: RequestInboxQueryDto,
  ): Promise<PaginatedResult<object>> {
    const wanted = search?.toLowerCase() ?? '';
    const found = (await this.pending(adminId, kind ? [kind] : REQUEST_KINDS))
      .filter(({ forHead }) => forHead === (scope === 'heads'))
      .filter(({ user }) => [user.username, user.email].some((text) => text.toLowerCase().includes(wanted)))
      .sort(inInboxOrder);

    return {
      data: await this.withDetails(found.slice((page - 1) * limit, page * limit)),
      total: found.length,
      page,
      limit,
      totalPages: Math.ceil(found.length / limit),
    };
  }

  /** Only what is needed to sort and filter. */
  private async pending(adminId: string, kinds: readonly RequestKind[]): Promise<Pending[]> {
    const [heads, ...lists] = await Promise.all([
      this.activeHeads(),
      ...kinds.map((kind) => this.manager.find(ENTITIES[kind], this.pendingOptions(kind))),
    ]);
    const now = new Date();
    const today = wibDate(now);
    return kinds.flatMap((kind, i) =>
      lists[i].map((row) => {
        const urgent = isUrgent(row, today);
        const waiting_days = waitingDays(row.created_at, now);
        const hasHead = waitsForHead(row.user, heads, adminId);
        const isLeft = isLeftByHead(waiting_days, urgent);
        return { ...row, kind, urgent, waiting_days, forHead: hasHead && !isLeft, head_is_late: hasHead && isLeft };
      }),
    );
  }

  private pendingOptions(kind: RequestKind): FindManyOptions<PendingRow> {
    return {
      select: {
        id: true,
        created_at: true,
        ...(kind === 'leave' && { start_date: true }),
        user: {
          id: true,
          username: true,
          email: true,
          department_id: true,
          deleted_at: true,
          department: { id: true, name: true },
        },
      },
      where: { status: RequestStatus.PENDING },
      relations: { user: { department: true } },
    };
  }

  /** Per department, its head if that person still works in it. */
  private async activeHeads(): Promise<Map<string, string>> {
    const departments = await this.manager.find(Department, {
      select: { id: true, head_id: true },
      where: { head_id: Not(IsNull()) },
    });
    const people = await this.manager.find(Users, {
      select: { id: true, department_id: true },
      where: { id: In(departments.map(({ head_id }) => head_id)), deleted_at: IsNull() },
    });
    const departmentOf = new Map(people.map(({ id, department_id }) => [id, department_id]));
    return new Map(
      departments
        .filter(({ id, head_id }) => departmentOf.get(head_id!) === id)
        .map(({ id, head_id }) => [id, head_id!]),
    );
  }

  private async withDetails(page: Pending[]): Promise<object[]> {
    const idsOf = (kind: RequestKind) => page.filter((row) => row.kind === kind).map(({ id }) => id);
    const details = await Promise.all([
      this.leaves.findByIds(idsOf('leave')),
      this.corrections.findByIds(idsOf('corrections')),
      this.overtime.findByIds(idsOf('overtime')),
    ]);
    const byId = new Map((details.flat() as { id: string }[]).map((row) => [row.id, row]));
    return page
      .filter(({ id }) => byId.has(id)) // cancelled a moment ago
      .map(({ id, kind, urgent, waiting_days, head_is_late, user }) => ({
        ...byId.get(id),
        user: { id: user.id, username: user.username, email: user.email },
        kind,
        urgent,
        department: user.department?.name ?? null,
        waiting_days,
        head_is_late,
      }));
  }
}
