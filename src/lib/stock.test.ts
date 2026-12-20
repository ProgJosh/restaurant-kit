import { describe, expect, it } from 'vitest';
import { shortOf } from './stock';

const dishes = [
  { id: 'karekare', name: 'Kare-kare', servingsLeft: 2 },
  { id: 'kanin', name: 'Plain rice', servingsLeft: null },
];

describe('servings left', () => {
  it('lets an order take what is left, and no more', () => {
    expect(shortOf([{ id: 'karekare', qty: 2 }], dishes)).toBeUndefined();
    expect(shortOf([{ id: 'karekare', qty: 3 }], dishes)?.name).toBe('Kare-kare');
  });

  it('adds up a dish sent on two lines', () => {
    expect(shortOf([{ id: 'karekare', qty: 1 }, { id: 'karekare', qty: 2 }], dishes)?.name).toBe('Kare-kare');
  });

  it('never runs out of a dish nobody counts', () => {
    expect(shortOf([{ id: 'kanin', qty: 30 }], dishes)).toBeUndefined();
  });
});
