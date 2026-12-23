import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsSelect, IsNull, Repository } from 'typeorm';
import { Task, TaskPriority, TaskStatus } from 'src/entity/task.entity';
import { TaskComment } from 'src/entity/task-comment.entity';
import { TaskAttachment } from 'src/entity/task-attachment.entity';
import { Department } from 'src/entity/department.entity';
import { Users } from 'src/entity/users.entity';
import { NotificationService } from 'src/notification/notification.service';
import { CreateTaskAttachmentDto, SaveTaskDto, TaskBoardQueryDto } from './dto/task.dto';
import { MAX_ATTACHMENTS_PER_TASK, parseAttachment } from './attachment-file';
import { canAttach, canChangeStatus, canView, isHead } from './task.policy';
import type { Actor } from './task.policy';

const publicUser = (user?: Users) => (user ? { id: user.id, username: user.username } : null);

@Injectable()
export class TaskService {
  private readonly logger = new Logger(TaskService.name);

  constructor(
    @InjectRepository(Task)
    private readonly tasks: Repository<Task>,
    @InjectRepository(TaskComment)
    private readonly comments: Repository<TaskComment>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(Users)
    private readonly users: Repository<Users>,
    private readonly notifications: NotificationService,
    @InjectRepository(TaskAttachment)
    private readonly attachments: Repository<TaskAttachment>,
  ) {}

  async board(actor: Actor, query: TaskBoardQueryDto) {
    const departmentId = query.departmentId || actor.department_id;
    if (!departmentId) {
      return { department: null, isHead: false, members: [], tasks: [] };
    }
    if (!canView(departmentId, actor)) throw new ForbiddenException('Access denied');

    const department = await this.findDepartment(departmentId);
    const head = await this.effectiveHeadId(department);
    const members = await this.users.find({
      where: { department_id: departmentId, deleted_at: IsNull() },
      order: { username: 'ASC' },
    });
    const tasks = await this.tasks.find({
      where: {
        department_id: departmentId,
        deleted_at: IsNull(),
        ...(query.assigneeId ? { assignee_id: query.assigneeId } : {}),
      },
      relations: ['assignee'],
      order: { due_date: { direction: 'ASC', nulls: 'LAST' }, created_at: 'DESC' },
    });

    return {
      department: { id: department.id, name: department.name, head_id: head },
      isHead: isHead(department, actor),
      members: members.map(publicUser),
      tasks: tasks.map((task) => this.view(task)),
    };
  }

  async findOne(actor: Actor, id: string) {
    const task = await this.findTask(id);
    if (!canView(task.department_id, actor)) throw new ForbiddenException('Access denied');

    const comments = await this.comments.find({
      where: { task_id: id, deleted_at: IsNull() },
      relations: ['user'],
      order: { created_at: 'ASC' },
    });
    const attachments = await this.attachments.find({
      where: { task_id: id, deleted_at: IsNull() },
      relations: ['uploader'],
      order: { created_at: 'ASC' },
    });

    return {
      ...this.view(task),
      attachments: attachments.map((a) => ({
        id: a.id,
        file_name: a.file_name,
        mime_type: a.mime_type,
        size: a.size,
        created_at: a.created_at,
        uploaded_by: publicUser(a.uploader),
      })),
      comments: comments.map((c) => ({
        id: c.id,
        body: c.body,
        created_at: c.created_at,
        user: publicUser(c.user),
      })),
    };
  }

  async create(actor: Actor, data: SaveTaskDto) {
    if (!actor.department_id) throw new ForbiddenException('Only a department head can do this');
    await this.requireHead(actor.department_id, actor);
    await this.requireMember(data.assignee_id, actor.department_id);

    const task = await this.tasks.save(
      this.tasks.create({
        ...this.fields(data),
        department_id: actor.department_id,
        created_by: actor.userId,
        status: TaskStatus.TODO,
      }),
    );
    await this.notify(actor, [task.assignee_id], 'New task', `You were assigned "${task.title}".`);
    return { id: task.id };
  }

