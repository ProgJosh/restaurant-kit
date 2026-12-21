import { describe, expect, it } from 'vitest';
import { action, cashLine, isLate, minutesSince } from './board';

describe('staff board', () => {
  it('names the button after what happens', () => {
    expect(action('new', 'delivery')).toBe('Accept and cook');
    expect(action('cooking', 'pickup')).toBe('Mark ready');
    expect(action('ready', 'delivery')).toBe('Hand to rider');
    expect(action('ready', 'pickup')).toBe('Picked up and paid');
    expect(action('out', 'delivery')).toBe('Mark delivered');
    expect(action('done', 'delivery')).toBeNull();
    expect(action('cancelled', 'pickup')).toBeNull();
  });

  it('is late after 20 minutes of cooking, not 20 minutes of waiting elsewhere', () => {
    expect(isLate({ status: 'cooking', updatedAt: 0 }, 20 * 60 - 1)).toBe(false);
    expect(isLate({ status: 'cooking', updatedAt: 0 }, 20 * 60)).toBe(true);
    expect(isLate({ status: 'ready', updatedAt: 0 }, 60 * 60)).toBe(false);
  });

  it('never counts below zero minutes', () => {
    expect(minutesSince(100, 40)).toBe(0);
  });

  it('says what cash to expect', () => {
    expect(cashLine({ type: 'delivery', total: 1134, cashBill: 1500 })).toBe('Cash ₱1,134, change for ₱1,500');
    expect(cashLine({ type: 'delivery', total: 864, cashBill: null })).toBe('Cash ₱864, exact amount');
    expect(cashLine({ type: 'pickup', total: 840, cashBill: null })).toBe('Pays at counter ₱840, exact amount');
    expect(cashLine({ type: 'pickup', total: 1000, cashBill: 1000 })).toBe('Pays at counter ₱1,000, exact amount');
  });
});

describe('orders paid online', () => {
  it('tell staff to collect nothing and do not say the pickup was paid at the counter', () => {
    expect(cashLine({ type: 'delivery', total: 1134, cashBill: null, payment: 'online' })).toBe('Paid online ₱1,134. Collect nothing');
    expect(cashLine({ type: 'pickup', total: 640, cashBill: null, payment: 'online' })).toBe('Paid online ₱640. Collect nothing');
    expect(action('ready', 'pickup', 'online')).toBe('Picked up');
    expect(action('ready', 'pickup', 'cash')).toBe('Picked up and paid');
    expect(action('awaiting', 'pickup', 'online')).toBeNull();
  });
});
