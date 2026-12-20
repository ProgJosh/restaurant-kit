import { useCallback, useEffect, useRef, useState } from 'react';
import StaffShell from './StaffShell';
import usePolling from './usePolling';
import call from './call';
import { dayOf, endOf, hourRange, isLive, openTables, STEPS, suggestTables, type Action, type Booking, type Floor, type Sitting, type Table } from '../../lib/floor';
import { dateParts, minutesFor, startsAt, upcomingDays } from '../../lib/reservations';
import { clock } from '../../lib/tracking';

const BRANCH_KEY = 'staff-branch';
const plain = 'min-h-12 cursor-pointer rounded-control border-[1.5px] border-field bg-paper px-[18px] font-bold text-ink';
const main = 'min-h-12 cursor-pointer rounded-control bg-yolk px-[18px] font-bold text-ink disabled:cursor-not-allowed disabled:opacity-60';

const LOOK = {
  seated: 'border-leaf-2 bg-leaf-2 text-white',
  confirmed: 'border-leaf-2 bg-[#CFE0CF] text-ink',
  requested: 'border-dashed border-ink bg-[#FCE8B8] text-ink',
};
const WORDS = { seated: 'Seated', confirmed: 'Confirmed', requested: 'Waiting for your reply' };

const guestCount = (n: number) => `${n} ${n === 1 ? 'guest' : 'guests'}`;
const shortDay = (date: string) => { const p = dateParts(date); return `${p.weekday} ${p.day} ${p.month}`; };
const sittingNow = (seconds: number): Sitting => (seconds - startsAt(dayOf(seconds), '17:00') < 0 ? 'lunch' : 'dinner');
const allergy = (note: string) => /allerg/i.test(note);

type Act = (booking: Booking, action: Action, tableId?: string) => void;
type Told = { name: string; mobile: string; text: string; message: string };

