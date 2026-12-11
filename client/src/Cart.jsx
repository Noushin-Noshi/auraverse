import { useState, useEffect } from 'react';
import { api } from './api.js';
import Addresses from './Addresses.jsx';
import { Empty } from './ui.jsx';

const METHODS = [['COD', 'Cash on delivery', '💵'], ['bKash', 'bKash', '🩷'], ['Nagad', 'Nagad', '🧡'], ['Card', 'Card', '💳']];

export default function Cart({ ctx }) {
  const [items, setItems] = useState([]), [addr, setAddr] = useState(null), [code, setCode] = useState(''), [cp, setCp] = useState(null);
  const [S, setS] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [loaded, setLoaded] = useState(false);
  const [method, setMethod] = useState('COD'), [ref, setRef] = useState(''), [from, setFrom] = useState('');

  const load = () => api('/cart').then(r => { setItems(r); setLoaded(true); ctx.refresh(); });
  useEffect(() => { load(); api('/settings').then(setS).catch(() => {}); }, []);

  const fee = +S.delivery_fee || 0;
  const sub = items.reduce((s, i) => s + i.price * i.qty, 0);
  const disc = cp ? cp.discount : 0;
  const total = items.length ? sub + fee - disc : 0;
  const stores = [...new Set(items.map(i => i.store))];

  // a payment method can be chosen only when the shop has set it up
  const ready = m => m === 'COD' || (m === 'bKash' && S.bkash_number) || (m === 'Nagad' && S.nagad_number) || (m === 'Card' && S.card_enabled);
  const manual = method === 'bKash' || method === 'Nagad';
  const num = manual ? S[method.toLowerCase() + '_number'] : '';
  const kind = manual ? (S[method.toLowerCase() + '_type'] || 'Personal') : '';
  const payOk = !manual || (ref.trim().length >= 6 && /^01\d{9}$/.test(from.trim()));

  const setQty = (i, q) => api('/cart/' + i.product_id, 'PUT', { qty: q }).then(() => { setCp(null); load(); });
  const remove = i => api('/cart/' + i.product_id, 'DELETE').then(() => { setCp(null); load(); });
  const apply = async () => {
    try { setCp(await api('/coupons/check', 'POST', { code })); setErr(''); }
    catch (e) { setCp(null); setErr(e.message); }
  };
  const place = async () => {
    setBusy(true); setErr('');
    try {
      const r = await api('/orders', 'POST', { address_id: addr, coupon: cp ? cp.code : '', payment: { method, ref: ref.trim(), from: from.trim() } });
      if (r.gateway_url) { window.location.href = r.gateway_url; return; }
      ctx.refresh();
      ctx.flash(manual ? 'Order placed ✓ We will confirm your payment soon.' : `Order placed ✓ Total BDT ${r.total}`);
      ctx.go('orders');
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };

  if (loaded && !items.length) {
    return (
      <div className="page">
        <Empty icon="🛍" title="Your cart is empty" text="Add something lovely to get started.">
          <button className="btn mt-3" onClick={() => ctx.go('shop')}>Browse products</button>
        </Empty>
      </div>
    );
  }

  return (
    <div className="page">
      <h1 className="h-sec mb-6">Your cart</h1>
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
        <div className="space-y-4">
          {stores.map(st => (
            <div key={st} className="card">
              <p className="mb-1 text-xs font-semibold uppercase tracking-widest text-plum-500">Sold by {st}</p>
              {items.filter(i => i.store === st).map(i => (
                <div key={i.product_id} className="flex flex-wrap items-center gap-3 border-t border-plum-50 py-3 first:border-0">
                  <img src={i.image} alt="" className="h-16 w-16 rounded-2xl object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-plum-900">{i.name}</p>
                    <p className="text-xs text-plum-700/70">BDT {i.price} each</p>
                  </div>
                  <div className="flex items-center gap-2 rounded-full bg-plum-50 px-1 py-1">
                    <button className="grid h-7 w-7 place-items-center rounded-full bg-white text-plum-700 shadow disabled:opacity-40" onClick={() => setQty(i, i.qty - 1)} disabled={i.qty <= 1}>−</button>
                    <span className="w-5 text-center text-sm font-semibold">{i.qty}</span>
                    <button className="grid h-7 w-7 place-items-center rounded-full bg-white text-plum-700 shadow disabled:opacity-40" onClick={() => setQty(i, i.qty + 1)} disabled={i.qty >= i.stock}>+</button>
                  </div>
                  <p className="w-24 text-right font-bold text-plum-800">BDT {i.price * i.qty}</p>
                  <button className="text-plum-300 transition hover:text-rose-500" aria-label="Remove" onClick={() => remove(i)}>✕</button>
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="card h-fit space-y-4 lg:sticky lg:top-36">
          <h2 className="text-xl font-bold text-plum-800">Order summary</h2>
          <div className="flex gap-2">
            <input className="input" placeholder="Coupon code" value={code} onChange={e => setCode(e.target.value)} />
            <button className="btn-ghost btn-sm" onClick={apply}>Apply</button>
          </div>
          {cp && <p className="rounded-xl bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">Coupon {cp.code} applied: −BDT {cp.discount}</p>}
          <div className="space-y-1 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>BDT {sub}</span></div>
            <div className="flex justify-between"><span>Delivery</span><span>BDT {fee}</span></div>
            {disc > 0 && <div className="flex justify-between text-emerald-600"><span>Discount</span><span>−BDT {disc}</span></div>}
            <div className="flex justify-between border-t border-plum-100 pt-2 text-lg font-bold text-plum-800"><span>Total</span><span>BDT {total}</span></div>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-plum-500">Payment method</p>
            <div className="grid grid-cols-2 gap-2">
              {METHODS.map(([k, label, icon]) => (
                <button key={k} type="button" disabled={!ready(k)} onClick={() => setMethod(k)}
                  title={ready(k) ? '' : 'The shop has not set this up yet'}
                  className={'rounded-2xl border px-3 py-2.5 text-left text-sm font-medium transition ' + (method === k ? 'border-plum-500 bg-plum-50 text-plum-800 ring-2 ring-plum-200' : 'border-plum-100 bg-white text-plum-700 hover:border-plum-300') + (ready(k) ? '' : ' cursor-not-allowed opacity-45')}>
                  <span className="mr-1.5">{icon}</span>{label}
                  {!ready(k) && <span className="block text-[10px] font-normal text-plum-400">Not set up yet</span>}
                </button>
              ))}
            </div>

            {method === 'COD' && <p className="mt-3 rounded-2xl bg-plum-50 p-3 text-xs text-plum-700">Pay in cash when your order arrives.</p>}
            {method === 'Card' && <p className="mt-3 rounded-2xl bg-plum-50 p-3 text-xs text-plum-700">You will be taken to a secure payment page to pay by card (and other methods the gateway offers). Your order is confirmed when the payment succeeds.</p>}
            {manual && (
              <div className="mt-3 space-y-2 rounded-2xl bg-plum-50 p-3 text-sm">
                <p className="font-semibold text-plum-800">Send BDT {total} to our {method} {kind.toLowerCase()} number</p>
                <div className="flex items-center gap-2">
                  <b className="text-lg tracking-wide text-plum-900">{num}</b>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => { navigator.clipboard?.writeText(num); ctx.flash('Number copied ✓'); }}>Copy</button>
                </div>
                <ol className="list-decimal space-y-0.5 pl-5 text-xs text-plum-700">
                  <li>Open the {method} app and choose {kind === 'Merchant' ? 'Payment' : 'Send Money'}.</li>
                  <li>Send exactly BDT {total} to the number above.</li>
                  <li>Type the Transaction ID and the number you paid from below.</li>
                </ol>
                <input className="input" placeholder="Transaction ID (TrxID)" value={ref} onChange={e => setRef(e.target.value)} />
                <input className="input" placeholder={`Your ${method} number (01XXXXXXXXX)`} value={from} onChange={e => setFrom(e.target.value)} />
                <p className="text-xs text-plum-500">We check your payment by hand, usually within a few hours. Your order is held for you meanwhile.</p>
              </div>
            )}
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-plum-500">Deliver to</p>
            <Addresses selected={addr} onSelect={setAddr} />
          </div>

          {err && <p className="err">{err}</p>}
          <button className="btn w-full" onClick={place} disabled={busy || !addr || !payOk}>
            {busy ? 'Please wait…' : method === 'Card' ? `Pay BDT ${total} by card` : `Place ${stores.length} order${stores.length > 1 ? 's' : ''}`}
          </button>
          {!addr && <p className="muted text-center text-xs">Choose a delivery address to continue.</p>}
          {addr && !payOk && <p className="muted text-center text-xs">Enter the Transaction ID and your {method} number to continue.</p>}
        </div>
      </div>
    </div>
  );
}
