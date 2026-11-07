import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Places() {
  const [list, setList] = useState([]), [f, setF] = useState(null), [msg, setMsg] = useState('');
  const load = () => api('/admin/stores').then(r => setList(r.filter(s => s.status === 'approved')));
  useEffect(() => { load(); }, []);

  const s = k => e => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => { 
    try { 
      await api(`/admin/stores/${f.id}/location`, 'PUT', f); 
      setF(null); 
      setMsg('Saved ✓'); 
      load(); 
    } catch (e) { 
      setMsg(e.message); 
    } 
  };

  if (f) return (
    <div className="card form">
      <h3>{f.name}: location</h3>
      <small>Right-click on Google Maps to copy latitude and longitude.</small>
      <label>Category
        <select value={f.category || ''} onChange={s('category')}>
          <option value="">— Select Category —</option>
          {['Fashion', 'Beauty', 'Jewellery', 'Gifts'].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
      </label>
      <label>Latitude<input value={f.lat ?? ''} onChange={s('lat')} placeholder="24.8949" /></label>
      <label>Longitude<input value={f.lng ?? ''} onChange={s('lng')} placeholder="91.8687" /></label>
      <label>Mall ID (if inside a mall)<input value={f.mall_id ?? ''} onChange={s('mall_id')} placeholder="e.g. 1" /></label>
      <label>Opens<input type="time" value={(f.open_time || '10:00').slice(0, 5)} onChange={s('open_time')} /></label>
      <label>Closes<input type="time" value={(f.close_time || '21:00').slice(0, 5)} onChange={s('close_time')} /></label>
      <label><input type="checkbox" checked={!!f.delivery} onChange={s('delivery')} /> Delivery available</label>
      <label>Delivery time (mins)<input type="number" value={f.delivery_min ?? 45} onChange={s('delivery_min')} /></label>
      <div className="row">
        <button onClick={save}>Save</button>
        <button className="ghost" onClick={() => setF(null)}>Cancel</button>
      </div>
    </div>
  );

  return (
    <>
      <p>{msg}</p>
      {list.map(x => (
        <div className="row" key={x.id} style={{ marginBottom: 8, alignItems: 'center' }}>
          <span style={{ flex: 1 }}>{x.name} · {x.category || '—'} · {x.lat ? `${x.lat}, ${x.lng}` : 'No location set'}</span>
          <button className="ghost" onClick={() => setF(x)}>Set location</button>
        </div>
      ))}
    </>
  );
}