// Sharing-size order for a table of `g` people, in the order the Home page shows them.
export function suggest(g: number) {
  return [
    { id: 'sinigang', qty: Math.ceil(g / 4) },
    { id: 'belly', qty: Math.floor((g + 1) / 4) },
    { id: 'karekare', qty: Math.floor(g / 5) },
    { id: 'lumpia', qty: Math.ceil(g / 6) },
    { id: 'sinangag', qty: Math.ceil(g / 2) },
    { id: 'flan', qty: Math.ceil(g / 4) },
    { id: 'juice', qty: g },
  ].filter((l) => l.qty > 0);
}
