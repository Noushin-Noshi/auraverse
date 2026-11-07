import { useState, useEffect } from 'react';
import { api } from './api.js';
import Auth from './Auth.jsx';
import Listing from './Listing.jsx';
import Product from './Product.jsx';
import Cart from './Cart.jsx';
import Orders from './Orders.jsx';
import Admin from './Admin.jsx';
export default function App() {  
  const [user, setUser] = useState(() => JSON.parse(localStorage.user || 'null'));  
  const [view, setView] = useState({ page: 'shop', arg: null });  
  const [wa, setWa] = useState(''), [toast, setToast] = useState('');  
  const go = (page, arg = null) => { setView({ page, arg }); window.scrollTo(0, 0); };  
  const flash = m => { setToast(m); setTimeout(() => setToast(''), 2200); };  
  useEffect(() => { api('/settings').then(s => setWa(s.whatsapp || '')).catch(() => {}); }, []);  
  const add = async id => {    
    if (!user) { go('auth'); return false; }    
    try { await api('/cart', 'POST', { product_id: id }); flash('Added to cart ✓'); return true; }    
    catch (e) { flash(e.message); return false; }  
  };  
  const logout = () => { localStorage.clear(); setUser(null); go('shop'); };  
  const isAdmin = user?.role === 'admin';  
  const ctx = { user, go, add, wa, flash };  
  const { page, arg } = view;  
  return (    
    <>      
      <nav>        
        <b>AuraVerse</b>        
        <button onClick={() => go('shop')}>Shop</button>        
        {user && <button onClick={() => go('cart')}>Cart</button>}        
        {user && !isAdmin && <button onClick={() => go('orders')}>My orders</button>}        
        {isAdmin && <button onClick={() => go('admin')}>Admin</button>}        
        {user ? <button onClick={logout}>Logout ({user.name})</button> : <button onClick={() => go('auth')}>Login</button>}      
      </nav>      
      {page === 'shop' && <Listing key={JSON.stringify(arg)} ctx={ctx} init={arg || {}} />}      
      {page === 'product' && <Product id={arg} ctx={ctx} />}      
      {page === 'auth' && <Auth onLogin={u => { setUser(u); go('shop'); }} />}      
      {page === 'cart' && <Cart go={go} ctx={ctx} />}      
      {page === 'orders' && <Orders />}      
      {page === 'admin' && isAdmin && <Admin wa={wa} onWa={setWa} />}      
      {toast && <div className="toast">{toast}</div>}      
      {wa && <a className="wa" target="_blank" rel="noreferrer" href={`https://wa.me/${wa}?text=${encodeURIComponent('Hi! I have a question about AuraVerse.')}`}>💬 WhatsApp</a>}      
      {wa && <footer>WhatsApp: +{wa}</footer>}    
    </>  );
}