export default function ReservationsBoard() {
  const [branchId, setBranchId] = useState(() => localStorage.getItem(BRANCH_KEY) ?? '');
  const [floor, setFloor] = useState<Floor | null>(null);
  const [now, setNow] = useState(() => Math.floor(Date.now() / 1000));
  const [chosenDay, setDay] = useState(''); // empty means today, even after midnight
  const [sitting, setSitting] = useState<Sitting>(() => sittingNow(Date.now() / 1000));
  const [panel, setPanel] = useState<'' | 'days' | 'walkin'>('');
  const [selected, setSelected] = useState('');
  const [busy, setBusy] = useState<string[]>([]);
  const [offline, setOffline] = useState('');
  const [failed, setFailed] = useState('');
  const [told, setTold] = useState<Told | null>(null);

  const clockSkew = useRef(0); // the tablet's clock may be wrong
  const changes = useRef(0); // a reply asked for before a change is stale

  const load = useCallback(async () => {
    const asked = changes.current;
    try {
      const data = await call<Floor>(`/api/staff/reservations?branchId=${encodeURIComponent(branchId)}`);
      if (asked !== changes.current) return;
      clockSkew.current = data.now - Date.now() / 1000;
      setNow(data.now);
      setFloor(data);
      setOffline('');
    } catch (error) {
      setNow(Math.floor(Date.now() / 1000 + clockSkew.current));
      setOffline((error as Error).message);
    }
  }, [branchId]);
  const reload = usePolling(load);

  const today = dayOf(now);
  const day = chosenDay || today;
  const bookings = floor?.bookings ?? [];
  const tables = floor?.tables ?? [];
  const branch = floor?.branches.find((b) => b.id === floor.branchId);
  const suggested = suggestTables(tables, bookings, now);
  // Every request still worth answering, on any day, so none is missed. The one waiting longest is on top.
  const requests = bookings.filter((b) => b.status === 'requested' && b.startsAt >= now - 3600).sort((a, b) => a.createdAt - b.createdAt);
  const chosen = bookings.find((b) => b.id === selected);

  const put = (id: string, booking: Booking | null) =>
    setFloor((f) => f && { ...f, bookings: [...f.bookings.filter((b) => b.id !== id), ...(booking ? [booking] : [])] });

  // Change the screen first, then send. If it fails, put it back and say why.
  async function change(id: string, before: Booking | null, after: Booking | null, send: () => Promise<unknown>, what: string) {
    setFailed('');
    setTold(null);
    changes.current += 1;
    setBusy((list) => [...list, id]);
    put(id, after);
    try {
      await send();
      return true;
    } catch (error) {
      put(id, before);
      setFailed(`${what} ${(error as Error).message}.`);
      return false;
    } finally {
      changes.current += 1;
      setBusy((list) => list.filter((x) => x !== id));
      reload();
    }
  }

  const act: Act = async (booking, action, tableId) => {
    const to = STEPS[action][1];
    const after = isLive(to) ? { ...booking, status: to, tableId: tableId ?? booking.tableId } : null;
    if (!after) setSelected('');
    const sent = await change(booking.id, booking, after,
      () => call(`/api/staff/reservations/${booking.id}`, { method: 'POST', body: JSON.stringify({ action, tableId }) }),
      `${booking.name} was not changed.`);
    // The site sends no texts, so offer one ready to send
    if (!sent || !booking.mobile || !['confirm', 'decline', 'cancel'].includes(action)) return;
    const when = `${shortDay(dayOf(booking.startsAt))} at ${clock(booking.startsAt)}`;
    const table = `your table for ${booking.guests} on ${when}`;
    setTold({
      name: booking.name,
      mobile: booking.mobile,
      text: action === 'confirm' ? `${booking.name} is confirmed.` : `${booking.name}’s booking is off.`,
      message: action === 'confirm' ? `Dulang ${branch?.name}: ${table} is confirmed.` : `Dulang ${branch?.name}: sorry, we cannot hold ${table}.`,
    });
  };

  async function seatWalkIn(guests: number, table: Table, name: string) {
    const booking: Booking = { id: crypto.randomUUID(), tableId: table.id, status: 'seated', name: name || 'Walk-in', mobile: '', guests, startsAt: now, minutes: minutesFor(guests), note: '', createdAt: now };
    setPanel('');
    await change(booking.id, null, booking,
      () => call('/api/staff/reservations', { method: 'POST', body: JSON.stringify({ branchId: floor?.branchId, tableId: table.id, guests, name }) }),
      `The walk-in was not seated at ${table.label}.`);
  }

  function pickBranch(id: string) {
    localStorage.setItem(BRANCH_KEY, id);
    setFloor(null);
    setSelected('');
    setFailed('');
    setTold(null);
    setBranchId(id);
  }

  function open(booking: Booking) {
    setDay(dayOf(booking.startsAt) === today ? '' : dayOf(booking.startsAt));
    setSitting(sittingNow(booking.startsAt));
    setSelected(booking.id);
  }

  const parts = dateParts(day);

  return (
    <StaffShell current="Reservations" counts={{ Orders: floor?.newOrders ?? 0, Reservations: requests.length }} staff={floor?.staff ?? ''}>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <h1 className="display text-[46px] leading-[.9]">Reservations</h1>
          {floor && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-2 text-mute">
              <select aria-label="Branch" value={floor.branchId} onChange={(e) => pickBranch(e.target.value)} className="min-h-11 rounded-control border-[1.5px] border-field bg-paper px-3 font-bold text-ink">
                {floor.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <span>{parts.long}, {parts.day} {parts.longMonth}, {sitting}</span>
            </p>
          )}
        </div>
        {floor && (
          <div className="flex flex-wrap gap-2">
            <div role="group" aria-label="Sitting" className="flex gap-1">
              {(['lunch', 'dinner'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={sitting === s} onClick={() => setSitting(s)} className={`${plain} ${sitting === s ? '!border-leaf !bg-leaf !text-capiz' : ''}`}>{s === 'lunch' ? 'Lunch' : 'Dinner'}</button>
              ))}
            </div>
            <button type="button" aria-expanded={panel === 'days'} onClick={() => setPanel(panel === 'days' ? '' : 'days')} className={plain}>Change day</button>
            <button type="button" aria-expanded={panel === 'walkin'} onClick={() => { setPanel(panel === 'walkin' ? '' : 'walkin'); setDay(''); setSitting(sittingNow(now)); }} className={main}>Add a walk-in</button>
          </div>
        )}
      </div>

      {panel === 'days' && (
        <div role="group" aria-label="Day" className="mb-4 flex flex-wrap gap-2">
          {upcomingDays(now).map(({ date, closed }) => (
            <button key={date} type="button" aria-pressed={day === date} onClick={() => { setDay(date === today ? '' : date); setSelected(''); setPanel(''); }} className={`${plain} ${day === date ? '!border-leaf !bg-leaf !text-capiz' : ''}`}>
              {date === today ? 'Today' : shortDay(date)}{closed && ', closed'}
            </button>
          ))}
        </div>
      )}
      {panel === 'walkin' && floor && <WalkIn tables={tables} bookings={bookings} suggested={suggested} now={now} onSeat={seatWalkIn} />}

      <div aria-live="assertive">
        {failed && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{failed}</p>}
        {offline && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{offline}. This screen may be out of date. Still trying; reload the page if this stays.</p>}
      </div>
      <div aria-live="polite">
        {told && (
          <p className="mb-3 flex flex-wrap items-center gap-x-3 rounded-[14px] bg-paper px-4 py-2">
            <strong>{told.text}</strong>
            <a href={`sms:${told.mobile}?body=${encodeURIComponent(told.message)}`} className="inline-flex min-h-11 items-center font-bold underline">Text {told.mobile}</a>
          </p>
        )}
      </div>

      {!floor ? (
        !offline && <p className="text-mute">Loading reservations…</p>
      ) : (
        <div className="grid items-start gap-4 wide:grid-cols-[minmax(0,1fr)_320px]">
          <Timeline tables={tables} bookings={bookings.filter((b) => dayOf(b.startsAt) === day)} suggested={suggested} day={day} sitting={sitting} now={now} selected={selected} onSelect={setSelected} />
          <div className="flex min-w-0 flex-col gap-4">
            {chosen && <Details key={chosen.id} booking={chosen} tables={tables} bookings={bookings} suggested={suggested} now={now} busy={busy.includes(chosen.id)} onAct={act} onClose={() => setSelected('')} />}
            <section className="rounded-[14px] bg-salt px-[22px] pb-2.5 pt-[22px] text-white">
              <h2 className="pb-2.5 text-xl font-bold">{requests.length ? `${requests.length} ${requests.length === 1 ? 'request' : 'requests'} to answer` : 'No requests to answer'}</h2>
              {requests.map((r) => (
                <div key={r.id} className="flex flex-col gap-3 border-t border-white/40 py-4 leading-[1.45]">
                  <div>
                    <button type="button" onClick={() => open(r)} className="min-h-11 cursor-pointer text-left text-lg font-bold underline">{r.name}, {guestCount(r.guests)}</button>
                    <p>{dayOf(r.startsAt) !== day && `${shortDay(dayOf(r.startsAt))}, `}{clock(r.startsAt)}</p>
                    <p className={`break-words ${allergy(r.note) ? 'mt-1 rounded-lg bg-[#FCE8B8] px-2.5 py-2 font-semibold text-ink' : ''}`}>{r.note || 'No requests'}</p>
                    <a href={`tel:${r.mobile}`} className="inline-flex min-h-11 items-center underline">{r.mobile}</a>
                  </div>
                  <Answer booking={r} tables={tables} bookings={bookings} suggested={suggested} now={now} busy={busy.includes(r.id)} onAct={act} onSalt />
                </div>
              ))}
            </section>
          </div>
        </div>
      )}
    </StaffShell>
  );
}

