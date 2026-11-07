import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';

export default function StoreList({ ctx }) {
  const [list, setList] = useState([]);
  useEffect(() => { api('/stores').then(setList); }, []);
  return (
    <main>
      <h2>Shops</h2>
      <div className="grid">{list.map(s => (
        <div className="card link" key={s.id} onClick={() => ctx.go('store', s.id)}>
          <b>{s.name}</b><small>{s.description}</small><small>{s.products} products</small>
        </div>
      ))}</div>
    </main>
  );
}

export function Store({ id, ctx }) {
  const [s, setS] = useState(null), [tab, setTab] = useState('popular'), [list, setList] = useState([]);
  const load = () => api('/stores/' + id).then(setS);
  useEffect(() => { load(); }, [id]);
  useEffect(() => { api(`/stores/${id}/products?tab=${tab}`).then(setList); }, [id, tab]);
  if (!s) return <main>Loading…</main>;
  const follow = async () => { if (!ctx.user) return ctx.go('auth'); await api(`/stores/${id}/follow`, s.following ? 'DELETE' : 'POST'); load(); };
  const chat = s.whatsapp || ctx.wa;
  return (
    <main>
      <div className="card">
        <h2 style={{ margin: 0 }}>{s.name}</h2>
        <small>{s.description} {s.rating > 0 && `· ★ ${s.rating}`} · {s.followers} followers</small>
        <div className="row">
          <button onClick={follow}>{s.following ? 'Following ✓' : 'Follow'}</button>
          {chat && <a className="dir" target="_blank" rel="noreferrer" href={`https://wa.me/${chat}?text=${encodeURIComponent('Hi ' + s.name)}`}>Chat</a>}
        </div>
      </div>
      <div className="chips">{[['popular', 'Popular'], ['new', 'New arrivals'], ['offers', 'Offers']].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
      <div className="grid">{list.map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</div>
      {!list.length && <p>None available.</p>}
    </main>
  );
}