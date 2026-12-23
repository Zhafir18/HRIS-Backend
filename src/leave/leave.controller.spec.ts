import 'reflect-metadata';
import { RolesGuard } from 'src/auth/roles.guard';
import { HolidayController } from './holiday.controller';
import { LeaveAllowanceController } from './leave-allowance.controller';
import { LeaveController } from './leave.controller';

const roles = (target: object) => Reflect.getMetadata('roles', target);
const guards = (target: object) => Reflect.getMetadata('__guards__', target) ?? [];

describe('leave access', () => {
  it('keeps the full request list for admins', () => {
    expect(roles(LeaveController.prototype.findAll)).toEqual(['Admin']);
    expect(guards(LeaveController.prototype.findAll)).toContain(RolesGuard);
  });

  it('keeps allowances for admins', () => {
    expect(roles(LeaveAllowanceController)).toEqual(['Admin']);
    expect(guards(LeaveAllowanceController)).toContain(RolesGuard);
  });

  it('lets everyone read holidays but only admins change them', () => {
    const { findAll, create, update, remove } = HolidayController.prototype;
    expect(roles(findAll)).toBeUndefined();
    for (const handler of [create, update, remove]) expect(roles(handler)).toEqual(['Admin']);
    expect(guards(HolidayController)).toContain(RolesGuard);
  });
});
