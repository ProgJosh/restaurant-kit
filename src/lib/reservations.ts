// Booking rules. Times are unix seconds; dates and clock times are Manila's, which is UTC+8 all year.
export const SITTINGS = [
  { name: 'Lunch', times: ['11:30', '12:00', '12:30', '13:00', '13:30'] },
  { name: 'Dinner', times: ['17:30', '18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00'] },
];
export const MAX_GUESTS = 8; // bigger parties call the branch
export const DAYS_AHEAD = 14;
const CLOSED = ['12-25']; // month-day. Sample holiday, replace before going live.
const NOTICE = 30 * 60; // the branch needs this long to confirm
const LAST_SEATING = 60 * 60; // before closing

export const minutesFor = (guests: number) => (guests >= 5 ? 120 : 105);

export const startsAt = (date: string, time: string) => Date.parse(`${date}T${time}:00+08:00`) / 1000;

export function upcomingDays(now: number) {
  return Array.from({ length: DAYS_AHEAD }, (_, i) => {
    const date = new Date((now + i * 86_400) * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
    return { date, closed: CLOSED.includes(date.slice(5)) };
  });
}

// { weekday: 'Sat', long: 'Saturday', day: '19', month: 'Dec', longMonth: 'December' }
export function dateParts(date: string) {
  const at = new Date(`${date}T12:00:00+08:00`);
  const format = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', ...options }).format(at);
  return {
    weekday: format({ weekday: 'short' }), long: format({ weekday: 'long' }), day: format({ day: 'numeric' }),
    month: format({ month: 'short' }), longMonth: format({ month: 'long' }),
  };
}

export const isWeekend = (date: string) => [0, 5, 6].includes(new Date(`${date}T12:00:00Z`).getUTCDay()); // Friday to Sunday

// The times that can still be asked for on a day, whether or not a table is free
export function slotsFor(close: { weekday: number; weekend: number }, date: string, now: number) {
  if (CLOSED.includes(date.slice(5))) return [];
  const closing = startsAt(date, `${isWeekend(date) ? close.weekend : close.weekday}:00`);
  return SITTINGS.flatMap((s) => s.times).filter((time) => {
    const start = startsAt(date, time);
    return start >= now + NOTICE && start <= closing - LAST_SEATING;
  });
}

type Table = { id: string; seats: number };
export type Booking = { tableId: string | null; guests: number; startsAt: number; minutes: number };

// The smallest free table for the party, or null. `bookings` are the ones still holding a table.
export function freeTable<T extends Table>(tables: T[], bookings: Booking[], start: number, guests: number): T | null {
  const end = start + minutesFor(guests) * 60;
  const overlapping = bookings.filter((b) => start < b.startsAt + b.minutes * 60 && b.startsAt < end);
  const bySize = [...tables].sort((a, b) => a.seats - b.seats);
  const taken = new Set(overlapping.flatMap((b) => b.tableId ?? []));
  const fits = (party: number) => bySize.find((t) => t.seats >= party && !taken.has(t.id));
  // Requests staff have not confirmed have no table yet, but must still count. Largest parties are placed first.
  for (const request of overlapping.filter((b) => !b.tableId).sort((a, b) => b.guests - a.guests)) {
    const table = fits(request.guests);
    if (table) taken.add(table.id);
  }
  return fits(guests) ?? null;
}
