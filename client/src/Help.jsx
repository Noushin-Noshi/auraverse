import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Ticket } from './Support.jsx';

export default function Help({ ctx }) {
  const [orders, setOrders] = useState([]), [tickets, setTickets] = useState([]), [f, setF] = useState({}), [msg, setMsg] = useState('');
  const load = () => api('/tickets').then(setTickets);
  useEffect(() => { load(); api('/orders').then(setOrders); }, []);
  const create = async () => { try { await api('/tickets', 'POST', f); setF({}); setMsg('Ticket submitted ✓'); load(); } catch (e) { setMsg(e.message); } };
  return (
    <main className="narrow">
      <h2>Help, step by step</h2>
      <div className="card"><b>1. AI assistant</b><br /><small>Fast answers any time.</small></div>
      <div className="card" style={{ margin: '8px 0' }}><b>2. Seller chat on WhatsApp</b><br />{ctx.wa ? <a target="_blank" rel="noreferrer" href={`https://wa.me/${ctx.wa}`}>Chat now</a> : <small>WhatsApp number not set.</small>}</div>
      <div className="card form">
        <b>3. Support ticket</b>
        <select value={f.sub_order_id || ''} onChange={e => setF({ ...f, sub_order_id: e.target.value })}><option value="">Order select korun (optional)</option>{orders.map(o => <option key={o.id} value={o.id}>#{o.order_id}-{o.id} · {o.store}</option>)}</select>
        <textarea placeholder="is there any problem?" value={f.issue || ''} onChange={e => setF({ ...f, issue: e.target.value })} />
        <button onClick={create}>Submit ticket</button><p>{msg}</p>
      </div>
      <h3>My tickets</h3>
      {tickets.map(t => <Ticket key={t.id} t={t} onChange={load} />)}
      {!tickets.length && <p>here is no ticket.</p>}
    </main>
  );
}