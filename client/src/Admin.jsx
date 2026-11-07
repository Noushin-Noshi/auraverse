import { useState, useEffect } from 'react';
import { api } from './api.js';
import { uploadImage } from './upload.js';
import Orders from './Orders.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];
const EMPTY = { name: '', category_id: 1, mood: 'Cute', price: '', old_price: '', stock: '', description: '', image: '' };
const statusOf = p => p.status === 'archived' ? ['Archived', 'gray'] : p.stock <= 0 ? ['Out of stock', 'gray'] : p.stock <= 5 ? [`Only ${p.stock} left`, 'orange'] : ['Active', 'green'];

function ProductForm({ initial, cats, onDone, onCancel }) {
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
      if (f.id) await api('/admin/products/' + f.id, 'PUT', f);
      else await api('/admin/products', 'POST', f);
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
      <label>Old price (discount thakle)<input type="number" value={f.old_price} onChange={s('old_price')} /></label>
      <label>Stock<input type="number" value={f.stock} onChange={s('stock')} /></label>
      <label>Description<textarea value={f.description} onChange={s('description')} /></label>
      <label>Photo upload<input type="file" accept="image/*" onChange={pick} /></label>
      <label>Ba image link<input value={f.image} onChange={s('image')} placeholder="https://..." /></label>
      {f.image && <img src={f.image} width="120" style={{ borderRadius: 10 }} />}
      <p>{msg}</p>
      <div className="row"><button onClick={save}>Save</button><button className="ghost" onClick={onCancel}>Cancel</button></div>
    </div>
  );
}

function Products() {
  const [list, setList] = useState([]), [cats, setCats] = useState([]), [form, setForm] = useState(null), [q, setQ] = useState(''), [msg, setMsg] = useState('');
  const load = () => api('/admin/products').then(setList);
  useEffect(() => { load(); api('/categories').then(setCats); }, []);
  const toggle = p => api(`/admin/products/${p.id}/status`, 'PATCH', { status: p.status === 'active' ? 'archived' : 'active' }).then(load);
  const del = async p => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    const r = await api('/admin/products/' + p.id, 'DELETE');
    setMsg(r.archived ? 'Ei product-er purono order ache, tai delete na hoye archive (hide) hoyeche.' : 'Deleted ✓');
    load();
  };
  if (form) return <ProductForm initial={form} cats={cats} onCancel={() => setForm(null)} onDone={() => { setForm(null); load(); }} />;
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
      <p>Country code shoho likhun, + ba 0 chhara. Jemon: 8801XXXXXXXXX</p>
      <div className="row"><input value={n} onChange={e => setN(e.target.value)} placeholder="8801XXXXXXXXX" /><button onClick={save}>Save</button></div>
      <p>{msg}</p>
    </div>
  );
}

export default function Admin({ wa, onWa }) {
  const [tab, setTab] = useState('products');
  return (
    <div className="admin">
      <aside>
        <b>AuraVerse</b>
        {[['products', 'Products'], ['orders', 'Orders'], ['settings', 'Settings']].map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </aside>
      <section>
        {tab === 'products' && <Products />}
        {tab === 'orders' && <Orders admin />}
        {tab === 'settings' && <Settings wa={wa} onWa={onWa} />}
      </section>
    </div>
  );
}