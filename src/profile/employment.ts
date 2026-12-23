import { EntityManager } from 'typeorm';
import { wibDate } from 'src/common/wib-time';
import { EmployeeProfile } from 'src/entity/employee-profile.entity';
import { Users } from 'src/entity/users.entity';

/** Whichever is later: nobody could check in before having an account. */
export function firstDay(accountCreated: Date, joinDate?: string | null): string {
  const created = wibDate(accountCreated);
  return joinDate && joinDate > created ? joinDate : created;
}

export async function firstDayOf(manager: EntityManager, { id, created_at }: Users): Promise<string> {
  const profile = await manager.findOne(EmployeeProfile, {
    select: { id: true, join_date: true },
    where: { user_id: id },
  });
  return firstDay(created_at, profile?.join_date);
}
