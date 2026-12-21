import { describe, expect, it } from 'vitest';
import { salesTable, seatsBooked, sittingOf, waitingOnYou, type DayBooking } from './today';
import { startsAt } from './reservations';
import { toldGuest, type Booking } from './floor';

const day = '2026-12-19';
const at = (time: string) => startsAt(day, time);
const booking = (status: DayBooking['status'], time: string, guests: number): DayBooking => ({
  id: `${status}${time}`, tableId: 't', status, name: 'Ana', mobile: '09170000000', guests, startsAt: at(time), minutes: 105, note: '', createdAt: 0,
});

describe('seats by half hour', () => {
  const seats = (bookings: DayBooking[], now = at('17:00')) => seatsBooked(day, ['18:00', '19:30', '20:00'], bookings, now).map((s) => s.seats);

  it('counts a party from its start until its time is up', () => {
    expect(seats([booking('confirmed', '18:00', 4)])).toEqual([4, 4, 0]);
    expect(seats([booking('confirmed', '18:00', 4), booking('done', '19:30', 2)])).toEqual([4, 6, 2]);
  });

  it('leaves out requests nobody has confirmed', () => {
    expect(seats([booking('requested', '18:00', 8)])).toEqual([0, 0, 0]);
  });

  it('keeps counting a party that stayed late', () => {
    expect(seats([booking('seated', '18:00', 4)], at('20:00'))).toEqual([4, 4, 4]);
  });

  it('shows lunch until 3 pm, then dinner', () => {
    expect(sittingOf(day, at('14:59')).name).toBe('Lunch');
    expect(sittingOf(day, at('15:00')).name).toBe('Dinner');
  });
});

describe('waiting on you', () => {
  it('puts the longest wait on top, orders and requests together', () => {
    const list = waitingOnYou([{ createdAt: 30 }, { createdAt: 10 }], [{ createdAt: 20, startsAt: 5000, status: 'requested' }], 0);
    expect(list.map((w) => [w.kind, w.since])).toEqual([['order', 10], ['booking', 20], ['order', 30]]);
  });

  it('drops answered bookings and requests whose time has long passed', () => {
    const bookings = [{ createdAt: 1, startsAt: 5000, status: 'confirmed' }, { createdAt: 2, startsAt: 0, status: 'requested' }];
    expect(waitingOnYou([], bookings, 3601)).toEqual([]);
  });
});

describe('sales so far', () => {
  it('lists both channels even with nothing sold, and averages the whole day', () => {
    const { rows, total } = salesTable([{ type: 'delivery', bills: 3, sales: 2000 }]);
    expect(rows.map((r) => [r.name, r.bills, r.sales, r.average])).toEqual([['Delivery', 3, 2000, 667], ['Pickup', 0, 0, 0]]);
    expect(total).toEqual({ bills: 3, sales: 2000, average: 667 });
  });
});

describe('text to the guest', () => {
  const request = booking('requested', '18:00', 4) as Booking;

  const site = 'https://dulang.example';

  it('says what was decided, with a link to the booking page, and offers nothing to a walk-in', () => {
    expect(toldGuest(request, 'confirm', 'Kapitolyo', site)?.message).toBe(
      'Dulang Kapitolyo: your table for 4 on Sat 19 Dec at 6:00 pm is confirmed. To check or cancel: https://dulang.example/booking/requested18:00',
    );
    expect(toldGuest({ ...request, mobile: '' }, 'confirm', 'Kapitolyo', site)).toBeNull();
    expect(toldGuest(request, 'seat', 'Kapitolyo', site)).toBeNull();
  });

  it('a declined guest gets the link too', () => {
    for (const action of ['decline', 'cancel'] as const) {
      expect(toldGuest(request, action, 'Kapitolyo', site)?.message).toBe(
        'Dulang Kapitolyo: sorry, we cannot hold your table for 4 on Sat 19 Dec at 6:00 pm. Details: https://dulang.example/booking/requested18:00',
      );
    }
  });
});
