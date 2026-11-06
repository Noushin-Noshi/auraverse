import { useState, useEffect } from 'react';
import { api } from './api.js';

const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];

export default function Orders({ admin }) {  
  const [list, setList] = useState([]), [err, setErr] = useState('');  
  
  const load = () => api(admin ? '/admin/orders' : '/orders').then(setList);  
  useEffect(() => { load(); }, [admin]);  

  const advance = id => api(`/suborders/${id}/advance`, 'PATCH').then(load).catch(e => setErr(e.message));  

  return (    
    <main>      
      <h2>{admin ? 'Manage orders' : 'My orders'}</h2>      
      <p className="err">{err}</p>      
      {!list.length && <p>No orders yet.</p>}      
      {list.map(o => (        
        <div className="card" key={o.id} style={{ marginBottom: 12, padding: '15px' }}>          
          <b>Order #{o.order_id}-{o.id}</b> · {o.store} · {o.stage_name}          
          <div className="steps">
            {STAGES.map((n, i) => <span key={n} className={i < o.status ? 'done' : ''}>{n}</span>)}
          </div>          
          {o.items.map((i, k) => <div key={k}>{i.name} × {i.qty} — BDT {i.price}</div>)}          
          {admin && o.status < 7 && (
            <div style={{ marginTop: '10px' }}>
              <button onClick={() => advance(o.id)}>Move to: {STAGES[o.status]}</button>
            </div>
          )}        
        </div>      ))}    </main>  );
}