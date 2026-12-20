import { expect, test } from 'vitest';
import { add, cart, MAX_QTY } from './cart';

test('a dish stays between zero and the limit the order API accepts', () => {
  add('sinigang', MAX_QTY + 10);
  expect(cart.get().sinigang).toBe(String(MAX_QTY));
  add('sinigang', -100);
  expect(cart.get().sinigang).toBeUndefined();
});
