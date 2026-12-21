import { useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useStore } from '@nanostores/react';
import type { Dish } from './TablePicker';
import { OrderLines, useOrder } from './Cart';
import { branch, clearCart, lastOrder, orderType } from '../lib/cart';
import { cashChoices, changeFor, cleanMobile, DELIVERY_FEE, peso, type OrderType } from '../lib/orders';
import { NO_TOKEN } from '../lib/turnstile';
import Turnstile from './Turnstile';

type Branch = { id: string; name: string };

const choice = (on: boolean) => `cursor-pointer rounded-control border-[1.5px] font-bold ${on ? 'border-leaf bg-leaf text-capiz' : 'border-field bg-paper text-ink'}`;
const control = 'h-[54px] w-full rounded-control border-[1.5px] border-field bg-paper px-4 text-[17px]';
const submit = 'flex min-h-[58px] w-full cursor-pointer items-center rounded-control bg-salt px-6 text-lg font-bold text-white disabled:cursor-not-allowed disabled:opacity-60';

function Field({ label, wide, ...input }: { label: string; wide?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={`flex flex-col gap-[7px] text-base font-bold ${wide ? 'wide:col-span-2' : ''}`}>
      {label}
      <input {...input} className={`${control} font-normal`} />
    </label>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-3.5 text-[22px] font-bold">{title}</h2>
      {children}
    </section>
  );
}

