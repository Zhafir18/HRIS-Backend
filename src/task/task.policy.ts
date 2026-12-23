import { TaskStatus } from 'src/entity/task.entity';

export interface Actor {
  userId: string;
  department_id?: string | null;
  deleted_at?: Date | null;
  role?: { name: string } | null;
}

type DepartmentRef = { id: string; head_id?: string | null };

export function isHead(department: DepartmentRef, actor: Actor): boolean {
  return (
    !actor.deleted_at &&
    department.head_id === actor.userId &&
    actor.department_id === department.id
  );
}

export function canView(departmentId: string, actor: Actor): boolean {
  if (actor.deleted_at) return false;
  return actor.role?.name === 'Admin' || actor.department_id === departmentId;
}

export function canChangeStatus(
  task: { department_id: string; assignee_id: string; status: TaskStatus },
  department: DepartmentRef,
  actor: Actor,
  next: TaskStatus,
): boolean {
  if (isHead(department, actor)) return true;
  if (actor.deleted_at) return false;
  return (
    actor.department_id === task.department_id &&
    actor.userId === task.assignee_id &&
    task.status !== TaskStatus.DONE &&
    next !== TaskStatus.DONE
  );
}

// Head, or the active assignee while the task is not done.
export function canAttach(
  task: { department_id: string; assignee_id: string; status: TaskStatus },
  department: DepartmentRef,
  actor: Actor,
): boolean {
  if (isHead(department, actor)) return true;
  if (actor.deleted_at) return false;
  return (
    actor.department_id === task.department_id &&
    actor.userId === task.assignee_id &&
    task.status !== TaskStatus.DONE
  );
}
