import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Loading } from './ui.jsx';

export default function SellerApply({ ctx }) {
  const [me, setMe] = useState(null), [f, setF] = useState({}), [err, setErr] = useState('');
  const load = () => api('/me').then(d => { localStorage.token = d.token; localStorage.user = JSON.stringify(d.user); ctx.setUser(d.user); setMe(d); });
  useEffect(() => { load(); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const submit = async () => { try { await api('/seller/apply', 'POST', f); load(); } catch (e) { setErr(e.message); } };
  if (!me) return <Loading />;

  if (me.store) {
    const color = me.store.status === 'approved' ? 'bg-emerald-500' : me.store.status === 'pending' ? 'bg-amber-500' : 'bg-plum-300';
    return (
      <div className="page max-w-lg">
        <div className="card space-y-3 text-center">
          <div className="text-5xl">🏪</div>
          <h1 className="text-2xl font-bold text-plum-800">{me.store.name}</h1>
          <p>Status: <span className={'pill ' + color}>{me.store.status}</span></p>
          {me.store.note && <p className="rounded-2xl bg-plum-50 p-3 text-sm">Note from admin: {me.store.note}</p>}
          {me.store.status === 'approved' && <button className="btn" onClick={() => ctx.go('seller')}>Open seller dashboard</button>}
          {me.store.status === 'pending' && <p className="muted">We are reviewing your shop. You will be notified once it is approved.</p>}
        </div>
      </div>
    );
  }
  return (
    <div className="page max-w-lg">
      <div className="card space-y-3">
        <h1 className="text-3xl font-bold text-plum-800">Become a seller</h1>
        <p className="muted">Open your shop on AuraVerse. A new shop goes live after admin approval.</p>
        <label className="label">Shop name<input className="input" onChange={s('name')} /></label>
        <label className="label">Shop address<input className="input" onChange={s('address')} /></label>
        <label className="label">WhatsApp number<input className="input" placeholder="8801XXXXXXXXX" onChange={s('whatsapp')} /></label>
        <label className="label">About your shop<textarea className="input" rows="3" onChange={s('description')} /></label>
        {err && <p className="err">{err}</p>}
        <button className="btn" onClick={submit}>Submit for approval</button>
      </div>
    </div>
  );
}