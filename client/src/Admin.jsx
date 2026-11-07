import { useState, useEffect } from 'react';
import { api } from './api.js';
import { uploadImage } from './upload.js';
import Orders from './Orders.jsx';
import Dashboard from './Dashboard.jsx';
import { Offers, Categories } from './Catalog.jsx';
import Places from './Places.jsx';
import { Broadcast } from './Notifications.jsx';
import { AdminTickets, AdminReviews, AdminReturns } from './Support.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];
const EMPTY = { name: '', category_id: 1, mood: 'Cute', price: '', old_price: '', stock: '', description: '', image: '' };
const statusOf = p => p.status === 'archived' ? ['Archived', 'gray'] : p.stock <= 0 ? ['Out of stock', 'gray'] : p.stock <= 5 ? [`Only ${p.stock} left`, 'orange'] : ['Active', 'green'];

function ProductForm({ initial, cats, base, onDone, onCancel }) {
  const [f, setF] = useState(initial), [msg, setMsg] = useState('');
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const pick = async e => {
    const file = e.target.files[0];
    if (!file) return;
    setMsg('Uploading…');
    try { const url = await uploadImage(file); setF(x => ({ ...x, image: url })); setMsg('Image uploaded ✓'); }
    catch (er) { setMsg(er.message); }
  };
  const save = async () => {
    try {
      if (f.id) await api(base + '/' + f.id, 'PUT', f); else await api(base, 'POST', f);
      onDone();
    } catch (er) { setMsg(er.message); }
  };
  return (
    <div className="card form">
      <h3>{f.id ? 'Edit product' : 'Add product'}</h3>
      <label>Name<input value={f.name} onChange={s('name')} /></label>
      <label>Category<select value={f.category_id} onChange={s('category_id')}>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <label>Mood<select value={f.mood} onChange={s('mood')}>{MOODS.map(m => <option key={m}>{m}</option>)}</select></label>
      <label>Price (BDT)<input type="number" value={f.price} onChange={s('price')} /></label>
      <label>Old price (if on discount)<input type="number" value={f.old_price} onChange={s('old_price')} /></label>
      <label>Stock<input type="number" value={f.stock} onChange={s('stock')} /></label>
      <label>Description<textarea value={f.description} onChange={s('description')} /></label>
      <label>Photo upload<input type="file" accept="image/*" onChange={pick} /></label>
      <label>Or image link<input value={f.image} onChange={s('image')} placeholder="https://..." /></label>
      {f.image && <img src={f.image} width="120" style={{ borderRadius: 10 }} />}
      <p>{msg}</p>
      <div className="row"><button onClick={save}>Save</button><button className="ghost" onClick={onCancel}>Cancel</button></div>
    </div>
  );
}

