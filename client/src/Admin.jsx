import { useState, useEffect } from 'react';
import { api } from './api.js';
import { uploadImage } from './upload.js';
import { Panel } from './ui.jsx';
import Orders from './Orders.jsx';
import Dashboard from './Dashboard.jsx';
import Insights from './Insights.jsx';
import Places from './Places.jsx';
import { Offers, Categories } from './Catalog.jsx';
import { Broadcast } from './Notifications.jsx';
import { AdminTickets, AdminReviews, AdminReturns } from './Support.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];
const EMPTY = { name: '', category_id: 1, mood: 'Cute', price: '', old_price: '', stock: '', description: '', image: '' };
const statusOf = p => p.status === 'archived' ? ['Archived', 'bg-plum-300'] : p.stock <= 0 ? ['Out of stock', 'bg-plum-300'] : p.stock <= 5 ? [`Only ${p.stock} left`, 'bg-amber-500'] : ['Active', 'bg-emerald-500'];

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
    <div className="card max-w-2xl space-y-3">
      <h2 className="text-2xl font-bold text-plum-800">{f.id ? 'Edit product' : 'Add product'}</h2>
      <label className="label">Name<input className="input" value={f.name} onChange={s('name')} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="label">Category<select className="input" value={f.category_id} onChange={s('category_id')}>{cats.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="label">Mood<select className="input" value={f.mood} onChange={s('mood')}>{MOODS.map(m => <option key={m}>{m}</option>)}</select></label>
        <label className="label">Price (BDT)<input type="number" className="input" value={f.price} onChange={s('price')} /></label>
        <label className="label">Old price (if on discount)<input type="number" className="input" value={f.old_price} onChange={s('old_price')} /></label>
        <label className="label">Stock<input type="number" className="input" value={f.stock} onChange={s('stock')} /></label>
      </div>
      <label className="label">Description (write colours and type, the AI reads this)<textarea className="input" rows="3" value={f.description} onChange={s('description')} /></label>
      <label className="label">Upload a photo<input type="file" accept="image/*" className="text-xs" onChange={pick} /></label>
      <label className="label">Or paste an image link<input className="input" value={f.image} onChange={s('image')} placeholder="https://..." /></label>
      {f.image && <img src={f.image} alt="" className="h-32 w-32 rounded-2xl object-cover" />}
      {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
      <div className="flex gap-2"><button className="btn" onClick={save}>Save product</button><button className="btn-ghost" onClick={onCancel}>Cancel</button></div>
    </div>
  );
}

