import { expect, test } from 'vitest';
import { tracking } from './tracking';

const placed = Date.parse('2026-12-20T18:42:00+08:00') / 1000;
const at = (minutes: number) => placed + minutes * 60;
const order = { type: 'delivery', status: 'cooking', createdAt: placed, updatedAt: at(6) } as const;

test('delivery has four steps and states the expected time', () => {
  const { headline, steps } = tracking(order, at(10));
  expect(headline).toBe('At your door about 7:30 pm');
  expect(steps.map((s) => [s.state, s.time])).toEqual([
    ['done', '6:42 pm'], ['current', '6:48 pm'], ['next', 'About 7:10 pm'], ['next', 'About 7:30 pm'],
  ]);
});

test('pickup has three steps', () => {
  const { headline, steps } = tracking({ ...order, type: 'pickup', status: 'ready' }, at(20));
  expect(headline).toBe('Ready for pickup now');
  expect(steps).toHaveLength(3);
});

test('an estimate that has passed is not repeated', () => {
  const { headline, steps } = tracking(order, at(60));
  expect(headline).toBe('Taking a little longer than expected');
  expect(steps[3]!.time).toBe('');
});

test('done and cancelled orders', () => {
  expect(tracking({ ...order, status: 'done' }, at(50)).steps.every((s) => s.state === 'done')).toBe(true);
  expect(tracking({ ...order, status: 'cancelled' }, at(5)).steps).toEqual([]);
});

test('an order waiting for payment says so and has no steps yet', () => {
  expect(tracking({ type: 'pickup', status: 'awaiting', createdAt: 0, updatedAt: 0 }, 60)).toEqual({ headline: 'Waiting for your payment', steps: [] });
});