export function Products({ base = '/admin/products' }) {
  const [list, setList] = useState([]), [cats, setCats] = useState([]), [form, setForm] = useState(null), [q, setQ] = useState(''), [msg, setMsg] = useState('');
  const load = () => api(base).then(setList);
  useEffect(() => { load(); api('/categories').then(setCats); }, []);
  const toggle = p => api(`${base}/${p.id}/status`, 'PATCH', { status: p.status === 'active' ? 'archived' : 'active' }).then(load);
  const del = async p => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    const r = await api(base + '/' + p.id, 'DELETE');
    setMsg(r.archived ? 'This product has past orders, so it was archived instead of deleted.' : 'Deleted ✓');
    load();
  };
  if (form) return <ProductForm initial={form} cats={cats} base={base} onCancel={() => setForm(null)} onDone={() => { setForm(null); load(); }} />;
  const shown = list.filter(p => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <>
      <div className="row"><button onClick={() => setForm(EMPTY)}>+ Add product</button><input placeholder="Search products" value={q} onChange={e => setQ(e.target.value)} /></div>
      <p>{msg}</p>
      <div className="scroll">
        <table>
          <thead><tr><th></th><th>Product</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {shown.map(p => {
              const [label, color] = statusOf(p);
              return (
                <tr key={p.id}>
                  <td><img src={p.image} width="40" style={{ borderRadius: 6 }} /></td>
                  <td>{p.name}</td><td>{p.price}</td><td>{p.stock}</td>
                  <td><span className={'pill ' + color}>{label}</span></td>
                  <td className="acts">
                    <button className="ghost" onClick={() => setForm({ ...EMPTY, ...p, old_price: p.old_price ?? '', description: p.description ?? '', mood: p.mood || 'Cute' })}>Edit</button>
                    <button className="ghost" onClick={() => toggle(p)}>{p.status === 'active' ? 'Archive' : 'Restore'}</button>
                    <button className="ghost" onClick={() => del(p)}>Delete</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

function StoresAdmin() {
  const [list, setList] = useState([]);
  const load = () => api('/admin/stores').then(setList);
  useEffect(() => { load(); }, []);
  const set = (s, status) => {
    const note = prompt('Note (optional, seller will see this):', s.note || '');
    if (note === null) return;
    api(`/admin/stores/${s.id}/status`, 'PATCH', { status, note }).then(load);
  };
  return (
    <div className="scroll">
      <table>
        <thead><tr><th>Shop</th><th>Owner</th><th>WhatsApp</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{list.map(s => (
          <tr key={s.id}><td>{s.name}<br /><small>{s.address}</small></td><td>{s.owner || '—'}<br /><small>{s.email}</small></td><td>{s.whatsapp || '—'}</td>
            <td><span className={'pill ' + (s.status === 'approved' ? 'green' : s.status === 'pending' ? 'orange' : 'gray')}>{s.status}</span></td>
            <td className="acts">{s.owner_id && <>
              <button className="ghost" onClick={() => set(s, 'approved')}>Approve</button>
              <button className="ghost" onClick={() => set(s, 'pending')}>More info</button>
              <button className="ghost" onClick={() => set(s, 'rejected')}>Reject</button></>}</td></tr>
        ))}</tbody>
      </table>
    </div>
  );
}

function Coupons() {
  const [list, setList] = useState([]), [f, setF] = useState({ kind: 'flat' }), [msg, setMsg] = useState('');
  const load = () => api('/admin/coupons').then(setList);
  useEffect(() => { load(); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const add = async () => {
    try { await api('/admin/coupons', 'POST', f); setMsg('Added ✓'); load(); }
    catch (e) { setMsg(e.message); }
  };
  return (
    <>
      <div className="card form">
        <h3>New coupon</h3>
        <label>Code<input onChange={s('code')} placeholder="AURA10" /></label>
        <label>Type<select onChange={s('kind')}><option value="flat">Flat (BDT)</option><option value="percent">Percent (%)</option></select></label>
        <label>Value<input type="number" onChange={s('value')} /></label>
        <label>Expiry date<input type="date" onChange={s('expires')} /></label>
        <label>Usage limit (0 = unlimited)<input type="number" onChange={s('usage_limit')} /></label>
        <button onClick={add}>Add coupon</button><p>{msg}</p>
      </div>
      <table style={{ marginTop: 16 }}>
        <thead><tr><th>Code</th><th>Discount</th><th>Expires</th><th>Used</th><th>Action</th></tr></thead>
        <tbody>
          {list.map(c => (
            <tr key={c.id}>
              <td>{c.code}</td><td>{c.kind === 'percent' ? c.value + '%' : 'BDT ' + c.value}</td>
              <td>{c.expires || '—'}</td><td>{c.used}/{c.usage_limit || '∞'}</td>
              <td><button className="ghost" onClick={() => api('/admin/coupons/' + c.id, 'DELETE').then(load)}>Delete</button></td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Settings({ wa, onWa }) {
  const [n, setN] = useState(wa), [msg, setMsg] = useState('');
  useEffect(() => setN(wa), [wa]);
  const save = async () => {
    try { const r = await api('/admin/settings', 'PUT', { whatsapp: n }); onWa(r.whatsapp); setMsg('Saved ✓'); }
    catch (e) { setMsg(e.message); }
  };
  return (
    <div className="card form">
      <h3>WhatsApp number</h3>
      <p>Enter with country code, without + or leading zeros. Example: 8801XXXXXXXXX</p>
      <div className="row"><input value={n} onChange={e => setN(e.target.value)} placeholder="8801XXXXXXXXX" /><button onClick={save}>Save</button></div>
      <p>{msg}</p>
    </div>
  );
}

export default function Admin({ wa, onWa }) {
  const [tab, setTab] = useState('dashboard');
  return (
    <div className="admin">
      <aside>
        <b>AuraVerse</b>
        {[
          ['dashboard', 'Dashboard'],
          ['products', 'Products'],
          ['categories', 'Categories'],
          ['offers', 'Offers'],
          ['orders', 'Orders'],
          ['stores', 'Stores'],
          ['places', 'Places'],
          ['coupons', 'Coupons'],
          ['notify', 'Notify'],
          ['reviews', 'Reviews'],
          ['returns', 'Returns'],
          ['tickets', 'Tickets'],
          ['settings', 'Settings']
        ].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </aside>
      <section>
        {tab === 'dashboard' && <Dashboard go={setTab} />}
        {tab === 'products' && <Products />}
        {tab === 'categories' && <Categories />}
        {tab === 'offers' && <Offers base="/admin/products" />}
        {tab === 'orders' && <Orders admin />}
        {tab === 'stores' && <StoresAdmin />}
        {tab === 'places' && <Places />}
        {tab === 'coupons' && <Coupons />}
        {tab === 'notify' && <Broadcast />}
        {tab === 'reviews' && <AdminReviews />}
        {tab === 'returns' && <AdminReturns />}
        {tab === 'tickets' && <AdminTickets />}
        {tab === 'settings' && <Settings wa={wa} onWa={onWa} />}
      </section>
    </div>
  );
}