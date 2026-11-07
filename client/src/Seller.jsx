import { useState, useEffect } from 'react';
import { api } from './api.js';
import Orders from './Orders.jsx';
import { Products } from './Admin.jsx';
import { Offers } from './Catalog.jsx';
import { AdminReturns } from './Support.jsx';

export default function Seller() {
  const [tab, setTab] = useState('summary'), [sum, setSum] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/seller/summary').then(setSum).catch(e => setErr(e.message)); }, []);
  if (err) return <main><p className="err">{err}</p></main>;
  return (
    <div className="admin">
      <aside>
        <b>{sum ? sum.store.name : '…'}</b>
        {[
          ['summary', 'Summary'], 
          ['orders', 'Orders'], 
          ['products', 'Products'], 
          ['offers', 'Offers'],
          ['returns', 'Returns']
        ].map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
      </aside>
      <section>
        {tab === 'summary' && sum && (
          <div className="stats">
            <div className="stat"><small>Today</small><b>BDT {sum.today}</b></div>
            <div className="stat"><small>Total sales</small><b>BDT {sum.total}</b></div>
            <div className="stat"><small>Orders</small><b>{sum.orders}</b></div>
            <div className="stat"><small>Followers</small><b>{sum.followers}</b></div>
          </div>
        )}
        {tab === 'orders' && <Orders admin />}
        {tab === 'products' && <Products base="/seller/products" />}
        {tab === 'offers' && <Offers base="/seller/products" />}
        {tab === 'returns' && <AdminReturns />}
      </section>
    </div>
  );
}