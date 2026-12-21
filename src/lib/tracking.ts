import type { OrderType, Status } from './orders';

type Order = { type: OrderType; status: Status; createdAt: number; updatedAt: number }; // times in unix seconds
export type Step = { label: string; time: string; state: 'done' | 'current' | 'next' };

// Minutes after the order was placed
export const ESTIMATE = { cooking: 5, rider: 28, door: 48, pickup: 25 };

export const clock = (seconds: number) =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit' }).format(seconds * 1000).replace(/\s/g, ' ').toLowerCase();

// `now` is passed in so the rules can be tested. updatedAt is the time of the latest status change.
export function tracking({ type, status, createdAt, updatedAt }: Order, now: number): { headline: string; steps: Step[] } {
  if (status === 'cancelled') return { headline: 'This order was cancelled', steps: [] };
  if (status === 'awaiting') return { headline: 'Waiting for your payment', steps: [] };

  const delivery = type === 'delivery';
  const current = { new: 0, cooking: 1, ready: 2, out: 2, done: delivery ? 3 : 2 }[status];
  const eta = (minutes: number) => createdAt + minutes * 60;

  const rows: [label: string, estimate: number][] = [
    ['Order received', createdAt],
    ['Kitchen is cooking', eta(ESTIMATE.cooking)],
  ];
  if (delivery) rows.push([status === 'out' ? 'Rider is on the way' : 'Rider picks it up', eta(ESTIMATE.rider)], ['At your door', eta(ESTIMATE.door)]);
  else rows.push(['Ready for pickup', eta(ESTIMATE.pickup)]);

  const steps = rows.map(([label, estimate], i): Step => {
    const state = status === 'done' || i < current ? 'done' : i === current ? 'current' : 'next';
    // Only the latest change has a recorded time. "ready" on delivery is not the rider's pickup yet.
    const recorded = (state === 'current' && !(delivery && status === 'ready')) || (delivery && status === 'done' && i === rows.length - 1);
    const time =
      i === 0 ? clock(createdAt)
      : recorded ? clock(updatedAt)
      : state !== 'done' && estimate > now ? `About ${clock(estimate)}`
      : '';
    return { label, time, state };
  });

  const arrival = eta(delivery ? ESTIMATE.door : ESTIMATE.pickup);
  const headline =
    status === 'done' ? `${delivery ? 'Delivered' : 'Picked up'}. Enjoy your meal`
    : !delivery && status === 'ready' ? 'Ready for pickup now'
    : now > arrival ? 'Taking a little longer than expected'
    : `${delivery ? 'At your door' : 'Ready for pickup'} about ${clock(arrival)}`;

  return { headline, steps };
}
