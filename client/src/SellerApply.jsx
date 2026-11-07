import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function SellerApply({ ctx }) {
  const [me, setMe] = useState(null), [f, setF] = useState({}), [err, setErr] = useState('');
  const load = () => api('/me').then(d => { localStorage.token = d.token; localStorage.user = JSON.stringify(d.user); ctx.setUser(d.user); setMe(d); });
  useEffect(() => { load(); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async () => { try { await api('/seller/apply', 'POST', f); load(); } catch (e) { setErr(e.message); } };
  if (!me) return <main>Loading…</main>;
  if (me.store) return (
    <main className="narrow">
      <h2>Your shop: {me.store.name}</h2>
      <p>Status: <b>{me.store.status}</b></p>
      {me.store.note && <p>Admin note: {me.store.note}</p>}
      {me.store.status === 'approved' && <button onClick={() => ctx.go('seller')}>Open seller dashboard</button>}
    </main>
  );
  return (
    <main className="narrow">
      <h2>Become a seller</h2>
      <div className="form">
        <input placeholder="Shop name" onChange={s('name')} />
        <input placeholder="Shop address" onChange={s('address')} />
        <input placeholder="WhatsApp number (8801XXXXXXXXX)" onChange={s('whatsapp')} />
        <textarea placeholder="About your shop" onChange={s('description')} />
        <p className="err">{err}</p>
        <button onClick={submit}>Submit for approval</button>
      </div>
    </main>
  );
}