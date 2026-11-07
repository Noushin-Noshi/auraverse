import { useState, useEffect } from 'react';
import { api } from './api.js';
import Auth from './Auth.jsx';
import Home from './Home.jsx';
import Listing from './Listing.jsx';
import Product from './Product.jsx';
import Wishlist from './Wishlist.jsx';
import Cart from './Cart.jsx';
import Orders from './Orders.jsx';
import Profile from './Profile.jsx';
import Admin from './Admin.jsx';
import Track from './Track.jsx';
import Seller from './Seller.jsx';
import SellerApply from './SellerApply.jsx';
import StoreList, { Store } from './Stores.jsx';
import NearMe from './NearMe.jsx';
import Mall from './Mall.jsx';
import Notifications from './Notifications.jsx';
import Help from './Help.jsx';
import Ask from './Ask.jsx';

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.user || 'null'));
  const [view, setView] = useState(() => location.hash.startsWith('#track/') ? { page: 'track', arg: location.hash.slice(7) } : { page: 'home', arg: null });
  const [wa, setWa] = useState(''), [toast, setToast] = useState(''), [nq, setNq] = useState('');
  const [wishIds, setWishIds] = useState(new Set()), [cartCount, setCartCount] = useState(0);
  const [unread, setUnread] = useState(0);

  const go = (page, arg = null) => { setView({ page, arg }); window.scrollTo(0, 0); };
  const flash = m => { setToast(m); setTimeout(() => setToast(''), 2200); };

  const refresh = () => {
    if (!localStorage.token) { setWishIds(new Set()); setCartCount(0); return; }
    api('/wishlist').then(r => setWishIds(new Set(r.map(p => p.id)))).catch(() => {});
    api('/cart').then(r => setCartCount(r.reduce((s, i) => s + i.qty, 0))).catch(() => {});
  };

  useEffect(() => { api('/settings').then(s => setWa(s.whatsapp || '')).catch(() => {}); }, []);
  useEffect(() => { refresh(); }, [user]);

  useEffect(() => {
    if (!localStorage.token) return;
    api('/me').then(d => {
      localStorage.token = d.token;
      localStorage.user = JSON.stringify(d.user);
      setUser(d.user);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) { setUnread(0); return; }
    const f = () => api('/notifications').then(d => setUnread(d.unread)).catch(() => {});
    f();
    const t = setInterval(f, 30000);
    return () => clearInterval(t);
  }, [user]);

  const add = async id => {
    if (!user) { go('auth'); return false; }
    try { await api('/cart', 'POST', { product_id: id }); refresh(); flash('Added to cart ✓'); return true; }
    catch (e) { flash(e.message); return false; }
  };

  const toggleWish = async id => {
    if (!user) return go('auth');
    try {
      if (wishIds.has(id)) await api('/wishlist/' + id, 'DELETE');
      else await api('/wishlist', 'POST', { product_id: id });
      refresh();
    } catch (e) { flash(e.message); }
  };

  const logout = () => { localStorage.clear(); setUser(null); go('home'); };
  const needLogin = p => user ? go(p) : go('auth');
  const isAdmin = user?.role === 'admin';
  const ctx = { user, setUser, go, add, toggleWish, wishIds, wa, flash, refresh, logout, setUnread };
  const { page, arg } = view;

  return (
    <>
      <nav>
        <b onClick={() => go('home')}>AuraVerse</b>
        <input className="navsearch" placeholder="Search dresses, bags, shops" value={nq} onChange={e => setNq(e.target.value)} onKeyDown={e => e.key === 'Enter' && go('shop', { q: nq })} />
        {['Fashion', 'Beauty', 'Care', 'Lifestyle'].map(c => <button key={c} onClick={() => go('shop', { category: c })}>{c}</button>)}
        <button onClick={() => go('stores')}>Shops</button>
        <button className="nm" onClick={() => go('near')}>Near Me</button>
        <button onClick={() => go('ask')}>Ask AI</button>
        <span className="sp" />
        <button onClick={() => needLogin('wishlist')}>Wishlist{wishIds.size > 0 && <i className="cnt">{wishIds.size}</i>}</button>
        <button onClick={() => needLogin('cart')}>Cart{cartCount > 0 && <i className="cnt">{cartCount}</i>}</button>
        {user && <button onClick={() => go('notifications')}>🔔{unread > 0 && <i className="cnt">{unread}</i>}</button>}
        {isAdmin && <button onClick={() => go('admin')}>Admin</button>}
        {user?.role === 'seller' && <button onClick={() => go('seller')}>Seller</button>}
        {user ? <button onClick={() => go('profile')}>Profile</button> : <button onClick={() => go('auth')}>Login</button>}
      </nav>

      {page === 'home' && <Home ctx={ctx} />}
      {page === 'shop' && <Listing key={JSON.stringify(arg)} ctx={ctx} init={arg || {}} />}
      {page === 'product' && <Product id={arg} ctx={ctx} />}
      {page === 'wishlist' && user && <Wishlist ctx={ctx} />}
      {page === 'auth' && <Auth onLogin={u => { setUser(u); go('home'); }} />}
      {page === 'cart' && user && <Cart go={go} ctx={ctx} />}
      {page === 'orders' && user && <Orders />}
      {page === 'profile' && user && <Profile ctx={ctx} />}
      {page === 'admin' && isAdmin && <Admin wa={wa} onWa={setWa} />}
      {page === 'track' && <Track token={arg} />}
      {page === 'stores' && <StoreList ctx={ctx} />}
      {page === 'store' && <Store id={arg} ctx={ctx} />}
      {page === 'sellerapply' && user && <SellerApply ctx={ctx} />}
      {page === 'seller' && user?.role === 'seller' && <Seller />}
      {page === 'near' && <NearMe ctx={ctx} />}
      {page === 'mall' && <Mall id={arg} ctx={ctx} />}
      {page === 'notifications' && user && <Notifications ctx={ctx} />}
      {page === 'help' && user && <Help ctx={ctx} />}
      {page === 'ask' && <Ask key={JSON.stringify(arg)} ctx={ctx} arg={arg} />}

      {toast && <div className="toast">{toast}</div>}
      {wa && <a className="wa" target="_blank" rel="noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent('Hi! I have a question about AuraVerse.')}`}>💬 WhatsApp</a>}
      {wa && <footer>WhatsApp: +{wa}</footer>}
    </>
  );
}