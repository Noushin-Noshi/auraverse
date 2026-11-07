import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Dashboard({ go }) {
  const [range, setRange] = useState('7'), [d, setD] = useState(null);
  useEffect(() => { api('/admin/stats?range=' + range).then(setD).catch(console.error); }, [range]);
  if (!d) return <p>Loading…</p>;
  const days = range === 'today' ? 1 : +range;
  const daily = d.daily || [];
  const bars = Array.from({ length: days }, (_, i) => {
    const dt = new Date(); dt.setDate(dt.getDate() - (days - 1 - i));
    const k = dt.toLocaleDateString('en-CA');
    return [k.slice(5), (daily.find(x => x.d === k) || { n: 0 }).n];
  });
  const max = Math.max(1, ...bars.map(b => b[1]));
  const conv = d.views ? Math.min(100, Math.round((d.orders || 0) / d.views * 1000) / 10) : 0;
  const rep = d.cust ? Math.round((d.rep || 0) / d.cust * 100) : 0;
  const list = (rows, unit) => (rows && rows.length) ? rows.map((r, i) => <div className="sum" key={i}><span>{r.name}</span><b>{r.qty ?? r.stock} {unit}</b></div>) : <small>Nothing at all</small>;
  
  return (
    <>
      <div className="row">
        {[['products', '+ Add product'], ['products', 'Edit products'], ['products', 'Archive'], ['offers', 'Create offer'], ['categories', 'Add category'], ['orders', 'Manage orders']].map(([t, l]) => <button key={l} className="ghost" onClick={() => go(t)}>{l}</button>)}
      </div>
      <div className="chips">{[['today', 'Today'], ['7', '7 days'], ['30', '30 days']].map(([k, l]) => <button key={k} className={range === k ? 'on' : ''} onClick={() => setRange(k)}>{l}</button>)}</div>
      <div className="stats">
        <div className="stat"><small>Revenue</small><b>BDT {d.revenue || 0}</b></div>
        <div className="stat"><small>Orders</small><b>{d.orders || 0}</b></div>
        <div className="stat"><small>Conversion</small><b>{conv}%</b></div>
        <div className="stat"><small>Repeat customers</small><b>{rep}%</b></div>
      </div>
      <div className="card"><b>Orders per day</b>
        <div className="bars">{bars.map(([l, n]) => <div key={l} title={n + ' orders'}><i style={{ height: (n / max * 100) + '%' }} /><span>{days <= 7 ? l : ''}</span></div>)}</div>
      </div>
      <div className="two">
        <div className="card"><b>Popular products</b>{list(d.popular, 'sold')}</div>
        <div className="card"><b>Top categories</b>{list(d.cats, 'sold')}</div>
      </div>
      <div className="card" style={{ marginTop: 12 }}><b>{(d.low || []).length} products need restocking</b>{list(d.low, 'left')}</div>
    </>
  );
}