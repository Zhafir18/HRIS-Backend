import { AttendanceController } from './attendance.controller';

describe('AttendanceController.findOne', () => {
  const service = { findOne: jest.fn() };
  const controller = new AttendanceController(service as any);

  beforeEach(() => jest.clearAllMocks());

  it('limits employees to their own record', () => {
    controller.findOne({ user: { userId: 'u2', role: { name: 'Employee' } } }, 'a1');
    expect(service.findOne).toHaveBeenCalledWith('a1', 'u2');
  });

  it('limits users without a role to their own record', () => {
    controller.findOne({ user: { userId: 'u2', role: null } }, 'a1');
    expect(service.findOne).toHaveBeenCalledWith('a1', 'u2');
  });

  it('lets an admin open any record', () => {
    controller.findOne({ user: { userId: 'u1', role: { name: 'Admin' } } }, 'a1');
    expect(service.findOne).toHaveBeenCalledWith('a1', undefined);
  });
});
