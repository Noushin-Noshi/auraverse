import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Stats() {
  const [data, setData] = useState(null);
  const [range, setRange] = useState('7');

  const load = () => {
    api(`/admin/stats?range=${range}`).then(setData).catch(() => {});
  };

  useEffect(() => { load(); }, [range]);

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h3>Dashboard Statistics</h3>
        <select value={range} onChange={e => setRange(e.target.value)} style={{ padding: '6px 12px' }}>
          <option value="today">Today</option>
          <option value="7">Last 7 Days</option>
          <option value="30">Last 30 Days</option>
        </select>
      </div>

      {!data && <p>Loading statistics…</p>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12, marginBottom: 20 }}>
            <div className="card">
              <h4>Total Revenue</h4>
              <h2>BDT {data.revenue}</h2>
            </div>
            <div className="card">
              <h4>Total Orders</h4>
              <h2>{data.orders}</h2>
            </div>
            <div className="card">
              <h4>Product Views</h4>
              <h2>{data.views}</h2>
            </div>
            <div className="card">
              <h4>Customers / Repeat</h4>
              <h2>{data.cust} / {data.rep}</h2>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
            <div className="card">
              <h4>Top Selling Products</h4>
              {!data.popular.length && <p>No sales data yet.</p>}
              {data.popular.map((p, i) => (
                <div key={i} style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0', borderBottom: '1px solid #eee', paddingBottom: 4 }}>
                  <span>{p.name}</span>
                  <b>{p.qty} sold</b>
                </div>
              ))}
            </div>

            <div className="card">
              <h4>Low Stock Alert (≤ 5)</h4>
              {!data.low.length && <p>All products are well-stocked.</p>}
              {data.low.map(p => (
                <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', margin: '8px 0', borderBottom: '1px solid #eee', paddingBottom: 4 }}>
                  <span>{p.name}</span>
                  <b style={{ color: p.stock <= 0 ? 'red' : 'orange' }}>{p.stock} left</b>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}