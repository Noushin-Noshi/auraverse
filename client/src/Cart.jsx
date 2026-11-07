import { useState, useEffect } from 'react';
import { api } from './api.js';
import Addresses from './Addresses.jsx';

export default function Cart({ ctx }) {
  const [items, setItems] = useState([]), [addr, setAddr] = useState(null), [code, setCode] = useState(''), [cp, setCp] = useState(null);
  const [fee, setFee] = useState(0), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const load = () => api('/cart').then(r => { setItems(r); ctx.refresh(); });
  useEffect(() => { load(); api('/settings').then(s => setFee(+s.delivery_fee || 0)); }, []);
  const sub = items.reduce((s, i) => s + i.price * i.qty, 0);
  const disc = cp ? cp.discount : 0;
  const total = items.length ? sub + fee - disc : 0;
  const stores = [...new Set(items.map(i => i.store))];
  const setQty = (i, q) => api('/cart/' + i.product_id, 'PUT', { qty: q }).then(() => { setCp(null); load(); });
  const remove = i => api('/cart/' + i.product_id, 'DELETE').then(() => { setCp(null); load(); });
  const apply = async () => {
    try { setCp(await api('/coupons/check', 'POST', { code })); setErr(''); }
    catch (e) { setCp(null); setErr(e.message); }
  };
  const place = async () => {
    setBusy(true);
    try {
      const r = await api('/orders', 'POST', { address_id: addr, coupon: cp ? cp.code : '' });
      ctx.refresh(); ctx.flash(`Order placed ✓ (BDT ${r.total})`); ctx.go('orders');
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <main>
      <h2>Cart</h2>
      {!items.length && <p>Cart is empty.</p>}
      {stores.map(st => (
        <div className="card" key={st} style={{ marginBottom: 12 }}>
          <b>Sold by {st}</b>
          {items.filter(i => i.store === st).map(i => (
            <div className="row" key={i.product_id}>
              <img src={i.image} width="50" /><span style={{ flex: 1 }}>{i.name}</span>
              <button className="ghost" onClick={() => setQty(i, i.qty - 1)} disabled={i.qty <= 1}>−</button>{i.qty}
              <button className="ghost" onClick={() => setQty(i, i.qty + 1)} disabled={i.qty >= i.stock}>+</button>
              <b>BDT {i.price * i.qty}</b>
              <button className="ghost" onClick={() => remove(i)}>Remove</button>
            </div>
          ))}
        </div>
      ))}
      {items.length > 0 && (
        <div className="card">
          <div className="row"><input placeholder="Coupon code" value={code} onChange={e => setCode(e.target.value)} /><button className="ghost" onClick={apply}>Apply</button></div>
          {cp && <p>Coupon {cp.code} applied · −BDT {cp.discount}</p>}
          <div className="sum"><span>Subtotal</span><span>{sub}</span></div>
          <div className="sum"><span>Delivery</span><span>{fee}</span></div>
          {disc > 0 && <div className="sum"><span>Discount</span><span>−{disc}</span></div>}
          <div className="sum tot"><b>Total</b><b>BDT {total}</b></div>
          <h4>Payment</h4>
          <div className="chips"><button className="on">Cash on delivery</button><button disabled>bKash (soon)</button><button disabled>Nagad (soon)</button><button disabled>Card (soon)</button></div>
          <h4>Deliver to</h4>
          <Addresses selected={addr} onSelect={setAddr} />
          <p className="err">{err}</p>
          <button onClick={place} disabled={busy || !addr}>Place {stores.length} order{stores.length > 1 ? 's' : ''}</button>
        </div>
      )}
    </main>
  );
}