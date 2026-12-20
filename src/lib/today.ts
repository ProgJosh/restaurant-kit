// What the staff Today screen works out from the day's orders and bookings.
import { endOf, STILL_HERE, type Booking } from './floor';
import { SITTINGS, startsAt } from './reservations';
import type { OrderType } from './orders';

// A meal that has finished still counts towards the half hours it sat through
export type DayBooking = Omit<Booking, 'status'> & { status: Booking['status'] | 'done' };

export type NewOrder = { id: string; number: number; type: OrderType; note: string; createdAt: number; items: { name: string; qty: number }[] };
export type ChannelSales = { type: OrderType; bills: number; sales: number };
export type LowDish = { id: string; name: string; servingsLeft: number };

export type Today = {
  now: number;
  staff: string;
  branches: { id: string; name: string; acceptingOrders: boolean }[];
  branchId: string;
  tables: { id: string; label: string; seats: number }[];
  bookings: DayBooking[]; // today and the days after
  orders: NewOrder[]; // not yet accepted
  sales: ChannelSales[]; // paid today
  low: LowDish[];
};

// Lunch until 3 pm, then tonight
export const sittingOf = (day: string, now: number) => SITTINGS[now < startsAt(day, '15:00') ? 0 : 1]!;

// Seats taken at each half hour. Requests nobody has confirmed are not booked yet.
export function seatsBooked(day: string, times: string[], bookings: DayBooking[], now: number) {
  return times.map((time) => {
    const at = startsAt(day, time);
    const seats = bookings.reduce((sum, b) => {
      if (b.status === 'requested') return sum;
      // A party still at the table after its time is up is still sitting there
      const stillHere = b.status === 'seated' && now - b.startsAt < STILL_HERE ? now + 60 : 0;
      return b.startsAt <= at && at < Math.max(endOf(b), stillHere) ? sum + b.guests : sum;
    }, 0);
    return { time, seats };
  });
}

// New orders and unanswered requests in one list, the one waiting longest on top
export function waitingOnYou<O extends { createdAt: number }, B extends { createdAt: number; startsAt: number; status: string }>(orders: O[], bookings: B[], now: number) {
  return [
    ...orders.map((order) => ({ kind: 'order' as const, since: order.createdAt, order })),
    // A request whose time passed an hour ago is no longer worth answering
    ...bookings.filter((b) => b.status === 'requested' && b.startsAt >= now - 3600).map((booking) => ({ kind: 'booking' as const, since: booking.createdAt, booking })),
  ].sort((a, b) => a.since - b.since);
}

const average = (sales: number, bills: number) => (bills ? Math.round(sales / bills) : 0);

export function salesTable(sales: ChannelSales[]) {
  const rows = (['delivery', 'pickup'] as const).map((type) => {
    const found = sales.find((s) => s.type === type);
    const bills = found?.bills ?? 0;
    const total = found?.sales ?? 0;
    return { type, name: type === 'delivery' ? 'Delivery' : 'Pickup', bills, sales: total, average: average(total, bills) };
  });
  const bills = rows.reduce((sum, r) => sum + r.bills, 0);
  const total = rows.reduce((sum, r) => sum + r.sales, 0);
  return { rows, total: { bills, sales: total, average: average(total, bills) } };
}
