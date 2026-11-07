import { useState, useEffect } from 'react';
import { api } from './api.js';
import Cart from './Cart.jsx';
import Orders from './Orders.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];

function Auth({ onLogin }) {  
  const [reg, setReg] = useState(false), [f, setF] = useState({}), [err, setErr] = useState('');  
  const s = k => e => setF({ ...f, [k]: e.target.value });  
  const go = async () => {    
    try {      
      // Added '/api' prefix to register and login endpoints
      const d = await api(reg ? '/api/register' : '/api/login', 'POST', f);      
      localStorage.token = d.token; 
      localStorage.user = JSON.stringify(d.user); 
      onLogin(d.user);    
    } catch (e) { 
      setErr(e.message); 
    }  
  };  
  return (    
    <main>      
      <h2>{reg ? 'Register' : 'Login'}</h2>      
      <div className="row">        
        {reg && <input placeholder="Name" onChange={s('name')} />}        
        <input placeholder="Email" onChange={s('email')} />        
        <input type="password" placeholder="Password" onChange={s('password')} />        
        <button onClick={go}>{reg ? 'Sign up' : 'Login'}</button>      
      </div>      
      <p className="err">{err}</p>      
      <a href="#" onClick={e => { e.preventDefault(); setReg(!reg); }}>
        {reg ? 'Have an account? Login' : 'New here? Register'}
      </a>    
    </main>  );
}

function Shop({ user, go }) {
  const [list, setList] = useState([]), [q, setQ] = useState(''), [mood, setMood] = useState(''), [msg, setMsg] = useState('');  
  
  // Added '/api' prefix to products endpoint
  const load = () => api(`/api/products?q=${encodeURIComponent(q)}&mood=${mood}`).then(setList);  
  useEffect(() => { load(); }, [mood]);  

  const add = async id => {    
    if (!user) return go('auth');    
    try { 
      // Added '/api' prefix to cart endpoint
      await api('/api/cart', 'POST', { product_id: id }); 
      setMsg('Added to cart ✓'); 
    } catch (e) { 
      setMsg(e.message); 
    }  
  };  

  const jump = id => document.getElementById(id).scrollIntoView({ behavior: 'smooth' });  

  return (    
    <main>      
      <section className="hero">        
        <h1>What are you looking for today?</h1>        
        <div className="ask">          
          <input 
            value={q} 
            placeholder="Budget 2000, birthday tomorrow, pink/black" 
            onChange={e => setQ(e.target.value)} 
            onKeyDown={e => e.key === 'Enter' && load()} 
          />          
          <button onClick={load}>Ask AuraVerse</button>        
        </div>        
        <div className="row">          
          <button className="ghost" onClick={() => jump('moods')}>Explore My Style</button>          
          <button className="ghost" onClick={() => jump('shop')}>Shop Now</button>        
        </div>        
        <div id="moods" className="chips">          
          <span>What's your vibe?</span>          
          {MOODS.map(m => (
            <button key={m} className={mood === m ? 'on' : ''} onClick={() => setMood(mood === m ? '' : m)}>
              {m}
            </button>
          ))}        
        </div>      
      </section>      
      <h2 id="shop">Made for You by AuraVerse</h2>      
      <p>{msg}</p>      
      <div className="grid">        
        {list.map(p => (          
          <div className="card" key={p.id}>            
            <div className="img" style={{ backgroundImage: `url(${p.image})` }}>              
              {p.old_price && <span className="badge">Sale</span>}
              <span className="heart">♡</span>
            </div>            
            <b>{p.name}</b>
            <small>{p.store}</small>            
            <div className="price">              
              <span>BDT {p.price}{p.old_price && <s>{p.old_price}</s>}</span>              
              {p.stock > 0 ? <button className="plus" onClick={() => add(p.id)}>+</button> : <em>Out of stock</em>}            
            </div>            
            {p.stock > 0 && p.stock <= 5 && <div className="low">Only {p.stock} left</div>}          
          </div>        
        ))}      
      </div>    
    </main>  );
}

export default function App() {  
  const [user, setUser] = useState(() => JSON.parse(localStorage.user || 'null')), 
        [page, go] = useState('shop');  

  const logout = () => { 
    localStorage.clear(); 
    setUser(null); 
    go('shop'); 
  };  

  const admin = user && ['admin', 'seller'].includes(user.role);  

  return (    
    <>      
      <nav>        
        <b>AuraVerse</b>        
        <button onClick={() => go('shop')}>Shop</button>        
        {user && <button onClick={() => go('cart')}>Cart</button>}        
        {user && <button onClick={() => go('orders')}>{admin ? 'Manage orders' : 'My orders'}</button>}        
        {user ? <button onClick={logout}>Logout ({user.name})</button> : <button onClick={() => go('auth')}>Login</button>}      
      </nav>      
      {page === 'shop' && <Shop user={user} go={go} />}      
      {page === 'auth' && <Auth onLogin={u => { setUser(u); go('shop'); }} />}      
      {page === 'cart' && <Cart go={go} />}      
      {page === 'orders' && <Orders admin={admin} />}    
    </>  );
}