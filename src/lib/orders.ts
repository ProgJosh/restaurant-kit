export const DELIVERY_FEE = 79;
export type OrderType = 'delivery' | 'pickup';
export type Status = 'awaiting' | 'new' | 'cooking' | 'ready' | 'out' | 'done' | 'cancelled';
export type Payment = 'cash' | 'online';

// D1 allows 100 bound values in one query and an order line binds 5, so lines go in 20 at a time
export const ITEMS_PER_INSERT = 20;
export const inChunks = <T>(list: T[], size: number) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

export const peso = (n: number) => '₱' + n.toLocaleString('en-US');

export function totals(lines: { price: number; qty: number }[], type: OrderType) {
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.qty, 0);
  const deliveryFee = type === 'delivery' ? DELIVERY_FEE : 0;
  return { subtotal, deliveryFee, total: subtotal + deliveryFee };
}

// null means the customer pays the exact amount
export function changeFor(total: number, cashBill: number | null) {
  if (cashBill === null) return 0;
  if (cashBill < total) throw new Error('Bill is smaller than the total');
  return cashBill - total;
}

export function nextStatus(status: Status, type: OrderType): Status | null {
  if (status === 'new') return 'cooking';
  if (status === 'cooking') return 'ready';
  if (status === 'ready') return type === 'delivery' ? 'out' : 'done';
  if (status === 'out') return 'done';
  return null;
}

// An unpaid online order can always be cancelled. A paid online order needs a refund, so the branch does that.
export const canCancel = (status: Status, payment: Payment = 'cash') => status === 'awaiting' || (status === 'new' && payment === 'cash');

const BILLS = [500, 1000, 1500, 2000, 3000, 5000];
// The bills offered next to "Exact amount": the first three that cover the total
export const cashChoices = (total: number) => BILLS.filter((b) => b >= total).slice(0, 3);

// "0917 555 0134" and "+63 917 555 0134" both become 09175550134
export const cleanMobile = (input: string) => input.replace(/\D/g, '').replace(/^63(?=9\d{9}$)/, '0');
