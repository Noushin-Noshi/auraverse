import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function App() {
  const [products, setProducts] = useState([]);
  const [mood, setMood] = useState('');
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');

  const loadProducts = () => {
    let url = '/products?';
    if (mood) url += `mood=${mood}&`;
    if (q) url += `q=${q}&`;
    api(url).then(setProducts).catch(e => setErr(e.message));
  };

  useEffect(() => { loadProducts(); }, [mood, q]);

  return (
    <div style={{ fontFamily: 'Arial, sans-serif', background: '#fdfbfb', minHeight: '100vh', color: '#333' }}>
      {/* Header */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 40px', background: '#fff', borderBottom: '1px solid #eaeaea' }}>
        <h1 style={{ color: '#5a2d82', margin: 0, fontSize: '26px' }}>AuraVerse</h1>
        <nav style={{ display: 'flex', gap: '20px' }}>
          <button style={{ background: 'none', border: 'none', fontSize: '16px', fontWeight: 'bold', color: '#5a2d82', cursor: 'pointer' }}>Shop</button>
        </nav>
      </header>

      {err && <div style={{ background: '#f8d7da', color: '#721c24', padding: '10px', textAlign: 'center' }}>{err}</div>}

      {/* Hero Section & Search/Filters */}
      <main style={{ padding: '40px' }}>
        <div style={{ textAlign: 'center', marginBottom: '40px', background: 'linear-gradient(135deg, #fce4ec 0%, #f3e5f5 100%)', padding: '40px', borderRadius: '12px' }}>
          <h2 style={{ fontSize: '32px', color: '#4a148c', marginBottom: '20px' }}>What are you looking for today?</h2>
          <div style={{ margin: '20px 0' }}>
            <input 
              type="text" 
              placeholder="Search products..." 
              value={q} 
              onChange={e => setQ(e.target.value)}
              style={{ padding: '12px 20px', width: '350px', borderRadius: '25px', border: '1px solid #ccc', outline: 'none', fontSize: '16px' }} 
            />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '20px' }}>
            {['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'].map(m => (
              <button 
                key={m} 
                onClick={() => setMood(mood === m ? '' : m)}
                style={{ padding: '8px 18px', borderRadius: '20px', border: '1px solid #5a2d82', background: mood === m ? '#5a2d82' : '#fff', color: mood === m ? '#fff' : '#5a2d82', cursor: 'pointer', fontWeight: '500' }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <h3 style={{ fontSize: '22px', color: '#333', marginBottom: '20px', borderBottom: '2px solid #5a2d82', paddingBottom: '8px', display: 'inline-block' }}>Made for You by AuraVerse</h3>
        
        {products.length === 0 ? (
          <p style={{ textAlign: 'center', color: '#777', padding: '40px' }}>No products found.</p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '25px' }}>
            {products.map(p => (
              <div key={p.id} style={{ border: '1px solid #eaeaea', borderRadius: '10px', padding: '15px', background: '#fff', boxShadow: '0 4px 10px rgba(0,0,0,0.03)' }}>
                <img src={p.image || 'https://via.placeholder.com/150'} alt={p.name} style={{ width: '100%', height: '200px', objectFit: 'cover', borderRadius: '8px' }} />
                <h4 style={{ margin: '12px 0 6px', fontSize: '18px', color: '#222' }}>{p.name}</h4>
                <p style={{ color: '#5a2d82', fontWeight: 'bold', margin: '0 0 8px', fontSize: '16px' }}>BDT {p.price}</p>
                <p style={{ color: '#777', fontSize: '13px', margin: '0 0 15px' }}>Store: {p.store}</p>
                <button style={{ width: '100%', padding: '10px', background: '#5a2d82', color: '#fff', border: 'none', borderRadius: '6px', cursor: 'pointer', fontWeight: 'bold' }}>Add to Cart</button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}