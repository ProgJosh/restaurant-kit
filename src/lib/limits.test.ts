import { expect, test } from 'vitest';
import { bookingLimit, BOOKINGS_WITHIN, MAX_BOOKINGS, MAX_OPEN_ORDERS, OPEN_FOR, orderLimit } from './limits';

test('up to three open orders from one number', () => {
  expect(MAX_OPEN_ORDERS).toBe(3);
  expect(orderLimit(0)).toBeNull();
  expect(orderLimit(2)).toBeNull();
  expect(orderLimit(3)).toBe('You already have 3 orders open from this number. Please wait for one to finish, or call the branch.');
});

test('an order left open for 12 hours stops counting', () => {
  expect(OPEN_FOR).toBe(12 * 3600);
});

test('up to three table requests from one number in a day', () => {
  expect([MAX_BOOKINGS, BOOKINGS_WITHIN]).toEqual([3, 24 * 3600]);
  expect(bookingLimit(2)).toBeNull();
  expect(bookingLimit(3)).toBe('You have asked for 3 tables from this number in the last day. Please call the branch to book more.');
});
