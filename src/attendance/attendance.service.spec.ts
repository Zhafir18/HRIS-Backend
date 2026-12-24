import { BadRequestException, NotFoundException } from '@nestjs/common';
import { IsNull } from 'typeorm';
import { AttendanceStatus } from 'src/entity/attendance.entity';
import { DEFAULT_SCHEDULE } from 'src/work-schedule/schedule';
import { AttendanceService } from './attendance.service';

describe('AttendanceService', () => {
  const qb: any = {};
  const manager = {
    transaction: (work) => work(manager),
    findOne: jest.fn(),
    getRepository: () => attendanceRepository,
    save: jest.fn(async (value) => value),
  };
  const attendanceRepository: any = {
    manager,
    createQueryBuilder: jest.fn(() => qb),
    create: jest.fn((value) => value),
    save: jest.fn(async (value) => value),
    findOne: jest.fn(),
    update: jest.fn(),
    findOneByOrFail: jest.fn(),
  };
  const schedules = { forDateLocked: jest.fn() };
  let service: AttendanceService;

  beforeEach(() => {
    jest.clearAllMocks();
    for (const method of ['where', 'andWhere', 'leftJoinAndSelect', 'orderBy', 'skip', 'take']) {
      qb[method] = jest.fn(() => qb);
    }
    schedules.forDateLocked.mockResolvedValue(DEFAULT_SCHEDULE);
    qb.getOne = jest.fn().mockResolvedValue(null);
    qb.getManyAndCount = jest.fn().mockResolvedValue([[], 0]);
    service = new AttendanceService(
      attendanceRepository as any,
      { find: jest.fn().mockResolvedValue([]) } as any,
      { get: () => 'database' } as any,
      schedules as any,
    );
  });

  afterEach(() => jest.useRealTimers());

  const setNow = (iso: string) =>
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] }).setSystemTime(new Date(iso));

  const rangeParams = () =>
    qb.andWhere.mock.calls.find(([sql]) => sql.includes('log_in_time'))?.[1];

  const DAY = {
    start: new Date('2026-12-23T00:00:00.000+07:00'),
    end: new Date('2026-12-23T23:59:59.999+07:00'),
  };

  it.each([
    ['06:50', AttendanceStatus.TIDAK_TELAT],
    ['07:59', AttendanceStatus.TIDAK_TELAT],
    ['08:00', AttendanceStatus.TELAT],
    ['09:30', AttendanceStatus.TELAT],
    ['16:00', AttendanceStatus.TELAT],
  ])('marks a %s WIB check-in as %s', async (time, status) => {
    setNow(`2026-12-23T${time}:00+07:00`);

    await expect(service.checkIn('u1', {})).resolves.toMatchObject({ status });
  });

  it('uses the work hours of the WIB day', async () => {
    setNow('2026-12-23T06:50:00+07:00');
    schedules.forDateLocked.mockResolvedValue({ start_time: '06:30', end_time: '15:00', grace_minutes: 20 });

    await expect(service.checkIn('u1', {})).resolves.toMatchObject({ status: AttendanceStatus.TELAT });
    expect(schedules.forDateLocked).toHaveBeenCalledWith('2026-12-23', manager);
  });

  it('looks again after locking the employee', async () => {
    setNow('2026-12-23T07:00:00+07:00');
    qb.getOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'other' });

    await expect(service.checkIn('u1', {})).rejects.toThrow(BadRequestException);
    expect(manager.findOne.mock.calls[0][1]).toEqual({ where: { id: 'u1' }, lock: { mode: 'pessimistic_write' } });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('looks for a check-in within the WIB day, also before 07:00', async () => {
    setNow('2026-12-23T06:50:00+07:00');
    await service.checkIn('u1', {});

    expect(rangeParams()).toEqual(DAY);
  });

  it('checks out within the WIB day', async () => {
    setNow('2026-12-23T17:05:00+07:00');
    qb.getOne.mockResolvedValue({ id: 'a1' });
    attendanceRepository.update.mockResolvedValue({ affected: 1 });
    attendanceRepository.findOneByOrFail.mockResolvedValue({ id: 'a1' });
    await service.checkOut('u1');

    expect(rangeParams()).toEqual(DAY);
  });

  it('writes only its own columns at check-out, and only when there is none yet', async () => {
    setNow('2026-12-23T17:05:00+07:00');
    qb.getOne.mockResolvedValue({ id: 'a1', location: 'Office', face_recognition: 'in.png' });
    attendanceRepository.update.mockResolvedValue({ affected: 1 });
    attendanceRepository.findOneByOrFail.mockResolvedValue({ id: 'a1', face_recognition: 'in.png', check_out_photo: 'out.png' });
    const photo = 'data:image/jpeg;base64,AAAA';
    const data = { latitude: 3, longitude: 4, location: 'Home', face_recognition: photo };

    await expect(service.checkOut('u1', data)).resolves.toMatchObject({
      face_recognition: '/assets/face_recognition/in.png',
      check_out_photo: '/assets/face_recognition/out.png',
    });
    expect(attendanceRepository.update).toHaveBeenCalledWith(
      { id: 'a1', log_out_time: IsNull() },
      {
        log_out_time: new Date(),
        updated_at: new Date(),
        check_out_latitude: 3,
        check_out_longitude: 4,
        check_out_location: 'Home',
        check_out_photo: photo,
      },
    );

    attendanceRepository.update.mockResolvedValue({ affected: 0 });
    await expect(service.checkOut('u1', data)).rejects.toThrow('User sudah check-out');
  });

  it('filters a single date by the WIB day', async () => {
    await service.findFiltered({ date: '2026-12-23' });

    expect(rangeParams()).toEqual(DAY);
  });

  it('accepts date-only and full timestamps as a range', async () => {
    await service.findFiltered({ startDate: '2026-12-23', endDate: '2026-12-23' });
    expect(rangeParams()).toEqual(DAY);

    qb.andWhere.mockClear();
    await service.findFiltered({
      startDate: DAY.start.toISOString(),
      endDate: DAY.end.toISOString(),
    });
    expect(rangeParams()).toEqual(DAY);
  });

  it('rejects an invalid date', async () => {
    await expect(service.findFiltered({ date: 'kemarin' })).rejects.toThrow(BadRequestException);
  });

  it('limits a record to its owner when an owner is given', async () => {
    attendanceRepository.findOne.mockResolvedValue(null);

    await expect(service.findOne('a1', 'u2')).rejects.toThrow(NotFoundException);
    expect(attendanceRepository.findOne).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'a1', user_id: 'u2' } }),
    );
  });
});
