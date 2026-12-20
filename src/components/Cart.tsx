import { useEffect } from 'react';
import { useStore } from '@nanostores/react';
import type { Dish } from './TablePicker';
import { add, branch, cart, MAX_QTY, orderType } from '../lib/cart';
import { peso, totals, type OrderType } from '../lib/orders';

// 'initial' makes the first browser render match the server's empty cart, then shows the saved one
const options = { ssr: 'initial' } as const;
// The saved order type is read as soon as the store is created, so its server value is spelled out
const typeOptions = { ssr: (): OrderType => 'delivery' };

export function useOrder(dishes: Dish[]) {
  const quantities = useStore(cart, options);
  const type = useStore(orderType, typeOptions);
  const lines = dishes.flatMap((dish) => {
    const qty = Number(quantities[dish.id] ?? 0);
    return qty > 0 ? [{ dish, qty }] : [];
  });
  const open = lines.filter((l) => !l.dish.soldOut);
  return {
    type,
    lines,
    count: open.reduce((sum, l) => sum + l.qty, 0),
    blocked: open.length < lines.length, // a sold-out dish must be removed before checking out
    ...totals(open.map((l) => ({ price: l.dish.price, qty: l.qty })), type),
  };
}

export function OrderTypeToggle() {
  const type = useStore(orderType, typeOptions);
  return (
    <div role="group" aria-label="How do you want it?" className="flex rounded-xl bg-leaf-2 p-[5px]">
      {([['delivery', 'Delivery'], ['pickup', 'Pickup']] as [OrderType, string][]).map(([value, label]) => (
        <button key={value} type="button" aria-pressed={type === value} onClick={() => orderType.set(value)}
          className={`min-h-12 cursor-pointer rounded-lg px-[22px] text-[17px] font-bold ${type === value ? 'bg-yolk text-ink' : 'text-capiz'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Step({ label, plus, onClick, disabled }: { label: string; plus?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} disabled={disabled}
      className="flex h-11 w-11 cursor-pointer items-center justify-center disabled:cursor-not-allowed disabled:opacity-40">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="13" className="fill-capiz" />
        <path d={plus ? 'M9 14h10M14 9v10' : 'M9 14h10'} stroke="currentColor" strokeWidth="2" />
      </svg>
    </button>
  );
}

export function OrderLines({ lines }: { lines: { dish: Dish; qty: number }[] }) {
  return (
    <ul>
      {lines.map(({ dish, qty }) => (
        <li key={dish.id} className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1.5 border-b border-line py-3.5 text-[17px]">
          <span className="font-bold">{dish.name}</span>
          <span className="font-bold">{dish.soldOut ? 'Sold out' : peso(dish.price * qty)}</span>
          <div className="-ml-2 flex items-center gap-1">
            <Step label={`Remove one ${dish.name}`} onClick={() => add(dish.id, -1)} />
            <span className="min-w-[22px] text-center font-semibold">{qty}</span>
            <Step plus label={`Add one ${dish.name}`} onClick={() => add(dish.id)} disabled={dish.soldOut || qty >= MAX_QTY} />
          </div>
        </li>
      ))}
    </ul>
  );
}

const checkout = 'flex min-h-[52px] items-center justify-between rounded-control bg-salt px-6 text-[17px] font-bold text-white';

export function CartPanel({ dishes }: { dishes: Dish[] }) {
  const { type, lines, subtotal, deliveryFee, total, blocked } = useOrder(dishes);

  // "Order from here" on the Home page passes the branch along for checkout
  useEffect(() => {
    const chosen = new URLSearchParams(window.location.search).get('branch');
    if (chosen === 'kapitolyo' || chosen === 'maginhawa') branch.set(chosen);
  }, []);

  return (
    <aside aria-label="Your order" className="rounded-panel bg-paper px-[26px] pb-6 pt-[26px] wide:sticky wide:top-5 wide:max-h-[calc(100vh-40px)] wide:overflow-y-auto">
      <h2 className="display mb-2 text-[46px] leading-[.9]">Your order</h2>
      {lines.length === 0 ? (
        <p className="py-3.5 text-[17px] text-mute">Nothing here yet. Add a dish and it shows up here.</p>
      ) : (
        <>
          <OrderLines lines={lines} />
          <div aria-live="polite" className="flex flex-col gap-2 pb-5 pt-4 text-[17px]">
            <span className="flex justify-between"><span>Food and drinks</span><span>{peso(subtotal)}</span></span>
            <span className="flex justify-between">
              <span>{type === 'delivery' ? 'Delivery within 5 km' : 'Pickup'}</span>
              <span>{type === 'delivery' ? peso(deliveryFee) : 'Free'}</span>
            </span>
            {/* The wide layout shows the total on the check out button, which phones have in the bottom bar */}
            <span className="flex justify-between font-bold wide:hidden"><span>Total</span><span>{peso(total)}</span></span>
          </div>
          {blocked ? (
            <p role="alert" className="text-[17px] font-bold text-salt">Remove the sold-out dish to check out.</p>
          ) : (
            <a href="/checkout" className={`${checkout} max-wide:hidden`}><span>Check out</span><span>{peso(total)}</span></a>
          )}
        </>
      )}
    </aside>
  );
}

export function CartBar({ dishes }: { dishes: Dish[] }) {
  const { count, total, blocked } = useOrder(dishes);
  if (!count || blocked) return null;
  return (
    <div className="sticky bottom-0 bg-capiz px-5 pb-4 pt-3 wide:hidden">
      <a href="/checkout" className={`${checkout} min-h-14`}>
        <span>Check out {count} {count === 1 ? 'item' : 'items'}</span><span>{peso(total)}</span>
      </a>
    </div>
  );
}
