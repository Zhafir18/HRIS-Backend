import { Logger } from '@nestjs/common';
import { TaskStatus } from 'src/entity/task.entity';
import { reminderFor, reminderReaders } from './task-reminder';
import { TaskReminderService } from './task-reminder.service';

const wib = (value: string) => new Date(`${value}:00+07:00`);
const now = wib('2026-12-23T07:00');
const task = (due_date: string | null, changes: object = {}) => ({
  due_date,
  status: TaskStatus.TODO,
  deleted_at: null,
  due_soon_notified_for: null,
  overdue_notified_for: null,
  ...changes,
});

describe('task reminders', () => {
  it.each([
    ['2026-12-25', null],
    ['2026-12-24', 'due_soon'],
    ['2026-12-23', 'due_soon'],
    ['2026-12-22', 'overdue'],
    ['2026-12-20', 'overdue'],
    ['2026-12-19', null],
    [null, null],
  ])('due on %s: %s', (due, kind) => {
    expect(reminderFor(task(due), now)).toBe(kind);
  });

  it('waits until 07:00 WIB', () => {
    expect(reminderFor(task('2026-12-23'), wib('2026-12-23T06:59'))).toBeNull();
    expect(reminderFor(task('2026-12-22'), wib('2026-12-23T00:00'))).toBeNull();
  });

  it('skips tasks that are done or deleted', () => {
    expect(reminderFor(task('2026-12-23', { status: TaskStatus.DONE }), now)).toBeNull();
    expect(reminderFor(task('2026-12-23', { deleted_at: new Date() }), now)).toBeNull();
  });

  it('tells once per due date and kind', () => {
    expect(reminderFor(task('2026-12-23', { due_soon_notified_for: '2026-12-23' }), now)).toBeNull();
    expect(reminderFor(task('2026-12-24', { due_soon_notified_for: '2026-12-23' }), now)).toBe('due_soon');
    expect(reminderFor(task('2026-12-22', { due_soon_notified_for: '2026-12-22' }), now)).toBe('overdue');
    expect(reminderFor(task('2026-12-22', { overdue_notified_for: '2026-12-22' }), now)).toBeNull();
  });

  it('tells an active assignee of the department, and the creator only when overdue', () => {
    const person = (id: string, changes: object = {}) => ({ id, department_id: 'it', deleted_at: null, ...changes }) as any;
    const readers = (kind: 'due_soon' | 'overdue', assignee: any, creator = person('h')) =>
      reminderReaders({ department_id: 'it', assignee, creator }, kind);
    expect([readers('due_soon', person('a')), readers('overdue', person('a'))]).toEqual([['a'], ['a', 'h']]);
    expect(readers('overdue', person('h'))).toEqual(['h']);
    expect(readers('due_soon', person('a', { deleted_at: new Date() }))).toEqual([]);
    expect(readers('due_soon', person('a', { department_id: 'hr' }))).toEqual([]);
    expect(readers('overdue', person('a', { department_id: 'hr' }))).toEqual(['h']);
    expect(readers('overdue', person('a'), person('h', { deleted_at: new Date() }))).toEqual(['a']);
  });

  describe('schedule', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('starts after 20 seconds, repeats every 15 minutes, never overlaps and stops', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {});
      let finish: (value: unknown[]) => void = () => {};
      const find = jest.fn(() => new Promise<unknown[]>((resolve) => (finish = resolve)));
      jest.setSystemTime(now);
      const service = new TaskReminderService({ find } as any, {} as any);

      service.onApplicationBootstrap();
      await jest.advanceTimersByTimeAsync(19_000);
      expect(find).toHaveBeenCalledTimes(0);
      await jest.advanceTimersByTimeAsync(1_000);
      expect(find).toHaveBeenCalledTimes(1);
      await jest.advanceTimersByTimeAsync(15 * 60_000);
      expect(find).toHaveBeenCalledTimes(1); // the first run is still busy
      finish([]);
      find.mockRejectedValueOnce(new Error('database down'));
      await jest.advanceTimersByTimeAsync(15 * 60_000);
      expect(find).toHaveBeenCalledTimes(2);
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('database down'));
      await jest.advanceTimersByTimeAsync(15 * 60_000);
      expect(find).toHaveBeenCalledTimes(3);
      service.onModuleDestroy();
      finish([]);
      await jest.advanceTimersByTimeAsync(60 * 60_000);
      expect(find).toHaveBeenCalledTimes(3);
    });
  });
});
