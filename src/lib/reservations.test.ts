import { expect, test } from 'vitest';
import { freeTable, minutesFor, slotsFor, startsAt, upcomingDays } from './reservations';

const noon = (date: string) => startsAt(date, '12:00');
const early = noon('2026-12-01');
const close = { weekday: 21, weekend: 22 };

test('five or more guests sit longer', () => {
  expect([minutesFor(4), minutesFor(5)]).toEqual([105, 120]);
});

test('fourteen days from today in Manila, Christmas closed', () => {
  const days = upcomingDays(startsAt('2026-12-19', '01:00'));
  expect(days).toHaveLength(14);
  expect(days[0]!.date).toBe('2026-12-19');
  expect(days.filter((d) => d.closed).map((d) => d.date)).toEqual(['2026-12-25']);
});

test('last seating is an hour before closing', () => {
  expect(slotsFor(close, '2026-12-21', early).at(-1)).toBe('20:00'); // Monday
  expect(slotsFor(close, '2026-12-19', early).at(-1)).toBe('21:00'); // Saturday
  expect(slotsFor(close, '2026-12-25', early)).toEqual([]);
});

test('today only offers times at least 30 minutes away', () => {
  expect(slotsFor(close, '2026-12-19', startsAt('2026-12-19', '19:00'))).toEqual(['19:30', '20:00', '20:30', '21:00']);
  expect(slotsFor(close, '2026-12-19', startsAt('2026-12-19', '19:01'))[0]).toBe('20:00');
});

const tables = [{ id: 'big', seats: 6 }, { id: 'small', seats: 2 }, { id: 'mid', seats: 4 }];
const seven = startsAt('2026-12-19', '19:00');
const booking = (tableId: string | null, guests: number, start = seven) => ({ tableId, guests, startsAt: start, minutes: 105 });

test('the smallest table that fits is offered', () => {
  expect(freeTable(tables, [], seven, 3)?.id).toBe('mid');
  expect(freeTable(tables, [], seven, 7)).toBeNull();
});

test('a table is not shared by overlapping bookings', () => {
  expect(freeTable(tables, [booking('mid', 4)], seven, 3)?.id).toBe('big');
  expect(freeTable(tables, [booking('mid', 4, seven - 105 * 60)], seven, 3)?.id).toBe('mid'); // ends as this one starts
});

test('unconfirmed requests count against free tables', () => {
  expect(freeTable(tables, [booking(null, 4), booking(null, 6)], seven, 3)).toBeNull();
  expect(freeTable(tables, [booking(null, 4), booking(null, 6)], seven, 2)?.id).toBe('small');
});
