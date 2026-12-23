import { TaskStatus } from 'src/entity/task.entity';
import { Actor, canChangeStatus, canView, isHead } from './task.policy';

const dept = { id: 'd1', head_id: 'head' };
const head: Actor = { userId: 'head', department_id: 'd1', role: { name: 'Employee' } };
const member: Actor = { userId: 'm1', department_id: 'd1', role: { name: 'Employee' } };
const admin: Actor = { userId: 'adm', department_id: null, role: { name: 'Admin' } };
const task = (status: TaskStatus) => ({ department_id: 'd1', assignee_id: 'm1', status });

describe('task policy', () => {
  it('recognises the head only while they belong to the department', () => {
    expect(isHead(dept, head)).toBe(true);
    expect(isHead(dept, { ...head, department_id: 'd2' })).toBe(false);
    expect(isHead(dept, { ...head, deleted_at: new Date() })).toBe(false);
    expect(isHead(dept, member)).toBe(false);
  });

  it('lets members and admins view, not outsiders', () => {
    expect(canView('d1', member)).toBe(true);
    expect(canView('d1', admin)).toBe(true);
    expect(canView('d2', member)).toBe(false);
    expect(canView('d1', { ...member, deleted_at: new Date() })).toBe(false);
  });

  it('lets the head make any transition', () => {
    expect(canChangeStatus(task(TaskStatus.REVIEW), dept, head, TaskStatus.DONE)).toBe(true);
    expect(canChangeStatus(task(TaskStatus.DONE), dept, head, TaskStatus.TODO)).toBe(true);
  });

  it('lets the assignee move between todo, in_progress and review only', () => {
    expect(canChangeStatus(task(TaskStatus.TODO), dept, member, TaskStatus.REVIEW)).toBe(true);
    expect(canChangeStatus(task(TaskStatus.REVIEW), dept, member, TaskStatus.DONE)).toBe(false);
    expect(canChangeStatus(task(TaskStatus.DONE), dept, member, TaskStatus.TODO)).toBe(false);
  });

  it('blocks non-assignees, moved assignees and admins who are not assigned', () => {
    const other = { ...member, userId: 'm2' };
    expect(canChangeStatus(task(TaskStatus.TODO), dept, other, TaskStatus.REVIEW)).toBe(false);
    const moved = { ...member, department_id: 'd2' };
    expect(canChangeStatus(task(TaskStatus.TODO), dept, moved, TaskStatus.REVIEW)).toBe(false);
    expect(canChangeStatus(task(TaskStatus.TODO), dept, admin, TaskStatus.REVIEW)).toBe(false);
  });
});
