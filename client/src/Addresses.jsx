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
    <div className="space-y-2">
      {list.map(a => (
        <label key={a.id} className={'flex cursor-pointer items-start gap-3 rounded-2xl border p-3 transition ' + (selected === a.id ? 'border-plum-500 bg-plum-50' : 'border-plum-100 bg-white hover:border-plum-300')}>
          {onSelect && <input type="radio" className="mt-1" checked={selected === a.id} onChange={() => onSelect(a.id)} />}
          <span className="min-w-0 flex-1 text-sm"><b className="text-plum-800">{a.label}</b><br />{a.line}, {a.city}<br /><span className="text-plum-700/70">{a.phone}</span></span>
          <button type="button" className="text-xs font-semibold text-rose-500 hover:text-rose-700" onClick={e => { e.preventDefault(); del(a.id); }}>Delete</button>
        </label>
      ))}
      {!list.length && <p className="muted">No saved address yet.</p>}
      {open ? (
        <div className="space-y-2 rounded-2xl bg-plum-50 p-3">
          <select className="input" value={f.label} onChange={s('label')}><option>Home</option><option>Work</option><option>Other</option></select>
          <input className="input" placeholder="Address (house, road, area)" onChange={s('line')} />
          <input className="input" placeholder="City" onChange={s('city')} />
          <input className="input" placeholder="Phone number" onChange={s('phone')} />
          {err && <p className="err">{err}</p>}
          <div className="flex gap-2"><button className="btn btn-sm" onClick={save}>Save address</button><button className="btn-ghost btn-sm" onClick={() => setOpen(false)}>Cancel</button></div>
        </div>
      ) : <button className="btn-ghost btn-sm" onClick={() => setOpen(true)}>+ Add address</button>}
    </div>
  );
}