import { describe, expect, it } from 'vitest';
import { hourRange, openTables, STEPS, suggestTables, type Booking } from './floor';
import { startsAt } from './reservations';

const tables = [{ id: 'big', label: 'T3', seats: 6 }, { id: 'small', label: 'T1', seats: 2 }, { id: 'mid', label: 'T2', seats: 4 }];
const midnight = startsAt('2026-12-19', '00:00');
const seven = startsAt('2026-12-19', '19:00');
const before = seven - 3600;

let n = 0;
const booking = (over: Partial<Booking>): Booking =>
  ({ id: `b${n++}`, tableId: null, status: 'confirmed', name: 'x', mobile: '', guests: 2, startsAt: seven, minutes: 105, note: '', createdAt: n, ...over });
const slot = { startsAt: seven, minutes: 105, guests: 3 };
const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe('staff reservations', () => {
  it('offers tables that fit, smallest first', () => {
    expect(ids(openTables(tables, [], slot, before))).toEqual(['mid', 'big']);
  });

  it('never puts two bookings on one table at once', () => {
    expect(ids(openTables(tables, [booking({ tableId: 'mid' })], slot, before))).toEqual(['big']);
    expect(ids(openTables(tables, [booking({ tableId: 'mid', startsAt: seven - 105 * 60 })], slot, before))).toEqual(['mid', 'big']);
  });

  it('keeps a table while a seated party is still at it', () => {
    const overstayed = booking({ tableId: 'mid', status: 'seated', startsAt: seven - 3 * 3600 });
    expect(ids(openTables(tables, [overstayed], slot, seven))).toEqual(['big']);
    expect(ids(openTables(tables, [overstayed], slot, before - 3600 * 24))).toEqual(['mid', 'big']);
  });

  it('suggests a different table to each request, and none when full', () => {
    const [a, b, c] = [booking({ status: 'requested', guests: 3 }), booking({ status: 'requested', guests: 6 }), booking({ status: 'requested', guests: 4 })];
    const suggested = suggestTables(tables, [a, b, c], before);
    expect([b, c, a].map((r) => suggested.get(r.id)?.id ?? null)).toEqual(['big', 'mid', null]);
  });

  it('only moves a booking forward from the right state', () => {
    expect(STEPS.confirm).toEqual(['requested', 'confirmed']);
    expect(STEPS.seat).toEqual(['confirmed', 'seated']);
    expect(STEPS.finish).toEqual(['seated', 'done']);
  });

  it('stretches the dinner timeline for a late table', () => {
    expect(hourRange('dinner', midnight, [])).toEqual({ from: 17, to: 22 });
    expect(hourRange('dinner', midnight, [booking({ startsAt: startsAt('2026-12-19', '21:00'), minutes: 120 })])).toEqual({ from: 17, to: 23 });
    expect(hourRange('lunch', midnight, [])).toEqual({ from: 11, to: 17 });
  });
});