// used by the admin (base = /admin/products) and by sellers (base = /seller/products)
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
    <div className="space-y-3">
      <h2 className="h-sec">Products</h2>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => setForm(EMPTY)}>+ Add product</button>
        <input className="input max-w-xs" placeholder="Search products" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th></th><th>Product</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {shown.map(p => {
              const [label, color] = statusOf(p);
              return (
                <tr key={p.id}>
                  <td><img src={p.image} alt="" className="h-10 w-10 rounded-xl object-cover" /></td>
                  <td className="font-medium">{p.name}</td><td>{p.price}</td><td>{p.stock}</td>
                  <td><span className={'pill ' + color}>{label}</span></td>
                  <td>
                    <div className="flex gap-1">
                      <button className="btn-ghost btn-sm" onClick={() => setForm({ ...EMPTY, ...p, old_price: p.old_price ?? '', description: p.description ?? '', mood: p.mood || 'Cute' })}>Edit</button>
                      <button className="btn-ghost btn-sm" onClick={() => toggle(p)}>{p.status === 'active' ? 'Archive' : 'Restore'}</button>
                      <button className="btn-ghost btn-sm" onClick={() => del(p)}>Delete</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function StoresAdmin() {
  const [list, setList] = useState([]);
  const load = () => api('/admin/stores').then(setList);
  useEffect(() => { load(); }, []);
  const set = (s, status) => {
    const note = prompt('Note (optional, the seller will see this):', s.note || '');
    if (note === null) return;
    api(`/admin/stores/${s.id}/status`, 'PATCH', { status, note }).then(load);
  };
  return (
    <div className="space-y-3">
      <h2 className="h-sec">Shops</h2>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Shop</th><th>Owner</th><th>WhatsApp</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{list.map(s => (
            <tr key={s.id}>
              <td className="font-medium">{s.name}<br /><span className="text-xs text-plum-500">{s.address}</span></td>
              <td>{s.owner || '—'}<br /><span className="text-xs text-plum-500">{s.email}</span></td>
              <td>{s.whatsapp || '—'}</td>
              <td><span className={'pill ' + (s.status === 'approved' ? 'bg-emerald-500' : s.status === 'pending' ? 'bg-amber-500' : 'bg-plum-300')}>{s.status}</span></td>
              <td>{s.owner_id && (
                <div className="flex gap-1">
                  <button className="btn-ghost btn-sm" onClick={() => set(s, 'approved')}>Approve</button>
                  <button className="btn-ghost btn-sm" onClick={() => set(s, 'pending')}>More info</button>
                  <button className="btn-ghost btn-sm" onClick={() => set(s, 'rejected')}>Reject</button>
                </div>
              )}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

function Coupons() {
  const [list, setList] = useState([]), [f, setF] = useState({ kind: 'flat' }), [msg, setMsg] = useState('');
  const load = () => api('/admin/coupons').then(setList);
  useEffect(() => { load(); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const add = async () => { try { await api('/admin/coupons', 'POST', f); setMsg('Added ✓'); load(); } catch (e) { setMsg(e.message); } };
  return (
    <div className="space-y-4">
      <h2 className="h-sec">Coupons</h2>
      <div className="card max-w-lg space-y-3">
        <label className="label">Code<input className="input" placeholder="AURA10" onChange={s('code')} /></label>
        <label className="label">Type<select className="input" onChange={s('kind')}><option value="flat">Flat (BDT)</option><option value="percent">Percent (%)</option></select></label>
        <label className="label">Value<input type="number" className="input" onChange={s('value')} /></label>
        <label className="label">Expiry date<input type="date" className="input" onChange={s('expires')} /></label>
        <label className="label">Usage limit (0 = unlimited)<input type="number" className="input" onChange={s('usage_limit')} /></label>
        <button className="btn" onClick={add}>Add coupon</button>
        {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
      </div>
      <div className="overflow-x-auto">
        <table className="tbl">
          <thead><tr><th>Code</th><th>Discount</th><th>Expires</th><th>Used</th><th></th></tr></thead>
          <tbody>{list.map(c => (
            <tr key={c.id}>
              <td className="font-semibold">{c.code}</td><td>{c.kind === 'percent' ? c.value + '%' : 'BDT ' + c.value}</td>
              <td>{c.expires || '—'}</td><td>{c.used}/{c.usage_limit || '∞'}</td>
              <td><button className="btn-ghost btn-sm" onClick={() => api('/admin/coupons/' + c.id, 'DELETE').then(load)}>Delete</button></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </div>
  );
}

function Settings({ wa, onWa }) {
  const [n, setN] = useState(wa), [msg, setMsg] = useState('');
  const [pay, setPay] = useState({ bkash_number: '', bkash_type: 'Personal', nagad_number: '', nagad_type: 'Personal' }), [pmsg, setPmsg] = useState('');
  useEffect(() => setN(wa), [wa]);
  useEffect(() => {
    api('/settings').then(s => setPay({ bkash_number: s.bkash_number || '', nagad_number: s.nagad_number || '', bkash_type: s.bkash_type || 'Personal', nagad_type: s.nagad_type || 'Personal' })).catch(() => {});
  }, []);
  const save = async () => {
    try { const r = await api('/admin/settings', 'PUT', { whatsapp: n }); onWa(r.whatsapp); setMsg('Saved ✓'); }
    catch (e) { setMsg(e.message); }
  };
  const savePay = async () => {
    try { await api('/admin/settings', 'PUT', pay); setPmsg('Saved ✓ Customers can now pay with these numbers.'); }
    catch (e) { setPmsg(e.message); }
  };
  const row = (k, label) => (
    <div className="grid gap-2 sm:grid-cols-[1fr_150px]">
      <label className="label">{label} number<input className="input" placeholder="01XXXXXXXXX" value={pay[k + '_number']} onChange={e => setPay({ ...pay, [k + '_number']: e.target.value })} /></label>
      <label className="label">Account type
        <select className="input" value={pay[k + '_type']} onChange={e => setPay({ ...pay, [k + '_type']: e.target.value })}><option>Personal</option><option>Merchant</option></select>
      </label>
    </div>
  );
  return (
    <div className="space-y-4">
      <h2 className="h-sec">Settings</h2>
      <div className="card max-w-lg space-y-3">
        <h3 className="text-xl font-bold text-plum-800">WhatsApp number</h3>
        <p className="muted">Enter it with the country code, without + or leading zeros. Example: 8801XXXXXXXXX</p>
        <div className="flex gap-2"><input className="input" value={n} onChange={e => setN(e.target.value)} placeholder="8801XXXXXXXXX" /><button className="btn" onClick={save}>Save</button></div>
        {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
      </div>
      <div className="card max-w-lg space-y-3">
        <h3 className="text-xl font-bold text-plum-800">bKash and Nagad</h3>
        <p className="muted">Customers send money to these numbers and type the Transaction ID at checkout. You then confirm each payment in Orders. Leave a number empty to hide that method.</p>
        {row('bkash', 'bKash')}
        {row('nagad', 'Nagad')}
        <button className="btn" onClick={savePay}>Save payment numbers</button>
        {pmsg && <p className="text-sm font-medium text-plum-600">{pmsg}</p>}
      </div>
    </div>
  );
}

const TABS = [
  ['dashboard', 'Dashboard', '📊'], ['products', 'Products', '👗'], ['categories', 'Categories', '🗂'], ['offers', 'Offers', '🏷️'],
  ['orders', 'Orders', '📦'], ['stores', 'Shops', '🏪'], ['places', 'Places', '📍'], ['coupons', 'Coupons', '🎟️'],
  ['notify', 'Notify', '🔔'], ['reviews', 'Reviews', '⭐'], ['returns', 'Returns', '↩️'], ['tickets', 'Tickets', '🎧'],
  ['insights', 'AI Insights', '💡'], ['settings', 'Settings', '⚙️'],
];

export default function Admin({ wa, onWa }) {
  const [tab, setTab] = useState('dashboard');
  return (
    <Panel title="Admin panel" tabs={TABS} tab={tab} setTab={setTab}>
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
      {tab === 'insights' && <Insights />}
      {tab === 'settings' && <Settings wa={wa} onWa={onWa} />}
    </Panel>
  );
}
