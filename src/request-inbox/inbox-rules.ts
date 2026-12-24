import { addDays, wibDate } from 'src/common/wib-time';

const URGENT_WITHIN_DAYS = 2;
const HEAD_DAYS = 2;
const DAY_MS = 24 * 60 * 60 * 1000;

interface Employee {
  id: string;
  department_id?: string | null;
  deleted_at?: Date | null;
}

interface Waiting {
  id: string;
  urgent: boolean;
  created_at: Date;
}

/**
 * Whether a department head should decide, and not this Admin. The Admin gets what
 * ApprovalService.approverIds sends to Admins, plus requests of people who have left:
 * a head cannot decide those. heads has the active head per department.
 */
export function waitsForHead(employee: Employee, heads: Map<string, string>, adminId: string): boolean {
  const head = employee.department_id ? heads.get(employee.department_id) : undefined;
  return !!head && head !== employee.id && head !== adminId && !employee.deleted_at;
}

/** Leave that starts soon or has started. today is a WIB date; only leave has a start_date. */
export function isUrgent({ start_date }: { start_date?: string }, today: string): boolean {
  return !!start_date && start_date <= addDays(today, URGENT_WITHIN_DAYS);
}

/** Urgent first, then the one that waits longest. */
export function inInboxOrder(a: Waiting, b: Waiting): number {
  return (
    Number(b.urgent) - Number(a.urgent) ||
    a.created_at.getTime() - b.created_at.getTime() ||
    a.id.localeCompare(b.id)
  );
}

/** Days since it was sent, by the WIB calendar: 0 is today. */
export function waitingDays(sent: Date, now: Date): number {
  return Math.max(0, (Date.parse(wibDate(now)) - Date.parse(wibDate(sent))) / DAY_MS);
}

/** Whether an Admin should step in for a head who has not decided yet. */
export function isLeftByHead(days: number, urgent: boolean): boolean {
  return urgent || days > HEAD_DAYS;
}
