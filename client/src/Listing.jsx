import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import { Empty, Grid } from './ui.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];

export default function Listing({ ctx, init }) {
  const [f, setF] = useState({ q: '', category: '', mood: '', min: '', max: '', rating: '', instock: false, sale: false, sort: '', ...init });
  const [list, setList] = useState([]), [sr, setSr] = useState(null), [loading, setLoading] = useState(true);
  const searching = !!f.q;

  const load = () => {
    const p = new URLSearchParams();
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));
    api('/products?' + p).then(r => { setList(r); setLoading(false); }).catch(() => setLoading(false));
  };
  useEffect(() => {
    if (searching) api('/search?q=' + encodeURIComponent(f.q)).then(d => { setSr(d); setLoading(false); }).catch(() => setLoading(false));
  }, []);
  useEffect(() => { if (!searching) load(); }, [f.mood, f.rating, f.instock, f.sort]);
  const set = (k, v) => setF({ ...f, [k]: v });

  // filters also work on search results
  const filt = arr => {
    let r = arr.filter(p => (!f.mood || p.mood === f.mood) && (!f.min || p.price >= +f.min) && (!f.max || p.price <= +f.max) && (!f.rating || p.rating >= +f.rating) && (!f.instock || p.stock > 0));
    if (f.sort === 'price_asc') r = [...r].sort((a, b) => a.price - b.price);
    if (f.sort === 'price_desc') r = [...r].sort((a, b) => b.price - a.price);
    if (f.sort === 'best') r = [...r].sort((a, b) => b.sold - a.sold);
    return r;
  };
  const cards = arr => <Grid>{arr.map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</Grid>;
  const exact = sr ? filt(sr.exact) : [], similar = sr ? filt(sr.similar) : [], trending = sr ? sr.trending : [];
  const u = sr ? sr.understood : {};
  const chips = sr ? [...(u.kinds || []), ...(u.colors || []), ...(u.moods || []), u.occasion, u.budget && `under BDT ${u.budget}`, u.minPrice && `above BDT ${u.minPrice}`].filter(Boolean) : [];

  return (
    <div className="page">
      <div className="mb-6">
        <h1 className="h-sec">{f.category || (f.sale ? "Today's Offers" : 'All products')}{f.q && <span className="gradient-text"> · “{f.q}”</span>}</h1>
        <p className="muted mt-1">
          {loading ? 'Loading…' : searching ? `${exact.length} exact match${exact.length === 1 ? '' : 'es'}${similar.length ? ` and ${similar.length} similar` : ''}` : `${list.length} product${list.length === 1 ? '' : 's'} found`}
        </p>
      </div>

      <div className="card mb-6 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-plum-500">Mood</span>
          {MOODS.map(m => <button key={m} className={f.mood === m ? 'chip-on' : 'chip'} onClick={() => set('mood', f.mood === m ? '' : m)}>{m}</button>)}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input type="number" className="input w-28" placeholder="Min BDT" value={f.min} onChange={e => set('min', e.target.value)} />
          <input type="number" className="input w-28" placeholder="Max BDT" value={f.max} onChange={e => set('max', e.target.value)} />
          {!searching && <button className="btn btn-sm" onClick={load}>Apply price</button>}
          <select className="input w-auto" value={f.rating} onChange={e => set('rating', e.target.value)}>
            <option value="">Any rating</option><option value="4">4 stars and up</option><option value="4.5">4.5 stars and up</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-plum-700"><input type="checkbox" checked={f.instock} onChange={e => set('instock', e.target.checked)} /> In stock only</label>
          <select className="input ml-auto w-auto" value={f.sort} onChange={e => set('sort', e.target.value)}>
            <option value="">Sort: Relevance</option><option value="best">Best selling</option><option value="newest">Newest</option>
            <option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>
          </select>
        </div>
      </div>

      {searching ? (
        <>
          {sr && sr.corrected && <p className="mb-3 text-sm text-plum-700">Showing results for <b>“{sr.corrected}”</b>. You typed “{f.q}”.</p>}
          {chips.length > 0 && <div className="mb-5 flex flex-wrap items-center gap-2"><span className="text-xs font-semibold uppercase tracking-wide text-plum-500">I understood</span>{chips.map(c => <span key={c} className="chip-on">{c}</span>)}</div>}
          {exact.length > 0 && <div className="mb-8">{cards(exact)}</div>}
          {!loading && !exact.length && (
            <div className="mb-5 flex flex-wrap items-center gap-3 rounded-3xl bg-gradient-to-r from-plum-100 to-amber-50 p-5">
              <span className="text-3xl">🔎</span>
              <div className="min-w-0 flex-1"><p className="font-display text-xl font-bold text-plum-800">No exact match for “{f.q}”</p><p className="muted">{similar.length ? 'But I found similar things you may like:' : 'Here is what shoppers love right now:'}</p></div>
              <button className="btn btn-sm" onClick={() => ctx.go('ask', { q: f.q })}>✨ Ask the AI stylist</button>
            </div>
          )}
          {similar.length > 0 && (
            <div className="mb-8">{exact.length > 0 && <h2 className="mb-4 text-2xl font-bold text-plum-800">You may also like</h2>}{cards(similar)}</div>
          )}
          {!exact.length && !similar.length && trending.length > 0 && cards(filt(trending))}
          {!loading && exact.length > 0 && <button className="btn-ghost" onClick={() => ctx.go('ask', { q: f.q })}>Not what you meant? Tell the AI stylist ✨</button>}
        </>
      ) : !loading && !list.length ? (
        <Empty icon="🔍" title="No products found" text="Try removing a filter or searching for something else." />
      ) : (
        <Grid>{list.map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</Grid>
      )}
    </div>
  );
}