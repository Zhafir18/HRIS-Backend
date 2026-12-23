import { addDays, wibDate, wibTime } from 'src/common/wib-time';
import { Task, TaskStatus } from 'src/entity/task.entity';

export type ReminderKind = 'due_soon' | 'overdue';

type ReminderTask = Pick<
  Task,
  'status' | 'deleted_at' | 'due_date' | 'due_soon_notified_for' | 'overdue_notified_for'
>;

const FROM_TIME = '07:00';
// Older tasks stay silent, so the first run does not flood anyone.
const OVERDUE_DAYS = 3;

/** First and last due date worth a reminder now, or null outside the hours. */
export function reminderWindow(now: Date): { first: string; today: string; last: string } | null {
  if (wibTime(now) < FROM_TIME) return null;
  const today = wibDate(now);
  return { first: addDays(today, -OVERDUE_DAYS), today, last: addDays(today, 1) };
}

/** What to tell about a task now, if anything. Each due date is announced once per kind. */
export function reminderFor(task: ReminderTask, now: Date): ReminderKind | null {
  const window = reminderWindow(now);
  const due = task.due_date;
  if (!window || !due || task.deleted_at || task.status === TaskStatus.DONE) return null;
  if (due < window.first || due > window.last) return null;
  if (due < window.today) return task.overdue_notified_for === due ? null : 'overdue';
  return task.due_soon_notified_for === due ? null : 'due_soon';
}
