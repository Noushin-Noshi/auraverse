import { useState } from 'react';
import { api } from './api.js';

// a set of products with a total price and an "Add all to cart" button
export default function Bundle({ b, title, ctx }) {
  const [busy, setBusy] = useState(false);
  const addAll = async () => {
    if (!ctx.user) return ctx.go('auth');
    setBusy(true);
    try {
      for (const i of b.items) await api('/cart', 'POST', { product_id: i.id });
      ctx.refresh(); ctx.flash('Added all to cart ✓'); ctx.go('cart');
    } catch (e) { ctx.flash(e.message); }
    setBusy(false);
  };
  return (
    <div className="card max-w-lg space-y-2 border-l-4 border-plum-500">
      <p className="font-display text-xl font-bold text-plum-800">{title || b.title}</p>
      {b.items.map(i => (
        <div key={i.id} className="flex items-center gap-3 text-sm">
          <img src={i.image} alt="" className="h-10 w-10 rounded-xl object-cover" />
          <span className="min-w-0 flex-1 truncate">{i.name} <span className="text-xs text-plum-400">({i.store})</span></span>
          <span className="font-semibold">BDT {i.price}</span>
        </div>
      ))}
      <div className="flex justify-between border-t border-plum-100 pt-2 text-lg font-bold text-plum-800"><span>Total</span><span>BDT {b.total}</span></div>
      <button className="btn w-full" onClick={addAll} disabled={busy}>Add all to cart</button>
    </div>
  );
}