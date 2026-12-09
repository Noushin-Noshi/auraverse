import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import { Empty, Grid, Loading } from './ui.jsx';

export default function StoreList({ ctx }) {
  const [list, setList] = useState([]);
  useEffect(() => { api('/stores').then(setList); }, []);
  return (
    <div className="page">
      <h1 className="h-sec">Shops</h1>
      <p className="muted mb-6 mt-1">AuraVerse and the boutiques around you.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map(s => (
          <button key={s.id} onClick={() => ctx.go('store', s.id)} className="card flex items-center gap-4 text-left transition hover:-translate-y-1 hover:shadow-glow">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-plum-100 to-pink-200 text-2xl">🛍</span>
            <span className="min-w-0"><b className="block truncate text-plum-900">{s.name}</b><span className="block truncate text-xs text-plum-700/70">{s.description}</span><span className="text-xs font-semibold text-plum-600">{s.products} products</span></span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function Store({ id, ctx }) {
  const [s, setS] = useState(null), [tab, setTab] = useState('popular'), [list, setList] = useState([]);
  const load = () => api('/stores/' + id).then(setS);
  useEffect(() => { load(); }, [id]);
  useEffect(() => { api(`/stores/${id}/products?tab=${tab}`).then(setList); }, [id, tab]);
  if (!s) return <Loading />;
  const follow = async () => { if (!ctx.user) return ctx.go('auth'); await api(`/stores/${id}/follow`, s.following ? 'DELETE' : 'POST'); load(); };
  const chat = s.whatsapp || ctx.wa;
  return (
    <div className="page">
      <div className="card flex flex-wrap items-center gap-4">
        <span className="grid h-20 w-20 place-items-center rounded-3xl bg-gradient-to-br from-plum-200 to-pink-300 text-4xl">🛍</span>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold text-plum-800">{s.name}</h1>
          <p className="muted">{s.description} {s.rating > 0 && `· ★ ${s.rating}`} · {s.followers} followers</p>
        </div>
        <div className="flex gap-2">
          <button className={s.following ? 'btn-ghost' : 'btn'} onClick={follow}>{s.following ? 'Following ✓' : 'Follow'}</button>
          {chat && <a className="btn-ghost" target="_blank" rel="noreferrer" href={`https://wa.me/${chat}?text=${encodeURIComponent('Hi ' + s.name)}`}>Chat</a>}
        </div>
      </div>
      <div className="my-6 flex gap-2">
        {[['popular', 'Popular'], ['new', 'New arrivals'], ['offers', 'Offers']].map(([k, l]) => <button key={k} className={tab === k ? 'chip-on' : 'chip'} onClick={() => setTab(k)}>{l}</button>)}
      </div>
      {list.length ? <Grid>{list.map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</Grid> : <Empty icon="🛍" title="Nothing here yet" />}
    </div>
  );
}