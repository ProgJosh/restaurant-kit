import { useCallback, useRef, useState, type ReactNode } from 'react';
import StaffShell from './StaffShell';
import OrderSwitches from './OrderSwitches';
import TextGuest from './TextGuest';
import useChime from './useChime';
import usePolling from './usePolling';
import call from './call';
import { minutesSince } from '../../lib/board';
import { allergy, dayOf, guestCount, isLive, shortDay, suggestTables, toldGuest, type Booking, type Table, type Told } from '../../lib/floor';
import { peso } from '../../lib/orders';
import { dateParts, startsAt } from '../../lib/reservations';
import { clock } from '../../lib/tracking';
import { salesTable, seatsBooked, sittingOf, waitingOnYou, type LowDish, type NewOrder, type Today } from '../../lib/today';

const BRANCH_KEY = 'staff-branch';
const panel = 'rounded-[14px] bg-paper px-6 py-[22px]';
const answer = 'min-h-[46px] flex-none cursor-pointer rounded-control bg-white px-4 font-bold text-ink';

export default function TodayBoard() {
  const [branchId, setBranchId] = useState(() => localStorage.getItem(BRANCH_KEY) ?? '');
  const [data, setData] = useState<Today | null>(null);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [hidden, setHidden] = useState<string[]>([]); // answered on screen, not yet by the server
  const [picked, setPicked] = useState(''); // the half hour tapped on the chart
  const [offline, setOffline] = useState('');
  const [failed, setFailed] = useState('');
  const [told, setTold] = useState<Told | null>(null);
  const { ready: soundReady, play, unlock } = useChime();

  const clockSkew = useRef(0); // the tablet's clock may be wrong
  const changes = useRef(0); // a reply asked for before a change is stale
  const seen = useRef<{ branchId: string; ids: Set<string> } | null>(null);

  const load = useCallback(async () => {
    const asked = changes.current;
    try {
      const next = await call<Today>(`/api/staff/today?branchId=${encodeURIComponent(branchId)}`);
      if (asked !== changes.current) return;
      clockSkew.current = next.now - Date.now() / 1000;
      setNow(next.now);
      const known = seen.current?.branchId === next.branchId ? seen.current.ids : null;
      if (known && next.orders.some((o) => !known.has(o.id))) play();
      seen.current = { branchId: next.branchId, ids: new Set([...(known ?? []), ...next.orders.map((o) => o.id)]) };
      setData(next);
      setOffline('');
    } catch (error) {
      setNow(Math.floor(Date.now() / 1000 + clockSkew.current));
      setOffline((error as Error).message);
    }
  }, [branchId, play]);
  const reload = usePolling(load);

  const branch = data?.branches.find((b) => b.id === data.branchId);
  const day = dayOf(now);
  const live = (data?.bookings ?? []).filter((b): b is Booking => isLive(b.status));
  const suggested = suggestTables(data?.tables ?? [], live, now);
  const orders = (data?.orders ?? []).filter((o) => !hidden.includes(o.id));
  const waiting = waitingOnYou(orders, live.filter((b) => !hidden.includes(b.id)), now);
  const low = (data?.low ?? []).filter((d) => !hidden.includes(d.id));

  // Change the screen first, then send. If it fails, put the row back and say what failed.
  async function send(id: string, request: () => Promise<unknown>, done: (d: Today) => Today, what: string) {
    setFailed('');
    setTold(null);
    changes.current += 1;
    setHidden((list) => [...list, id]);
    let sent = false;
    try {
      await request();
      setData((d) => d && done(d));
      sent = true;
    } catch (error) {
      setFailed(`${what} ${(error as Error).message}.`);
    }
    changes.current += 1;
    setHidden((list) => list.filter((x) => x !== id));
    reload();
    return sent;
  }

  const accept = (order: NewOrder) => send(
    order.id,
    () => call(`/api/staff/orders/${order.id}/next`, { method: 'POST', body: JSON.stringify({ from: 'new' }) }),
    (d) => ({ ...d, orders: d.orders.filter((o) => o.id !== order.id) }),
    `DL-${order.number} was not accepted.`,
  );

  async function confirm(booking: Booking, table: Table) {
    const sent = await send(
      booking.id,
      () => call(`/api/staff/reservations/${booking.id}`, { method: 'POST', body: JSON.stringify({ action: 'confirm', tableId: table.id }) }),
      (d) => ({ ...d, bookings: d.bookings.map((b) => (b.id === booking.id ? { ...b, status: 'confirmed', tableId: table.id } : b)) }),
      `${booking.name} was not confirmed.`,
    );
    if (sent) setTold(toldGuest(booking, 'confirm', branch?.name ?? '', window.location.origin));
  }

  const soldOut = (dish: LowDish) => send(
    dish.id,
    () => call(`/api/staff/dishes/${dish.id}`, { method: 'PATCH', body: JSON.stringify({ soldOut: true }) }),
    (d) => ({ ...d, low: d.low.filter((x) => x.id !== dish.id) }),
    `${dish.name} was not marked sold out.`,
  );

  async function setAccepting(acceptingOrders: boolean) {
    if (!branch) return;
    const show = (value: boolean) => setData((d) => d && { ...d, branches: d.branches.map((x) => (x.id === branch.id ? { ...x, acceptingOrders: value } : x)) });
    setFailed('');
    changes.current += 1;
    show(acceptingOrders);
    try {
      await call(`/api/staff/branches/${branch.id}`, { method: 'PATCH', body: JSON.stringify({ acceptingOrders }) });
    } catch (error) {
      show(!acceptingOrders);
      setFailed(`Online ordering was not changed. ${(error as Error).message}.`);
    }
    changes.current += 1;
    reload();
  }

  function pickBranch(id: string) {
    localStorage.setItem(BRANCH_KEY, id);
    setData(null);
    setFailed('');
    setTold(null);
    setPicked('');
    setBranchId(id);
  }

  const parts = dateParts(day);

  return (
    <StaffShell current="Today" counts={{ Orders: orders.length, Reservations: waiting.length - orders.length }} staff={data?.staff ?? ''}>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <h1 className="display text-[46px] leading-[.9]">Today</h1>
          {data && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2 text-mute">
              <select aria-label="Branch" value={data.branchId} onChange={(e) => pickBranch(e.target.value)} className="min-h-11 rounded-control border-[1.5px] border-field bg-paper px-3 font-bold text-ink">
                {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <span>{parts.long}, {parts.day} {parts.longMonth}, {clock(now)}</span>
            </p>
          )}
        </div>
        <OrderSwitches soundReady={soundReady} onSound={unlock} accepting={branch?.acceptingOrders} onAccepting={setAccepting} />
      </div>

      <div aria-live="assertive">
        {failed && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{failed}</p>}
        {offline && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{offline}. This screen may be out of date. Still trying; reload the page if this stays.</p>}
      </div>
      <TextGuest told={told} />

      {!data ? (
        !offline && <p className="text-mute">Loading today…</p>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.75fr)_minmax(260px,1fr)]">
          {/* What needs an answer is on the right when there is room, and first when there is not */}
          <div className="flex min-w-0 flex-col gap-4 lg:order-2">
            <section aria-label="Waiting on you" className="rounded-[14px] bg-salt px-6 pb-3 pt-[22px] text-white">
              <h2 className="pb-2 text-xl font-bold">{waiting.length ? `${waiting.length} waiting on you` : 'Nothing waiting on you'}</h2>
              {waiting.map((w) => {
                if (w.kind === 'order') {
                  const { order } = w;
                  return (
                    <Row key={order.id} title={`${order.type === 'delivery' ? 'Delivery' : 'Pickup'} DL-${order.number}`} note={order.note}
                      detail={`${order.items.map((i) => `${i.qty} ${i.name}`).join(', ')}. ${minutesSince(order.createdAt, now)} min`}>
                      <button type="button" aria-label={`Accept DL-${order.number}`} onClick={() => accept(order)} className={answer}>Accept</button>
                    </Row>
                  );
                }
                const { booking } = w;
                const table = suggested.get(booking.id);
                const today = dayOf(booking.startsAt) === day;
                const when = today ? ` at ${clock(booking.startsAt)}` : `, ${shortDay(dayOf(booking.startsAt))} at ${clock(booking.startsAt)}`;
                return (
                  <Row key={booking.id} title={`Table for ${booking.guests}${when}`} note={booking.note}
                    detail={`${booking.name}. ${table ? `${table.label}, ${table.seats} seats` : 'No table free'}`}>
                    {table
                      ? <button type="button" aria-label={`Confirm ${booking.name}, ${guestCount(booking.guests)}, at ${table.label}`} onClick={() => confirm(booking, table)} className={answer}>Confirm</button>
                      : <a href="/staff/reservations" className={`${answer} inline-flex items-center`}>Open</a>}
                  </Row>
                );
              })}
            </section>

            <section aria-label="Running low" className="rounded-[14px] bg-paper px-6 pb-2.5 pt-[22px]">
              <h2 className="pb-2 text-xl font-bold">Running low</h2>
              {!low.length && <p className="border-t border-line py-3 text-mute">Nothing is running low. To watch a dish here, type its servings left on the <a href="/staff/menu" className="font-bold underline">Menu</a> screen.</p>}
              {low.map((dish) => (
                <div key={dish.id} className="flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 border-t border-line py-3">
                  <span className="min-w-32 flex-1">
                    <strong className="block break-words text-[17px]">{dish.name}</strong>
                    <span className="text-mute">{dish.servingsLeft} {dish.servingsLeft === 1 ? 'serving' : 'servings'} left</span>
                  </span>
                  <button type="button" aria-label={`Mark ${dish.name} sold out`} onClick={() => soldOut(dish)} className="min-h-[46px] flex-none cursor-pointer rounded-control border-[1.5px] border-field bg-paper px-3.5 font-bold">Mark sold out</button>
                </div>
              ))}
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-4">
            <Seats data={data} now={now} picked={picked} onPick={setPicked} />
            <Sales data={data} />
          </div>
        </div>
      )}
    </StaffShell>
  );
}

