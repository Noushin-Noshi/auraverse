import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Panel, Loading } from './ui.jsx';
import Orders from './Orders.jsx';
import { Products } from './Admin.jsx';
import { Offers } from './Catalog.jsx';
import { AdminReturns } from './Support.jsx';

const TABS = [['summary', 'Summary', '📊'], ['orders', 'Orders', '📦'], ['products', 'Products', '👗'], ['offers', 'Offers', '🏷️'], ['returns', 'Returns', '↩️']];

export default function Seller() {
  const [tab, setTab] = useState('summary'), [sum, setSum] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/seller/summary').then(setSum).catch(e => setErr(e.message)); }, []);
  if (err) return <div className="page"><p className="err">{err}</p></div>;
  if (!sum) return <Loading />;
  const STATS = [['💰', 'Today', `BDT ${sum.today}`], ['📈', 'Total sales', `BDT ${sum.total}`], ['📦', 'Orders', sum.orders], ['💜', 'Followers', sum.followers]];
  return (
    <Panel title={sum.store.name} tabs={TABS} tab={tab} setTab={setTab}>
      {tab === 'summary' && (
        <div className="space-y-4">
          <h2 className="h-sec">Welcome back, {sum.store.name}</h2>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {STATS.map(([i, l, v]) => (
              <div key={l} className="rounded-3xl bg-gradient-to-br from-pink-100 to-amber-100 p-4 shadow-soft ring-1 ring-white">
                <span className="text-2xl">{i}</span><p className="mt-2 text-xs font-medium text-plum-700">{l}</p><p className="font-display text-2xl font-bold text-plum-900">{v}</p>
              </div>
            ))}
          </div>
        </div>
      )}
      {tab === 'orders' && <Orders admin />}
      {tab === 'products' && <Products base="/seller/products" />}
      {tab === 'offers' && <Offers base="/seller/products" />}
      {tab === 'returns' && <AdminReturns />}
    </Panel>
  );
}