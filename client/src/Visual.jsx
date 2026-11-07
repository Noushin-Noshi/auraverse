import { useState } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import { CENTER } from './NearMe.jsx';

export default function Visual({ ctx }) {
  const [img, setImg] = useState(null), [r, setR] = useState(null), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const pick = e => {
    const f = e.target.files[0];
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) return setErr('Please choose a JPG, PNG or WebP photo');
    if (f.size > 5 * 1024 * 1024) return setErr('Photo must be 5 MB or smaller');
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
    <>
      <h3>{title}</h3>
      <div className="grid">{list.map(p => <div key={p.id}><ProductCard p={p} {...cardProps(ctx, p)} />{p.km != null && <small>{p.km} km away · {p.store}</small>}</div>)}</div>
    </>
  );
  return (
    <>
      <div className="card form" style={{ maxWidth: 420 }}>
        <b>Upload a dress photo</b><small>JPG, PNG or WebP, up to 5 MB</small>
        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pick} />
        {img && <img src={img.url} style={{ width: '100%', borderRadius: 12 }} />}
        <button onClick={find} disabled={!img || busy}>{busy ? 'Looking…' : 'Find similar'}</button>
      </div>
      <p className="err">{err}</p>
      {r && <p>{r.message}</p>}
      {r && r.ok && <>{grid('From AuraVerse', r.aura)}{grid('From nearby shops', r.near)}</>}
    </>
  );
}