// Servings counted by staff. A dish with no count (null) never runs out on its own.
export const LOW_AT = 6; // this many or fewer is "running low"

type Counted = { id: string; name: string; servingsLeft: number | null };

// The first dish an order asks for more of than is left, or undefined
export function shortOf<T extends Counted>(items: { id: string; qty: number }[], dishes: T[]) {
  return dishes.find((d) => d.servingsLeft !== null && items.reduce((sum, i) => sum + (i.id === d.id ? i.qty : 0), 0) > d.servingsLeft);
}
