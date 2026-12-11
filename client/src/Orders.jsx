import { useState, useEffect } from 'react';
import { api } from './api.js';
import Timeline, { STAGES } from './Timeline.jsx';
import { ReviewForm } from './Reviews.jsx';
import { Empty } from './ui.jsx';

const REASONS = ['Wrong product', 'Damaged', 'Size issue', 'Other'];
const PAY = { cod: ['Pay on delivery', 'bg-plum-300'], pending: ['Awaiting verification', 'bg-amber-500'], awaiting: ['Awaiting card payment', 'bg-amber-500'], paid: ['Paid', 'bg-emerald-500'], rejected: ['Payment rejected', 'bg-rose-500'], failed: ['Payment failed', 'bg-rose-500'] };
const isAdminUser = () => { try { return JSON.parse(localStorage.user || '{}').role === 'admin'; } catch { return false; } };

function ReturnForm({ o, onDone }) {
  const [reason, setReason] = useState(''), [type, setType] = useState('refund'), [err, setErr] = useState('');
  const submit = async () => { try { await api('/returns', 'POST', { sub_order_id: o.id, reason, refund_type: type }); onDone(); } catch (e) { setErr(e.message); } };
  return (
    <div className="mt-3 space-y-3 rounded-2xl bg-plum-50 p-4">
      <p className="font-semibold text-plum-800">Why are you returning it? <span className="text-xs font-normal text-plum-500">({o.days_left} days left)</span></p>
      <div className="space-y-1">
        {REASONS.map(r => <label key={r} className="flex items-center gap-2 text-sm"><input type="radio" name={'r' + o.id} onChange={() => setReason(r)} /> {r}</label>)}
      </div>
      <div className="flex gap-2">
        <button className={type === 'refund' ? 'chip-on' : 'chip'} onClick={() => setType('refund')}>Refund</button>
        <button className={type === 'exchange' ? 'chip-on' : 'chip'} onClick={() => setType('exchange')}>Exchange</button>
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn btn-sm" onClick={submit}>Submit request</button>
    </div>
  );
}

export default function Orders({ admin }) {
  const [list, setList] = useState([]), [err, setErr] = useState(''), [open, setOpen] = useState(null), [loading, setLoading] = useState(true);
  const load = () => api(admin ? '/admin/orders' : '/orders').then(r => { setList(r); setLoading(false); }).catch(() => setLoading(false));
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
  const payAct = (orderId, status) => api(`/admin/orders/${orderId}/payment`, 'PATCH', { status }).then(load).catch(e => setErr(e.message));

  return (
    <div className={admin ? '' : 'page'}>
      <h1 className="h-sec mb-6">{admin ? 'Manage orders' : 'My orders'}</h1>
      {err && <p className="err mb-3">{err}</p>}
      {!loading && !list.length && <Empty icon="📦" title="No orders yet" text={admin ? 'New orders will appear here.' : 'Your orders will show up here once you place one.'} />}
      <div className="space-y-4">
        {list.map(o => (
          <div className="card" key={o.id}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-plum-800">Order #{o.order_id}-{o.id} <span className="font-normal text-plum-500">· {o.store}</span></p>
              <span className={'pill ' + (o.cancelled ? 'bg-plum-300' : o.status === 7 ? 'bg-emerald-500' : 'bg-amber-500')}>{o.cancelled ? 'Rejected by shop' : o.stage_name}</span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-plum-600">
              <span>Payment: <b>{o.payment || 'COD'}</b></span>
              <span className={'pill ' + (PAY[o.payment_status] || PAY.cod)[1]}>{(PAY[o.payment_status] || PAY.cod)[0]}</span>
              {admin && o.payment_ref && <span>TrxID {o.payment_ref}{o.payment_from ? ` from ${o.payment_from}` : ''}</span>}
              {admin && isAdminUser() && o.payment_status === 'pending' && (
                <span className="flex gap-1">
                  <button className="btn btn-sm" onClick={() => payAct(o.order_id, 'paid')}>Confirm payment</button>
                  <button className="btn-ghost btn-sm" onClick={() => payAct(o.order_id, 'rejected')}>Reject</button>
                </span>
              )}
            </div>

            {!o.cancelled && (admin
              ? <div className="my-3 flex gap-1">{STAGES.map((n, i) => <span key={n} className={'flex-1 rounded-md py-1 text-center text-[10px] ' + (i < o.status ? 'bg-emerald-500 text-white' : 'bg-plum-50 text-plum-400')}>{n}</span>)}</div>
              : <Timeline s={o} />)}

            <div className="mt-2 space-y-1">
              {o.items.map(i => (
                <div key={i.id}>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{i.name} × {i.qty} <span className="text-plum-500">· BDT {i.price}</span></span>
                    {!admin && o.status === 7 && !o.cancelled && (i.reviewed
                      ? <span className="text-xs text-emerald-600">Reviewed ✓</span>
                      : <button className="btn-ghost btn-sm" onClick={() => setOpen('r' + i.id)}>Write review</button>)}
                  </div>
                  {open === 'r' + i.id && <ReviewForm item={i} onDone={done} />}
                </div>
              ))}
            </div>

            {admin && <p className="mt-2 text-xs text-plum-500">{o.address}</p>}
            {admin && !o.cancelled && o.status === 1 && (
              <div className="mt-3 flex gap-2"><button className="btn btn-sm" onClick={() => act(o.id, 'advance')}>Accept order</button><button className="btn-ghost btn-sm" onClick={() => act(o.id, 'reject')}>Reject</button></div>
            )}
            {admin && !o.cancelled && o.status > 1 && o.status < 7 && (
              <button className="btn btn-sm mt-3" onClick={() => act(o.id, 'advance')}>Move to: {STAGES[o.status]}</button>
            )}

            {!admin && !o.cancelled && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button className="btn-ghost btn-sm" onClick={() => share(o.id)}>Share tracking link</button>
                {o.status === 7 && !o.return && o.days_left > 0 && <button className="btn-ghost btn-sm" onClick={() => setOpen('ret' + o.id)}>Return / refund ({o.days_left} days left)</button>}
                {o.status === 7 && !o.return && o.days_left === 0 && <span className="text-xs text-plum-400">Return window closed</span>}
              </div>
            )}
            {open === 'ret' + o.id && <ReturnForm o={o} onDone={done} />}
            {o.return && (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
                <span className="text-plum-500">Return ({o.return.refund_type}):</span>
                {o.return.events.map((e, k) => <span key={k} className="chip-on">{e.status}</span>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
