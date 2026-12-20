import { describe, expect, it } from 'vitest';
import { changedFields, type MenuDish } from './menu';
import { DishChange, NewDish } from './dish-rules';

const dish: MenuDish = {
  id: 'karekare', name: 'Kare-kare', description: 'Oxtail in peanut sauce', section: 'ulam',
  price: 620, serves: 'Serves 3', image: null, allergens: ['Peanut', 'Shrimp'], soldOut: false,
};
const added = { name: 'Bulalo', section: 'sabaw', description: 'Beef shank soup', price: 520, serves: 'Serves 3', allergens: [] };

describe('unsaved changes', () => {
  it('keeps only what differs from the saved dish', () => {
    expect(changedFields(dish, {})).toEqual({});
    expect(changedFields(dish, { price: '620', serves: 'Serves 3 ', allergens: ['Shrimp', 'Peanut'] })).toEqual({});
    expect(changedFields(dish, { price: '650', allergens: ['Peanut'] })).toEqual({ price: 650, allergens: ['Peanut'] });
  });
});

describe('dish rules', () => {
  it('takes one field on its own and leaves the rest alone', () => {
    expect(DishChange.parse({ soldOut: true })).toEqual({ soldOut: true });
    expect(DishChange.parse({ price: 650 })).toEqual({ price: 650 });
  });

  it('turns away prices that are not whole pesos', () => {
    for (const price of [0, -5, 12.5, 100_001, '620', null]) expect(DishChange.safeParse({ price }).success).toBe(false);
  });

  it('turns away blanks, unknown allergens and changes to nothing', () => {
    expect(DishChange.safeParse({ description: '   ' }).success).toBe(false);
    expect(DishChange.safeParse({ allergens: ['Gluten'] }).success).toBe(false);
    expect(DishChange.safeParse({}).success).toBe(false);
    expect(DishChange.safeParse({ name: 'Renamed' }).success).toBe(false);
  });

  it('lists each allergen once, in menu order', () => {
    expect(DishChange.parse({ allergens: ['Soy', 'Peanut', 'Soy'] })).toEqual({ allergens: ['Peanut', 'Soy'] });
  });

  it('needs a name and a section the public menu shows for a new dish', () => {
    expect(NewDish.safeParse(added).success).toBe(true);
    expect(NewDish.safeParse({ ...added, name: '' }).success).toBe(false);
    expect(NewDish.safeParse({ ...added, section: 'dessert' }).success).toBe(false);
  });
});