type Shared = { tables: Table[]; bookings: Booking[]; suggested: Map<string, Table | null>; now: number };

// A button for something that cannot be undone: the first tap asks, the second does it
function Sure({ label, onSure, disabled, className }: { label: string; onSure: () => void; disabled: boolean; className: string }) {
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 4000);
    return () => clearTimeout(timer);
  }, [asking]);
  return <button type="button" disabled={disabled} onClick={() => (asking ? onSure() : setAsking(true))} className={className}>{asking ? `Tap again to ${label.toLowerCase()}` : label}</button>;
}

// Choose a table and confirm, or decline
function Answer({ booking, tables, bookings, suggested, now, busy, onAct, onSalt }: Shared & { booking: Booking; busy: boolean; onAct: Act; onSalt?: boolean }) {
  const [picked, setPicked] = useState('');
  const open = openTables(tables, bookings, booking, now);
  const table = open.find((t) => t.id === picked) ?? open.find((t) => t.id === suggested.get(booking.id)?.id) ?? open[0];
  const button = 'min-h-[46px] flex-1 cursor-pointer rounded-control px-2 font-bold disabled:cursor-not-allowed disabled:opacity-60';
  return (
    <div className="flex flex-col gap-2">
      {table ? (
        <label className="flex items-center gap-2 font-bold">
          Table
          <select value={table.id} onChange={(e) => setPicked(e.target.value)} className="min-h-11 flex-1 rounded-control border-[1.5px] border-field bg-paper px-3 text-ink">
            {open.map((t) => <option key={t.id} value={t.id}>{t.label}, {t.seats} seats</option>)}
          </select>
        </label>
      ) : (
        <p className="font-bold">No table is free for them then.</p>
      )}
      <div className="flex gap-2">
        <button type="button" disabled={busy || !table} onClick={() => onAct(booking, 'confirm', table!.id)} className={`${button} ${onSalt ? 'bg-white text-ink' : 'bg-yolk text-ink'}`}>Confirm</button>
        <Sure label="Decline" disabled={busy} onSure={() => onAct(booking, 'decline')} className={`${button} border-[1.5px] ${onSalt ? 'border-white text-white' : 'border-field text-ink'}`} />
      </div>
    </div>
  );
}

