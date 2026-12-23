import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { IsNull } from 'typeorm';
import { Task, TaskStatus } from 'src/entity/task.entity';
import { TaskAttachment } from 'src/entity/task-attachment.entity';
import { TaskService } from './task.service';
import type { Actor } from './task.policy';

const head: Actor = { userId: 'head', department_id: 'd1', role: { name: 'Employee' } };
const member: Actor = { userId: 'm1', department_id: 'd1', role: { name: 'Employee' } };
const outsider: Actor = { userId: 'x', department_id: 'd2', role: { name: 'Employee' } };

const admin: Actor = { userId: 'adm', department_id: null, role: { name: 'Admin' } };

const person = (id: string, username: string, deleted_at: Date | null = null) => ({
  id,
  username,
  email: `${id}@example.test`,
  department_id: 'd1',
  deleted_at,
});

const users = {
  head: person('head', 'Head'),
  m1: person('m1', 'Member'),
  m2: person('m2', 'Second'),
  gone: person('gone', 'Gone', new Date()),
};

// Deleted rows are hidden only when the query asks for it, like the real repository.
const matches = (user: (typeof users)['head'], where: any) =>
  user.department_id === where.department_id && !('deleted_at' in where && user.deleted_at);

function setup(status = TaskStatus.TODO) {
  const task = {
    id: 't1',
    department_id: 'd1',
    title: 'Report',
    assignee_id: 'm1',
    assignee: { ...users.m1 },
    status,
    completed_at: null,
  };
  const tasks = {
    findOne: jest.fn().mockResolvedValue(task),
    find: jest.fn().mockResolvedValue([task]),
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => ({ id: 't1', ...v })),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const comments = {
    find: jest.fn().mockResolvedValue([]),
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => v),
  };
  const departments = {
    findOne: jest.fn().mockResolvedValue({ id: 'd1', name: 'IT', head_id: 'head' }),
  };
  const userRepo = {
    findOne: jest.fn(async ({ where }) => {
      const user = users[where.id];
      return user && matches(user, where) ? user : null;
    }),
    find: jest.fn(async ({ where }) => Object.values(users).filter((u) => matches(u, where))),
  };
  // The rows as re-read inside the upload transaction.
  const locked = {
    task: { ...task },
    department: { id: 'd1', name: 'IT', head_id: 'head' },
  };
  const manager = {
    findOne: jest.fn(async (entity, _) => (entity === Task ? locked.task : locked.department)),
    count: jest.fn().mockResolvedValue(0),
    save: jest.fn(async (_, v) => ({ id: 'a1', ...v })),
  };
  const attachments = {
    find: jest.fn().mockResolvedValue([]),
    findOne: jest.fn().mockResolvedValue(null),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    manager: { transaction: jest.fn(async (work) => work(manager)) },
  };
  const notifications = { create: jest.fn() };
  const service = new TaskService(
    tasks as any,
    comments as any,
    departments as any,
    userRepo as any,
    notifications as any,
    attachments as any,
  );
  return { service, task, tasks, comments, notifications, attachments, manager, locked };
}

const input = { title: 'Report', assignee_id: 'm1' };

