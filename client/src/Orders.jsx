import { useState, useEffect } from 'react';
import { api } from './api.js';
import Timeline, { STAGES } from './Timeline.jsx';
import { ReviewForm } from './Reviews.jsx';

const REASONS = ['Wrong product', 'Damaged', 'Size issue', 'Other'];

function ReturnForm({ o, onDone }) {
  const [reason, setReason] = useState(''), [type, setType] = useState('refund'), [err, setErr] = useState('');
  const submit = async () => { try { await api('/returns', 'POST', { sub_order_id: o.id, reason, refund_type: type }); onDone(); } catch (e) { setErr(e.message); } };
  return (
    <div className="card form" style={{ background: '#fdf6f8' }}>
      <b>Why are you returning it? ({o.days_left} days left)</b>
      {REASONS.map(r => <label key={r}><span><input type="radio" name={'r' + o.id} onChange={() => setReason(r)} /> {r}</span></label>)}
      <div className="chips"><button className={type === 'refund' ? 'on' : ''} onClick={() => setType('refund')}>Refund</button><button className={type === 'exchange' ? 'on' : ''} onClick={() => setType('exchange')}>Exchange</button></div>
      <p className="err">{err}</p><button onClick={submit}>Submit request</button>
    </div>
  );
}

export default function Orders({ admin }) {
  const [list, setList] = useState([]), [err, setErr] = useState(''), [open, setOpen] = useState(null);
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
  const done = () => { setOpen(null); load(); };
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
          {o.items.map(i => (
            <div key={i.id}>
              <div className="row"><span style={{ flex: 1 }}>{i.name} × {i.qty} — BDT {i.price}</span>
                {!admin && o.status === 7 && !o.cancelled && (i.reviewed ? <small>Reviewed ✓</small> : <button className="ghost" onClick={() => setOpen('r' + i.id)}>Write review</button>)}</div>
              {open === 'r' + i.id && <ReviewForm item={i} onDone={done} />}
            </div>
          ))}
          {admin && <small>{o.address}</small>}
          {admin && !o.cancelled && o.status === 1 && <div className="row"><button onClick={() => act(o.id, 'advance')}>Accept</button><button className="ghost" onClick={() => act(o.id, 'reject')}>Reject</button></div>}
          {admin && !o.cancelled && o.status > 1 && o.status < 7 && <div><button onClick={() => act(o.id, 'advance')}>Move to: {STAGES[o.status]}</button></div>}
          {!admin && !o.cancelled && (
            <div className="row" style={{ marginTop: 8 }}>
              <button className="ghost" onClick={() => share(o.id)}>Share tracking link</button>
              {o.status === 7 && !o.return && o.days_left > 0 && <button className="ghost" onClick={() => setOpen('ret' + o.id)}>Return / refund ({o.days_left} days left)</button>}
              {o.status === 7 && !o.return && o.days_left === 0 && <small>Return window closed</small>}
            </div>
          )}
          {open === 'ret' + o.id && <ReturnForm o={o} onDone={done} />}
          {o.return && <div className="chips"><span>Return ({o.return.refund_type}):</span>{o.return.events.map((e, k) => <button key={k} className="on" disabled>{e.status}</button>)}</div>}
        </div>
      ))}
    </main>
  );
}