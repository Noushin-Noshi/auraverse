import { useState, useEffect } from 'react';
import { api } from './api.js';
import Timeline from './Timeline.jsx';
import { Loading } from './ui.jsx';

export default function Track({ token }) {
  const [o, setO] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/track/' + token).then(setO).catch(e => setErr(e.message)); }, [token]);
  if (err) return <div className="page"><p className="err text-center text-base">{err}</p></div>;
  if (!o) return <Loading />;
  return (
    <div className="page">
      <div className="card mx-auto max-w-md">
        <p className="text-xs font-semibold uppercase tracking-widest text-plum-500">Order tracking</p>
        <h1 className="mt-1 text-2xl font-bold text-plum-800">Order #{o.order_id}-{o.id}</h1>
        <p className="muted">Sold by {o.store}</p>
        <p className="mt-3 inline-block rounded-full bg-plum-100 px-3 py-1 text-xs font-semibold text-plum-700">Status: {o.stage_name}</p>
        <Timeline s={o} />
        <div className="mt-2 space-y-1 border-t border-plum-50 pt-3 text-sm">
          {o.items.map((i, k) => <p key={k}>{i.name} × {i.qty}</p>)}
        </div>
      </div>
    </div>
  );
}