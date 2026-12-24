import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, EntityManager, IsNull, Not, Repository } from 'typeorm';
import { wibDate } from 'src/common/wib-time';
import { Task, TaskStatus } from 'src/entity/task.entity';
import { NotificationService } from 'src/notification/notification.service';
import { ReminderKind, reminderFor, reminderReaders, reminderWindow } from './task-reminder';

const FIRST_RUN_MS = 20_000;
const INTERVAL_MS = 15 * 60_000;

/**
 * The server may sleep for hours (free hosting), so every run looks at the tasks
 * themselves instead of counting on a fixed hour.
 */
@Injectable()
export class TaskReminderService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(TaskReminderService.name);
  private readonly timers: NodeJS.Timeout[] = [];
  private running = false;

  constructor(
    @InjectRepository(Task)
    private readonly tasks: Repository<Task>,
    private readonly notifications: NotificationService,
  ) {}

  onApplicationBootstrap() {
    this.timers.push(
      setTimeout(() => void this.run(), FIRST_RUN_MS),
      setInterval(() => void this.run(), INTERVAL_MS),
    );
    // A script that uses the app (the seed) must still be able to end.
    for (const timer of this.timers) timer.unref?.();
  }

  onModuleDestroy() {
    for (const timer of this.timers) clearTimeout(timer);
  }

  async run(now = new Date()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      await this.remind(now);
    } catch (error) {
      this.logger.warn(`Task reminders failed: ${error instanceof Error ? error.message : error}`);
    } finally {
      this.running = false;
    }
  }

  private async remind(now: Date): Promise<void> {
    const window = reminderWindow(now);
    if (!window) return;

    const tasks = await this.tasks.find({
      where: { due_date: Between(window.first, window.last), status: Not(TaskStatus.DONE), deleted_at: IsNull() },
      relations: ['assignee', 'creator'],
      order: { due_date: 'ASC', id: 'ASC' },
    });
    for (const task of tasks) {
      const kind = reminderFor(task, now);
      if (!kind) continue;
      try {
        await this.send(task, kind, now);
      } catch (error) {
        // Only this task: it stays unclaimed when saving failed, so the next run tries again.
        this.logger.warn(`Reminder for task ${task.id} failed: ${error instanceof Error ? error.message : error}`);
      }
    }
  }

  private async send(task: Task, kind: ReminderKind, now: Date): Promise<void> {
    const userIds = reminderReaders(task, kind);
    // Unclaimed when nobody can hear it, so a new assignee still gets it.
    if (userIds.length === 0) return;

    const day = task.due_date === wibDate(now) ? 'today' : 'tomorrow';
    const [title, message] =
      kind === 'overdue'
        ? ['Task overdue', `"${task.title}" was due on ${task.due_date}.`]
        : ['Task due soon', `"${task.title}" is due ${day}.`];

    // Together, so a task is never marked as announced without its notifications.
    const saved = await this.tasks.manager.transaction(async (manager) =>
      (await this.claim(manager, task, kind)) ? this.notifications.insert(manager, userIds, title, message) : [],
    );
    this.notifications.push(saved);
  }

  /**
   * One statement marks the task and says whether we were the one to do it, so two
   * servers never both send it. Raw SQL, because TypeORM would also change updated_at.
   */
  private async claim(
    manager: EntityManager,
    { id, due_date, assignee_id }: Task,
    kind: ReminderKind,
  ): Promise<boolean> {
    const column = kind === 'overdue' ? 'overdue_notified_for' : 'due_soon_notified_for';
    const [rows] = await manager.query(
      `UPDATE task SET ${column} = due_date
       WHERE id = $1 AND due_date = $2 AND assignee_id = $3 AND status <> 'done' AND deleted_at IS NULL
         AND ${column} IS DISTINCT FROM due_date
       RETURNING id`,
      [id, due_date, assignee_id],
    );
    return rows.length > 0;
  }
}
