import { useState, useEffect } from 'react';
import { api } from './api.js';
export default function Product({ id, ctx }) {  
  const [p, setP] = useState(null), [err, setErr] = useState('');  
  useEffect(() => { api('/products/' + id).then(setP).catch(e => setErr(e.message)); }, [id]);  
  if (err) return <main><p className="err">{err}</p></main>;  
  if (!p) return <main>Loading…</main>;  
  return (    
    <main className="detail">      
      <img src={p.image} />      
      <div>        
        <small>{p.category} · {p.store}</small>        
        <h1>{p.name}</h1>        
        {p.rating > 0 && <p>★ {p.rating} · {p.sold} sold</p>}        
        <h2>BDT {p.price} {p.old_price > p.price && <s className="old">BDT {p.old_price}</s>}</h2>        
        <p>{p.description || 'No description yet.'}</p>        
        {p.stock <= 0 ? <em>Out of stock</em> : (          
          <>            
            {p.stock <= 5 && <div className="low">Only {p.stock} left</div>}            
            <div className="row">              
              <button onClick={() => ctx.add(p.id)}>Add to cart</button>              
              {ctx.toggleWish && <button className="ghost" onClick={() => ctx.toggleWish(p.id)}>{ctx.wishIds.has(p.id) ? '♥ Saved' : '♡ Save'}</button>}            
            </div>          
          </>        )}        
        {ctx.wa && <a className="wabtn" target="_blank" rel="noreferrer" href={`https://wa.me/${ctx.wa}?text=${encodeURIComponent(`Hi! I want to order: ${p.name} (BDT ${p.price})`)}`}>Order on WhatsApp</a>}      
      </div>    
    </main>  );
}