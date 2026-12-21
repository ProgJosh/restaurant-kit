import { useEffect, useState } from 'react';
import { cleanMobile } from '../lib/orders';
import { dateParts, MAX_GUESTS, SITTINGS, startsAt } from '../lib/reservations';
import { clock } from '../lib/tracking';
import { NO_TOKEN } from '../lib/turnstile';
import Turnstile from './Turnstile';

type Branch = { id: string; name: string; phone: string };
type Day = { date: string; closed: boolean };
type Slot = { time: string; full: boolean };
type Props = { branches: Branch[]; days: Day[]; initial: { branch: string; day: string; time: string; guests: number }; siteKey: string };

const choice = (on: boolean) =>
  `cursor-pointer rounded-control border-[1.5px] font-bold disabled:cursor-not-allowed disabled:border-line disabled:bg-transparent disabled:text-[#5F6F65] ${on ? 'border-leaf bg-leaf text-capiz' : 'border-field bg-paper text-ink'}`;
const control = 'h-[54px] w-full rounded-control border-[1.5px] border-field bg-paper px-4 text-[17px] font-normal';
const submit = 'flex min-h-[58px] w-full cursor-pointer items-center rounded-control bg-yolk px-6 text-lg font-bold text-ink disabled:cursor-not-allowed disabled:opacity-60';
const heading = 'mb-3.5 text-[22px] font-bold';
const label = (time: string) => clock(startsAt('2026-01-01', time)); // "19:00" to "7:00 pm"

