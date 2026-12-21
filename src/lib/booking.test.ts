import { expect, test } from 'vitest';
import { bookingView, canCancel, HOLD } from './booking';
import { startsAt } from './reservations';

const seven = startsAt('2026-12-21', '19:00');
const before = seven - 3600;

test('a guest can cancel a request or a booked table until the time they picked', () => {
  expect(canCancel({ status: 'requested', startsAt: seven }, before)).toBe(true);
  expect(canCancel({ status: 'confirmed', startsAt: seven }, before)).toBe(true);
  expect(canCancel({ status: 'confirmed', startsAt: seven }, seven)).toBe(false);
  expect(canCancel({ status: 'requested', startsAt: seven }, seven + 60)).toBe(false);
});

test('nothing to cancel once seated, finished, declined, missed or already cancelled', () => {
  for (const status of ['seated', 'done', 'declined', 'no_show', 'cancelled'] as const) {
    expect(canCancel({ status, startsAt: seven }, before)).toBe(false);
  }
});

test('a request waits for the branch, then lapses at its time', () => {
  expect(bookingView({ status: 'requested', startsAt: seven }, before)).toMatchObject({ headline: 'Waiting for the branch', open: true });
  expect(bookingView({ status: 'requested', startsAt: seven }, seven)).toMatchObject({ headline: 'This request was not answered', open: false, canCancel: false });
});

test('a booked table says how long it is held, in Manila time', () => {
  const view = bookingView({ status: 'confirmed', startsAt: seven }, before);
  expect(view.headline).toBe('Your table is booked');
  expect(view.message).toContain('7:15 pm');
  expect(HOLD).toBe(15 * 60);
});

test('finished bookings stop the page from checking again', () => {
  for (const status of ['done', 'declined', 'no_show', 'cancelled'] as const) {
    expect(bookingView({ status, startsAt: seven }, before).open).toBe(false);
  }
  expect(bookingView({ status: 'cancelled', startsAt: seven }, before).headline).toBe('You cancelled this booking');
});
