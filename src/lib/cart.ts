import { persistentAtom, persistentMap } from '@nanostores/persistent';
import type { OrderType } from './orders';

export const MAX_QTY = 30; // the order API rejects more than this per dish

// dish id -> quantity, kept as strings because localStorage only stores text
export const cart = persistentMap<Record<string, string | undefined>>('dulang:cart:', {});
export const orderType = persistentAtom<OrderType>('dulang:type', 'delivery');
export const branch = persistentAtom<string>('dulang:branch', 'kapitolyo');

export function add(id: string, by = 1) {
  const qty = Math.min(MAX_QTY, Math.max(0, Number(cart.get()[id] ?? 0) + by));
  cart.setKey(id, qty ? String(qty) : undefined);
}

export const lastOrder = persistentAtom<string>('dulang:lastOrder', ''); // lets "Track order" find it again
export const lastBooking = persistentAtom<string>('dulang:lastBooking', ''); // lets "Your booking" find it again

export function clearCart() {
  for (const id of Object.keys(cart.get())) cart.setKey(id, undefined);
}
