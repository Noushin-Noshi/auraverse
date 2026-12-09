import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Places() {
  const [list, setList] = useState([]), [f, setF] = useState(null), [msg, setMsg] = useState('');
  const load = () => api('/admin/stores').then(r => setList(r.filter(s => s.status === 'approved')));
  useEffect(() => { load(); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => { try { await api(`/admin/stores/${f.id}/location`, 'PUT', f); setF(null); setMsg('Saved ✓'); load(); } catch (e) { setMsg(e.message); } };

  if (f) return (
    <div className="space-y-3">
      <h2 className="h-sec">{f.name}: location</h2>
      <div className="card max-w-lg space-y-3">
        <p className="muted text-xs">Right-click a place in Google Maps to copy its latitude and longitude.</p>
        <label className="label">Category
          <select className="input" value={f.category || ''} onChange={s('category')}><option value="">None</option>{['Fashion', 'Beauty', 'Jewellery', 'Gifts'].map(c => <option key={c}>{c}</option>)}</select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">Latitude<input className="input" value={f.lat ?? ''} onChange={s('lat')} /></label>
          <label className="label">Longitude<input className="input" value={f.lng ?? ''} onChange={s('lng')} /></label>
        </div>
        <label className="label">Mall ID (if the shop is inside a mall)<input className="input" value={f.mall_id ?? ''} onChange={s('mall_id')} /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="label">Opens<input type="time" className="input" value={(f.open_time || '10:00').slice(0, 5)} onChange={s('open_time')} /></label>
          <label className="label">Closes<input type="time" className="input" value={(f.close_time || '21:00').slice(0, 5)} onChange={s('close_time')} /></label>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.delivery} onChange={s('delivery')} /> Delivery available</label>
        <label className="label">Delivery time (minutes)<input type="number" className="input" value={f.delivery_min ?? 45} onChange={s('delivery_min')} /></label>
        <div className="flex gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-ghost" onClick={() => setF(null)}>Cancel</button></div>
      </div>
    </div>
  );

  return (
    <div className="space-y-3">
      <h2 className="h-sec">Places</h2>
      {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
      {list.map(x => (
        <div className="card flex flex-wrap items-center gap-3" key={x.id}>
          <span className="flex-1 text-sm"><b>{x.name}</b> · {x.category || 'No category'} · {x.lat ? `${x.lat}, ${x.lng}` : 'No location yet'}</span>
          <button className="btn-ghost btn-sm" onClick={() => setF(x)}>Set location</button>
        </div>
      ))}
    </div>
  );
}