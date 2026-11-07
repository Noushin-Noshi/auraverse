import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Addresses({ selected, onSelect }) {
  const [list, setList] = useState([]), [f, setF] = useState({ label: 'Home' }), [open, setOpen] = useState(false), [err, setErr] = useState('');
  const load = () => api('/addresses').then(r => { setList(r); if (onSelect && !selected && r[0]) onSelect(r[0].id); });
  useEffect(() => { load(); }, []);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    try { await api('/addresses', 'POST', f); setOpen(false); setF({ label: 'Home' }); setErr(''); load(); }
    catch (e) { setErr(e.message); }
  };
  const del = id => api('/addresses/' + id, 'DELETE').then(() => { if (selected === id && onSelect) onSelect(null); load(); });
  return (
    <div>
      {list.map(a => (
        <div className="row" key={a.id}>
          {onSelect && <input type="radio" checked={selected === a.id} onChange={() => onSelect(a.id)} />}
          <span><b>{a.label}</b> · {a.line}, {a.city} · {a.phone}</span>
          <button className="ghost" onClick={() => del(a.id)}>Delete</button>
        </div>
      ))}
      {!list.length && <p>There is no saved address.</p>}
      {open ? (
        <div className="form">
          <select value={f.label} onChange={s('label')}><option>Home</option><option>Work</option><option>Other</option></select>
          <input placeholder="Address (house, road, area)" onChange={s('line')} />
          <input placeholder="City" onChange={s('city')} />
          <input placeholder="Phone" onChange={s('phone')} />
          <p className="err">{err}</p>
          <div className="row"><button onClick={save}>Save address</button><button className="ghost" onClick={() => setOpen(false)}>Cancel</button></div>
        </div>
      ) : <button className="ghost" onClick={() => setOpen(true)}>+ Add address</button>}
    </div>
  );
}