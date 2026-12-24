import { ForbiddenException } from '@nestjs/common';
import { ApprovalService } from './approval.service';

describe('ApprovalService', () => {
  const departments = { findOne: jest.fn() };
  const users = { findOne: jest.fn(), find: jest.fn() };
  const notifications = { create: jest.fn() };
  const service = new ApprovalService(departments as any, users as any, notifications as any);

  beforeEach(() => jest.resetAllMocks());

  describe('requireApprover', () => {
    const employee = { id: 'e', department_id: 'it', deleted_at: null };
    const head = { userId: 'h', department_id: 'it', role: { name: 'Employee' } };
    // The database says whether the actor leads the department.
    const decide = (actor: object, person: object = employee, leads = true) =>
      service.requireApprover({ exists: async () => leads } as any, person as any, actor as any);

    it('lets an Admin and the head of the department decide', async () => {
      await expect(decide({ userId: 'a', role: { name: 'Admin' } }, employee, false)).resolves.toBeUndefined();
      await expect(decide(head)).resolves.toBeUndefined();
    });

    it.each([
      ['a colleague', head, employee, false],
      ['the head of another department', { ...head, department_id: 'hr' }, employee, true],
      ['a head for themself', { ...head, userId: 'e' }, employee, true],
      ['a head for a deleted employee', head, { ...employee, deleted_at: new Date() }, true],
      ['people without a department', { ...head, department_id: null }, { ...employee, department_id: null }, true],
    ])('refuses %s', async (_name, actor, person, leads) => {
      await expect(decide(actor, person, leads)).rejects.toThrow(ForbiddenException);
    });
  });

  it('asks the active head, otherwise every active Admin', async () => {
    const employee = { id: 'e', department_id: 'it' } as any;
    users.find.mockResolvedValue([{ id: 'a1' }, { id: 'a2' }]);

    departments.findOne.mockResolvedValue({ id: 'it', head_id: 'h' });
    users.findOne.mockResolvedValueOnce({ id: 'h' });
    await expect(service.approverIds(employee)).resolves.toEqual(['h']);
    users.findOne.mockResolvedValueOnce(null);
    await expect(service.approverIds(employee)).resolves.toEqual(['a1', 'a2']);
    departments.findOne.mockResolvedValue({ id: 'it', head_id: 'e' });
    await expect(service.approverIds(employee)).resolves.toEqual(['a1', 'a2']);
  });

  it('keeps notifying the others when one fails', async () => {
    jest.spyOn((service as any).logger, 'warn').mockImplementation(() => {});
    notifications.create.mockRejectedValueOnce(new Error('down'));
    await expect(service.notify(['a', 'b'], 't', 'm')).resolves.toBeUndefined();
    expect(notifications.create).toHaveBeenLastCalledWith('b', 't', 'm');
  });
});
