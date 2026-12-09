import { useState, useEffect } from 'react';
import { api } from './api.js';

const fmt = d => new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Offers({ base }) {
  const [list, setList] = useState([]), [prods, setProds] = useState([]), [f, setF] = useState({}), [msg, setMsg] = useState('');
  const load = () => api('/offers').then(setList);
  useEffect(() => { load(); api(base).then(setProds); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const add = async () => { try { await api('/offers', 'POST', f); setMsg('Offer saved ✓'); load(); } catch (e) { setMsg(e.message); } };
  const state = o => o.done ? ['Ended', 'bg-plum-300'] : o.applied ? ['Live', 'bg-emerald-500'] : ['Scheduled', 'bg-amber-500'];
  return (
    <div className="space-y-4">
      <h2 className="h-sec">Offers</h2>
      <div className="card max-w-lg space-y-3">
        <label className="label">Product
          <select className="input" defaultValue="" onChange={s('product_id')}>
            <option value="" disabled>Choose a product…</option>
            {prods.filter(p => p.status === 'active').map(p => <option key={p.id} value={p.id}>{p.name} (BDT {p.price})</option>)}
          </select>
        </label>
        <label className="label">Discount %<input type="number" className="input" onChange={s('pct')} /></label>
        <label className="label">Starts<input type="datetime-local" className="input" onChange={s('starts_at')} /></label>
        <label className="label">Ends<input type="datetime-local" className="input" onChange={s('ends_at')} /></label>
        <button className="btn" onClick={add}>Save offer</button>
        {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
        <p className="muted text-xs">Do not edit the price of a product while its offer is live.</p>
      </div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Product</th><th>Off</th><th>From</th><th>To</th><th>Status</th><th></th></tr></thead>
          <tbody>{list.map(o => {
            const [l, c] = state(o);
            return (
              <tr key={o.id}><td>{o.product}</td><td>{o.pct}%</td><td>{fmt(o.starts_at)}</td><td>{fmt(o.ends_at)}</td><td><span className={'pill ' + c}>{l}</span></td>
                <td><button className="btn-ghost btn-sm" onClick={() => api('/offers/' + o.id, 'DELETE').then(load)}>Delete</button></td></tr>
            );
          })}</tbody>
        </table>
      </div>
    </div>
  );
}

export function Categories() {
  const [list, setList] = useState([]), [name, setName] = useState(''), [msg, setMsg] = useState('');
  const load = () => api('/categories').then(setList);
  useEffect(() => { load(); }, []);
  const run = p => p.then(() => { setMsg(''); load(); }).catch(e => setMsg(e.message));
  return (
    <div className="space-y-4">
      <h2 className="h-sec">Categories</h2>
      <div className="card max-w-lg space-y-3">
        <div className="flex gap-2">
          <input className="input" placeholder="New category" value={name} onChange={e => setName(e.target.value)} />
          <button className="btn btn-sm" onClick={() => run(api('/admin/categories', 'POST', { name }).then(() => setName('')))}>Add</button>
        </div>
        {msg && <p className="err">{msg}</p>}
        {list.map(c => (
          <div className="flex items-center gap-2 border-t border-plum-50 pt-2" key={c.id}>
            <span className="flex-1 text-sm font-medium">{c.name}</span>
            <button className="btn-ghost btn-sm" onClick={() => { const n = prompt('Rename category', c.name); if (n) run(api('/admin/categories/' + c.id, 'PUT', { name: n })); }}>Rename</button>
            <button className="btn-ghost btn-sm" onClick={() => run(api('/admin/categories/' + c.id, 'DELETE'))}>Delete</button>
          </div>
        ))}
      </div>
    </div>
  );
}