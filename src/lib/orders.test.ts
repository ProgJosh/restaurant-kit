import { expect, test } from 'vitest';
import { canCancel, changeFor, nextStatus, totals, cashChoices, cleanMobile, inChunks, ITEMS_PER_INSERT } from './orders';

test('sample order DL-2218 matches the design', () => {
  const t = totals([{ price: 465, qty: 1 }, { price: 120, qty: 2 }, { price: 110, qty: 2 }], 'delivery');
  expect(t).toEqual({ subtotal: 925, deliveryFee: 79, total: 1004 });
  expect(changeFor(t.total, 1500)).toBe(496);
});
test('pickup is free and skips the rider', () => {
  expect(totals([{ price: 740, qty: 1 }], 'pickup').total).toBe(740);
  expect(nextStatus('ready', 'pickup')).toBe('done');
  expect(nextStatus('ready', 'delivery')).toBe('out');
});
test('a bill that is too small is rejected', () => {
  expect(() => changeFor(1004, 1000)).toThrow();
});

test('cash choices are the first three bills that cover the total', () => {
  expect(cashChoices(1004)).toEqual([1500, 2000, 3000]);
  expect(cashChoices(1000)).toEqual([1000, 1500, 2000]);
  expect(cashChoices(3500)).toEqual([5000]);
  expect(cashChoices(5001)).toEqual([]);
});

test('mobile numbers are reduced to 11 digits', () => {
  expect(cleanMobile('0917 555 0134')).toBe('09175550134');
  expect(cleanMobile('+63 917-555-0134')).toBe('09175550134');
});

test('order lines are inserted in chunks that stay under the 100 value limit', () => {
  const lines = Array.from({ length: 40 }, (_, i) => i);
  expect(inChunks(lines, ITEMS_PER_INSERT).map((c) => c.length)).toEqual([20, 20]);
  expect(inChunks(lines.slice(0, 21), ITEMS_PER_INSERT).map((c) => c.length)).toEqual([20, 1]);
  expect(inChunks([], ITEMS_PER_INSERT)).toEqual([]);
  expect(ITEMS_PER_INSERT * 5).toBeLessThanOrEqual(100); // five values per order_items row
});

test('an unpaid online order can always be cancelled, a paid one needs the branch to refund it', () => {
  expect(canCancel('awaiting', 'online')).toBe(true);
  expect(canCancel('new', 'cash')).toBe(true);
  expect(canCancel('new', 'online')).toBe(false);
  expect(canCancel('cooking', 'cash')).toBe(false);
  expect(canCancel('cancelled', 'cash')).toBe(false);
});

test('an order waiting for payment has no next step for the kitchen', () => {
  expect(nextStatus('awaiting', 'pickup')).toBeNull();
});
