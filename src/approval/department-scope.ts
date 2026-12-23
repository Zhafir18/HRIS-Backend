import { ForbiddenException } from '@nestjs/common';
import { EntityManager } from 'typeorm';
import { Department } from 'src/entity/department.entity';
import type { Actor } from './approval.service';

/**
 * The department an overview may show; undefined means all of them.
 * Admins may pick any department or none; a head only gets their own.
 */
export async function visibleDepartment(
  manager: EntityManager,
  actor: Actor,
  { department_id: requested, scope }: { department_id?: string; scope?: 'team' },
): Promise<string | undefined> {
  if (actor.role?.name === 'Admin' && scope !== 'team') return requested;

  const department = actor.department_id
    ? await manager.findOne(Department, { where: { id: actor.department_id, head_id: actor.userId } })
    : null;
  if (!department || (requested && requested !== department.id)) {
    throw new ForbiddenException('Only Admins and department heads can see this');
  }
  return department.id;
}
