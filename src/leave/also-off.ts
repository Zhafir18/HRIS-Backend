import { LeaveRequest } from 'src/entity/leave-request.entity';

type Leave = Pick<LeaveRequest, 'start_date' | 'end_date' | 'user'>;

/** Names of department colleagues whose leave overlaps the request. */
export function alsoOff({ start_date, end_date, user }: Leave, approved: Leave[]): string[] {
  const names = approved
    .filter(
      (other) =>
        other.user.id !== user.id &&
        !!user.department_id &&
        other.user.department_id === user.department_id &&
        other.start_date <= end_date &&
        other.end_date >= start_date,
    )
    .map((other): [string, string] => [other.user.id, other.user.username]);
  return [...new Map(names).values()].sort((a, b) => a.localeCompare(b));
}
