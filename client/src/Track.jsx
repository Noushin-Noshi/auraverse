import { useState, useEffect } from 'react';
import { api } from './api.js';
import Timeline from './Timeline.jsx';

export default function Track({ token }) {
  const [o, setO] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/track/' + token).then(setO).catch(e => setErr(e.message)); }, [token]);
  if (err) return <main><p className="err">{err}</p></main>;
  if (!o) return <main>Loading…</main>;
  return (
    <main className="narrow">
      <div className="card">
        <b>Order #{o.order_id}-{o.id} · {o.store}</b>
        <p>Status: {o.stage_name}</p>
        <Timeline s={o} />
        {o.items.map((i, k) => <div key={k}>{i.name} × {i.qty}</div>)}
      </div>
    </main>
  );
}