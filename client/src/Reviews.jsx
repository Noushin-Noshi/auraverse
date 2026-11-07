import { useState, useEffect } from 'react';
import { api } from './api.js';
import { uploadImage } from './upload.js';

const Stars = ({ v, set }) => <span>{[1, 2, 3, 4, 5].map(n => <b key={n} style={{ cursor: set ? 'pointer' : 'default', color: n <= v ? '#f4a261' : '#ccc', fontSize: 20 }} onClick={() => set && set(n)}>★</b>)}</span>;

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
    <div className="card form" style={{ background: '#fdf6f8' }}>
      <b>{item.name} <span className="pill green">Verified purchase</span></b>
      {[['quality', 'Product quality'], ['delivery', 'Delivery'], ['store_rating', 'Store']].map(([k, l]) => <div className="sum" key={k}><span>{l}</span><Stars v={f[k]} set={n => setF({ ...f, [k]: n })} /></div>)}
      <textarea placeholder="Share your feedback…" onChange={e => setF({ ...f, comment: e.target.value })} />
      <input type="file" accept="image/*" multiple onChange={addPhotos} />
      <div className="row">{f.photos.map(u => <img key={u} src={u} width="50" />)}</div>
      <p className="err">{msg}</p>
      <button onClick={post}>Post review</button>
    </div>
  );
}

export function ProductReviews({ id }) {
  const [list, setList] = useState([]);
  useEffect(() => { api(`/products/${id}/reviews`).then(setList); }, [id]);
  return (
    <section>
      <h3>Reviews ({list.length})</h3>
      {!list.length && <p>There are no reviews yet.</p>}
      {list.map(r => (
        <div className="card" key={r.id} style={{ marginBottom: 8 }}>
          <b>{r.user}</b> <span className="pill green">Verified purchase</span> <Stars v={r.quality} />
          <p>{r.comment}</p>
          <div className="row">{r.photos.map(u => <img key={u} src={u} width="70" style={{ borderRadius: 8 }} />)}</div>
          <small>Delivery {r.delivery}★ · Store {r.store_rating}★</small>
        </div>
      ))}
    </section>
  );
}