describe('TaskService', () => {
  it('lets the head create a task in their department and notifies the assignee', async () => {
    const { service, tasks, notifications } = setup();
    await service.create(head, input);
    expect(tasks.save).toHaveBeenCalledWith(
      expect.objectContaining({ department_id: 'd1', created_by: 'head' }),
    );
    expect(notifications.create).toHaveBeenCalledWith('m1', 'New task', expect.any(String));
  });

  it('refuses create, edit and delete by a member', async () => {
    const { service } = setup();
    await expect(service.create(member, input)).rejects.toThrow(ForbiddenException);
    await expect(service.update(member, 't1', input)).rejects.toThrow(ForbiddenException);
    await expect(service.remove(member, 't1')).rejects.toThrow(ForbiddenException);
  });

  it('refuses an assignee from outside the department', async () => {
    const { service } = setup();
    await expect(service.create(head, { ...input, assignee_id: 'x' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('notifies the head when a task enters review', async () => {
    const { service, notifications } = setup(TaskStatus.IN_PROGRESS);
    await service.changeStatus(member, 't1', TaskStatus.REVIEW);
    expect(notifications.create).toHaveBeenCalledWith('head', 'Task ready for review', expect.any(String));
  });

  it('sets completed_at on done and clears it on reopen', async () => {
    const { service, task, notifications } = setup(TaskStatus.REVIEW);
    await service.changeStatus(head, 't1', TaskStatus.DONE);
    expect(task.completed_at).toBeInstanceOf(Date);
    expect(notifications.create).toHaveBeenCalledWith('m1', 'Task approved', expect.any(String));
    await service.changeStatus(head, 't1', TaskStatus.TODO);
    expect(task.completed_at).toBeNull();
  });

  it('refuses done by the assignee', async () => {
    const { service } = setup(TaskStatus.REVIEW);
    await expect(service.changeStatus(member, 't1', TaskStatus.DONE)).rejects.toThrow(ForbiddenException);
  });

  it('refuses outsiders and reports missing tasks', async () => {
    const { service, tasks } = setup();
    await expect(service.findOne(outsider, 't1')).rejects.toThrow(ForbiddenException);
    await expect(service.board(outsider, { departmentId: 'd1' })).rejects.toThrow(ForbiddenException);
    tasks.findOne.mockResolvedValue(null);
    await expect(service.findOne(member, 't1')).rejects.toThrow(NotFoundException);
  });

  it('notifies everyone involved in a comment except its author', async () => {
    const { service, notifications } = setup();
    await service.addComment(member, 't1', 'done soon');
    expect(notifications.create.mock.calls.map((c) => c[0])).toEqual(['head']);
  });

  it('keeps the change when a notification fails', async () => {
    const { service, notifications } = setup();
    notifications.create.mockRejectedValue(new Error('ws down'));
    await expect(service.create(head, input)).resolves.toBeDefined();
  });

  it('refuses a deleted assignee', async () => {
    const { service, tasks } = setup();
    await expect(service.create(head, { ...input, assignee_id: 'gone' })).rejects.toThrow(
      BadRequestException,
    );
    expect(tasks.save).not.toHaveBeenCalled();
  });

  it.each([
    ['without a department', admin],
    ['in the department', { ...admin, department_id: 'd1' }],
  ])('refuses create, edit, delete and status change by an admin %s', async (_, actor) => {
    const { service, tasks } = setup();
    await expect(service.create(actor, input)).rejects.toThrow(ForbiddenException);
    await expect(service.update(actor, 't1', input)).rejects.toThrow(ForbiddenException);
    await expect(service.remove(actor, 't1')).rejects.toThrow(ForbiddenException);
    await expect(service.changeStatus(actor, 't1', TaskStatus.REVIEW)).rejects.toThrow(
      ForbiddenException,
    );
    expect(tasks.save).not.toHaveBeenCalled();
    expect(tasks.update).not.toHaveBeenCalled();
  });

  it('lets an admin view and comment in another department', async () => {
    const { service, comments } = setup();
    const outsideAdmin = { ...admin, department_id: 'd2' };
    await expect(service.board(outsideAdmin, { departmentId: 'd1' })).resolves.toMatchObject({
      isHead: false,
    });
    await expect(service.findOne(outsideAdmin, 't1')).resolves.toMatchObject({ id: 't1' });
    await service.addComment(outsideAdmin, 't1', 'noted');
    expect(comments.save).toHaveBeenCalledWith(
      expect.objectContaining({ task_id: 't1', user_id: 'adm' }),
    );
  });

  it('validates and notifies a new assignee on reassignment', async () => {
    const { service, tasks, notifications } = setup();
    for (const assignee_id of ['x', 'gone']) {
      await expect(service.update(head, 't1', { ...input, assignee_id })).rejects.toThrow(
        BadRequestException,
      );
    }
    expect(tasks.update).not.toHaveBeenCalled();

    await service.update(head, 't1', { ...input, assignee_id: 'm2' });
    expect(tasks.update).toHaveBeenCalledWith(
      't1',
      expect.objectContaining({ assignee_id: 'm2', due_soon_notified_for: null, overdue_notified_for: null }),
    );
    expect(notifications.create.mock.calls.map((c) => c.slice(0, 2))).toEqual([['m2', 'New task']]);
  });

  it('notifies the assignee when a task is returned from review', async () => {
    const { service, notifications } = setup(TaskStatus.REVIEW);
    await service.changeStatus(head, 't1', TaskStatus.IN_PROGRESS);
    expect(notifications.create).toHaveBeenCalledWith('m1', 'Task returned', expect.any(String));
  });

  it('updates the status only if it has not changed in the meantime', async () => {
    const { service, tasks } = setup(TaskStatus.IN_PROGRESS);
    await service.changeStatus(member, 't1', TaskStatus.REVIEW);
    expect(tasks.update).toHaveBeenCalledWith(
      { id: 't1', status: TaskStatus.IN_PROGRESS, deleted_at: IsNull() },
      { status: TaskStatus.REVIEW, completed_at: null },
    );
  });

  it('reports a conflict and sends nothing when the task changed in the meantime', async () => {
    const { service, tasks, notifications } = setup(TaskStatus.IN_PROGRESS);
    tasks.update.mockResolvedValue({ affected: 0 });
    await expect(service.changeStatus(member, 't1', TaskStatus.REVIEW)).rejects.toThrow(
      ConflictException,
    );
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it.each([
    ['moved to another department', { department_id: 'd2' }],
    ['deleted', { deleted_at: new Date() }],
  ])('does not notify an assignee who was %s', async (_, change) => {
    const { service, task, notifications } = setup(TaskStatus.REVIEW);
    Object.assign(task.assignee, change);
    await service.addComment(head, 't1', 'ping');
    await service.changeStatus(head, 't1', TaskStatus.DONE);
    task.status = TaskStatus.REVIEW;
    await service.changeStatus(head, 't1', TaskStatus.TODO);
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('never returns email addresses', async () => {
    const { service, comments } = setup();
    comments.find.mockResolvedValue([{ id: 'c1', body: 'hi', user: users.m2 }]);
    const responses = [
      await service.board(head, {}),
      await service.findOne(head, 't1'),
    ];
    expect(JSON.stringify(responses)).not.toMatch(/email|@example/);
  });
});

describe('TaskService attachments', () => {
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString('base64');
  const file = { file_name: 'proof.png', data: `data:image/png;base64,${png}` };
  const colleague: Actor = { userId: 'm2', department_id: 'd1', role: { name: 'Employee' } };
  const stored = (uploaded_by: string) => ({ id: 'a1', task_id: 't1', uploaded_by });

  it('stores the base64 without its prefix and notifies the head', async () => {
    const { service, manager, notifications } = setup();
    await expect(service.addAttachment(member, 't1', file)).resolves.toEqual({ id: 'a1' });
    expect(manager.save).toHaveBeenCalledWith(TaskAttachment, {
      task_id: 't1',
      uploaded_by: 'm1',
      file_name: 'proof.png',
      mime_type: 'image/png',
      size: 8,
      data: png,
    });
    expect(notifications.create).toHaveBeenCalledWith('head', 'New attachment', expect.any(String));
  });

  it('lets the head upload to a done task without notifying themselves', async () => {
    const { service, notifications } = setup(TaskStatus.DONE);
    await expect(service.addAttachment(head, 't1', file)).resolves.toEqual({ id: 'a1' });
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('keeps the upload when the notification fails', async () => {
    const { service, notifications } = setup();
    notifications.create.mockRejectedValue(new Error('ws down'));
    await expect(service.addAttachment(member, 't1', file)).resolves.toEqual({ id: 'a1' });
  });

  it.each([
    ['another member', colleague, TaskStatus.TODO],
    ['an outsider', outsider, TaskStatus.TODO],
    ['an admin', admin, TaskStatus.TODO],
    ['an admin in the department', { ...admin, department_id: 'd1' }, TaskStatus.TODO],
    ['the assignee of a done task', member, TaskStatus.DONE],
    ['an assignee who left the department', { ...member, department_id: 'd2' }, TaskStatus.TODO],
    ['a deleted assignee', { ...member, deleted_at: new Date() }, TaskStatus.TODO],
  ])('refuses upload by %s', async (_, actor, status) => {
    const { service, manager } = setup(status);
    await expect(service.addAttachment(actor, 't1', file)).rejects.toThrow(ForbiddenException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('refuses a sixth active file, counting while the task row is locked', async () => {
    const { service, manager, notifications } = setup();
    manager.count.mockResolvedValue(5);
    await expect(service.addAttachment(member, 't1', file)).rejects.toThrow(BadRequestException);
    expect(manager.findOne).toHaveBeenCalledWith(Task, {
      where: { id: 't1', deleted_at: IsNull() },
      lock: { mode: 'pessimistic_write' },
    });
    expect(manager.count).toHaveBeenCalledWith(TaskAttachment, {
      where: { task_id: 't1', deleted_at: IsNull() },
    });
    expect(manager.findOne.mock.invocationCallOrder[0]).toBeLessThan(
      manager.count.mock.invocationCallOrder[0],
    );
    expect(manager.save).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('reports a task deleted before the lock as missing', async () => {
    const { service, manager, locked } = setup();
    locked.task = null as any;
    await expect(service.addAttachment(member, 't1', file)).rejects.toThrow(NotFoundException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it.each([
    ['marked done', { status: TaskStatus.DONE }],
    ['reassigned', { assignee_id: 'm2' }],
  ])('refuses the assignee when the task was %s before the lock', async (_, change) => {
    const { service, manager, notifications, locked } = setup();
    Object.assign(locked.task, change);
    await expect(service.addAttachment(member, 't1', file)).rejects.toThrow(ForbiddenException);
    expect(manager.save).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it('refuses a head who was replaced before the lock', async () => {
    const { service, manager, locked } = setup();
    locked.department.head_id = 'm2';
    await expect(service.addAttachment(head, 't1', file)).rejects.toThrow(ForbiddenException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('refuses an invalid file', async () => {
    const { service, manager } = setup();
    await expect(
      service.addAttachment(member, 't1', { file_name: 'proof.pdf', data: file.data }),
    ).rejects.toThrow(BadRequestException);
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('lists attachments without their content or email addresses', async () => {
    const { service, attachments } = setup();
    const created_at = new Date();
    const row = { id: 'a1', file_name: 'proof.png', mime_type: 'image/png', size: 8, created_at };
    attachments.find.mockResolvedValue([{ ...row, data: png, uploader: users.m2 }]);
    const result = await service.findOne(colleague, 't1');
    expect(result.attachments).toStrictEqual([
      { ...row, uploaded_by: { id: 'm2', username: 'Second' } },
    ]);
    expect(attachments.find).toHaveBeenCalledWith({
      where: { task_id: 't1', deleted_at: IsNull() },
      relations: ['uploader'],
      order: { created_at: 'ASC' },
    });
  });

  it.each([
    ['a member', colleague],
    ['an admin', admin],
  ])('lets %s download a file as a data URL', async (_, actor) => {
    const { service, attachments } = setup(TaskStatus.DONE);
    attachments.findOne.mockResolvedValue({
      id: 'a1',
      file_name: 'proof.png',
      mime_type: 'image/png',
      data: png,
    });
    await expect(service.getAttachment(actor, 't1', 'a1')).resolves.toEqual({
      id: 'a1',
      file_name: 'proof.png',
      mime_type: 'image/png',
      data: file.data,
    });
    expect(attachments.findOne).toHaveBeenCalledWith({
      where: { id: 'a1', task_id: 't1', deleted_at: IsNull() },
      select: { id: true, file_name: true, mime_type: true, data: true },
    });
  });

  it('refuses download by an outsider and reports a missing file or task', async () => {
    const { service, attachments, tasks } = setup();
    await expect(service.getAttachment(outsider, 't1', 'a1')).rejects.toThrow(ForbiddenException);
    expect(attachments.findOne).not.toHaveBeenCalled();
    await expect(service.getAttachment(member, 't1', 'a1')).rejects.toThrow(NotFoundException);
    await expect(service.removeAttachment(member, 't1', 'a1')).rejects.toThrow(NotFoundException);
    tasks.findOne.mockResolvedValue(null);
    await expect(service.getAttachment(member, 't1', 'a1')).rejects.toThrow(NotFoundException);
  });

  it.each([
    ['the head any file of a done task', head, 'm1', TaskStatus.DONE],
    ['the assignee their own file', member, 'm1', TaskStatus.REVIEW],
  ])('soft deletes for %s', async (_, actor, owner, status) => {
    const { service, attachments } = setup(status);
    attachments.findOne.mockResolvedValue(stored(owner));
    await service.removeAttachment(actor, 't1', 'a1');
    expect(attachments.update).toHaveBeenCalledWith('a1', { deleted_at: expect.any(Date) });
  });

  it.each([
    ["the assignee for the head's file", member, 'head', TaskStatus.TODO],
    ['the assignee once done', member, 'm1', TaskStatus.DONE],
    ['another member, even the uploader', colleague, 'm2', TaskStatus.TODO],
    ['an admin', admin, 'adm', TaskStatus.TODO],
  ])('refuses delete by %s', async (_, actor, owner, status) => {
    const { service, attachments } = setup(status);
    attachments.findOne.mockResolvedValue(stored(owner));
    await expect(service.removeAttachment(actor, 't1', 'a1')).rejects.toThrow(ForbiddenException);
    expect(attachments.update).not.toHaveBeenCalled();
  });
});
