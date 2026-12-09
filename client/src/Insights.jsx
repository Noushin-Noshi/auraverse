import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Loading } from './ui.jsx';

const LABEL = { rating: 'Rating', sales: 'Sales', stock: 'Stock', price: 'Price and discount', reviews: 'Reviews', pref: 'Customer preference' };

export default function Insights() {
  const [d, setD] = useState(null), [err, setErr] = useState('');
  const [w, setW] = useState(null), [msg, setMsg] = useState('');
  useEffect(() => {
    api('/admin/insights').then(setD).catch(e => setErr(e.message));
    api('/admin/score-weights').then(setW).catch(() => setW(null));
  }, []);
  const save = async () => { try { setW(await api('/admin/score-weights', 'PUT', w)); setMsg('Saved ✓ Scores were recalculated.'); } catch (e) { setMsg(e.message); } };

  return (
    <div className="space-y-4">
      <h2 className="h-sec">AI insights</h2>
      {err && <p className="err">{err}</p>}
      {!d && !err && <Loading />}
      {d && d.items.map((i, k) => (
        <div className="card flex gap-3" key={k}>
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-plum-100 to-pink-200 text-xl">💡</span>
          <div><p className="font-semibold text-plum-900">{i.text}</p><p className="mt-1 text-xs text-plum-500">Metric: {i.metric}</p></div>
        </div>
      ))}
      {d && <p className="muted text-xs">Advice only. You decide what to change.{d.ai ? ' Wording by AI.' : ''}</p>}

      {w && (
        <div className="card max-w-lg space-y-3">
          <h3 className="text-xl font-bold text-plum-800">Smart Score weights</h3>
          <p className="muted text-xs">How much each factor counts when products are ranked (0 to 100).</p>
          {Object.keys(LABEL).map(k => (
            <label key={k} className="label">{LABEL[k]}<input type="number" className="input" value={w[k]} onChange={e => setW({ ...w, [k]: e.target.value })} /></label>
          ))}
          <button className="btn" onClick={save}>Save weights</button>
          {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
        </div>
      )}
    </div>
  );
}