import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  afterEach(() => jest.useRealTimers());

  it('counts attendance and leave for the WIB day', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date('2026-12-23T06:50:00+07:00'));
    const query = () => {
      const qb: any = { getCount: jest.fn().mockResolvedValue(1) };
      qb.where = jest.fn(() => qb);
      qb.andWhere = jest.fn(() => qb);
      return qb;
    };
    const attendance = query();
    const leave = query();
    const service = new DashboardService(
      { count: async () => 1 } as any,
      { createQueryBuilder: () => attendance } as any,
      { createQueryBuilder: () => leave } as any,
    );

    await service.getDashboardStats();

    for (const [, params] of attendance.where.mock.calls) {
      expect(params).toEqual({
        start: new Date('2026-12-23T00:00:00.000+07:00'),
        end: new Date('2026-12-23T23:59:59.999+07:00'),
      });
    }
    const today = leave.andWhere.mock.calls.map(([, params]) => params);
    expect(today).toEqual([{ today: '2026-12-23' }, { today: '2026-12-23' }]);
  });
});
