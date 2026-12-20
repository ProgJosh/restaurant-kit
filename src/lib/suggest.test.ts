import { expect, test } from 'vitest';
import { suggest } from './suggest';

const qty = (g: number) => Object.fromEntries(suggest(g).map((l) => [l.id, l.qty]));

test('suggestion for four', () => {
  expect(qty(4)).toEqual({ sinigang: 1, belly: 1, lumpia: 1, sinangag: 2, flan: 1, juice: 4 });
});

test('kare-kare joins at five, and nothing is listed with zero', () => {
  expect(qty(5).karekare).toBe(1);
  expect(qty(2).belly).toBeUndefined();
});
