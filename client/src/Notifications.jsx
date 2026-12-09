import { useState, useEffect } from 'react';
import { api } from './api.js';
import { Empty } from './ui.jsx';

const ICON = { order: '📦', wishlist: '💝', store: '🏬', sale: '🏷️', stock: '📉' };
const LABEL = { order: 'Order updates', wishlist: 'Wishlist alerts', store: 'New products from shops I follow', sale: 'Sales and offers' };

export default function Notifications({ ctx }) {
  const [items, setItems] = useState([]), [prefs, setPrefs] = useState(null), [show, setShow] = useState(false);
  const load = () => api('/notifications').then(d => { setItems(d.items); ctx.setUnread(d.unread); });
  useEffect(() => { load(); }, []);
  const open = async n => {
    if (!n.is_read) { await api('/notifications/read', 'POST', { id: n.id }); ctx.setUnread(u => Math.max(0, u - 1)); }
    if (n.link) { const [pg, arg] = n.link.split(':'); ctx.go(pg, arg || null); } else load();
  };
  const readAll = () => api('/notifications/read', 'POST', {}).then(load);
  const openPrefs = () => { setShow(!show); api('/notification-prefs').then(setPrefs); };
  const toggle = t => api('/notification-prefs', 'PUT', { type: t, enabled: !prefs[t] }).then(() => setPrefs({ ...prefs, [t]: !prefs[t] }));
  const unread = items.filter(n => !n.is_read).length;

  return (
    <div className="page max-w-2xl">
      <div className="mb-1 flex items-center justify-between">
        <h1 className="h-sec">Notifications</h1>
        <button className="text-sm font-semibold text-plum-600 hover:text-plum-800" onClick={readAll}>Mark all as read</button>
      </div>
      <p className="muted mb-5">{unread} unread</p>
      {!items.length && <Empty icon="🔔" title="No notifications yet" text="Order updates, price drops and new arrivals will show up here." />}
      <div className="space-y-2">
        {items.map(n => (
          <button key={n.id} onClick={() => open(n)} className={'card flex w-full items-start gap-3 border-l-4 text-left transition hover:-translate-y-0.5 ' + (n.is_read ? 'border-transparent' : 'border-plum-500 bg-plum-50')}>
            <span className="text-2xl">{ICON[n.type] || '✨'}</span>
            <span className="flex-1"><span className="block text-sm font-medium text-plum-900">{n.message}</span><span className="text-xs text-plum-400">{new Date(n.created_at).toLocaleString('en-GB')}</span></span>
          </button>
        ))}
      </div>
      <button className="btn-ghost mt-6" onClick={openPrefs}>Notification settings</button>
      {show && prefs && (
        <div className="card mt-3 space-y-2">
          {Object.keys(LABEL).map(t => (
            <label key={t} className="flex items-center gap-3 text-sm"><input type="checkbox" checked={prefs[t]} onChange={() => toggle(t)} /> {LABEL[t]}</label>
          ))}
        </div>
      )}
    </div>
  );
}

export function Broadcast() {
  const [f, setF] = useState({ segment: 'all' }), [msg, setMsg] = useState('');
  const send = async () => { try { const r = await api('/admin/broadcast', 'POST', f); setMsg(`Sent to ${r.sent} customers ✓`); } catch (e) { setMsg(e.message); } };
  return (
    <div className="space-y-3">
      <h2 className="h-sec">Send a notification</h2>
      <div className="card max-w-lg space-y-3">
        <label className="label">Message<textarea className="input" rows="3" placeholder="Weekend Sale starts today: up to 30% off" onChange={e => setF({ ...f, message: e.target.value })} /></label>
        <label className="label">Send to
          <select className="input" onChange={e => setF({ ...f, segment: e.target.value })}>
            <option value="all">All customers</option><option value="buyers">Customers who ordered</option><option value="wishlist">Customers with a wishlist</option>
          </select>
        </label>
        <button className="btn" onClick={send}>Send</button>
        {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
      </div>
    </div>
  );
}