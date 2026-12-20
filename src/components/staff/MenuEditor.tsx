import { useCallback, useRef, useState } from 'react';
import StaffShell from './StaffShell';
import usePolling from './usePolling';
import call from './call';
import { ALLERGENS, changedFields, sameAllergens, SECTIONS, type Draft, type Menu, type MenuDish } from '../../lib/menu';
import { peso } from '../../lib/orders';

const BRANCH_KEY = 'staff-branch'; // picked on the Orders or Reservations screen
const EMPTY = { name: '', section: '', description: '', price: '', serves: '', allergens: [] as string[] };
type NewValues = typeof EMPTY;

const field = 'w-full rounded-control border-[1.5px] border-field bg-white px-3.5';
const label = 'flex flex-col gap-1.5 text-[15px] font-bold';
const primary = 'min-h-[52px] cursor-pointer rounded-control bg-salt px-4 text-[17px] font-bold text-white disabled:cursor-not-allowed disabled:opacity-60';
const head = 'border-b border-line pb-2.5 text-[15px] font-semibold text-mute';
const sectionName = (id: string) => SECTIONS.find((s) => s.id === id)?.title ?? id;

export default function MenuEditor() {
  const [branchId] = useState(() => localStorage.getItem(BRANCH_KEY) ?? '');
  const [menu, setMenu] = useState<Menu | null>(null);
  const [selected, setSelected] = useState('');
  const [drafts, setDrafts] = useState<Record<string, Draft>>({}); // kept per dish, so tapping another row loses nothing
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<NewValues>(EMPTY);
  const [busy, setBusy] = useState<string[]>([]);
  const [saved, setSaved] = useState('');
  const [offline, setOffline] = useState('');
  const [failed, setFailed] = useState('');

  const changes = useRef(0); // a reply asked for before a change is stale
  const pending = useRef(0); // and so is one that arrives while a change is still being sent
  const panel = useRef<HTMLElement>(null);

  const load = useCallback(async () => {
    const asked = changes.current;
    try {
      const data = await call<Menu>(`/api/staff/dishes?branchId=${encodeURIComponent(branchId)}`);
      setOffline('');
      if (asked === changes.current && !pending.current) setMenu(data);
    } catch (error) {
      setOffline((error as Error).message);
    }
  }, [branchId]);
  const reload = usePolling(load);

  const dishes = menu?.dishes ?? [];
  const current = dishes.find((d) => d.id === selected) ?? dishes[0];

  const setDishes = (change: (list: MenuDish[]) => MenuDish[]) => setMenu((m) => m && { ...m, dishes: change(m.dishes) });
  const put = (id: string, part: Partial<MenuDish>) => setDishes((list) => list.map((d) => (d.id === id ? { ...d, ...part } : d)));

  // Change the screen first, then send. If it fails, put it back and say why.
  async function send<T>(key: string, apply: () => void, undo: () => void, request: () => Promise<T>, what: string) {
    setFailed('');
    setSaved('');
    changes.current += 1;
    pending.current += 1;
    setBusy((list) => [...list, key]);
    apply();
    try {
      return await request();
    } catch (error) {
      undo();
      setFailed(`${what} ${(error as Error).message}.`);
      return null;
    } finally {
      changes.current += 1;
      pending.current -= 1;
      setBusy((list) => list.filter((x) => x !== key));
      reload();
    }
  }

  const patch = (id: string, body: Partial<MenuDish>) => () => call<MenuDish>(`/api/staff/dishes/${id}`, { method: 'PATCH', body: JSON.stringify(body) });

  function toggle(dish: MenuDish) {
    const soldOut = !dish.soldOut;
    send(`sale:${dish.id}`, () => put(dish.id, { soldOut }), () => put(dish.id, { soldOut: dish.soldOut }), patch(dish.id, { soldOut }), `${dish.name} was not changed.`);
  }

  async function save(dish: MenuDish) {
    const change = changedFields(dish, drafts[dish.id] ?? {});
    if (!Object.keys(change).length) return;
    const before = Object.fromEntries(Object.keys(change).map((key) => [key, dish[key as keyof MenuDish]]));
    const result = await send(dish.id, () => put(dish.id, change), () => put(dish.id, before), patch(dish.id, change), `${dish.name} was not saved.`);
    if (!result) return; // what was typed stays in the form
    put(dish.id, result);
    setDrafts(({ [dish.id]: _, ...rest }) => rest);
    setSaved(dish.id);
  }

  async function add() {
    const values = { ...added, price: Number(added.price) };
    const id = `new-${crypto.randomUUID()}`; // stands in until the server has made the dish
    const result = await send(
      id,
      () => { setDishes((list) => [...list, { ...values, id, image: null, soldOut: false, servingsLeft: null }]); setAdding(false); setSelected(id); },
      () => { setDishes((list) => list.filter((d) => d.id !== id)); setAdding(true); setSelected(''); },
      () => call<MenuDish>('/api/staff/dishes', { method: 'POST', body: JSON.stringify(values) }),
      `${added.name.trim()} was not added.`,
    );
    if (!result) return;
    setDishes((list) => [...list.filter((d) => d.id !== id && d.id !== result.id), result]);
    setSelected((now) => (now === id ? result.id : now));
    setAdded(EMPTY);
    setSaved(result.id);
  }

  // On a narrow screen the form sits below the list, so bring it into view
  const showPanel = () => requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));

  function open(id: string) {
    setSelected(id);
    setAdding(false);
    setSaved('');
    showPanel();
  }

  function edit(dish: MenuDish, part: Draft) {
    setSaved('');
    setDrafts((all) => {
      const next: Draft = { ...all[dish.id], ...part };
      // A field put back to what is saved is no longer a change
      if (next.description === dish.description) delete next.description;
      if (next.serves === dish.serves) delete next.serves;
      if (next.price === String(dish.price)) delete next.price;
      if (next.servings === String(dish.servingsLeft ?? '')) delete next.servings;
      if (next.allergens && sameAllergens(next.allergens, dish.allergens)) delete next.allergens;
      return { ...all, [dish.id]: next };
    });
  }

  return (
    <StaffShell current="Menu" counts={{ Orders: menu?.newOrders ?? 0, Reservations: menu?.waiting ?? 0 }} staff={menu?.staff ?? ''}>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <h1 className="display text-[46px] leading-[.9]">Menu</h1>
          {menu && <p className="mt-2 text-mute">{dishes.length} {dishes.length === 1 ? 'dish' : 'dishes'}, changes go live as soon as you save</p>}
        </div>
        {menu && (
          <button type="button" aria-expanded={adding} onClick={() => { setAdding(true); setSaved(''); showPanel(); }} className="min-h-12 cursor-pointer rounded-control bg-yolk px-5 font-bold">Add a dish</button>
        )}
      </div>

      <div aria-live="assertive">
        {failed && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{failed}</p>}
        {offline && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{offline}. This screen may be out of date. Still trying; reload the page if this stays.</p>}
      </div>

      {!menu ? (
        !offline && <p className="text-mute">Loading the menu…</p>
      ) : (
        <div className="grid items-start gap-4 wide:grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_380px]">
          <section aria-label="Dishes" className="min-w-0 rounded-[14px] bg-paper px-4 pb-2 pt-[22px] xl:px-6">
            {!dishes.length && <p className="pb-4 text-mute">No dishes yet. Add the first one.</p>}
            <div className="overflow-x-auto">
              <table className="w-full border-separate border-spacing-0">
                <thead>
                  <tr>
                    <th scope="col" className={`${head} pr-3 text-left`}>Dish</th>
                    <th scope="col" className={`${head} pr-3 text-left max-xl:hidden`}>Section</th>
                    <th scope="col" className={`${head} pr-3 text-right`}>Price</th>
                    <th scope="col" className={`${head} pr-2 text-right`}>Online</th>
                  </tr>
                </thead>
                <tbody>
                  {dishes.map((dish) => {
                    const chosen = !adding && dish.id === current?.id;
                    const cell = `border-b border-line ${chosen ? 'bg-[#E1E7DD]' : ''}`;
                    const unsaved = Object.keys(changedFields(dish, drafts[dish.id] ?? {})).length > 0;
                    return (
                      <tr key={dish.id}>
                        <th scope="row" className={`${cell} text-left`}>
                          <button type="button" aria-pressed={chosen} onClick={() => open(dish.id)} className="flex min-h-[68px] w-full cursor-pointer items-center gap-3.5 py-2 pl-2 pr-3 text-left text-[17px] font-bold">
                            <Photo dish={dish} className="size-[50px] flex-none rounded-lg max-sm:hidden" />
                            <span className="min-w-0">
                              {dish.name}
                              {unsaved && <span className="block text-[15px] font-semibold text-salt">Not saved yet</span>}
                            </span>
                          </button>
                        </th>
                        <td className={`${cell} py-2 pr-3 text-mute max-xl:hidden`}>{sectionName(dish.section)}</td>
                        <td className={`${cell} whitespace-nowrap py-2 pr-3 text-right font-semibold`}>{peso(dish.price)}</td>
                        <td className={`${cell} py-2 pr-2`}>
                          <button type="button" aria-pressed={!dish.soldOut} aria-label={`${dish.name} on sale`} disabled={busy.includes(`sale:${dish.id}`) || dish.id.startsWith('new-')} onClick={() => toggle(dish)} className="ml-auto flex min-h-11 cursor-pointer items-center gap-2.5 whitespace-nowrap font-semibold disabled:cursor-wait">
                            <span>{dish.soldOut ? 'Sold out' : 'On sale'}</span>
                            <span aria-hidden="true" className={`relative block h-6 w-10 flex-none rounded-full ${dish.soldOut ? 'bg-field' : 'bg-leaf-2'}`}>
                              <span className={`absolute top-[3px] size-[18px] rounded-full bg-white ${dish.soldOut ? 'left-[3px]' : 'left-[19px]'}`} />
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <aside ref={panel} aria-label={adding ? 'New dish' : 'Edit dish'} className="min-w-0 overflow-hidden rounded-[14px] bg-paper">
            {adding ? (
              <AddForm values={added} onChange={(part) => setAdded((v) => ({ ...v, ...part }))} onAdd={add} onClose={() => setAdding(false)} />
            ) : current && (
              <EditForm
                key={current.id}
                dish={current}
                draft={drafts[current.id] ?? {}}
                saving={busy.includes(current.id)}
                saved={saved === current.id}
                onChange={(part) => edit(current, part)}
                onSave={() => save(current)}
              />
            )}
          </aside>
        </div>
      )}
    </StaffShell>
  );
}

function Photo({ dish, className }: { dish: MenuDish; className: string }) {
  return dish.image
    ? <img src={`/images/${dish.image}`} alt="" className={`object-cover ${className}`} />
    : <span aria-hidden="true" className={`block bg-[#E1E7DD] ${className}`} />;
}

const submit = (run: () => void) => (e: { preventDefault(): void }) => {
  e.preventDefault();
  run();
};

type Values = { description: string; price: string; serves: string; allergens: string[] };

// The fields both forms share
function Fields({ values, onChange }: { values: Values; onChange: (part: Partial<Values>) => void }) {
  return (
    <>
      <label className={label}>
        Description
        <textarea required rows={3} maxLength={300} value={values.description} onChange={(e) => onChange({ description: e.target.value })} className={`${field} resize-y py-3 text-base font-normal leading-[1.45]`} />
      </label>
      <div className="grid grid-cols-2 gap-3.5 wide:max-xl:grid-cols-1">
        <label className={label}>
          Price in pesos
          <input required type="number" inputMode="numeric" min={1} max={100000} step={1} value={values.price} onChange={(e) => onChange({ price: e.target.value })} className={`${field} h-[50px] text-[17px] font-normal`} />
        </label>
        <label className={label}>
          Serving size
          <input required maxLength={40} value={values.serves} onChange={(e) => onChange({ serves: e.target.value })} className={`${field} h-[50px] text-[17px] font-normal`} />
        </label>
      </div>
      <fieldset>
        <legend className="pb-2 text-[15px] font-bold">Allergens shown to customers</legend>
        <div className="flex flex-wrap gap-2">
          {ALLERGENS.map((a) => {
            const on = values.allergens.includes(a);
            return (
              <button key={a} type="button" aria-pressed={on} onClick={() => onChange({ allergens: ALLERGENS.filter((x) => (x === a ? !on : values.allergens.includes(x))) })} className={`min-h-11 cursor-pointer rounded-control border-[1.5px] px-3.5 font-semibold ${on ? 'border-leaf bg-leaf text-capiz' : 'border-field bg-paper'}`}>
                {on && <span aria-hidden="true">✓ </span>}{a}
              </button>
            );
          })}
        </div>
      </fieldset>
    </>
  );
}

function EditForm({ dish, draft, saving, saved, onChange, onSave }: { dish: MenuDish; draft: Draft; saving: boolean; saved: boolean; onChange: (part: Draft) => void; onSave: () => void }) {
  const changed = Object.keys(changedFields(dish, draft)).length > 0;
  return (
    <>
      {dish.image && <Photo dish={dish} className="h-[220px] w-full" />}
      <form onSubmit={submit(onSave)} className="px-[22px] py-6">
        <fieldset disabled={saving} className="flex min-w-0 flex-col gap-[18px]">
          <h2 className="break-words text-xl font-bold">Edit {dish.name}</h2>
          <Fields
            values={{ description: draft.description ?? dish.description, price: draft.price ?? String(dish.price), serves: draft.serves ?? dish.serves, allergens: draft.allergens ?? dish.allergens }}
            onChange={onChange}
          />
          <label className={label}>
            Servings left
            <input type="number" inputMode="numeric" min={0} max={999} step={1} placeholder="Not counted" value={draft.servings ?? dish.servingsLeft ?? ''} onChange={(e) => onChange({ servings: e.target.value })} className={`${field} h-[50px] text-[17px] font-normal`} />
            <span className="font-normal text-mute">Online orders count it down, and the dish shows as sold out at 0. Take off dine-in servings here. Leave blank to stop counting.</span>
          </label>
          <button type="submit" disabled={!changed} className={primary}>{saving ? 'Saving…' : 'Save changes'}</button>
        </fieldset>
        <p aria-live="polite" className="pt-2 font-semibold text-leaf-2">{saved && 'Saved. Customers see it now.'}</p>
      </form>
    </>
  );
}

function AddForm({ values, onChange, onAdd, onClose }: { values: NewValues; onChange: (part: Partial<NewValues>) => void; onAdd: () => void; onClose: () => void }) {
  return (
    <form onSubmit={submit(onAdd)} className="flex flex-col gap-[18px] px-[22px] py-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Add a dish</h2>
        <button type="button" onClick={onClose} className="min-h-11 cursor-pointer font-bold underline">Close</button>
      </div>
      <label className={label}>
        Name
        <input required maxLength={60} value={values.name} onChange={(e) => onChange({ name: e.target.value })} className={`${field} h-[50px] text-[17px] font-normal`} />
      </label>
      <label className={label}>
        Section
        <select required value={values.section} onChange={(e) => onChange({ section: e.target.value })} className={`${field} h-[50px] text-[17px] font-normal`}>
          <option value="" disabled>Pick a section</option>
          {SECTIONS.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
      </label>
      <Fields values={values} onChange={onChange} />
      <p className="text-[15px] text-mute">It goes on sale as soon as you add it, without a photo.</p>
      <button type="submit" className={primary}>Add to the menu</button>
    </form>
  );
}
