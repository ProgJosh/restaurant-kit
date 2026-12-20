import { useStore } from '@nanostores/react';
import { add, cart } from '../lib/cart';

type Props = { id: string; name: string; label?: string; soldOut?: boolean; className?: string; tone?: string };

export default function AddButton({ id, name, label = 'Add', soldOut = false, className = 'min-h-[46px] px-[18px]', tone = 'bg-yolk text-ink' }: Props) {
  const qty = Number(useStore(cart, { ssr: 'initial' })[id] ?? 0);
  return (
    <button
      type="button"
      onClick={() => add(id)}
      disabled={soldOut}
      aria-label={soldOut ? `${name}, sold out` : `${label} ${name}${qty ? `, ${qty} in order` : ''}`}
      className={`rounded-control font-bold cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${qty && !soldOut ? 'bg-leaf text-capiz' : tone} ${className}`}
    >
      {soldOut ? 'Sold out' : qty ? `${qty} in order` : label}
    </button>
  );
}
