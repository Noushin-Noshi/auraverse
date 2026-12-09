import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Loading } from './ui.jsx';

export default function Dashboard({ go }) {
  const [range, setRange] = useState('7'), [d, setD] = useState(null);
  useEffect(() => { api('/admin/stats?range=' + range).then(setD); }, [range]);
  if (!d) return <Loading />;

  const days = range === 'today' ? 1 : +range;
  const bars = Array.from({ length: days }, (_, i) => {
    const dt = new Date(); dt.setDate(dt.getDate() - (days - 1 - i));
    const k = dt.toLocaleDateString('en-CA');
    return [k.slice(5), (d.daily.find(x => x.d === k) || { n: 0 }).n];
  });
  const max = Math.max(1, ...bars.map(b => b[1]));
  const conv = d.views ? Math.min(100, Math.round(d.orders / d.views * 1000) / 10) : 0;
  const rep = d.cust ? Math.round(d.rep / d.cust * 100) : 0;
  const list = (rows, unit) => rows.length
    ? rows.map((r, i) => <div className="flex justify-between border-t border-plum-50 py-1.5 text-sm first:border-0" key={i}><span>{r.name}</span><b>{r.qty ?? r.stock} {unit}</b></div>)
    : <p className="muted">Nothing yet</p>;

  const STATS = [['💰', 'Revenue', `BDT ${d.revenue}`, 'from-pink-100 to-rose-100'], ['📦', 'Orders', d.orders, 'from-amber-100 to-orange-100'], ['🎯', 'Conversion', `${conv}%`, 'from-violet-100 to-purple-100'], ['🔁', 'Repeat customers', `${rep}%`, 'from-emerald-100 to-teal-100']];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2">
        {[['products', '+ Add product'], ['products', 'Edit products'], ['products', 'Archive'], ['offers', 'Create offer'], ['categories', 'Add category'], ['orders', 'Manage orders']].map(([t, l]) => (
          <button key={l} className={l === '+ Add product' ? 'btn btn-sm' : 'btn-ghost btn-sm'} onClick={() => go(t)}>{l}</button>
        ))}
      </div>

      <div className="flex gap-2">
        {[['today', 'Today'], ['7', '7 days'], ['30', '30 days']].map(([k, l]) => <button key={k} className={range === k ? 'chip-on' : 'chip'} onClick={() => setRange(k)}>{l}</button>)}
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {STATS.map(([i, l, v, g]) => (
          <div key={l} className={'rounded-3xl bg-gradient-to-br p-4 shadow-soft ring-1 ring-white ' + g}>
            <span className="text-2xl">{i}</span>
            <p className="mt-2 text-xs font-medium text-plum-700">{l}</p>
            <p className="font-display text-2xl font-bold text-plum-900">{v}</p>
          </div>
        ))}
      </div>

      <div className="card">
        <p className="font-semibold text-plum-800">Orders per day</p>
        <div className="mt-4 flex h-40 items-end gap-1.5">
          {bars.map(([l, n]) => (
            <div key={l} title={n + ' orders'} className="flex h-full flex-1 flex-col justify-end text-center text-[10px] text-plum-400">
              <div className="rounded-t-lg bg-gradient-to-t from-plum-700 to-plum-300 transition-all" style={{ height: (n / max * 100) + '%', minHeight: n ? 4 : 0 }} />
              <span className="mt-1">{days <= 7 ? l : ''}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card"><p className="mb-2 font-semibold text-plum-800">Popular products</p>{list(d.popular, 'sold')}</div>
        <div className="card"><p className="mb-2 font-semibold text-plum-800">Top categories</p>{list(d.cats, 'sold')}</div>
      </div>
      <div className="card"><p className="mb-2 font-semibold text-plum-800">{d.low.length} products need restocking</p>{list(d.low, 'left')}</div>
    </div>
  );
}