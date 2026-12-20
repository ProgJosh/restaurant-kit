import { useState } from 'react';
import type { Dish } from './TablePicker';
import { add, cart } from '../lib/cart';
import { peso, totals } from '../lib/orders';
import { suggest } from '../lib/suggest';

const sizes = [2, 3, 4, 5, 6, 7, 8, 10];

export default function PeoplePicker({ dishes }: { dishes: Dish[] }) {
  const [guests, setGuests] = useState(4);
  const lines = suggest(guests).flatMap(({ id, qty }) => {
    const dish = dishes.find((d) => d.id === id);
    return dish ? [{ dish, qty }] : [];
  });
  const open = lines.filter((l) => !l.dish.soldOut);
  const { subtotal } = totals(open.map((l) => ({ price: l.dish.price, qty: l.qty })), 'pickup');

  // Tops the cart up to the suggested amounts, so a second click does not double the order
  function orderSet() {
    for (const { dish, qty } of open) {
      const short = qty - Number(cart.get()[dish.id] ?? 0);
      if (short > 0) add(dish.id, short);
    }
    window.location.assign('/menu');
  }

  return (
    <div className="mx-auto grid max-w-[1440px] gap-[72px] px-5 py-[60px] wide:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] wide:px-10 wide:pb-24 wide:pt-[88px]">
      <div>
        <h2 className="display mb-5 text-[64px] wide:text-[92px]">How many are eating?</h2>
        <p className="mb-8 max-w-[420px] text-[19px] leading-normal">Everything comes in sharing sizes. Pick a number and we’ll suggest an order that fills the table without leftovers for a week.</p>
        <div role="group" aria-label="Number of people" className="grid max-w-[420px] grid-cols-4 gap-2">
          {sizes.map((n) => (
            <button key={n} type="button" aria-pressed={n === guests} onClick={() => setGuests(n)}
              className={`display h-[88px] cursor-pointer rounded-xl text-[48px] leading-none ${n === guests ? 'bg-yolk text-ink' : 'bg-leaf text-capiz'}`}>
              {n}
            </button>
          ))}
        </div>
      </div>
      <div aria-live="polite" className="flex flex-col gap-6">
        <div className="grid grid-cols-2 content-start gap-2 wide:grid-cols-3">
          {lines.slice(0, 6).map(({ dish, qty }) => (
            <div key={dish.id} className="overflow-hidden rounded-xl bg-paper text-ink">
              {dish.image && <img src={`/images/${dish.image}`} alt="" loading="lazy" className="aspect-[5/4] w-full object-cover" />}
              <span className="flex justify-between gap-2 px-3.5 pb-3.5 pt-3 text-base font-bold">
                <span>{dish.name}</span>
                <span className="whitespace-nowrap">{dish.soldOut ? 'Sold out' : `× ${qty}`}</span>
              </span>
            </div>
          ))}
        </div>
        {open.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <span className="text-[19px] leading-[1.45]"><strong>{peso(subtotal)}</strong> in all, about {peso(Math.round(subtotal / guests / 10) * 10)} each</span>
            <button type="button" onClick={orderSet} className="min-h-[52px] cursor-pointer rounded-control bg-yolk px-6 text-[17px] font-bold text-ink">Order this set</button>
          </div>
        ) : (
          <p className="text-[19px]">These dishes are sold out right now. Please check the menu again later.</p>
        )}
      </div>
    </div>
  );
}