  async update(actor: Actor, id: string, data: SaveTaskDto) {
    const task = await this.findTask(id);
    await this.requireHead(task.department_id, actor);

    const reassigned = data.assignee_id !== task.assignee_id;
    if (reassigned) await this.requireMember(data.assignee_id, task.department_id);

    await this.tasks.update(id, {
      ...this.fields(data),
      // The new assignee has not had the reminders of the previous one.
      ...(reassigned ? { due_soon_notified_for: null, overdue_notified_for: null } : {}),
    });
    if (reassigned) {
      await this.notify(actor, [data.assignee_id], 'New task', `You were assigned "${data.title}".`);
    }
    return { id };
  }

  async changeStatus(actor: Actor, id: string, next: TaskStatus) {
    const task = await this.findTask(id);
    const department = await this.findDepartment(task.department_id);
    if (!canChangeStatus(task, department, actor, next)) {
      throw new ForbiddenException('You cannot move this task there');
    }
    const previous = task.status;
    if (previous === next) return { id, status: next };

    task.status = next;
    task.completed_at = next === TaskStatus.DONE ? new Date() : null;
    const { affected } = await this.tasks.update(
      { id, status: previous, deleted_at: IsNull() },
      { status: next, completed_at: task.completed_at },
    );
    if (affected === 0) {
      throw new ConflictException('This task was changed by someone else, please reload');
    }

    if (next === TaskStatus.REVIEW) {
      const head = await this.effectiveHeadId(department);
      await this.notify(actor, [head], 'Task ready for review', `"${task.title}" is ready for review.`);
    } else if (next === TaskStatus.DONE) {
      await this.notify(actor, [this.activeAssigneeId(task)], 'Task approved', `"${task.title}" was marked done.`);
    } else if (previous === TaskStatus.REVIEW) {
      await this.notify(actor, [this.activeAssigneeId(task)], 'Task returned', `"${task.title}" was sent back.`);
    }
    return { id, status: next };
  }

  async remove(actor: Actor, id: string) {
    const task = await this.findTask(id);
    await this.requireHead(task.department_id, actor);
    await this.tasks.update(id, { deleted_at: new Date() });
  }

  async addComment(actor: Actor, id: string, body: string) {
    const task = await this.findTask(id);
    if (!canView(task.department_id, actor)) throw new ForbiddenException('Access denied');

    const comment = await this.comments.save(
      this.comments.create({ task_id: id, user_id: actor.userId, body }),
    );
    const department = await this.findDepartment(task.department_id);
    const head = await this.effectiveHeadId(department);
    await this.notify(
      actor,
      [this.activeAssigneeId(task), head],
      'New comment',
      `New comment on "${task.title}".`,
    );
    return { id: comment.id };
  }

  async addAttachment(actor: Actor, id: string, { file_name, data }: CreateTaskAttachmentDto) {
    const task = await this.findTask(id);
    let department = await this.findDepartment(task.department_id);
    this.requireAttach(task, department, actor);
    const file = parseAttachment(file_name, data);

    // Locking the task makes concurrent uploads count one after the other.
    const attachment = await this.attachments.manager.transaction(async (manager) => {
      // The task may have changed since the check above, so check the locked row again.
      const locked = await manager.findOne(Task, {
        where: { id, deleted_at: IsNull() },
        lock: { mode: 'pessimistic_write' },
      });
      if (!locked) throw new NotFoundException('Task not found');
      const current = await manager.findOne(Department, { where: { id: locked.department_id } });
      if (!current) throw new NotFoundException('Department not found');
      this.requireAttach(locked, current, actor);
      department = current;
      const count = await manager.count(TaskAttachment, {
        where: { task_id: id, deleted_at: IsNull() },
      });
      if (count >= MAX_ATTACHMENTS_PER_TASK) {
        throw new BadRequestException(`A task can have at most ${MAX_ATTACHMENTS_PER_TASK} files`);
      }
      return manager.save(TaskAttachment, {
        task_id: id,
        uploaded_by: actor.userId,
        file_name,
        ...file,
      });
    });

    const head = await this.effectiveHeadId(department);
    if (actor.userId !== head) {
      await this.notify(actor, [head], 'New attachment', `A file was added to "${task.title}".`);
    }
    return { id: attachment.id };
  }

