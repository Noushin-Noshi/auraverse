import { useState, useEffect } from 'react';
import { api } from './api.js';
import { ProductReviews } from './Reviews.jsx';
import { Loading } from './ui.jsx';

export default function Product({ id, ctx }) {
  const [p, setP] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/products/' + id).then(setP).catch(e => setErr(e.message)); }, [id]);
  if (err) return <div className="page"><p className="err">{err}</p></div>;
  if (!p) return <Loading />;
  return (
    <div className="page">
      <button onClick={() => ctx.go('shop')} className="mb-4 text-sm font-semibold text-plum-600 hover:text-plum-800">← Back to shop</button>
      <div className="grid gap-8 md:grid-cols-2">
        <div className="relative overflow-hidden rounded-[2rem] bg-white shadow-soft ring-1 ring-plum-100">
          <img src={p.image} alt={p.name} className="aspect-square w-full object-cover" />
          {p.badge && <span className="absolute left-4 top-4 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-plum-700 shadow">{p.badge}</span>}
        </div>
        <div className="flex flex-col gap-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-plum-500">{p.category} · {p.store}</p>
          <h1 className="text-3xl font-bold text-plum-900 sm:text-4xl">{p.name}</h1>
          {p.rating > 0 && <p className="text-sm text-plum-700">★ {p.rating} <span className="text-plum-400">· {p.sold} sold</span></p>}
          <p className="text-3xl font-bold text-plum-700">
            BDT {p.price}
            {p.old_price > p.price && <s className="ml-2 text-lg font-normal text-plum-300">BDT {p.old_price}</s>}
          </p>
          <p className="text-sm leading-relaxed text-plum-800/80">{p.description || 'No description yet.'}</p>
          {p.stock <= 0 ? <p className="err text-base">Out of stock</p> : (
            <>
              {p.stock <= 5 && <p className="text-sm font-medium text-amber-600">Only {p.stock} left in stock</p>}
              <div className="mt-2 flex flex-wrap gap-3">
                <button className="btn" onClick={() => ctx.add(p.id)}>Add to cart</button>
                <button className="btn-ghost" onClick={() => ctx.toggleWish(p.id)}>{ctx.wishIds.has(p.id) ? '♥ Saved' : '♡ Save for later'}</button>
                <button className="btn-ghost" onClick={() => ctx.go('ask', { look: p.id })}>Build my look</button>
              </div>
            </>
          )}
          {ctx.wa && (
            <a target="_blank" rel="noreferrer" className="mt-2 inline-flex w-fit items-center gap-2 rounded-full border border-emerald-400 bg-emerald-50 px-5 py-2.5 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-100"
              href={`https://wa.me/${ctx.wa}?text=${encodeURIComponent(`Hi! I want to order: ${p.name} (BDT ${p.price})`)}`}>💬 Order on WhatsApp</a>
          )}
        </div>
      </div>
      <div className="mt-12"><ProductReviews id={id} /></div>
    </div>
  );
}