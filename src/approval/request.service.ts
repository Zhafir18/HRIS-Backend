import { BadRequestException, ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { DeepPartial, EntityManager, FindOptionsOrder, FindOptionsWhere, In, IsNull, Not, Repository } from 'typeorm';
import { inPeriod, searchedUsers } from 'src/common/list-filter';
import { PaginatedResult } from 'src/common/pagination.dto';
import { Users } from 'src/entity/users.entity';
import { ApprovalRequest, RequestStatus } from './approval-request.entity';
import { DecideRequestDto, RequestListQueryDto } from './approval.dto';
import { Actor, ApprovalService } from './approval.service';

/** Sending, listing, deciding and cancelling, the same for corrections and overtime. */
export abstract class RequestService<T extends ApprovalRequest> {
  private readonly logger = new Logger(this.constructor.name);

  protected constructor(
    protected readonly requests: Repository<T>,
    private readonly approval: ApprovalService,
    /** As in "Overtime request". */
    private readonly label: string,
  ) {}

  /** Whether an Admin may still turn an approved request into a rejected one. */
  protected readonly canRevoke: boolean = false;

  /** Refuses a request that clashes with another one. Runs with the employee locked. */
  protected abstract check(manager: EntityManager, employee: Users, data: DeepPartial<T>): Promise<void>;

  /** Runs in the transaction that approves the request, with the employee locked. */
  protected async onApprove(_manager: EntityManager, _request: T): Promise<void> {}

  /** Adds fields to the rows of a list. */
  protected async withDetails(requests: T[]): Promise<object[]> {
    return requests;
  }

  protected async submit(userId: string, data: DeepPartial<T>): Promise<T> {
    const { saved, employee } = await this.requests.manager.transaction(async (manager) => {
      const employee = await this.lockEmployee(manager, userId);
      await this.check(manager, employee, data);
      const request = manager.create(this.requests.target, { ...data, user_id: userId } as DeepPartial<T>);
      return { saved: await manager.save(request), employee };
    });

    await this.tell(
      () => this.approval.approverIds(employee),
      `New ${this.label.toLowerCase()}`,
      `${employee.username} has sent an ${this.label.toLowerCase()} for ${saved.date}.`,
    );
    return saved;
  }

  findMine(userId: string, query: RequestListQueryDto) {
    return this.list({ user_id: userId }, query);
  }

  async findTeam(actor: Actor, query: RequestListQueryDto) {
    const { id } = await this.approval.requireHead(actor);
    return this.list({ user: { department_id: id, id: Not(actor.userId), deleted_at: IsNull() } }, query);
  }

  findAll(query: RequestListQueryDto) {
    return this.list(query.department_id ? { user: { department_id: query.department_id } } : {}, query);
  }

  /** Requests with the same details as in a list, in any order. */
  async findByIds(ids: string[]): Promise<object[]> {
    if (ids.length === 0) return [];
    const where = { id: In(ids) } as FindOptionsWhere<T>;
    return this.withDetails(await this.requests.find({ where }));
  }

  async decide(actor: Actor, id: string, { status, review_notes }: DecideRequestDto): Promise<T> {
    const where = { id } as FindOptionsWhere<T>;
    const saved = await this.requests.manager.transaction(async (manager) => {
      const found = await manager.findOne(this.requests.target, { where });
      if (!found) throw new NotFoundException('Request not found');

      // Employee first, then the request: the same order everywhere, so nothing deadlocks.
      const employee = await this.lockEmployee(manager, found.user_id);
      await this.approval.requireApprover(manager, employee, actor);
      const request = await manager.findOne(this.requests.target, {
        where,
        lock: { mode: 'pessimistic_write' },
      });
      if (!request) throw new NotFoundException('Request not found');
      const isRevoking =
        this.canRevoke &&
        actor.role?.name === 'Admin' &&
        request.status === RequestStatus.APPROVED &&
        status === RequestStatus.REJECTED;
      if (request.status !== RequestStatus.PENDING && !isRevoking) {
        throw new ConflictException('This request has already been decided');
      }

      if (status === RequestStatus.APPROVED) await this.onApprove(manager, request);
      request.status = status;
      request.review_notes = review_notes || null;
      request.reviewed_by = actor.userId;
      return manager.save(request);
    });

    const decision = status.toLowerCase();
    await this.tell(
      async () => [saved.user_id],
      `${this.label} ${decision}`,
      `Your ${this.label.toLowerCase()} for ${saved.date} has been ${decision}.${review_notes ? ` Notes: ${review_notes}` : ''}`,
    );
    return saved;
  }

  async remove(userId: string, id: string): Promise<void> {
    const own = { id, user_id: userId };
    // One statement: it waits for a decision in progress and then finds nothing to delete.
    const { affected } = await this.requests.delete({
      ...own,
      status: RequestStatus.PENDING,
    } as FindOptionsWhere<T>);
    if (affected) return;
    if (await this.requests.existsBy(own as FindOptionsWhere<T>)) {
      throw new BadRequestException('Only pending requests can be cancelled');
    }
    throw new NotFoundException('Request not found');
  }

  private async list(
    where: { user_id?: string; user?: FindOptionsWhere<Users> },
    { page, limit, status, search, from, to }: RequestListQueryDto,
  ): Promise<PaginatedResult<object>> {
    const date = inPeriod(from, to);
    const [requests, total] = await this.requests.findAndCount({
      where: searchedUsers(search).map((user) => ({
        ...where,
        ...(status && { status }),
        ...(date && { date }),
        user: { ...where.user, ...user },
      })) as FindOptionsWhere<T>[],
      relations: ['user'],
      order: { created_at: 'DESC', id: 'ASC' } as FindOptionsOrder<T>,
      skip: (page - 1) * limit,
      take: limit,
    });
    const rows = await this.withDetails(requests);
    return {
      data: rows.map((row, i) => {
        const { id, username, email } = requests[i].user;
        return { ...row, user: { id, username, email } };
      }),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  private async lockEmployee(manager: EntityManager, id: string): Promise<Users> {
    const employee = await manager.findOne(Users, { where: { id }, lock: { mode: 'pessimistic_write' } });
    if (!employee) throw new NotFoundException('Employee not found');
    return employee;
  }

  /** Looking up who to tell may fail too, and the request is already saved by then. */
  private async tell(userIds: () => Promise<string[]>, title: string, message: string): Promise<void> {
    try {
      await this.approval.notify(await userIds(), title, message);
    } catch (error) {
      this.logger.warn(`Could not notify: ${error instanceof Error ? error.message : error}`);
    }
  }
}
