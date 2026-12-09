import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Returns() {
  const [returns, setReturns] = useState([]);

  const load = () => {
    api('/admin/returns').then(setReturns).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const updateStatus = async (id, status) => {
    try {
      await api(`/admin/returns/${id}`, 'PATCH', { status });
      load();
    } catch (e) {
      alert(e.message);
    }
  };

  return (
    <div>
      <h3>Manage Return Requests</h3>
      {!returns.length && <p>No return requests found.</p>}
      {returns.map(r => (
        <div className="card" key={r.id} style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <b>Return ID #{r.id}</b> (Order #{r.order_id})<br />
              <small>User: {r.user_name} | Status: <b>{r.status}</b></small>
              <p style={{ margin: '8px 0' }}>Reason: {r.reason}</p>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {r.status !== 'Approved' && (
                <button 
                  style={{ background: '#5cb85c', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: 4, cursor: 'pointer' }} 
                  onClick={() => updateStatus(r.id, 'Approved')}
                >
                  Approve
                </button>
              )}
              {r.status !== 'Rejected' && (
                <button 
                  style={{ background: '#d9534f', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: 4, cursor: 'pointer' }} 
                  onClick={() => updateStatus(r.id, 'Rejected')}
                >
                  Reject
                </button>
              )}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}