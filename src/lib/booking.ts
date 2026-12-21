// What a guest sees on their booking page. Times are unix seconds; `now` is passed in so the rules can be tested.
import type { ResStatus } from './floor';
import { clock } from './tracking';

export const HOLD = 15 * 60; // a booked table waits this long past the time

type Booking = { status: ResStatus; startsAt: number };
export type BookingView = { headline: string; message: string; canCancel: boolean; open: boolean };

// A guest can cancel a request or a booked table until the time they picked
export const canCancel = ({ status, startsAt }: Booking, now: number) =>
  (status === 'requested' || status === 'confirmed') && now < startsAt;

export function bookingView(booking: Booking, now: number): BookingView {
  const at = clock(booking.startsAt);
  const cancel = canCancel(booking, now);
  const view = (headline: string, message: string, open = false) => ({ headline, message, canCancel: cancel, open });
  switch (booking.status) {
    case 'requested':
      return now < booking.startsAt
        ? view('Waiting for the branch', 'Your table is not booked yet. The branch usually answers within 15 minutes, and this page changes when they do.', true)
        : view('This request was not answered', 'Sorry, the branch did not answer in time. Please call them.');
    case 'confirmed':
      return view('Your table is booked', `We hold it until ${clock(booking.startsAt + HOLD)}. If you are running late, call the branch.`, true);
    case 'seated':
      return view('Enjoy your meal', 'You are at your table.', true);
    case 'done':
      return view('Thank you for coming', 'We hope to see you again.');
    case 'declined':
      return view('The branch cannot take this booking', 'Sorry, there is no table for you at that time. Please pick another time or call the branch.');
    case 'no_show':
      return view('We missed you', `The table was held until ${clock(booking.startsAt + HOLD)}. Book again any time.`);
    case 'cancelled':
      return view('You cancelled this booking', `The table for ${at} is free again. Book again any time.`);
  }
}
