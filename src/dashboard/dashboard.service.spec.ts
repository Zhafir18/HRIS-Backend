import { Between, IsNull, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { DashboardService } from './dashboard.service';

const wib = (time: string) => new Date(`2026-12-23T${time}:00+07:00`);

describe('DashboardService', () => {
  afterEach(() => jest.useRealTimers());

  const setup = (records: object[] = [], leaves: object[] = []) => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(wib('06:50'));
    const users = { count: jest.fn().mockResolvedValue(5) };
    const attendance = { find: jest.fn().mockResolvedValue(records) };
    const leave = { find: jest.fn().mockResolvedValue(leaves) };
    const schedules = { forDate: async () => ({ start_time: '08:15', end_time: '17:00', grace_minutes: 15 }) };
    const service = new DashboardService(users as any, attendance as any, leave as any, schedules as any);
    return { service, users, attendance, leave };
  };

  it('counts active employees for the WIB day', async () => {
    const { service, users, attendance, leave } = setup();
    await service.getDashboardStats();

    const active = { deleted_at: IsNull() };
    expect(users.count).toHaveBeenCalledWith({ where: active });
    expect(attendance.find.mock.calls[0][0].where).toEqual({
      log_in_time: Between(wib('00:00'), new Date('2026-12-23T23:59:59.999+07:00')),
      user: active,
    });
    expect(leave.find.mock.calls[0][0].where).toMatchObject({
      start_date: LessThanOrEqual('2026-12-23'),
      end_date: MoreThanOrEqual('2026-12-23'),
      user: active,
    });
  });

  it('counts each employee once, by the first check-in', async () => {
    const { service } = setup(
      [
        { user_id: 'a', log_in_time: wib('09:00') },
        { user_id: 'b', log_in_time: wib('08:30') },
        { user_id: 'a', log_in_time: wib('07:00') },
      ],
      [{ user_id: 'c' }, { user_id: 'c' }],
    );
    await expect(service.getDashboardStats()).resolves.toEqual({
      totalEmployees: 5,
      presentToday: 2,
      lateArrival: 1,
      onLeave: 1,
    });
  });
});
