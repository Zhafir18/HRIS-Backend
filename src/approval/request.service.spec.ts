import { ConflictException } from '@nestjs/common';
import { CorrectionService } from 'src/correction/correction.service';
import { Attendance } from 'src/entity/attendance.entity';
import { Users } from 'src/entity/users.entity';
import { OvertimeService } from 'src/overtime/overtime.service';
import { DEFAULT_SCHEDULE } from 'src/work-schedule/schedule';
import { RequestStatus } from './approval-request.entity';

const { PENDING, APPROVED, REJECTED } = RequestStatus;

describe('deciding a request', () => {
  const admin = { userId: 'a', role: { name: 'Admin' } };
  const head = { userId: 'h', role: { name: 'Employee' } };
  let request: any;
  let recordsOfDay: number;

  const manager: any = {
    transaction: (work) => work(manager),
    findOne: jest.fn(async (entity) => (entity === Users ? { id: 'e' } : { ...request })),
    save: jest.fn(async (value) => (request = value)),
    update: jest.fn(async () => ({ affected: recordsOfDay })),
    insert: jest.fn(),
  };
  const approval = { requireApprover: jest.fn(), notify: jest.fn() };
  const corrections = new CorrectionService({ manager } as any, approval as any, {
    forDate: async () => DEFAULT_SCHEDULE,
  } as any);
  const overtime = new OvertimeService({ manager } as any, approval as any);

  beforeEach(() => {
    jest.clearAllMocks();
    recordsOfDay = 1;
    request = { id: 'r', user_id: 'e', date: '2026-12-22', check_in: '08:00', check_out: '17:00', work_mode: 'WFO', status: PENDING };
  });

  it('refuses a second decision', async () => {
    await corrections.decide(head, 'r', { status: APPROVED });
    for (const status of [APPROVED, REJECTED] as const) {
      await expect(corrections.decide(head, 'r', { status })).rejects.toThrow(ConflictException);
      await expect(corrections.decide(admin, 'r', { status })).rejects.toThrow(ConflictException);
    }
    expect(manager.save).toHaveBeenCalledTimes(1);
    expect(approval.notify).toHaveBeenCalledTimes(1);
  });

  it('corrects the existing records without touching photos or places', async () => {
    recordsOfDay = 2;
    await corrections.decide(head, 'r', { status: APPROVED });

    const [entity, , changes] = manager.update.mock.calls[0];
    expect(entity).toBe(Attendance);
    expect(changes).toMatchObject({ log_in_time: new Date('2026-12-22T08:00:00+07:00'), status: 'Late' });
    expect(Object.keys(changes).sort()).toEqual(['log_in_time', 'log_out_time', 'status', 'updated_at', 'work_mode']);
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('adds a record only when the day has none, and none on rejection', async () => {
    recordsOfDay = 0;
    await corrections.decide(head, 'r', { status: APPROVED });
    expect(manager.insert).toHaveBeenCalledTimes(1);

    jest.clearAllMocks();
    request.status = PENDING;
    await corrections.decide(head, 'r', { status: REJECTED });
    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.insert).not.toHaveBeenCalled();
  });

  it('lets only an Admin reject approved overtime, and nothing else afterwards', async () => {
    request.status = APPROVED;
    await expect(overtime.decide(head, 'r', { status: REJECTED })).rejects.toThrow(ConflictException);
    await expect(overtime.decide(admin, 'r', { status: APPROVED })).rejects.toThrow(ConflictException);
    await expect(overtime.decide(admin, 'r', { status: REJECTED, review_notes: 'Not worked' })).resolves.toMatchObject({
      status: REJECTED,
      review_notes: 'Not worked',
    });
    expect(approval.notify).toHaveBeenCalledWith(['e'], 'Overtime request rejected', expect.stringContaining('Not worked'));
    await expect(overtime.decide(admin, 'r', { status: APPROVED })).rejects.toThrow(ConflictException);
  });
});
