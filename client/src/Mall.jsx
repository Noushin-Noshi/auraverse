import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Mall({ id, ctx }) {
  const [m, setM] = useState(null);
  useEffect(() => { api('/malls/' + id).then(setM); }, [id]);
  if (!m) return <main>Loading…</main>;
  return (
    <main>
      <h2>{m.name} <span className={'pill ' + (m.open ? 'green' : 'gray')}>{m.open ? 'Open' : 'Closed'}</span></h2>
      <p>★ {m.rating} · {m.address}</p>
      <div className="stats">{Object.entries(m.counts || {}).map(([k, v]) => <div className="stat" key={k}><b>{v}</b><small>{k}</small></div>)}</div>
      <h3>Stores</h3>
      <div className="grid">
        {(m.stores || []).map(s => (
          <div className="card link" key={s.id} onClick={() => ctx.go('store', s.id)}>
            <b>{s.name}</b>
            <small>{s.category} · ★ {s.rating}</small>
          </div>
        ))}
      </div>
    </main>
  );
}