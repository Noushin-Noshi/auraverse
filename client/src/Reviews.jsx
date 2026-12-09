import { useState, useEffect } from 'react';
import { api } from './api.js';
import { uploadImage } from './upload.js';
import { Stars } from './ui.jsx';

export function ReviewForm({ item, onDone }) {
  const [f, setF] = useState({ quality: 0, delivery: 0, store_rating: 0, comment: '', photos: [] }), [msg, setMsg] = useState('');
  const addPhotos = async e => {
    try {
      const urls = [];
      for (const x of [...e.target.files].slice(0, 5 - f.photos.length)) urls.push(await uploadImage(x));
      setF(v => ({ ...v, photos: [...v.photos, ...urls] }));
    } catch (er) { setMsg(er.message); }
  };
  const post = async () => { try { await api('/reviews', 'POST', { ...f, order_item_id: item.id }); onDone(); } catch (e) { setMsg(e.message); } };
  return (
    <div className="mt-2 space-y-3 rounded-2xl bg-plum-50 p-4">
      <p className="font-semibold text-plum-800">{item.name} <span className="pill bg-emerald-500">Verified purchase</span></p>
      {[['quality', 'Product quality'], ['delivery', 'Delivery'], ['store_rating', 'Store']].map(([k, l]) => (
        <div className="flex items-center justify-between text-sm" key={k}><span>{l}</span><Stars v={f[k]} set={n => setF({ ...f, [k]: n })} /></div>
      ))}
      <textarea className="input" rows="3" placeholder="Share your feedback…" onChange={e => setF({ ...f, comment: e.target.value })} />
      <input type="file" accept="image/*" multiple className="text-xs" onChange={addPhotos} />
      <div className="flex flex-wrap gap-2">{f.photos.map(u => <img key={u} src={u} alt="" className="h-14 w-14 rounded-xl object-cover" />)}</div>
      {msg && <p className="err">{msg}</p>}
      <button className="btn btn-sm" onClick={post}>Post review</button>
    </div>
  );
}

export function ProductReviews({ id }) {
  const [list, setList] = useState([]);
  useEffect(() => { api(`/products/${id}/reviews`).then(setList); }, [id]);
  return (
    <section>
      <h2 className="h-sec mb-4">Reviews ({list.length})</h2>
      {!list.length && <p className="muted">No reviews yet. Be the first after your order arrives.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {list.map(r => (
          <div className="card" key={r.id}>
            <div className="flex flex-wrap items-center gap-2"><b className="text-plum-800">{r.user}</b><span className="pill bg-emerald-500">Verified purchase</span><Stars v={r.quality} /></div>
            {r.comment && <p className="mt-2 text-sm text-plum-800/80">{r.comment}</p>}
            {r.photos.length > 0 && <div className="mt-2 flex flex-wrap gap-2">{r.photos.map(u => <img key={u} src={u} alt="" className="h-16 w-16 rounded-xl object-cover" />)}</div>}
            <p className="mt-2 text-xs text-plum-400">Delivery {r.delivery}★ · Store {r.store_rating}★</p>
          </div>
        ))}
      </div>
    </section>
  );
}