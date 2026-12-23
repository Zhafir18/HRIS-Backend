import { firstDay } from './employment';

it('takes the later of account creation (WIB) and join date', () => {
  const created = new Date('2026-12-09T18:00:00Z'); // the 10th in WIB
  expect([firstDay(created), firstDay(created, null), firstDay(created, '2026-12-01')]).toEqual(Array(3).fill('2026-12-10'));
  expect(firstDay(created, '2026-12-15')).toBe('2026-12-15');
});
