// What the staff dish routes accept. Kept apart from menu.ts so zod stays out of the browser bundle.
import { z } from 'zod';
import { ALLERGENS, SECTIONS } from './menu';

const text = (min: number, max: number, message: string) => z.string({ message }).trim().min(min, message).max(max, message);
const PRICE = 'Enter the price in whole pesos';

const fields = {
  description: text(3, 300, 'Describe the dish in 300 characters or fewer'),
  price: z.number({ message: PRICE }).int(PRICE).min(1, PRICE).max(100_000, PRICE),
  serves: text(1, 40, 'Say the serving size in 40 characters or fewer'),
  allergens: z.array(z.enum(ALLERGENS), { message: 'Pick allergens from the list' }).transform((list) => ALLERGENS.filter((a) => list.includes(a))),
};

const COUNT = 'Enter the servings left as a whole number up to 999';
const servingsLeft = z.number({ message: COUNT }).int(COUNT).min(0, COUNT).max(999, COUNT).nullable();

export const DishChange = z.object({ ...fields, soldOut: z.boolean(), servingsLeft }).partial()
  .refine((change) => Object.keys(change).length > 0, { message: 'Nothing to change' });

export const NewDish = z.object({
  ...fields,
  name: text(2, 60, 'Name the dish in 60 characters or fewer'),
  section: z.enum(SECTIONS.map((s) => s.id), { message: 'Pick a section' }),
});
