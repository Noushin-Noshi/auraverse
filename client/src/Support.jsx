import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Empty } from './ui.jsx';

export function Ticket({ t, staff, onChange }) {
  const [msg, setMsg] = useState(''), [st, setSt] = useState('Processing'), [err, setErr] = useState('');
  const send = async () => { try { await api(`/tickets/${t.id}/reply`, 'POST', { message: msg, status: st }); setMsg(''); setErr(''); onChange(); } catch (e) { setErr(e.message); } };
  const color = t.status === 'Resolved' ? 'bg-emerald-500' : t.status === 'Processing' ? 'bg-amber-500' : 'bg-plum-300';
  return (
    <div className="card">
      <div className="flex flex-wrap items-center gap-2">
        <b className="text-plum-800">Ticket #{t.id}{t.sub_order_id ? ` · Order #${t.sub_order_id}` : ''}</b>
        <span className={'pill ' + color}>{t.status}</span>
        {staff && <span className="text-xs text-plum-500">· {t.customer}</span>}
      </div>
      <p className="mt-2 text-sm">{t.issue}</p>
      <div className="mt-3 space-y-1.5">
        {t.replies.map((r, i) => (
          <div key={i} className={'rounded-2xl px-3 py-2 text-sm ' + (r.staff ? 'bg-plum-50 text-plum-800' : 'bg-stone-100')}>
            <b>{r.staff ? 'Support' : 'You'}:</b> {r.message}
          </div>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <input className="input min-w-[160px] flex-1" placeholder="Write a reply…" value={msg} onChange={e => setMsg(e.target.value)} />
        {staff && <select className="input w-auto" value={st} onChange={e => setSt(e.target.value)}><option>Open</option><option>Processing</option><option>Resolved</option></select>}
        <button className="btn btn-sm" onClick={send}>Send</button>
      </div>
      {err && <p className="err mt-2">{err}</p>}
    </div>
  );
}

export function AdminTickets() {
  const [list, setList] = useState([]);
  const load = () => api('/tickets').then(setList);
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-3">
      <h2 className="h-sec">Support tickets</h2>
      {list.map(t => <Ticket key={t.id} t={t} staff onChange={load} />)}
      {!list.length && <Empty icon="🎧" title="No tickets" text="Customer questions will appear here." />}
    </div>
  );
}

export function AdminReviews() {
  const [list, setList] = useState([]);
  const load = () => api('/admin/reviews').then(setList);
  useEffect(() => { load(); }, []);
  return (
    <div className="space-y-3">
      <h2 className="h-sec">Reviews</h2>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Product</th><th>Customer</th><th>Stars</th><th>Comment</th><th></th></tr></thead>
          <tbody>{list.map(r => (
            <tr key={r.id} className={r.hidden ? 'opacity-50' : ''}>
              <td>{r.product}</td><td>{r.user}</td><td>{r.quality}★</td><td>{r.comment}</td>
              <td><button className="btn-ghost btn-sm" onClick={() => api(`/admin/reviews/${r.id}/hide`, 'PATCH', { hidden: !r.hidden }).then(load)}>{r.hidden ? 'Show' : 'Hide'}</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {!list.length && <p className="muted">No reviews yet.</p>}
    </div>
  );
}

export function AdminReturns() {
  const [list, setList] = useState([]), [err, setErr] = useState('');
  const load = () => api('/admin/returns').then(setList);
  useEffect(() => { load(); }, []);
  const go = (id, status) => api(`/returns/${id}/status`, 'PATCH', { status }).then(load).catch(e => setErr(e.message));
  const next = r => r.status === 'Requested' ? ['Approved', 'Rejected'] : r.status === 'Approved' ? [r.refund_type === 'refund' ? 'Refunded' : 'Exchanged'] : [];
  return (
    <div className="space-y-3">
      <h2 className="h-sec">Returns</h2>
      {err && <p className="err">{err}</p>}
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Order</th><th>Customer</th><th>Reason</th><th>Type</th><th>Status</th><th></th></tr></thead>
          <tbody>{list.map(r => (
            <tr key={r.id}>
              <td>#{r.order_id}-{r.sub_order_id}<br /><span className="text-xs text-plum-500">{r.store}</span></td><td>{r.customer}</td><td>{r.reason}</td><td>{r.refund_type}</td><td>{r.status}</td>
              <td><div className="flex gap-1">{next(r).map(n => <button key={n} className="btn-ghost btn-sm" onClick={() => go(r.id, n)}>{n}</button>)}</div></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
      {!list.length && <p className="muted">No return requests.</p>}
    </div>
  );
}