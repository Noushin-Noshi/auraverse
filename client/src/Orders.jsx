import { useState, useEffect } from 'react';
import { api } from './api.js';
import Timeline, { STAGES } from './Timeline.jsx';

export default function Orders({ admin }) {
  const [list, setList] = useState([]), [err, setErr] = useState('');
  const load = () => api(admin ? '/admin/orders' : '/orders').then(setList);
  useEffect(() => { load(); }, [admin]);
  const act = (id, what) => api(`/suborders/${id}/${what}`, what === 'reject' ? 'POST' : 'PATCH').then(load).catch(e => setErr(e.message));
  const share = async id => {
    try {
      const { token } = await api(`/orders/${id}/track-link`);
      const url = `${location.origin}/#track/${token}`;
      try { await navigator.clipboard.writeText(url); alert('Tracking link copied:\n' + url); } catch { prompt('Copy this link:', url); }
    } catch (e) { setErr(e.message); }
  };
  return (
    <main>
      <h2>{admin ? 'Manage orders' : 'My orders'}</h2>
      <p className="err">{err}</p>
      {!list.length && <p>No orders yet.</p>}
      {list.map(o => (
        <div className="card" key={o.id} style={{ marginBottom: 12 }}>
          <b>Order #{o.order_id}-{o.id}</b> · {o.store} · {o.cancelled ? 'Rejected by shop' : o.stage_name}
          {!o.cancelled && (admin
            ? <div className="steps">{STAGES.map((n, i) => <span key={n} className={i < o.status ? 'done' : ''}>{n}</span>)}</div>
            : <Timeline s={o} />)}
          {o.items.map((i, k) => <div key={k}>{i.name} × {i.qty} — BDT {i.price}</div>)}
          {admin && <small>{o.address}</small>}
          {admin && !o.cancelled && o.status === 1 && <div className="row"><button onClick={() => act(o.id, 'advance')}>Accept</button><button className="ghost" onClick={() => act(o.id, 'reject')}>Reject</button></div>}
          {admin && !o.cancelled && o.status > 1 && o.status < 7 && <div><button onClick={() => act(o.id, 'advance')}>Move to: {STAGES[o.status]}</button></div>}
          {!admin && !o.cancelled && <div style={{ marginTop: 8 }}><button className="ghost" onClick={() => share(o.id)}>Share tracking link</button></div>}
        </div>
      ))}
    </main>
  );
}