// The booking tapped on the timeline
function Details({ booking, busy, onAct, onClose, ...shared }: Shared & { booking: Booking; busy: boolean; onAct: Act; onClose: () => void }) {
  const table = shared.tables.find((t) => t.id === booking.tableId) ?? shared.suggested.get(booking.id);
  const arriving = dayOf(booking.startsAt) === dayOf(shared.now);
  const button = 'min-h-[46px] cursor-pointer rounded-control px-4 font-bold disabled:opacity-60';
  return (
    <section aria-label="Booking" className="flex flex-col gap-3 rounded-[14px] bg-paper p-[22px] leading-[1.45]">
      <div className="flex items-start justify-between gap-3">
        <h2 className="min-w-0 break-words text-xl font-bold">{booking.name}</h2>
        <button type="button" onClick={onClose} className="min-h-11 cursor-pointer font-bold underline">Close</button>
      </div>
      <p>
        <strong>{WORDS[booking.status]}</strong><br />
        {guestCount(booking.guests)}, {shortDay(dayOf(booking.startsAt))}, {clock(booking.startsAt)} to {clock(endOf(booking))}<br />
        {table ? `${table.label}, ${table.seats} seats` : 'No table yet'}
      </p>
      {booking.note && <p className="break-words rounded-lg bg-[#FCE8B8] px-2.5 py-2 font-semibold">{booking.note}</p>}
      {booking.mobile && <a href={`tel:${booking.mobile}`} className="inline-flex min-h-11 items-center self-start font-bold underline">{booking.mobile}</a>}
      {booking.status === 'requested' && <Answer booking={booking} busy={busy} onAct={onAct} {...shared} />}
      {booking.status === 'confirmed' && (
        <div className="flex flex-col gap-2">
          {arriving && <button type="button" disabled={busy} onClick={() => onAct(booking, 'seat')} className={`${button} bg-yolk`}>Seat them</button>}
          {arriving && <Sure label="Mark no-show" disabled={busy} onSure={() => onAct(booking, 'no_show')} className={`${button} bg-[#E1E7DD]`} />}
          <Sure label="Cancel booking" disabled={busy} onSure={() => onAct(booking, 'cancel')} className={`${button} border-[1.5px] border-field`} />
        </div>
      )}
      {booking.status === 'seated' && <button type="button" disabled={busy} onClick={() => onAct(booking, 'finish')} className={`${button} bg-yolk`}>They have left</button>}
    </section>
  );
}

