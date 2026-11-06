import { useState, useEffect } from 'react';
import { api } from './api.js';

const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];

export default function Orders({ admin }) {
  const [list, setList] = useState([]);
  const [err, setErr] = useState('');

  const load = () => {
    api(admin ? '/admin/orders' : '/orders')
      .then(setList)
      .catch(e => setErr(e.message));
  };

  useEffect(() => { 
    load(); 
  }, [admin]);

  const advance = (id) => {
    api(`/suborders/${id}/advance`, 'PATCH')
      .then(() => load())
      .catch(e => setErr(e.message));
  };

  return (
    <main style={{ padding: '20px' }}>
      <h2>{admin ? 'Manage Orders' : 'My Orders'}</h2>
      {err && <p style={{ color: 'red' }}>{err}</p>}
      {!list.length && <p>No orders found.</p>}
      {list.map(o => (
        <div className="card" key={o.id} style={{ border: '1px solid #ddd', padding: '15px', borderRadius: '8px', marginBottom: '15px', background: '#fff' }}>
          <b>Order #{o.order_id}-{o.id}</b> · Store: {o.store} · Status: <b>{o.stage_name}</b>
          <div style={{ display: 'flex', gap: '5px', margin: '10px 0', flexWrap: 'wrap' }}>
            {STAGES.map((n, i) => (
              <span key={n} style={{ fontSize: '12px', padding: '4px 8px', borderRadius: '4px', background: i < o.status ? '#27ae60' : '#eee', color: i < o.status ? '#fff' : '#333' }}>
                {n}
              </span>
            ))}
          </div>
          {o.items && o.items.map((i, k) => (
            <div key={k} style={{ fontSize: '14px', color: '#555' }}>{i.name} × {i.qty} — BDT {i.price}</div>
          ))}
          {admin && o.status < 7 && (
            <div style={{ marginTop: '10px' }}>
              <button onClick={() => advance(o.id)} style={{ padding: '6px 12px', background: '#5a2d82', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}>
                Move to: {STAGES[o.status]}
              </button>
            </div>
          )}
        </div>
      ))}
    </main>
  );
}