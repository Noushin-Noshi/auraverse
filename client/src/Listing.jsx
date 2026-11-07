import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];
export default function Listing({ ctx, init }) {  
  const [f, setF] = useState({ q: '', category: '', mood: '', min: '', max: '', rating: '', instock: false, sale: false, sort: '', ...init });  
  const [list, setList] = useState([]);  
  const load = () => {    
    const p = new URLSearchParams();    
    Object.entries(f).forEach(([k, v]) => v && p.set(k, v));    
    api('/products?' + p).then(setList);  
  };  
  useEffect(() => { load(); }, [f.mood, f.rating, f.instock, f.sort]);  
  const set = (k, v) => setF({ ...f, [k]: v });  
  return (    
    <main>      
      <h2>{f.category || (f.sale ? "Today's Offers" : 'All products')}{f.q && ` · "${f.q}"`}</h2>      
      <div className="card filters">        
        <div className="chips">          
          <span>Mood</span>          
          {MOODS.map(m => <button key={m} className={f.mood === m ? 'on' : ''} onClick={() => set('mood', f.mood === m ? '' : m)}>{m}</button>)}        
        </div>        
        <div className="row">          
          <input type="number" placeholder="Min BDT" value={f.min} onChange={e => set('min', e.target.value)} />          
          <input type="number" placeholder="Max BDT" value={f.max} onChange={e => set('max', e.target.value)} />          
          <button onClick={load}>Apply price</button>          
          <select value={f.rating} onChange={e => set('rating', e.target.value)}>            
            <option value="">Any rating</option><option value="4">4 stars and up</option><option value="4.5">4.5 and up</option>          
          </select>          
          <label><input type="checkbox" checked={f.instock} onChange={e => set('instock', e.target.checked)} /> In stock only</label>          
          <select value={f.sort} onChange={e => set('sort', e.target.value)}>            
            <option value="">Relevance</option><option value="best">Best selling</option><option value="newest">Newest</option>            
            <option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option>          
          </select>        
        </div>      
      </div>      
      <div className="grid">{list.map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</div>      
      {!list.length && <p>No products found. Try adjusting your filters.</p>}    </main>  );
}