export default function ReservationPicker({ branches, days, initial, siteKey }: Props) {
  const [branchId, setBranch] = useState(initial.branch);
  const [guests, setGuests] = useState(initial.guests);
  const [date, setDate] = useState(initial.day);
  const [picked, setPicked] = useState(initial.time);
  const [fields, setFields] = useState({ name: '', mobile: '', note: '' });
  const [times, setTimes] = useState<Slot[] | 'loading' | 'failed'>('loading');
  const [reload, setReload] = useState(0);
  const [state, setState] = useState<'editing' | 'sending' | 'sent'>('editing');
  const [error, setError] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setTimes('loading');
    fetch(`/api/reservations?${new URLSearchParams({ branchId, date, guests: String(guests) })}`, { signal: abort.signal })
      .then(async (r) => (r.ok ? setTimes(((await r.json()) as { times: Slot[] }).times) : setTimes('failed')))
      .catch(() => { if (!abort.signal.aborted) setTimes('failed'); });
    return () => abort.abort();
  }, [branchId, date, guests, reload]);

  // An error is about the choice that was sent, so changing the choice clears it
  useEffect(() => setError(''), [branchId, date, guests, picked]);

  const branch = branches.find((b) => b.id === branchId) ?? branches[0]!;
  const day = dateParts(date);
  // The picked time counts only while it is open for the current branch, day and party
  const time = Array.isArray(times) && times.some((t) => t.time === picked && !t.full) ? picked : null;
  const summary = <>{day.long}, {day.day} {day.longMonth}<br />{guests} {guests === 1 ? 'guest' : 'guests'}<br />Dulang {branch.name}</>;
  const field = (key: keyof typeof fields) => ({
    value: fields[key],
    onChange: (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value })),
  });

  async function request(event: { preventDefault(): void }) {
    event.preventDefault();
    if (state !== 'editing' || !time) return;
    const mobile = cleanMobile(fields.mobile);
    if (!/^09\d{9}$/.test(mobile)) return setError('Enter a mobile number like 0917 555 0134');
    if (!token) return setError(NO_TOKEN);
    setError('');
    setState('sending');
    const response = await fetch('/api/reservations', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ branchId, date, time, guests, name: fields.name, mobile, note: fields.note, turnstile: token }),
    }).catch(() => null);
    if (response?.status === 201) return setState('sent');
    const result = (await response?.json().catch(() => null)) as { error?: string } | null | undefined;
    setState('editing');
    setRound((n) => n + 1); // the token was used up, so fetch a fresh one
    setError(result?.error ?? 'We could not send your request. Check your connection and try again.');
    if (response?.status === 409) setReload((n) => n + 1); // show what is free now
  }

  if (state === 'sent') {
    return (
      <div role="status" className="max-w-[560px] rounded-panel bg-salt p-8 text-white">
        <h2 className="display mb-6 text-[64px] leading-[.86] wide:text-[84px]">Request sent</h2>
        <p className="text-[21px] font-semibold leading-[1.4]">{label(picked)}<br />{summary}</p>
        <p className="mt-6 text-base leading-normal">The table is not booked until the branch confirms by text, usually within 15 minutes. To change or cancel, call {branch.phone}.</p>
        <button type="button" className={`${submit} mt-6 justify-center`} onClick={() => { setState('editing'); setPicked(''); setReload((n) => n + 1); }}>Make another request</button>
      </div>
    );
  }

  const alert = error && <p role="alert" className="text-[17px] font-bold">{error}</p>;
  const disabled = !time || state === 'sending';
  const action = state === 'sending' ? 'Sending…' : 'Request this table';

  return (
    <>
      <div className="grid items-start gap-14 wide:grid-cols-[minmax(0,1fr)_clamp(300px,28vw,400px)]">
        <div className="@container flex min-w-0 flex-col gap-11">
          <div className="grid gap-8 @min-[55rem]:grid-cols-2">
            <section>
              <h2 className={heading}>Branch</h2>
              <div role="group" aria-label="Branch" className="flex gap-2">
                {branches.map((b) => (
                  <button key={b.id} type="button" aria-pressed={b.id === branchId} onClick={() => setBranch(b.id)} className={`h-[54px] flex-1 text-[17px] ${choice(b.id === branchId)}`}>{b.name}</button>
                ))}
              </div>
            </section>
            <section>
              <h2 className={heading}>Guests</h2>
              <div role="group" aria-label="Guests" className="flex flex-wrap gap-1.5">
                {Array.from({ length: MAX_GUESTS }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button" aria-pressed={n === guests} aria-label={`${n} ${n === 1 ? 'guest' : 'guests'}`} onClick={() => setGuests(n)} className={`h-[54px] w-12 text-lg ${choice(n === guests)}`}>{n}</button>
                ))}
              </div>
            </section>
          </div>

          <section>
            <h2 className={heading}>Day</h2>
            <div role="group" aria-label="Day" className="grid grid-cols-3 gap-2 @min-[26rem]:grid-cols-4 @min-[36rem]:grid-cols-7">
              {days.map((d) => {
                const p = dateParts(d.date);
                return (
                  <button key={d.date} type="button" disabled={d.closed} aria-pressed={d.date === date} onClick={() => setDate(d.date)}
                    aria-label={`${p.long} ${p.day} ${p.longMonth}${d.closed ? ', closed' : ''}`}
                    className={`flex min-h-[84px] flex-col items-center justify-center gap-0.5 text-[15px] ${choice(d.date === date)}`}>
                    <span className="font-medium">{p.weekday}</span>
                    <span className="text-2xl leading-[1.1]">{p.day}</span>
                    <span className="text-sm font-medium">{d.closed ? 'Closed' : p.month}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-busy={times === 'loading'}>
            <h2 className={heading}>Time</h2>
            {times === 'loading' && <p className="text-[17px] text-mute">Checking free tables…</p>}
            {times === 'failed' && (
              <p className="text-[17px]">We could not check the times. <button type="button" className="cursor-pointer font-bold underline" onClick={() => setReload((n) => n + 1)}>Try again</button></p>
            )}
            {Array.isArray(times) && (times.length === 0 ? (
              <p className="text-[17px]">No times are left on this day. Please pick another.</p>
            ) : (
              <>
                {SITTINGS.map((sitting) => {
                  const slots = times.filter((t) => sitting.times.includes(t.time));
                  return slots.length > 0 && (
                    <div key={sitting.name} className="grid items-start gap-x-4 gap-y-2 py-2 wide:grid-cols-[80px_1fr]">
                      <span className="text-[17px] text-mute wide:pt-3.5">{sitting.name}</span>
                      <div role="group" aria-label={sitting.name} className="flex flex-wrap gap-2">
                        {slots.map((t) => (
                          <button key={t.time} type="button" disabled={t.full} aria-pressed={t.time === time} onClick={() => setPicked(t.time)}
                            aria-label={t.full ? `${label(t.time)}, full` : undefined}
                            className={`h-[52px] min-w-[92px] text-base ${t.full ? 'line-through' : ''} ${choice(t.time === time)}`}>
                            {label(t.time)}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
                {times.some((t) => t.full) && (
                  <p className="mt-3 text-base text-mute">
                    Crossed-out times are full. <a href={`tel:${branch.phone.replaceAll(' ', '')}`} className="font-bold underline">Call the branch</a> to join the waiting list.
                  </p>
                )}
              </>
            ))}
          </section>

          <section>
            <h2 className={heading}>Your details</h2>
            <form id="reserve" onSubmit={request} className="grid gap-5 wide:grid-cols-2">
              <label className="flex flex-col gap-[7px] text-base font-bold">Name
                <input {...field('name')} required minLength={2} maxLength={80} autoComplete="name" className={control} />
              </label>
              <label className="flex flex-col gap-[7px] text-base font-bold">Mobile number
                <input {...field('mobile')} type="tel" required maxLength={20} autoComplete="tel" placeholder="0917 000 0000" className={control} />
              </label>
              <label className="flex flex-col gap-[7px] text-base font-bold wide:col-span-2">Anything we should prepare?
                <input {...field('note')} maxLength={200} placeholder="High chair, birthday, peanut allergy" className={control} />
              </label>
              <Turnstile siteKey={siteKey} action="reserve" round={round} onToken={setToken} />
            </form>
          </section>
        </div>

        <aside aria-label="Your reservation" className="flex flex-col gap-[26px] rounded-panel bg-salt px-8 pb-7 pt-8 text-white wide:sticky wide:top-5">
          <div aria-live="polite" className="flex flex-col gap-[26px]">
            <p className="display text-[64px] leading-[.82] wide:text-[84px]">{time ? label(time) : 'Pick a time'}</p>
            <p className="text-[21px] font-semibold leading-[1.4]">{summary}</p>
          </div>
          <div className="flex flex-col gap-3 max-wide:hidden">
            {alert}
            <button type="submit" form="reserve" disabled={disabled} className={`${submit} justify-center`}>{action}</button>
          </div>
          <p className="text-base leading-normal">The branch confirms by text, usually within 15 minutes. We hold tables for 15 minutes past the hour you picked.</p>
        </aside>
      </div>
      <div className="sticky bottom-0 -mx-5 mt-6 bg-salt px-5 pb-4 pt-3 text-white wide:hidden">
        {alert && <div className="mb-3">{alert}</div>}
        <button type="submit" form="reserve" disabled={disabled} className={`${submit} justify-between`}>
          <span>{action}</span><span>{time ? `${day.weekday} ${day.day}, ${label(time)}` : 'Pick a time'}</span>
        </button>
      </div>
    </>
  );
}