// `online`: PayMongo is set up, so paying online is offered. `testMode`: its key is a test key, so no real money moves.
export default function Checkout({ dishes, branches, siteKey, online, testMode }: { dishes: Dish[]; branches: Branch[]; siteKey: string; online: boolean; testMode: boolean }) {
  const { type, lines, subtotal, deliveryFee, total, blocked } = useOrder(dishes);
  const saved = useStore(branch);
  const [fields, setFields] = useState({ street: '', barangay: '', city: '', landmark: '', name: '', mobile: '', note: '' });
  const [cashBill, setCashBill] = useState<number | null>(null);
  const [payment, setPayment] = useState<'cash' | 'online'>('cash');
  const [state, setState] = useState<'editing' | 'sending' | 'sent'>('editing');
  const [error, setError] = useState('');
  const [token, setToken] = useState<string | null>(null);
  const [round, setRound] = useState(0);

  const chosen = branches.find((b) => b.id === saved) ?? branches[0]!;
  const bills = cashChoices(total);
  // A bill picked earlier may no longer be offered once the total changes
  const bill = cashBill !== null && bills.includes(cashBill) ? cashBill : null;
  const delivery = type === 'delivery';
  const payOnline = online && payment === 'online';
  const field = (key: keyof typeof fields) => ({
    value: fields[key],
    onChange: (e: { target: { value: string } }) => setFields((f) => ({ ...f, [key]: e.target.value })),
  });

  async function place(event: { preventDefault(): void }) {
    event.preventDefault();
    if (state !== 'editing' || blocked || !lines.length) return;
    const mobile = cleanMobile(fields.mobile);
    if (!/^09\d{9}$/.test(mobile)) return setError('Enter a mobile number like 0917 555 0134');
    if (!token) return setError(NO_TOKEN);
    setError('');
    setState('sending');
    const { name, street, barangay, city, landmark, note } = fields;
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        branchId: chosen.id, type, customer: name, mobile, note, cashBill: payOnline ? null : bill, payment: payOnline ? 'online' : 'cash',
        address: delivery ? { street, barangay, city, landmark } : null,
        items: lines.map((l) => ({ id: l.dish.id, qty: l.qty })),
        turnstile: token,
      }),
    }).catch(() => null);
    const result = (await response?.json().catch(() => null)) as { id?: string; payUrl?: string; error?: string } | null | undefined;
    if (!response?.ok || !result?.id) {
      setState('editing');
      setRound((n) => n + 1); // the token was used up, so fetch a fresh one
      return setError(result?.error ?? 'We could not send your order. Check your connection and try again.');
    }
    lastOrder.set(result.id);
    setState('sent');
    clearCart();
    // An online order goes on to PayMongo's page, which comes back to the tracking page when the customer is done
    window.location.assign(payOnline && result.payUrl ? result.payUrl : `/order/${result.id}`);
  }

  if (state === 'sent') return <p className="text-lg">Order placed. <a href={`/order/${lastOrder.get()}`} className="font-bold underline">Open your tracking page</a></p>;
  if (!lines.length) {
    return (
      <div>
        <p className="mb-6 text-lg">Your order is empty.</p>
        <a href="/menu" className="inline-flex min-h-[52px] items-center rounded-control bg-yolk px-6 text-[17px] font-bold text-ink">See the menu</a>
      </div>
    );
  }

  const alert = (error || blocked) && (
    <p role="alert" className="mb-3 text-[17px] font-bold text-salt">{blocked ? 'Remove the sold-out dish to place your order.' : error}</p>
  );
  const disabled = blocked || state === 'sending';
  const action = state === 'sending' ? (payOnline ? 'Opening payment…' : 'Placing order…') : payOnline ? 'Place order and pay' : 'Place order';

  return (
    <>
      <div className="grid items-start gap-14 wide:grid-cols-[minmax(0,1fr)_clamp(320px,34vw,420px)]">
        <form id="checkout" onSubmit={place} className="flex flex-col gap-11">
          <Section title="How do you want it?">
            <div className="grid gap-2 wide:grid-cols-2">
              {([['delivery', 'Delivery', `${peso(DELIVERY_FEE)}, arrives in 45 to 60 minutes`], ['pickup', 'Pickup', 'Free, ready in 25 minutes']] as [OrderType, string, string][]).map(([value, label, detail]) => (
                <button key={value} type="button" aria-pressed={type === value} onClick={() => orderType.set(value)} className={`min-h-[78px] px-[18px] py-3 text-left text-[19px] ${choice(type === value)}`}>
                  {label}
                  <span className="block pt-0.5 text-base font-medium">{detail}</span>
                </button>
              ))}
            </div>
            <label className="mt-5 flex flex-col gap-[7px] text-base font-bold">
              {delivery ? 'Which branch cooks it?' : 'Which branch will you pick it up from?'}
              <select value={chosen.id} onChange={(e) => branch.set(e.target.value)} className={control}>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
          </Section>

          {delivery && (
            <Section title="Where to?">
              <div className="grid gap-5 wide:grid-cols-2">
                <Field wide label="House number and street" {...field('street')} required minLength={3} maxLength={120} autoComplete="address-line1" />
                <Field label="Barangay" {...field('barangay')} required minLength={2} maxLength={80} autoComplete="address-line2" />
                <Field label="City" {...field('city')} required minLength={2} maxLength={80} autoComplete="address-level2" />
                <Field wide label="Landmark for the rider" {...field('landmark')} maxLength={160} />
              </div>
            </Section>
          )}

          <Section title="Who is it for?">
            <div className="grid gap-5 wide:grid-cols-2">
              <Field label="Name" {...field('name')} required minLength={2} maxLength={80} autoComplete="name" />
              <Field label="Mobile number" type="tel" {...field('mobile')} required maxLength={20} autoComplete="tel" placeholder="0917 555 0134" />
              <Field wide label="Allergies or requests for the kitchen" {...field('note')} maxLength={200} placeholder="No bagoong, shrimp allergy" />
            </div>
          </Section>

          {online && (
            <Section title="How will you pay?">
              <div role="group" aria-label="How you will pay" className="grid gap-2 wide:grid-cols-2">
                {([['cash', delivery ? 'Cash on delivery' : 'Cash at the counter', 'Pay when you receive it'], ['online', 'Pay online', 'GCash or card, on PayMongo’s secure page']] as ['cash' | 'online', string, string][]).map(([value, label, detail]) => (
                  <button key={value} type="button" aria-pressed={payment === value} onClick={() => setPayment(value)} className={`min-h-[78px] px-[18px] py-3 text-left text-[19px] ${choice(payment === value)}`}>
                    {label}
                    <span className="block pt-0.5 text-base font-medium">{detail}</span>
                  </button>
                ))}
              </div>
            </Section>
          )}

          {payOnline ? (
            <section>
              <h2 className="mb-1.5 text-[22px] font-bold">Pay online</h2>
              <p className="text-[17px] text-mute">After you place the order you pay on PayMongo’s page, then come back here to follow it. The kitchen sees your order once the payment goes through.</p>
              {testMode && (
                <p className="mt-3.5 rounded-control bg-[#FCE8B8] px-4 py-3 text-[17px] font-semibold text-ink">
                  This is a sample restaurant and payments are in test mode, so no real money moves. Use the test card 4343 4343 4343 4345 with any future date and any 3 digits.
                </p>
              )}
            </section>
          ) : (
            <section>
              <h2 className="mb-1.5 text-[22px] font-bold">{delivery ? 'Cash on delivery' : 'Cash at the counter'}</h2>
              <p className="mb-3.5 text-[17px] text-mute">Tell us what bill you’re paying with so we can {delivery ? 'bring change' : 'have change ready'}.</p>
              <div role="group" aria-label="Bill you are paying with" className="flex flex-wrap gap-2">
                {[null, ...bills].map((value) => (
                  <button key={value ?? 'exact'} type="button" aria-pressed={bill === value} onClick={() => setCashBill(value)} className={`min-h-[54px] px-5 text-[17px] ${choice(bill === value)}`}>
                    {value === null ? 'Exact amount' : peso(value)}
                  </button>
                ))}
              </div>
            </section>
          )}

          <Turnstile siteKey={siteKey} action="order" round={round} onToken={setToken} />
        </form>

        <aside aria-label="Your order" className="rounded-panel bg-paper p-7 wide:sticky wide:top-5 wide:max-h-[calc(100vh-40px)] wide:overflow-y-auto">
          <h2 className="display mb-2 text-[46px] leading-[.9]">Your order</h2>
          <OrderLines lines={lines} />
          <div aria-live="polite" className="flex flex-col gap-2 pb-[18px] pt-4 text-[17px]">
            <span className="flex justify-between"><span>Food and drinks</span><span>{peso(subtotal)}</span></span>
            <span className="flex justify-between"><span>{delivery ? 'Delivery within 5 km' : 'Pickup'}</span><span>{delivery ? peso(deliveryFee) : 'Free'}</span></span>
            <span className="flex justify-between pt-2 text-2xl font-extrabold"><span>Total</span><span>{peso(total)}</span></span>
            {!payOnline && bill !== null && <span className="flex justify-between text-mute"><span>{delivery ? 'Change to bring' : 'Your change'}</span><span>{peso(changeFor(total, bill))}</span></span>}
          </div>
          <div className="max-wide:hidden">
            {alert}
            <button type="submit" form="checkout" disabled={disabled} className={`${submit} justify-center`}>{action}</button>
          </div>
          <p className="mt-3.5 text-base leading-normal text-mute max-wide:mt-0">The {chosen.name} branch cooks this. {payOnline ? 'You can cancel from your tracking page until you pay.' : 'You can cancel from your tracking page until the kitchen accepts it.'}</p>
        </aside>
      </div>
      <div className="sticky bottom-0 -mx-5 mt-6 bg-capiz px-5 pb-4 pt-3 wide:hidden">
        {alert}
        <button type="submit" form="checkout" disabled={disabled} className={`${submit} justify-between`}><span>{action}</span><span>{peso(total)}</span></button>
      </div>
    </>
  );
}