function Row({ title, detail, note, children }: { title: string; detail: string; note: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3.5 border-t border-white/40 py-3.5 leading-[1.4]">
      <span className="min-w-0 break-words">
        <strong className="block text-[17px]">{title}</strong>
        {detail}
        {note && <span className={`mt-1 block ${allergy(note) ? 'rounded-lg bg-[#FCE8B8] px-2.5 py-1.5 font-semibold text-ink' : ''}`}>{note}</span>}
      </span>
      {children}
    </div>
  );
}

function Seats({ data, now, picked, onPick }: { data: Today; now: number; picked: string; onPick: (time: string) => void }) {
  const day = dayOf(now);
  const sitting = sittingOf(day, now);
  const slots = seatsBooked(day, sitting.times, data.bookings, now);
  const capacity = data.tables.reduce((n, t) => n + t.seats, 0);
  // Until one is tapped, the busiest half hour is the one spelled out
  const chosen = slots.find((s) => s.time === picked) ?? slots.reduce((best, s) => (s.seats > best.seats ? s : best));
  const at = (time: string) => clock(startsAt(day, time));
  const columns = { gridTemplateColumns: `repeat(${slots.length}, minmax(0, 1fr))` };

  return (
    <section aria-label="Seats booked" className={panel}>
      <div className="flex flex-wrap justify-between gap-2 pb-5">
        <h2 className="text-xl font-bold">{sitting.name === 'Lunch' ? 'Seats booked at lunch' : 'Seats booked tonight'}</h2>
        {capacity > 0 && <span className="text-mute" aria-live="polite">{at(chosen.time)}: {chosen.seats} booked, {Math.max(0, capacity - chosen.seats)} free</span>}
      </div>
      {!capacity ? (
        <p className="text-mute">This branch has no tables set up yet.</p>
      ) : (
        <>
          <div className="relative h-[210px] border-b border-field">
            <span className="absolute left-0 top-0 text-sm leading-4 text-mute">{capacity} seats, full house</span>
            <div className="absolute inset-x-0 bottom-0 top-5 border-t border-field">
              <div className="grid h-full grid-rows-[100%] gap-2.5" style={columns}>
                {slots.map((s) => (
                  <button key={s.time} type="button" aria-pressed={s.time === chosen.time} aria-label={`${at(s.time)}, ${s.seats} of ${capacity} seats`} onClick={() => onPick(s.time)} className="flex h-full cursor-pointer items-end justify-center">
                    <span className={`w-11 max-w-[80%] rounded-t ${s.time === chosen.time ? 'bg-salt' : 'bg-leaf-2'}`} style={{ height: `${Math.min(100, (s.seats / capacity) * 100)}%` }} />
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div aria-hidden="true" className="grid gap-2.5 pt-2 text-center text-sm text-mute" style={columns}>
            {slots.map((s) => <span key={s.time} className={s.time === chosen.time ? 'font-extrabold text-ink underline' : ''}>{at(s.time).replace(/ [ap]m$/, '')}</span>)}
          </div>
        </>
      )}
    </section>
  );
}

function Sales({ data }: { data: Today }) {
  const { rows, total } = salesTable(data.sales);
  const head = 'border-b border-line pb-2.5 pr-3 text-[15px] font-semibold text-mute';
  const cell = 'border-b border-line py-3.5 pr-3 whitespace-nowrap';
  return (
    <section aria-label="Sales so far" className={panel}>
      <h2 className="text-xl font-bold">Sales so far</h2>
      <p className="pb-[18px] pt-1 text-mute">Online orders paid today. Dine-in bills are not recorded here.</p>
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-[17px]">
          <thead>
            <tr>
              <th scope="col" className={`${head} w-[34%] text-left`}>Channel</th>
              <th scope="col" className={`${head} w-[16%] text-right`}>Bills</th>
              <th scope="col" className={`${head} w-[24%] text-right`}>Sales</th>
              <th scope="col" className={`${head} w-[26%] text-right`}>Average bill</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.type}>
                <th scope="row" className={`${cell} text-left`}>{r.name}</th>
                <td className={`${cell} text-right`}>{r.bills}</td>
                <td className={`${cell} text-right`}>{peso(r.sales)}</td>
                <td className={`${cell} text-right`}>{peso(r.average)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="font-extrabold">
              <th scope="row" className="pr-3 pt-3.5 text-left">Total</th>
              <td className="pr-3 pt-3.5 text-right">{total.bills}</td>
              <td className="pr-3 pt-3.5 text-right">{peso(total.sales)}</td>
              <td className="pr-3 pt-3.5 text-right">{peso(total.average)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  );
}
