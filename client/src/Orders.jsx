import { useState, useEffect } from 'react';
import { api } from './api.js';

const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];

export default function Orders({ admin }) {
  const [list, setList] = useState([]), [msg, setMsg] = useState('');

  // Added '/api' prefix to match backend routes
  const load = () => api(admin ? '/api/admin/orders' : '/api/orders').then(setList).catch(e => setMsg(e.message));
  useEffect(() => { load(); }, [admin]);

  const advance = async id => {
    try {
      // Added '/api' prefix here as well
      await api(`/api/suborders/${id}/advance`, 'PATCH');
      load();
    } catch (e) {
      setMsg(e.message);
    }
  };

  return (
    <main>
      <h2>{admin ? 'Manage Orders' : 'My Orders'}</h2>
      <p className="err">{msg}</p>
      {list.length === 0 && <p>No orders yet.</p>}
      {list.map(o => (
        <div className="card" key={o.id} style={{ marginBottom: '16px', padding: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
            <b>Order #{o.id} ({o.store})</b>
            <small>{new Date(o.created_at).toLocaleString()}</small>
          </div>
          <p style={{ margin: '4px 0' }}><b>Address:</b> {o.address}</p>
          <div style={{ margin: '8px 0' }}>
            {o.items?.map((i, idx) => (
              <div key={idx} style={{ fontSize: '14px', color: '#555' }}>
                • {i.name} (x{i.qty}) - BDT {i.price * i.qty}
              </div>
            ))}
          </div>

          <div className="steps">
            {STAGES.map((s, idx) => (
              <span key={s} className={o.status > idx ? 'done' : ''}>
                {s}
              </span>
            ))}
          </div>

          {admin && o.status < 7 && (
            <div className="row" style={{ marginTop: '10px' }}>
              <button onClick={() => advance(o.id)}>
                Move to: {STAGES[o.status]}
              </button>
            </div>
          )}
        </div>
      ))}
    </main>
  );
}