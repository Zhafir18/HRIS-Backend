import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { TaskStatus } from 'src/entity/task.entity';
import { TaskService } from './task.service';
import type { Actor } from './task.policy';

const head: Actor = { userId: 'head', department_id: 'd1', role: { name: 'Employee' } };
const member: Actor = { userId: 'm1', department_id: 'd1', role: { name: 'Employee' } };
const outsider: Actor = { userId: 'x', department_id: 'd2', role: { name: 'Employee' } };

const users = {
  head: { id: 'head', username: 'Head', department_id: 'd1', deleted_at: null },
  m1: { id: 'm1', username: 'Member', department_id: 'd1', deleted_at: null },
};

function setup(status = TaskStatus.TODO) {
  const task = {
    id: 't1',
    department_id: 'd1',
    title: 'Report',
    assignee_id: 'm1',
    assignee: users.m1,
    status,
    completed_at: null,
  };
  const tasks = {
    findOne: jest.fn().mockResolvedValue(task),
    find: jest.fn().mockResolvedValue([task]),
    create: jest.fn((v) => v),
    save: jest.fn(async (v) => ({ id: 't1', ...v })),
    update: jest.fn(),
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
      return user && user.department_id === where.department_id ? user : null;
    }),
    find: jest.fn().mockResolvedValue(Object.values(users)),
  };
  const notifications = { create: jest.fn() };
  const service = new TaskService(
    tasks as any,
    comments as any,
    departments as any,
    userRepo as any,
    notifications as any,
  );
  return { service, task, tasks, comments, notifications };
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
});
