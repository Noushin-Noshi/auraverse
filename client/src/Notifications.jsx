import { useState, useEffect } from 'react';
import { api } from './api.js';

const ICON = { order: '📦', wishlist: '💝', store: '🏬', sale: '🏷️' };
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
    <main className="narrow">
      <div className="sec"><h2 style={{ margin: 0 }}>Notifications</h2><a href="#" onClick={e => { e.preventDefault(); readAll(); }}>Mark all as read</a></div>
      <p>{unread} unread</p>
      {!items.length && <p>Kono notification nai.</p>}
      {items.map(n => (
        <div key={n.id} className={'card nitem' + (n.is_read ? '' : ' unread')} onClick={() => open(n)}>
          {ICON[n.type]} {n.message}<br /><small>{new Date(n.created_at).toLocaleString('en-GB')}</small>
        </div>
      ))}
      <button className="ghost" onClick={openPrefs}>Notification settings</button>
      {show && prefs && <div className="card form" style={{ marginTop: 8 }}>{Object.keys(LABEL).map(t => <label key={t}><span><input type="checkbox" checked={prefs[t]} onChange={() => toggle(t)} /> {LABEL[t]}</span></label>)}</div>}
    </main>
  );
}

export function Broadcast() {
  const [f, setF] = useState({ segment: 'all' }), [msg, setMsg] = useState('');
  const send = async () => { try { const r = await api('/admin/broadcast', 'POST', f); setMsg(`Sent to ${r.sent} customers ✓`); } catch (e) { setMsg(e.message); } };
  return (
    <div className="card form">
      <h3>Send notification</h3>
      <label>Message<textarea placeholder="Weekend Sale starts today – up to 30% off" onChange={e => setF({ ...f, message: e.target.value })} /></label>
      <label>Send to<select onChange={e => setF({ ...f, segment: e.target.value })}><option value="all">All customers</option><option value="buyers">Customers who ordered</option><option value="wishlist">Customers with a wishlist</option></select></label>
      <button onClick={send}>Send</button><p>{msg}</p>
    </div>
  );
}