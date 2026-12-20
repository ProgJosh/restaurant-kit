import { useCallback, useRef, useState } from 'react';
import StaffShell from './StaffShell';
import useChime from './useChime';
import usePolling from './usePolling';
import call from './call';
import { action, cashLine, COLUMNS, isLate, minutesSince, type Board, type OpenStatus, type Ticket } from '../../lib/board';
import { nextStatus, type Status } from '../../lib/orders';

const BRANCH_KEY = 'staff-branch';

export default function OrdersBoard() {
  const [branchId, setBranchId] = useState(() => localStorage.getItem(BRANCH_KEY) ?? '');
  const [board, setBoard] = useState<Board | null>(null);
  const [now, setNow] = useState(() => Date.now() / 1000);
  const [moving, setMoving] = useState<Record<string, Status>>({}); // shown before the server answers
  const [offline, setOffline] = useState('');
  const [failed, setFailed] = useState('');
  const { ready: soundReady, play, unlock } = useChime();

  const clockSkew = useRef(0); // the tablet's clock may be wrong, so ages follow the server
  const changes = useRef(0); // a reply asked for before a change is stale
  const seen = useRef<{ branchId: string; ids: Set<string> } | null>(null);

  const load = useCallback(async () => {
    const asked = changes.current;
    try {
      const data = await call<Board>(`/api/staff/board?branchId=${encodeURIComponent(branchId)}`);
      if (asked !== changes.current) return;
      clockSkew.current = data.now - Date.now() / 1000;
      setNow(data.now);
      const known = seen.current?.branchId === data.branchId ? seen.current.ids : null;
      if (known && data.orders.some((o) => o.status === 'new' && !known.has(o.id))) play();
      seen.current = { branchId: data.branchId, ids: new Set([...(known ?? []), ...data.orders.map((o) => o.id)]) };
      setBoard(data);
      setOffline('');
    } catch (error) {
      setNow(Date.now() / 1000 + clockSkew.current); // ages keep counting while offline
      setOffline((error as Error).message);
    }
  }, [branchId, play]);

  const reload = usePolling(load);

  const branch = board?.branches.find((b) => b.id === board.branchId);
  const tickets = (board?.orders ?? []).map((o) => ({ ...o, status: (moving[o.id] ?? o.status) as Status })).filter((o) => o.status !== 'done');
  const newCount = tickets.filter((o) => o.status === 'new').length;

  async function move(ticket: Ticket) {
    const to = nextStatus(ticket.status, ticket.type);
    if (!to || ticket.id in moving) return;
    setFailed('');
    changes.current += 1;
    setMoving((m) => ({ ...m, [ticket.id]: to }));
    try {
      await call(`/api/staff/orders/${ticket.id}/next`, { method: 'POST', body: JSON.stringify({ from: ticket.status }) });
      const updatedAt = Date.now() / 1000 + clockSkew.current;
      setBoard((b) => b && { ...b, orders: b.orders.map((o) => (o.id === ticket.id ? { ...o, status: to as OpenStatus, updatedAt } : o)) });
    } catch (error) {
      setFailed(`DL-${ticket.number} was not moved. ${(error as Error).message}.`);
    }
    changes.current += 1;
    setMoving(({ [ticket.id]: _, ...rest }) => rest);
    reload();
  }

  async function setAccepting(acceptingOrders: boolean) {
    if (!branch) return;
    const show = (value: boolean) => setBoard((b) => b && { ...b, branches: b.branches.map((x) => (x.id === branch.id ? { ...x, acceptingOrders: value } : x)) });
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
    setBoard(null);
    setFailed('');
    setBranchId(id);
  }

  return (
    <StaffShell current="Orders" counts={{ Orders: newCount, Reservations: board?.waiting ?? 0 }} staff={board?.staff ?? ''}>
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6">
        <div>
          <h1 className="display text-[46px] leading-[.9]">Orders</h1>
          {board && (
            <p className="mt-2 flex flex-wrap items-center gap-x-2 text-mute">
              <select aria-label="Branch" value={board.branchId} onChange={(e) => pickBranch(e.target.value)} className="min-h-11 rounded-control border-[1.5px] border-field bg-paper px-3 font-bold text-ink">
                {board.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
              <span>{tickets.length} open {tickets.length === 1 ? 'order' : 'orders'}</span>
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {!soundReady && (
            <button type="button" onClick={unlock} className="min-h-12 cursor-pointer rounded-control bg-yolk px-4 font-bold">Turn on new-order sound</button>
          )}
          {branch && (
            <button type="button" aria-pressed={branch.acceptingOrders} onClick={() => setAccepting(!branch.acceptingOrders)} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-control border-[1.5px] border-field bg-paper px-4 font-bold">
              <span aria-hidden="true" className={`relative block h-6 w-10 rounded-full ${branch.acceptingOrders ? 'bg-leaf-2' : 'bg-field'}`}>
                <span className={`absolute top-[3px] size-[18px] rounded-full bg-white ${branch.acceptingOrders ? 'left-[19px]' : 'left-[3px]'}`} />
              </span>
              {branch.acceptingOrders ? 'Taking online orders' : 'Online orders are off'}
            </button>
          )}
        </div>
      </div>

      <div aria-live="assertive">
        {failed && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{failed}</p>}
        {offline && <p className="mb-3 rounded-[14px] bg-salt px-4 py-3 font-bold text-white">{offline}. This board may be out of date. Still trying; reload the page if this stays.</p>}
      </div>

      {!board ? (
        !offline && <p className="text-mute">Loading orders…</p>
      ) : (
        <div className="overflow-x-auto p-1.5">
          <div className="grid grid-cols-[repeat(4,290px)] items-start gap-3.5 wide:grid-cols-4">
            {COLUMNS.map(({ status, title, empty }) => {
              const inColumn = tickets.filter((t) => t.status === status) as Ticket[];
              return (
                <section key={status} aria-label={title} className="min-w-0">
                  <div className="flex items-baseline justify-between px-1 pb-3 text-lg font-bold">
                    <h2>{title}</h2><span className="text-mute">{inColumn.length}</span>
                  </div>
                  <div className="flex min-h-[120px] flex-col gap-2.5">
                    {inColumn.length === 0 && <p className="px-1 text-mute">{empty}</p>}
                    {inColumn.map((t) => <TicketCard key={t.id} ticket={t} now={now} busy={t.id in moving} onMove={() => move(t)} />)}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}
    </StaffShell>
  );
}

function TicketCard({ ticket, now, busy, onMove }: { ticket: Ticket; now: number; busy: boolean; onMove: () => void }) {
  const delivery = ticket.type === 'delivery';
  const late = isLate(ticket, now);
  const { address } = ticket;
  return (
    <article className="rounded-xl bg-paper leading-[1.45]">
      <div className={`flex justify-between gap-2 rounded-t-xl px-4 py-2.5 font-bold ${delivery ? 'bg-leaf text-capiz' : 'bg-[#DCE3D8]'}`}>
        <span>DL-{ticket.number}</span><span>{delivery ? 'Delivery' : 'Pickup'}</span>
      </div>
      <div className="flex flex-col gap-2.5 px-4 pb-4 pt-3.5">
        <span className="flex flex-wrap justify-between gap-x-2">
          <strong className="min-w-0 break-words">{ticket.customer}</strong>
          <span className={`whitespace-nowrap font-semibold ${late ? 'text-salt' : 'text-mute'}`}>{minutesSince(ticket.createdAt, now)} min{late && ', late'}</span>
        </span>
        <ul>{ticket.items.map((i, n) => <li key={n}>{i.qty} {i.name}</li>)}</ul>
        {ticket.note && <p className="break-words rounded-lg bg-[#FCE8B8] px-2.5 py-2 font-semibold">{ticket.note}</p>}
        <span className="text-mute">{cashLine(ticket)}</span>
        <details className="break-words">
          <summary className="flex min-h-11 cursor-pointer items-center font-bold underline">{delivery ? 'Address and number' : 'Mobile number'}</summary>
          {address && <p>{address.street}, {address.barangay}, {address.city}{address.landmark && `. ${address.landmark}`}</p>}
          <a href={`tel:${ticket.mobile}`} className="inline-flex min-h-11 items-center font-bold underline">{ticket.mobile}</a>
        </details>
        <button type="button" disabled={busy} onClick={onMove} className={`min-h-[46px] cursor-pointer rounded-control font-bold disabled:opacity-60 ${ticket.status === 'new' ? 'bg-yolk' : 'bg-[#E1E7DD]'}`}>
          {action(ticket.status, ticket.type)}
        </button>
      </div>
    </article>
  );
}
