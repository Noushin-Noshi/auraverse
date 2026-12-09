import { useState } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import { Grid } from './ui.jsx';
import { CENTER } from './NearMe.jsx';

export default function Visual({ ctx }) {
  const [img, setImg] = useState(null), [r, setR] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const pick = e => {
    const f = e.target.files[0];
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return setErr('Please choose a JPG, PNG or WebP photo');
    if (f.size > 5 * 1024 * 1024) return setErr('The photo must be 5 MB or smaller');
    const rd = new FileReader();
    rd.onload = () => { setImg({ url: rd.result, mime: f.type, b64: rd.result.split(',')[1] }); setErr(''); setR(null); };
    rd.readAsDataURL(f);
  };
  const find = async () => {
    setBusy(true); setErr('');
    try { setR(await api('/ai/visual', 'POST', { image: img.b64, mime: img.mime, lat: CENTER[0], lng: CENTER[1] })); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  const grid = (title, list) => list && list.length > 0 && (
    <div className="mt-6">
      <h3 className="mb-3 text-xl font-bold text-plum-800">{title}</h3>
      <Grid>{list.map(p => <div key={p.id} className="flex flex-col gap-1"><ProductCard p={p} {...cardProps(ctx, p)} />{p.km != null && <p className="text-center text-xs text-plum-500">{p.km} km away · {p.store}</p>}</div>)}</Grid>
    </div>
  );
  return (
    <div>
      <div className="card max-w-md space-y-3 border-2 border-dashed border-plum-200">
        <p className="font-semibold text-plum-800">Upload a photo of a dress you like</p>
        <p className="muted text-xs">JPG, PNG or WebP, up to 5 MB</p>
        <input type="file" accept="image/jpeg,image/png,image/webp" className="text-xs" onChange={pick} />
        {img && <img src={img.url} alt="Your upload" className="w-full rounded-2xl" />}
        <button className="btn" onClick={find} disabled={!img || busy}>{busy ? 'Looking…' : 'Find similar'}</button>
      </div>
      {err && <p className="err mt-3">{err}</p>}
      {r && <p className="mt-4 text-sm font-medium text-plum-700">{r.message}</p>}
      {r && r.ok && <>{grid('From AuraVerse', r.aura)}{grid('From nearby shops', r.near)}</>}
    </div>
  );
}