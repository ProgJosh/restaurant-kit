// Rules for the staff reservations screen: which table can take whom, and what can happen to a booking.
import { dateParts } from './reservations';
import { clock } from './tracking';

export type LiveStatus = 'requested' | 'confirmed' | 'seated'; // the ones that still hold a table
export type ResStatus = LiveStatus | 'done' | 'declined' | 'no_show' | 'cancelled'; // cancelled: by the guest

export const STEPS = {
  confirm: ['requested', 'confirmed'],
  decline: ['requested', 'declined'],
  seat: ['confirmed', 'seated'],
  no_show: ['confirmed', 'no_show'],
  cancel: ['confirmed', 'declined'],
  finish: ['seated', 'done'],
} as const satisfies Record<string, readonly [LiveStatus, ResStatus]>;
export type Action = keyof typeof STEPS;

export const isLive = (status: ResStatus): status is LiveStatus => status === 'requested' || status === 'confirmed' || status === 'seated';

export type Table = { id: string; label: string; seats: number };
export type Booking = {
  id: string;
  tableId: string | null;
  status: LiveStatus;
  name: string;
  mobile: string; // empty for a walk-in
  guests: number;
  startsAt: number; // unix seconds
  minutes: number;
  note: string;
  createdAt: number;
};

export type Floor = {
  now: number;
  staff: string;
  branches: { id: string; name: string }[];
  branchId: string;
  tables: Table[];
  bookings: Booking[]; // today and the days after
  newOrders: number;
};

// A seated party with no end of meal recorded is taken to have left after this long
export const STILL_HERE = 12 * 3600;

export const dayOf = (seconds: number) => new Date(seconds * 1000).toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });

export const endOf = (b: { startsAt: number; minutes: number }) => b.startsAt + b.minutes * 60;

export const guestCount = (n: number) => `${n} ${n === 1 ? 'guest' : 'guests'}`;
export const shortDay = (date: string) => { const p = dateParts(date); return `${p.weekday} ${p.day} ${p.month}`; };
export const allergy = (note: string) => /allerg/i.test(note);

export type Told = { name: string; mobile: string; text: string; message: string };

// The site sends no texts, so staff get one ready to send after answering a guest.
// `site` is the public address, e.g. https://dulang.example.com; the link opens the guest's booking page.
export function toldGuest(booking: Booking, action: Action, branch: string, site: string): Told | null {
  if (!booking.mobile || !['confirm', 'decline', 'cancel'].includes(action)) return null;
  const table = `your table for ${booking.guests} on ${shortDay(dayOf(booking.startsAt))} at ${clock(booking.startsAt)}`;
  const link = `${site}/booking/${booking.id}`;
  return {
    name: booking.name,
    mobile: booking.mobile,
    text: action === 'confirm' ? `${booking.name} is confirmed.` : `${booking.name}’s booking is off.`,
    message: action === 'confirm'
      ? `Dulang ${branch}: ${table} is confirmed. To check or cancel: ${link}`
      : `Dulang ${branch}: sorry, we cannot hold ${table}. Details: ${link}`,
  };
}

type Slot = { startsAt: number; minutes: number; guests: number };

// Does this booking stop anyone else using its table during the slot? Unconfirmed requests do not have one yet.
function holds(b: Booking, slot: Slot, now: number) {
  if (b.status === 'requested') return false;
  const here = b.status === 'seated' && now - b.startsAt < STILL_HERE; // they may have come early or stayed late
  const from = here ? Math.min(b.startsAt, now) : b.startsAt;
  const to = here ? Math.max(endOf(b), now + 60) : endOf(b);
  return slot.startsAt < to && from < endOf(slot);
}

// Tables that can take the slot, smallest first
export const openTables = (tables: Table[], bookings: Booking[], slot: Slot, now: number) =>
  tables
    .filter((t) => t.seats >= slot.guests && !bookings.some((b) => b.tableId === t.id && holds(b, slot, now)))
    .sort((a, b) => a.seats - b.seats);

// Where each unconfirmed request would sit. Largest parties first, as the public booking form counts them.
export function suggestTables(tables: Table[], bookings: Booking[], now: number) {
  const placed = bookings.filter((b) => b.status !== 'requested');
  const suggested = new Map<string, Table | null>();
  const requests = bookings.filter((b) => b.status === 'requested').sort((a, b) => b.guests - a.guests || a.createdAt - b.createdAt);
  for (const request of requests) {
    const table = openTables(tables, placed, request, now)[0] ?? null;
    suggested.set(request.id, table);
    if (table) placed.push({ ...request, tableId: table.id, status: 'confirmed' });
  }
  return suggested;
}

export type Sitting = 'lunch' | 'dinner';
const HOURS = { lunch: [11, 17], dinner: [17, 22] } as const;

// The hours across the top of the timeline. Stretches when a booking runs past the usual end.
export function hourRange(sitting: Sitting, midnight: number, bookings: { startsAt: number; minutes: number }[]) {
  const [from, usual] = HOURS[sitting];
  const late = bookings
    .filter((b) => sitting === 'dinner' && b.startsAt >= midnight + from * 3600)
    .map((b) => Math.ceil((endOf(b) - midnight) / 3600));
  return { from, to: Math.min(24, Math.max(usual, ...late)) };
}
