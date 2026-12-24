import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, IsNull, Repository } from 'typeorm';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { NotificationService } from 'src/notification/notification.service';

export interface Actor {
  userId: string;
  department_id?: string | null;
  role?: { name: string } | null;
}

/** Who may decide a request of an employee, and who hears about it. */
@Injectable()
export class ApprovalService {
  private readonly logger = new Logger(ApprovalService.name);

  constructor(
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(Users)
    private readonly users: Repository<Users>,
    private readonly notifications: NotificationService,
  ) {}

  /** The department the actor leads. */
  async requireHead(actor: Actor): Promise<Department> {
    const department = actor.department_id
      ? await this.departments.findOne({ where: { id: actor.department_id, head_id: actor.userId } })
      : null;
    if (!department) throw new ForbiddenException('Only a department head can do this');
    return department;
  }

  /** Admins always; otherwise the head of the employee's department, but not for themself. */
  async requireApprover(manager: EntityManager, employee: Users, actor: Actor): Promise<void> {
    if (actor.role?.name === 'Admin') return;

    const isOwn = employee.id === actor.userId;
    const sameDepartment = !!employee.department_id && employee.department_id === actor.department_id;
    const isHead =
      !isOwn &&
      sameDepartment &&
      !employee.deleted_at &&
      (await manager.exists(Department, {
        where: { id: employee.department_id, head_id: actor.userId },
      }));
    if (!isHead) throw new ForbiddenException('You cannot decide this request');
  }

  /** The active head of the employee's department, or every active Admin. */
  async approverIds(employee: Users): Promise<string[]> {
    if (employee.department_id) {
      const department = await this.departments.findOne({ where: { id: employee.department_id } });
      if (department?.head_id && department.head_id !== employee.id) {
        const head = await this.users.findOne({
          where: { id: department.head_id, department_id: department.id, deleted_at: IsNull() },
        });
        if (head) return [head.id];
      }
    }
    const admins = await this.users.find({ where: { role: { name: 'Admin' }, deleted_at: IsNull() } });
    return admins.map(({ id }) => id);
  }

  /** Call after saving. Never throws: a failed notification must not fail the saved action. */
  async notify(userIds: string[], title: string, message: string): Promise<void> {
    for (const id of userIds) {
      try {
        await this.notifications.create(id, title, message);
      } catch (error) {
        this.logger.warn(`Could not notify ${id}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }
}
