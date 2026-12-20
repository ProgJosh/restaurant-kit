// Shared by the public menu and the staff menu editor.
export const SECTIONS = [
  { id: 'sabaw', title: 'Sabaw', english: 'soups' },
  { id: 'ulam', title: 'Ulam', english: 'mains' },
  { id: 'ihaw', title: 'Inihaw at pampagana', english: 'grill and starters' },
  { id: 'kanin', title: 'Kanin', english: 'rice' },
  { id: 'matamis', title: 'Matamis at inumin', english: 'sweets and drinks' },
] as const;

export const ALLERGENS = ['Peanut', 'Shrimp', 'Egg', 'Milk', 'Soy'] as const;
export const MAX_DISHES = 100;

export type MenuDish = {
  id: string;
  name: string;
  description: string;
  section: string;
  price: number; // whole pesos
  serves: string;
  image: string | null;
  allergens: string[];
  soldOut: boolean;
  servingsLeft: number | null; // null = not counted
};

export type Menu = {
  staff: string;
  dishes: MenuDish[];
  newOrders: number; // for the sidebar, for one branch
  waiting: number; // reservation requests not yet answered
};

// What has been typed in the edit form and not saved. The price stays text, as the input holds it.
export type Draft = { description?: string; price?: string; serves?: string; allergens?: string[]; servings?: string };
export type Change = Partial<Pick<MenuDish, 'description' | 'price' | 'serves' | 'allergens' | 'servingsLeft'>>;

export const sameAllergens = (a: string[], b: string[]) => a.length === b.length && a.every((x) => b.includes(x));

// Only what differs from the saved dish, so saving never undoes another tablet's change to a different field
export function changedFields(dish: MenuDish, draft: Draft): Change {
  const change: Change = {};
  const description = draft.description?.trim();
  if (description !== undefined && description !== dish.description) change.description = description;
  const serves = draft.serves?.trim();
  if (serves !== undefined && serves !== dish.serves) change.serves = serves;
  if (draft.price !== undefined && Number(draft.price) !== dish.price) change.price = Number(draft.price);
  if (draft.allergens && !sameAllergens(draft.allergens, dish.allergens)) change.allergens = draft.allergens;
  if (draft.servings !== undefined) {
    const left = draft.servings === '' ? null : Number(draft.servings); // blank stops counting
    if (left !== dish.servingsLeft) change.servingsLeft = left;
  }
  return change;
}
