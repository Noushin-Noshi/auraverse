import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Cart({ go }) {  
  const [items, setItems] = useState([]), [addr, setAddr] = useState(''), [err, setErr] = useState('');  
  
  // Added '/api' prefix to cart load endpoint
  const load = () => api('/api/cart').then(setItems);  
  useEffect(() => { load(); }, []);  

  const total = items.reduce((s, i) => s + i.price * i.qty, 0);  

  const order = async () => { 
    try { 
      // Added '/api' prefix to orders endpoint
      await api('/api/orders', 'POST', { address: addr }); 
      go('orders'); 
    } catch (e) { 
      setErr(e.message); 
    } 
  };  

  return (    
    <main>      
      <h2>Cart</h2>      
      {items.map(i => (        
        <div className="row" key={i.product_id}>          
          <img src={i.image} width="50" style={{ borderRadius: '8px' }} />
          <span>{i.name} × {i.qty}</span>
          <b>BDT {i.price * i.qty}</b>          
          {/* Added '/api' prefix to delete cart item endpoint */}
          <button onClick={() => api('/api/cart/' + i.product_id, 'DELETE').then(load)}>Remove</button>        
        </div>      
      ))}      
      {items.length ? (        
        <>          
          <h3>Total: BDT {total}</h3>          
          <textarea 
            placeholder="Delivery address" 
            value={addr} 
            onChange={e => setAddr(e.target.value)} 
            style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #d9c3cf' }} 
          />          
          <div className="row">
            <span>Payment: Cash on Delivery</span>
            <button onClick={order}>Place order</button>
          </div>          
          <p className="err">{err}</p>        
        </>      ) : <p>Cart is empty.</p>}    
    </main>  );
}