  async getAttachment(actor: Actor, id: string, attachmentId: string) {
    const task = await this.findTask(id);
    if (!canView(task.department_id, actor)) throw new ForbiddenException('Access denied');

    const { file_name, mime_type, data } = await this.findAttachment(id, attachmentId, {
      id: true,
      file_name: true,
      mime_type: true,
      data: true,
    });
    return { id: attachmentId, file_name, mime_type, data: `data:${mime_type};base64,${data}` };
  }

  async removeAttachment(actor: Actor, id: string, attachmentId: string) {
    const task = await this.findTask(id);
    if (!canView(task.department_id, actor)) throw new ForbiddenException('Access denied');

    const attachment = await this.findAttachment(id, attachmentId);
    const department = await this.findDepartment(task.department_id);
    const ownFile = attachment.uploaded_by === actor.userId && canAttach(task, department, actor);
    if (!isHead(department, actor) && !ownFile) {
      throw new ForbiddenException('You cannot delete this file');
    }
    await this.attachments.update(attachment.id, { deleted_at: new Date() });
  }

  private requireAttach(task: Task, department: Department, actor: Actor) {
    if (!canAttach(task, department, actor)) {
      throw new ForbiddenException('You cannot add files to this task');
    }
  }

  private fields(data: SaveTaskDto) {
    return {
      title: data.title,
      description: data.description || null,
      assignee_id: data.assignee_id,
      priority: data.priority ?? TaskPriority.MEDIUM,
      due_date: data.due_date || null,
    };
  }

  private view(task: Task) {
    const assignee = task.assignee;
    return {
      id: task.id,
      department_id: task.department_id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      due_date: task.due_date,
      completed_at: task.completed_at,
      created_at: task.created_at,
      assignee: publicUser(assignee),
      assigneeActive: !!this.activeAssigneeId(task),
    };
  }

  // Null once the assignee is deleted or has left the task's department.
  private activeAssigneeId({ assignee, department_id }: Task): string | null {
    return assignee && !assignee.deleted_at && assignee.department_id === department_id
      ? assignee.id
      : null;
  }

  private async findTask(id: string): Promise<Task> {
    const task = await this.tasks.findOne({
      where: { id, deleted_at: IsNull() },
      relations: ['assignee'],
    });
    if (!task) throw new NotFoundException('Task not found');
    return task;
  }

  private async findAttachment(
    taskId: string,
    id: string,
    select?: FindOptionsSelect<TaskAttachment>,
  ): Promise<TaskAttachment> {
    const attachment = await this.attachments.findOne({
      where: { id, task_id: taskId, deleted_at: IsNull() },
      ...(select ? { select } : {}),
    });
    if (!attachment) throw new NotFoundException('Attachment not found');
    return attachment;
  }

  private async findDepartment(id: string): Promise<Department> {
    const department = await this.departments.findOne({ where: { id } });
    if (!department) throw new NotFoundException('Department not found');
    return department;
  }

  private async requireHead(departmentId: string, actor: Actor) {
    const department = await this.findDepartment(departmentId);
    if (!isHead(department, actor)) {
      throw new ForbiddenException('Only the department head can do this');
    }
  }

  private async requireMember(userId: string, departmentId: string) {
    const user = await this.users.findOne({
      where: { id: userId, department_id: departmentId, deleted_at: IsNull() },
    });
    if (!user) throw new BadRequestException('Assignee must be a member of this department');
  }

  private async effectiveHeadId(department: Department): Promise<string | null> {
    if (!department.head_id) return null;
    const head = await this.users.findOne({
      where: { id: department.head_id, department_id: department.id, deleted_at: IsNull() },
    });
    return head ? head.id : null;
  }

  private async notify(actor: Actor, userIds: (string | null)[], title: string, message: string) {
    const targets = new Set(userIds.filter((u): u is string => !!u && u !== actor.userId));
    for (const userId of targets) {
      try {
        await this.notifications.create(userId, title, message);
      } catch (error) {
        this.logger.warn(`Notification to ${userId} failed: ${error.message}`);
      }
    }
  }
}
