import { useState, useEffect } from 'react';
import { api } from './api.js';
import Splash from './Splash.jsx';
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
import SearchBox from './SearchBox.jsx';
import ThemePicker from './ThemePicker.jsx';
import ApiStatus from './ApiStatus.jsx';

const CATS = ['Fashion', 'Beauty', 'Care', 'Lifestyle'];

const NavBtn = ({ active, onClick, children, className = '' }) => (
  <button onClick={onClick} className={'relative whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition ' + (active ? 'bg-plum-100 text-plum-800' : 'text-plum-700 hover:bg-plum-50') + ' ' + className}>{children}</button>
);
const IconBtn = ({ onClick, label, count, children }) => (
  <button onClick={onClick} aria-label={label} className="relative grid h-10 w-10 place-items-center rounded-full text-xl transition hover:bg-plum-50">
    {children}
    {count > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-plum-600 px-1 text-[10px] font-bold text-white">{count}</span>}
  </button>
);

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(localStorage.user || 'null'));
  const [view, setView] = useState(() => location.hash.startsWith('#track/') ? { page: 'track', arg: location.hash.slice(7) } : location.hash.startsWith('#pay-') ? { page: 'orders', arg: null } : { page: 'home', arg: null });
  const [splash, setSplash] = useState(() => !sessionStorage.splashSeen && !location.hash.startsWith('#track/') && !location.hash.startsWith('#pay-'));
  const [wa, setWa] = useState(''), [toast, setToast] = useState('');
  const [wishIds, setWishIds] = useState(new Set()), [cartCount, setCartCount] = useState(0), [unread, setUnread] = useState(0);

  const go = (page, arg = null) => { setView({ page, arg }); window.scrollTo(0, 0); };
  const flash = m => { setToast(m); setTimeout(() => setToast(''), 2400); };
  const finishSplash = () => { sessionStorage.splashSeen = '1'; setSplash(false); };

  const refresh = () => {
    if (!localStorage.token) { setWishIds(new Set()); setCartCount(0); return; }
    api('/wishlist').then(r => setWishIds(new Set(r.map(p => p.id)))).catch(() => {});
    api('/cart').then(r => setCartCount(r.reduce((s, i) => s + i.qty, 0))).catch(() => {});
  };

  useEffect(() => { api('/settings').then(s => setWa(s.whatsapp || '')).catch(() => {}); }, []);
  // the card payment page sends the customer back here with #pay-ok or #pay-fail
  useEffect(() => {
    const h = location.hash;
    if (!h.startsWith('#pay-')) return;
    flash(h === '#pay-ok' ? 'Payment received ✓ Thank you!' : 'The payment was not completed, so the order was cancelled. You can try again.');
    history.replaceState(null, '', location.pathname + location.search);
    refresh();
  }, []);
  useEffect(() => { refresh(); }, [user]);

  // keep the role fresh; an expired login is cleared automatically
  useEffect(() => {
    if (!localStorage.token) return;
    api('/me').then(d => {
      localStorage.token = d.token; localStorage.user = JSON.stringify(d.user); setUser(d.user);
    }).catch(e => { if (e.message === 'Login required') { localStorage.clear(); setUser(null); } });
  }, []);

  // unread notifications, checked now and every 30 seconds
  useEffect(() => {
    if (!user) { setUnread(0); return; }
    const f = () => api('/notifications').then(d => setUnread(d.unread)).catch(() => {});
    f();
    const t = setInterval(f, 30000);
    return () => clearInterval(t);
  }, [user]);

  const add = async id => {
    if (!user) { localStorage.pending = id; flash('Please login. Your item will be added to the cart.'); go('auth'); return false; }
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
    <div className="flex min-h-screen flex-col">
      <ApiStatus />
      {splash && <Splash onDone={finishSplash} />}

      {/* soft moving colour glow behind everything (follows the colour theme) */}
      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden="true">
        <div className="absolute -left-32 top-20 h-[28rem] w-[28rem] animate-aurora rounded-full blur-3xl" style={{ background: 'rgb(var(--g1) / .35)' }} />
        <div className="absolute -right-32 top-1/3 h-[32rem] w-[32rem] animate-aurora rounded-full blur-3xl" style={{ background: 'rgb(var(--g2) / .35)', animationDelay: '-9s' }} />
        <div className="absolute bottom-0 left-1/3 h-[26rem] w-[26rem] animate-aurora rounded-full blur-3xl" style={{ background: 'rgb(var(--p-300) / .30)', animationDelay: '-17s' }} />
      </div>

      <header className="sticky top-0 z-40 border-b border-plum-100/80 bg-white/70 backdrop-blur-xl">
        <div className="wrap flex items-center gap-2 py-3 sm:gap-3">
          <button onClick={() => go('home')} className="flex shrink-0 items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-2xl bg-gradient-to-br from-plum-300 via-plum-500 to-plum-700 text-lg text-white shadow-glow">✦</span>
            <span className="font-display text-xl font-bold tracking-tight text-plum-800 sm:text-2xl">AuraVerse</span>
          </button>
          <SearchBox go={go} className="ml-2 hidden max-w-md flex-1 md:block" />
          <span className="flex-1" />
          <ThemePicker />
          <IconBtn label="Wishlist" count={wishIds.size} onClick={() => needLogin('wishlist')}>♡</IconBtn>
          <IconBtn label="Cart" count={cartCount} onClick={() => needLogin('cart')}>🛍</IconBtn>
          {user && <IconBtn label="Notifications" count={unread} onClick={() => go('notifications')}>🔔</IconBtn>}
          {isAdmin && <button className="btn btn-sm hidden sm:inline-flex" onClick={() => go('admin')}>Admin</button>}
          {user?.role === 'seller' && <button className="btn btn-sm hidden sm:inline-flex" onClick={() => go('seller')}>Seller</button>}
          {user
            ? <button onClick={() => go('profile')} aria-label="Profile" className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-plum-400 to-plum-700 text-sm font-bold text-white shadow">{(user.name || 'U')[0].toUpperCase()}</button>
            : <button className="btn btn-sm" onClick={() => go('auth')}>Login</button>}
        </div>
        <div className="wrap pb-2 md:hidden"><SearchBox go={go} /></div>
        <div className="wrap flex items-center gap-1 overflow-x-auto pb-2">
          {CATS.map(c => <NavBtn key={c} onClick={() => go('shop', { category: c })}>{c}</NavBtn>)}
          <NavBtn active={page === 'stores'} onClick={() => go('stores')}>Shops</NavBtn>
          <NavBtn active={page === 'near'} onClick={() => go('near')} className="font-semibold text-plum-600">📍 Near Me</NavBtn>
          <NavBtn active={page === 'ask'} onClick={() => go('ask')} className="font-semibold text-plum-600">✨ Ask AI</NavBtn>
          {isAdmin && <NavBtn onClick={() => go('admin')} className="sm:hidden">Admin</NavBtn>}
          {user?.role === 'seller' && <NavBtn onClick={() => go('seller')} className="sm:hidden">Seller</NavBtn>}
        </div>
      </header>

      <main className="flex-1">
        {page === 'home' && <Home ctx={ctx} />}
        {page === 'shop' && <Listing key={JSON.stringify(arg)} ctx={ctx} init={arg || {}} />}
        {page === 'product' && <Product id={arg} ctx={ctx} />}
        {page === 'wishlist' && user && <Wishlist ctx={ctx} />}
        {page === 'auth' && <Auth onLogin={async u => {
          setUser(u);
          const p = localStorage.pending;
          if (p) {
            localStorage.removeItem('pending');
            try { await api('/cart', 'POST', { product_id: +p }); refresh(); flash('Added to cart ✓'); return go('cart'); } catch (e) { flash(e.message); }
          }
          go('home');
        }} />}
        {page === 'cart' && user && <Cart ctx={ctx} />}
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
      </main>

      <footer className="mt-16 bg-gradient-to-br from-plum-900 to-plum-700 text-pink-100">
        <div className="wrap grid gap-8 py-10 sm:grid-cols-3">
          <div>
            <p className="font-display text-2xl font-bold text-white">AuraVerse</p>
            <p className="mt-2 text-sm text-pink-200/80">Everything she needs, around her, made personal.</p>
          </div>
          <div className="flex flex-col items-start gap-2 text-sm">
            <p className="font-semibold text-white">Explore</p>
            <button className="hover:text-white" onClick={() => go('shop')}>Shop all</button>
            <button className="hover:text-white" onClick={() => go('near')}>Near Me map</button>
            <button className="hover:text-white" onClick={() => go('ask')}>Ask AI</button>
            {user && <button className="hover:text-white" onClick={() => go('help')}>Help &amp; support</button>}
          </div>
          <div className="text-sm">
            <p className="font-semibold text-white">Contact</p>
            {wa ? <a className="mt-2 inline-block hover:text-white" target="_blank" rel="noreferrer" href={`https://wa.me/${wa}`}>💬 WhatsApp: +{wa}</a> : <p className="mt-2 text-pink-200/70">Chat with us soon.</p>}
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-pink-200/70">© {new Date().getFullYear()} AuraVerse. All rights reserved.</div>
      </footer>

      {toast && <div className="fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 animate-fade-up rounded-full bg-plum-900 px-5 py-2.5 text-sm font-medium text-white shadow-glow">{toast}</div>}
      {wa && (
        <a target="_blank" rel="noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent('Hi! I have a question about AuraVerse.')}`}
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-[#25d366] px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:scale-105">
          💬 <span className="hidden sm:inline">Chat on WhatsApp</span>
        </a>
      )}
    </div>
  );
}
