import { useState } from 'react';
import AddButton from './AddButton';
import { peso } from '../lib/orders';

export type Dish = { id: string; name: string; description: string; price: number; serves: string; image: string | null; soldOut: boolean };

// Hotspot positions on table.jpg, in percent
const spots: [string, number, number][] = [
  ['belly', 58, 30], ['sinigang', 74, 43], ['karekare', 23.5, 13], ['sinangag', 81, 62],
  ['itlog', 18.5, 63], ['juice', 58.5, 81], ['skewers', 94, 54.5], ['lumpia', 7, 50],
];

export default function TablePicker({ dishes }: { dishes: Dish[] }) {
  const [selected, setSelected] = useState('belly');
  const dish = dishes.find((d) => d.id === selected) ?? dishes[0];

  return (
    <>
      <div className="bg-leaf overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
        <div className="relative aspect-[16/10] w-[940px] wide:w-full">
          <img src="/images/table.jpg" alt="Banana leaves covered with shared Filipino dishes, seen from above" className="absolute inset-0 h-full w-full object-cover" />
          {spots.map(([id, left, top]) => {
            const d = dishes.find((x) => x.id === id);
            if (!d) return null;
            const on = d.id === dish?.id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={on}
                aria-label={d.name}
                onClick={() => setSelected(id)}
                style={{ left: `${left}%`, top: `${top}%` }}
                className={`absolute flex h-[46px] min-w-[46px] -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center whitespace-nowrap rounded-full text-[17px] font-bold text-ink ${on ? 'bg-yolk px-[18px]' : 'bg-paper'}`}
              >
                {on ? d.name : (
                  <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                    <path d="M9 2v14M2 9h14" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {dish && (
        <div aria-live="polite" className="on-yolk bg-yolk text-ink">
          <div className="mx-auto grid max-w-[1440px] items-center gap-7 px-5 py-[26px] wide:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_auto_auto] wide:px-10">
            <h2 className="display text-[46px] leading-[.9] wide:text-[56px]">{dish.name}</h2>
            <p className="text-[17px] font-medium leading-[1.45]">{dish.description}</p>
            <span className="text-[20px] font-bold wide:whitespace-nowrap">{peso(dish.price)}, {dish.serves.replace(/^Serves/, 'serves')}</span>
            <AddButton key={dish.id} id={dish.id} name={dish.name} label="Add to order" soldOut={dish.soldOut} tone="bg-ink text-paper" className="min-h-[52px] px-6 text-[17px]" />
          </div>
        </div>
      )}
    </>
  );
}
