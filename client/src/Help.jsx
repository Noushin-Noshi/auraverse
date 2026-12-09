import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Ticket } from './Support.jsx';

export default function Help({ ctx }) {
  const [orders, setOrders] = useState([]), [tickets, setTickets] = useState([]), [f, setF] = useState({}), [msg, setMsg] = useState('');
  const load = () => api('/tickets').then(setTickets);
  useEffect(() => { load(); api('/orders').then(setOrders); }, []);
  const create = async () => { try { await api('/tickets', 'POST', f); setF({}); setMsg('Ticket submitted ✓'); load(); } catch (e) { setMsg(e.message); } };
  return (
    <div className="page">
      <h1 className="h-sec">Help, step by step</h1>
      <p className="muted mb-6 mt-1">Start with AI, then the shop, then a ticket.</p>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card flex flex-col items-start gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-plum-100 text-xl">✨</span>
          <b className="text-plum-800">1. AI assistant</b><p className="muted">Fast answers and outfit ideas, any time.</p>
          <button className="btn btn-sm mt-auto" onClick={() => ctx.go('ask')}>Ask AuraVerse</button>
        </div>
        <div className="card flex flex-col items-start gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-emerald-100 text-xl">💬</span>
          <b className="text-plum-800">2. Chat on WhatsApp</b><p className="muted">Talk to the shop directly.</p>
          {ctx.wa ? <a className="btn btn-sm mt-auto" target="_blank" rel="noreferrer" href={`https://wa.me/${ctx.wa}`}>Chat now</a> : <p className="muted mt-auto text-xs">WhatsApp number is not set yet.</p>}
        </div>
        <div className="card flex flex-col items-start gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-100 text-xl">🎫</span>
          <b className="text-plum-800">3. Support ticket</b><p className="muted">Our team replies and keeps you updated.</p>
        </div>
      </div>

      <div className="card mx-auto mt-8 max-w-xl space-y-3">
        <h2 className="text-xl font-bold text-plum-800">Open a support ticket</h2>
        <select className="input" value={f.sub_order_id || ''} onChange={e => setF({ ...f, sub_order_id: e.target.value })}>
          <option value="">Choose an order (optional)</option>
          {orders.map(o => <option key={o.id} value={o.id}>#{o.order_id}-{o.id} · {o.store}</option>)}
        </select>
        <textarea className="input" rows="3" placeholder="What went wrong?" value={f.issue || ''} onChange={e => setF({ ...f, issue: e.target.value })} />
        <button className="btn" onClick={create}>Submit ticket</button>
        {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
      </div>

      <h2 className="h-sec mb-4 mt-10">My tickets</h2>
      <div className="space-y-3">
        {tickets.map(t => <Ticket key={t.id} t={t} onChange={load} />)}
        {!tickets.length && <p className="muted">You have no tickets.</p>}
      </div>
    </div>
  );
}