import { inInboxOrder, isLeftByHead, isUrgent, waitsForHead, waitingDays } from './inbox-rules';

describe('who has to decide a request', () => {
  const heads = new Map([['it', 'h']]);
  const employee = { id: 'e', department_id: 'it', deleted_at: null };

  it('waits for the active head of the department', () => {
    expect(waitsForHead(employee, heads, 'admin')).toBe(true);
  });

  it.each([
    ['without a department', { ...employee, department_id: null }, 'admin'],
    ['of a department without an active head', { ...employee, department_id: 'hr' }, 'admin'],
    ['who is the head', { ...employee, id: 'h' }, 'admin'],
    ['who has left, as a head cannot decide for them', { ...employee, deleted_at: new Date() }, 'admin'],
    ['whose head is this Admin', employee, 'h'],
  ])('needs the Admin for an employee %s', (_name, person, adminId) => {
    expect(waitsForHead(person, heads, adminId)).toBe(false);
  });
});

it('passes a request on when the head took more than two days, or when it is urgent', () => {
  expect([0, 2, 3].map((days) => isLeftByHead(days, false))).toEqual([false, false, true]);
  expect(isLeftByHead(0, true)).toBe(true);
});

it('marks leave that starts within two days, or has started', () => {
  const on = (start_date?: string) => isUrgent({ start_date }, '2026-12-30');
  expect([on('2026-12-29'), on('2027-01-01'), on('2027-01-02'), on(undefined)]).toEqual([true, true, false, false]);
});

it('puts urgent requests first, then the ones that wait longest', () => {
  const row = (id: string, day: number, urgent = false) => ({ id, urgent, created_at: new Date(2026, 11, day) });
  const rows = [row('new', 9), row('urgent-new', 8, true), row('b', 1), row('a', 1), row('urgent-old', 2, true)];
  expect(rows.sort(inInboxOrder).map(({ id }) => id)).toEqual(['urgent-old', 'urgent-new', 'a', 'b', 'new']);
});

it('counts waiting days by the WIB calendar', () => {
  // 23:30 WIB on the 23rd, seen at 00:30 WIB on the 24th.
  expect(waitingDays(new Date('2026-12-23T16:30:00Z'), new Date('2026-12-23T17:30:00Z'))).toBe(1);
  expect(waitingDays(new Date('2026-12-23T17:30:00Z'), new Date('2026-12-24T16:30:00Z'))).toBe(0);
});
