import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Department } from 'src/entity/department.entity';
import { LeaveRequest, LeaveStatus, LeaveType } from 'src/entity/leave-request.entity';
import { Users } from 'src/entity/users.entity';
import { LeaveService } from './leave.service';

describe('LeaveService', () => {
  const department = { id: 'd1', head_id: 'head' };
  const people: Record<string, any> = {
    head: { id: 'head', username: 'Head', department_id: 'd1' },
    budi: { id: 'budi', username: 'Budi', department_id: 'd1' },
    admin: { id: 'admin', username: 'Admin', department_id: null, role: { name: 'Admin' } },
  };
  const actor = (id: string) => ({ ...people[id], userId: id });
  let leave: any;
  let overlap: any;

  const findDepartment = async ({ where }) =>
    where.id === department.id && (!where.head_id || where.head_id === department.head_id) ? department : null;
  const manager: any = {
    transaction: (work) => work(manager),
    create: (_: unknown, value) => value,
    save: jest.fn(async (value) => value),
    findOne: jest.fn(async (entity, options) => {
      if (entity === Department) return findDepartment(options);
      if (entity === Users) return people[options.where.id];
      if (entity === LeaveRequest) return typeof options.where.id === 'string' ? leave : overlap;
    }),
  };
  const notifications = { create: jest.fn() };
  const balances = {
    load: async ([user]) =>
      new Map([[user.id, { firstYear: 2027, allowances: [], leaves: [], holidays: new Set() }]]),
  };
  const users = {
    findOne: async ({ where }) => {
      const user = people[where.id];
      return user && (!where.department_id || user.department_id === where.department_id) ? user : null;
    },
    find: async () => [people.admin],
  };
  const service = new LeaveService(
    { manager } as any,
    users as any,
    { findOne: findDepartment } as any,
    notifications as any,
    balances as any,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers({ now: new Date('2027-01-10T03:00:00Z'), doNotFake: ['nextTick', 'setImmediate'] });
    leave = { id: 'l1', user_id: 'budi', start_date: '2027-03-01', end_date: '2027-03-02', type: LeaveType.ANNUAL, status: LeaveStatus.PENDING };
    overlap = null;
    department.head_id = 'head';
    people.head.department_id = 'd1';
  });
  afterEach(() => jest.useRealTimers());

  const approve = { status: LeaveStatus.APPROVED };
  const reject = { status: LeaveStatus.REJECTED };

  describe('deciding', () => {
    it('lets the head decide a pending request and tells the employee', async () => {
      await expect(service.updateStatus(actor('head'), 'l1', approve)).resolves.toMatchObject(approve);
      expect(notifications.create.mock.calls.map(([id]) => id)).toEqual(['budi']);
    });

    it('refuses the employee, the head for their own request, and a former head', async () => {
      await expect(service.updateStatus(actor('budi'), 'l1', approve)).rejects.toThrow(ForbiddenException);

      leave.user_id = 'head';
      await expect(service.updateStatus(actor('head'), 'l1', approve)).rejects.toThrow(ForbiddenException);

      leave.user_id = 'budi';
      people.head.department_id = 'd2';
      await expect(service.updateStatus(actor('head'), 'l1', approve)).rejects.toThrow(ForbiddenException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('lets only an admin change a decision', async () => {
      leave.status = LeaveStatus.APPROVED;
      await expect(service.updateStatus(actor('head'), 'l1', reject)).rejects.toThrow(ConflictException);
      await expect(service.updateStatus(actor('admin'), 'l1', reject)).resolves.toMatchObject(reject);
    });

    it('refuses an admin who has not seen the latest decision', async () => {
      leave.status = LeaveStatus.REJECTED;
      const unseen = { ...approve, expected_status: LeaveStatus.PENDING };
      await expect(service.updateStatus(actor('admin'), 'l1', unseen)).rejects.toThrow(ConflictException);

      leave.status = LeaveStatus.PENDING;
      await expect(service.updateStatus(actor('admin'), 'l1', unseen)).resolves.toMatchObject(approve);
    });

    it.each([LeaveStatus.PENDING, LeaveStatus.REJECTED])('checks a %s request again on approval', async (status) => {
      leave.status = status;
      overlap = { start_date: '2027-03-01', end_date: '2027-03-01' };
      await expect(service.updateStatus(actor('admin'), 'l1', approve)).rejects.toThrow(BadRequestException);

      overlap = null;
      leave.end_date = '2027-03-17';
      await expect(service.updateStatus(actor('admin'), 'l1', approve)).rejects.toThrow('Not enough annual leave');
      await expect(service.updateStatus(actor('admin'), 'l1', reject)).resolves.toMatchObject(reject);
    });
  });

  describe('requesting', () => {
    const request = { start_date: '2027-03-01', end_date: '2027-03-02', type: LeaveType.ANNUAL, reason: 'x' };

    it.each([
      ['budi', 'head'],
      ['head', 'admin'],
    ])('sends the request of %s to %s', async (from, to) => {
      await service.create(from, request);
      expect(notifications.create.mock.calls.map(([id]) => id)).toEqual([to]);
    });

    it('sends the request to admins when the head has left', async () => {
      people.head.department_id = 'd2';
      await service.create('budi', request);
      expect(notifications.create.mock.calls.map(([id]) => id)).toEqual(['admin']);
    });

    it.each([
      ['a reversed range', { end_date: '2027-02-26' }],
      ['a weekend', { start_date: '2027-03-06', end_date: '2027-03-07' }],
      ['a date after next year', { end_date: '2029-01-01' }],
      ['more days than are left', { end_date: '2027-03-17' }],
    ])('refuses %s', async (_, change) => {
      await expect(service.create('budi', { ...request, ...change })).rejects.toThrow(BadRequestException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('does not limit sick leave', async () => {
      const sick = { ...request, type: LeaveType.SICK, end_date: '2027-03-31' };
      await expect(service.create('budi', sick)).resolves.toMatchObject({ status: LeaveStatus.PENDING });
    });

    it('still succeeds when the notification fails', async () => {
      notifications.create.mockRejectedValueOnce(new Error('offline'));
      await expect(service.create('budi', request)).resolves.toBeDefined();
    });
  });
});
