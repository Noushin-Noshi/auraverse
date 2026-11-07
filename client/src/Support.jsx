import { useState, useEffect } from 'react';
import { api } from './api.js';

export function Ticket({ t, staff, onChange }) {
  const [msg, setMsg] = useState(''), [st, setSt] = useState('Processing'), [err, setErr] = useState('');
  const send = async () => { try { await api(`/tickets/${t.id}/reply`, 'POST', { message: msg, status: st }); setMsg(''); setErr(''); onChange(); } catch (e) { setErr(e.message); } };
  return (
    <div className="card" style={{ marginBottom: 10 }}>
      <b>Ticket #{t.id}{t.sub_order_id ? ` · Order #${t.sub_order_id}` : ''}</b> <span className={'pill ' + (t.status === 'Resolved' ? 'green' : t.status === 'Processing' ? 'orange' : 'gray')}>{t.status}</span>
      {staff && <small> · {t.customer}</small>}
      <p>{t.issue}</p>
      {t.replies.map((r, i) => <div key={i} className={'reply' + (r.staff ? ' staff' : '')}>{r.staff ? 'Support' : 'You'}: {r.message}</div>)}
      <div className="row">
        <input style={{ flex: 1 }} placeholder="Reply…" value={msg} onChange={e => setMsg(e.target.value)} />
        {staff && <select value={st} onChange={e => setSt(e.target.value)}><option>Open</option><option>Processing</option><option>Resolved</option></select>}
        <button onClick={send}>Send</button>
      </div>
      <p className="err">{err}</p>
    </div>
  );
}

export function AdminTickets() {
  const [list, setList] = useState([]);
  const load = () => api('/tickets').then(setList);
  useEffect(() => { load(); }, []);
  return <>{list.map(t => <Ticket key={t.id} t={t} staff onChange={load} />)}{!list.length && <p>here is no ticket.</p>}</>;
}

export function AdminReviews() {
  const [list, setList] = useState([]);
  const load = () => api('/admin/reviews').then(setList);
  useEffect(() => { load(); }, []);
  return (
    <div className="scroll"><table>
      <thead><tr><th>Product</th><th>User</th><th>★</th><th>Comment</th><th></th></tr></thead>
      <tbody>{list.map(r => (
        <tr key={r.id} style={{ opacity: r.hidden ? .5 : 1 }}><td>{r.product}</td><td>{r.user}</td><td>{r.quality}</td><td>{r.comment}</td>
          <td><button className="ghost" onClick={() => api(`/admin/reviews/${r.id}/hide`, 'PATCH', { hidden: !r.hidden }).then(load)}>{r.hidden ? 'Show' : 'Hide'}</button></td></tr>
      ))}</tbody>
    </table></div>
  );
}

export function AdminReturns() {
  const [list, setList] = useState([]), [err, setErr] = useState('');
  const load = () => api('/admin/returns').then(setList);
  useEffect(() => { load(); }, []);
  const go = (id, status) => api(`/returns/${id}/status`, 'PATCH', { status }).then(load).catch(e => setErr(e.message));
  const next = r => r.status === 'Requested' ? ['Approved', 'Rejected'] : r.status === 'Approved' ? [r.refund_type === 'refund' ? 'Refunded' : 'Exchanged'] : [];
  return (
    <>
      <p className="err">{err}</p>
      <div className="scroll"><table>
        <thead><tr><th>Order</th><th>Customer</th><th>Reason</th><th>Type</th><th>Status</th><th></th></tr></thead>
        <tbody>{list.map(r => (
          <tr key={r.id}><td>#{r.order_id}-{r.sub_order_id}<br /><small>{r.store}</small></td><td>{r.customer}</td><td>{r.reason}</td><td>{r.refund_type}</td><td>{r.status}</td>
            <td className="acts">{next(r).map(n => <button key={n} className="ghost" onClick={() => go(r.id, n)}>{n}</button>)}</td></tr>
        ))}</tbody>
      </table></div>
    </>
  );
}