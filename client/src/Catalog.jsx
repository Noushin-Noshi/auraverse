import { useState, useEffect } from 'react';
import { api } from './api.js';

const fmt = d => new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export function Offers({ base }) {
  const [list, setList] = useState([]), [prods, setProds] = useState([]), [f, setF] = useState({}), [msg, setMsg] = useState('');
  const load = () => api('/offers').then(setList);
  useEffect(() => { load(); api(base).then(setProds); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const add = async () => { try { await api('/offers', 'POST', f); setMsg('Offer saved ✓'); load(); } catch (e) { setMsg(e.message); } };
  const state = o => o.done ? 'Ended' : o.applied ? 'Live' : 'Scheduled';
  return (
    <>
      <div className="card form">
        <h3>Create offer</h3>
        <label>Product<select defaultValue="" onChange={s('product_id')}><option value="" disabled>Choose…</option>{prods.filter(p => p.status === 'active').map(p => <option key={p.id} value={p.id}>{p.name} (BDT {p.price})</option>)}</select></label>
        <label>Discount %<input type="number" onChange={s('pct')} /></label>
        <label>Starts<input type="datetime-local" onChange={s('starts_at')} /></label>
        <label>Ends<input type="datetime-local" onChange={s('ends_at')} /></label>
        <button onClick={add}>Save offer</button><p>{msg}</p>
        <small>do not edit the product's price while the offer is active.</small>
      </div>
      <div className="scroll">
        <table>
          <thead><tr><th>Product</th><th>Off</th><th>From</th><th>To</th><th>Status</th><th></th></tr></thead>
          <tbody>{list.map(o => (
            <tr key={o.id}><td>{o.product}</td><td>{o.pct}%</td><td>{fmt(o.starts_at)}</td><td>{fmt(o.ends_at)}</td><td>{state(o)}</td>
              <td><button className="ghost" onClick={() => api('/offers/' + o.id, 'DELETE').then(load)}>Delete</button></td></tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

export function Categories() {
  const [list, setList] = useState([]), [name, setName] = useState(''), [msg, setMsg] = useState('');
  const load = () => api('/categories').then(setList);
  useEffect(() => { load(); }, []);
  const run = p => p.then(() => { setMsg(''); load(); }).catch(e => setMsg(e.message));
  return (
    <div className="card form">
      <h3>Categories</h3>
      <div className="row"><input placeholder="New category" value={name} onChange={e => setName(e.target.value)} /><button onClick={() => run(api('/admin/categories', 'POST', { name }).then(() => setName('')))}>Add</button></div>
      <p className="err">{msg}</p>
      {list.map(c => (
        <div className="row" key={c.id}>
          <span style={{ flex: 1 }}>{c.name}</span>
          <button className="ghost" onClick={() => { const n = prompt('Rename', c.name); if (n) run(api('/admin/categories/' + c.id, 'PUT', { name: n })); }}>Rename</button>
          <button className="ghost" onClick={() => run(api('/admin/categories/' + c.id, 'DELETE'))}>Delete</button>
        </div>
      ))}
    </div>
  );
}