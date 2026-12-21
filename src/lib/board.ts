import { nextStatus, peso, type OrderType, type Payment, type Status } from './orders';

export type OpenStatus = 'new' | 'cooking' | 'ready' | 'out';

export type Ticket = {
  id: string;
  number: number;
  type: OrderType;
  status: OpenStatus;
  customer: string;
  mobile: string;
  address: { street: string; barangay: string; city: string; landmark: string } | null;
  note: string;
  total: number;
  cashBill: number | null;
  payment: Payment;
  createdAt: number; // unix seconds
  updatedAt: number; // time of the latest status change
  items: { name: string; qty: number }[];
};

export type Board = {
  now: number;
  staff: string;
  branches: { id: string; name: string; acceptingOrders: boolean }[];
  branchId: string;
  orders: Ticket[];
  waiting: number; // reservation requests not yet answered
};

export const COLUMNS: { status: OpenStatus; title: string; empty: string }[] = [
  { status: 'new', title: 'New', empty: 'No new orders' },
  { status: 'cooking', title: 'Cooking', empty: 'Nothing cooking' },
  { status: 'ready', title: 'Ready', empty: 'Nothing waiting' },
  { status: 'out', title: 'Out for delivery', empty: 'No riders out' },
];

export const LATE_MINUTES = 20;

// The one button on a ticket is named after what happens when it is tapped
export function action(status: Status, type: OrderType, payment: Payment = 'cash') {
  const to = nextStatus(status, type);
  if (to === 'cooking') return 'Accept and cook';
  if (to === 'ready') return 'Mark ready';
  if (to === 'out') return 'Hand to rider';
  if (to === 'done') return type === 'pickup' ? (payment === 'online' ? 'Picked up' : 'Picked up and paid') : 'Mark delivered';
  return null;
}

export const minutesSince = (then: number, now: number) => Math.max(0, Math.floor((now - then) / 60));

export const isLate = (ticket: { status: Status; updatedAt: number }, now: number) =>
  ticket.status === 'cooking' && minutesSince(ticket.updatedAt, now) >= LATE_MINUTES;

// What the staff member must collect, or that nothing is owed because it was paid online
export function cashLine({ type, total, cashBill, payment = 'cash' }: { type: OrderType; total: number; cashBill: number | null; payment?: Payment }) {
  if (payment === 'online') return `Paid online ${peso(total)}. Collect nothing`;
  const change = cashBill !== null && cashBill > total ? `change for ${peso(cashBill)}` : 'exact amount';
  return `${type === 'delivery' ? 'Cash' : 'Pays at counter'} ${peso(total)}, ${change}`;
}
