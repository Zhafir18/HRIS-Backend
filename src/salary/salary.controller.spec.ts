import { NotFoundException } from '@nestjs/common';
import { SalaryController } from './salary.controller';
import { SalaryService } from './salary.service';

describe('SalaryController.findOne', () => {
  const slips = [{ id: 's1', user_id: 'u1' }];
  const repository = {
    findOne: jest.fn(async ({ where }) =>
      slips.find((s) => s.id === where.id && (!where.user_id || s.user_id === where.user_id)) ?? null,
    ),
  };
  const controller = new SalaryController(new SalaryService(repository as any, {} as any, {} as any, {} as any));
  const as = (id: string, role: string | null) => ({ user: { userId: id, role: role && { name: role } } });

  it('returns the slip to its owner and to an admin', async () => {
    await expect(controller.findOne(as('u1', 'Employee'), 's1')).resolves.toBe(slips[0]);
    await expect(controller.findOne(as('admin', 'Admin'), 's1')).resolves.toBe(slips[0]);
  });

  it.each(['Employee', null])('hides the slip from another user with role %s', async (role) => {
    await expect(controller.findOne(as('u2', role), 's1')).rejects.toThrow(NotFoundException);
  });
});
