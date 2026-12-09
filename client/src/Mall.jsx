import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Loading } from './ui.jsx';

export default function Mall({ id, ctx }) {
  const [m, setM] = useState(null);
  useEffect(() => { api('/malls/' + id).then(setM); }, [id]);
  if (!m) return <Loading />;
  return (
    <div className="page">
      <div className="card flex flex-wrap items-center gap-4">
        <span className="grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-amber-100 to-pink-200 text-4xl">🏬</span>
        <div className="flex-1"><h1 className="text-3xl font-bold text-plum-800">{m.name}</h1><p className="muted">★ {m.rating} · {m.address}</p></div>
        <span className={'pill ' + (m.open ? 'bg-emerald-500' : 'bg-plum-300')}>{m.open ? 'Open now' : 'Closed'}</span>
      </div>
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {Object.entries(m.counts).map(([k, v]) => (
          <div key={k} className="rounded-3xl bg-gradient-to-br from-plum-100 to-pink-100 p-4 text-center shadow-soft"><p className="font-display text-3xl font-bold text-plum-800">{v}</p><p className="text-xs font-medium text-plum-700">{k}</p></div>
        ))}
      </div>
      <h2 className="h-sec mb-4 mt-8">Stores in this mall</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {m.stores.map(s => (
          <button key={s.id} onClick={() => ctx.go('store', s.id)} className="card text-left transition hover:-translate-y-1 hover:shadow-glow">
            <b className="text-plum-900">{s.name}</b><p className="muted">{s.category} · ★ {s.rating}</p>
          </button>
        ))}
      </div>
    </div>
  );
}