function WalkIn({ tables, bookings, suggested, now, onSeat }: Shared & { onSeat: (guests: number, table: Table, name: string) => void }) {
  const [guests, setGuests] = useState(2);
  const [picked, setPicked] = useState('');
  const [name, setName] = useState('');
  const slot = { startsAt: now, minutes: minutesFor(guests), guests };
  // Tables a request is hoping for go to the end of the list
  const wanted = new Set(bookings
    .filter((b) => b.status === 'requested' && b.startsAt < endOf(slot) && now < endOf(b))
    .map((b) => suggested.get(b.id)?.id));
  const open = openTables(tables, bookings, slot, now).sort((a, b) => Number(wanted.has(a.id)) - Number(wanted.has(b.id)) || a.seats - b.seats);
  const table = open.find((t) => t.id === picked) ?? open[0];
  const largest = Math.max(1, ...tables.map((t) => t.seats));
  const field = 'min-h-12 rounded-control border-[1.5px] border-field bg-capiz px-3 font-normal';
  return (
    <form aria-label="Walk-in" onSubmit={(e) => { e.preventDefault(); if (table) onSeat(guests, table, name.trim()); }} className="mb-4 flex flex-wrap items-end gap-3 rounded-[14px] bg-paper p-4">
      <label className="flex flex-col gap-1.5 font-bold">
        Guests
        <select value={guests} onChange={(e) => setGuests(Number(e.target.value))} className={field}>
          {Array.from({ length: largest }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 font-bold">
        Table
        <select value={table?.id ?? ''} disabled={!table} onChange={(e) => setPicked(e.target.value)} className={field}>
          {!table && <option value="">None free for {minutesFor(guests)} minutes</option>}
          {open.map((t) => <option key={t.id} value={t.id}>{t.label}, {t.seats} seats{wanted.has(t.id) ? ', wanted by a request' : ''}</option>)}
        </select>
      </label>
      <label className="flex min-w-40 flex-1 flex-col gap-1.5 font-bold">
        Name, if you want one
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={field} />
      </label>
      <button type="submit" disabled={!table} className={main}>Seat them</button>
    </form>
  );
}

function Timeline({ tables, bookings, suggested, day, sitting, now, selected, onSelect }: Omit<Shared, 'bookings'> & { bookings: Booking[]; day: string; sitting: Sitting; selected: string; onSelect: (id: string) => void }) {
  const midnight = startsAt(day, '00:00');
  const { from, to } = hourRange(sitting, midnight, bookings);
  const first = midnight + from * 3600;
  const span = (to - from) * 3600;
  const percent = (seconds: number) => Math.min(100, Math.max(0, ((seconds - first) / span) * 100));
  const tableOf = (b: Booking) => (b.status === 'requested' ? suggested.get(b.id)?.id ?? null : b.tableId);
  const rows: { id: string | null; label: string; detail: string }[] = tables.map((t) => ({ id: t.id, label: t.label, detail: `${t.seats} seats` }));
  if (bookings.some((b) => !tableOf(b))) rows.push({ id: null, label: 'No table', detail: 'fully booked' });
  const showNow = day === dayOf(now) && now >= first && now <= first + span;

  // On narrow screens the timeline scrolls: open it where the action is, not at its first hour
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    const chosen = bookings.find((b) => b.id === selected);
    const target = chosen?.startsAt ?? (showNow ? now : bookings.map((b) => b.startsAt).filter((s) => s >= first).sort((a, b) => a - b)[0] ?? first);
    const at = (percent(target) / 100) * (box.scrollWidth - 110); // pixels from the first hour
    const inView = at >= box.scrollLeft && at <= box.scrollLeft + box.clientWidth - 200;
    if (!(chosen && inView)) box.scrollLeft = at - 24;
  }, [day, sitting, selected]); // not on every refresh, so it stays where staff leave it

  return (
    <section aria-label="Timeline" className="min-w-0 rounded-[14px] bg-paper px-6 py-[22px]">
      {!tables.length && <p className="text-mute">This branch has no tables set up yet.</p>}
      <div ref={scroller} className="overflow-x-auto">
        <div className="min-w-[700px]">
          <div className="grid grid-cols-[110px_1fr] items-end pb-2 text-[15px] text-mute">
            <span className="sticky left-0 z-10 bg-paper">Table</span>
            <div className="grid" style={{ gridTemplateColumns: `repeat(${to - from}, minmax(0, 1fr))` }}>
              {Array.from({ length: to - from }, (_, i) => <span key={i}>{((from + i + 11) % 12) + 1} {from + i < 12 ? 'am' : 'pm'}</span>)}
            </div>
          </div>
          <div className="relative">
            {rows.map((row) => (
              <div key={row.id ?? 'none'} className="grid min-h-16 grid-cols-[110px_1fr] border-t border-line">
                <span className="sticky left-0 z-10 flex flex-col justify-center bg-paper text-[17px] font-bold leading-tight">{row.label}<span className="text-[15px] font-medium text-mute">{row.detail}</span></span>
                <div className="relative" style={{ background: `repeating-linear-gradient(90deg, var(--color-line) 0 1px, transparent 1px ${100 / (to - from)}%)` }}>
                  {bookings.filter((b) => tableOf(b) === row.id).map((b) => {
                    const left = percent(b.startsAt);
                    const width = percent(b.status === 'seated' ? Math.max(endOf(b), Math.min(now, first + span)) : endOf(b)) - left;
                    if (width <= 0) return null;
                    const time = clock(b.startsAt).replace(/ [ap]m$/, '');
                    return (
                      <button key={b.id} type="button" aria-pressed={selected === b.id} aria-label={`${b.name}, ${guestCount(b.guests)}, ${clock(b.startsAt)}, ${WORDS[b.status]}`} onClick={() => onSelect(b.id)}
                        style={{ left: `${left}%`, width: `calc(${width}% - 4px)` }}
                        className={`absolute inset-y-1.5 cursor-pointer overflow-hidden whitespace-nowrap rounded-lg border-[1.5px] px-2.5 text-left text-[15px] leading-[1.3] ${LOOK[b.status]} ${selected === b.id ? 'ring-[3px] ring-ink' : ''}`}>
                        <strong className="block truncate">{b.name}</strong>
                        <span className="block truncate">{guestCount(b.guests)}, {time}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            {showNow && <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 border-l-2 border-salt" style={{ left: `calc(110px + (100% - 110px) * ${percent(now) / 100})` }} />}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-5 pt-4 text-[15px] text-mute">
        {(['seated', 'confirmed', 'requested'] as const).map((s) => (
          <span key={s} className="flex items-center gap-2"><span className={`size-[18px] rounded-[5px] border-[1.5px] ${LOOK[s]}`} />{WORDS[s]}</span>
        ))}
        {showNow && <span className="flex items-center gap-2"><span className="h-[18px] w-0.5 bg-salt" />Now, {clock(now)}</span>}
      </div>
    </section>
  );
}
