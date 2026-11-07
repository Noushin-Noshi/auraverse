import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import { CENTER } from './NearMe.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];

export default function Home({ ctx }) {
  const [all, setAll] = useState([]), [q, setQ] = useState(''), [hint, setHint] = useState('');
  const [near, setNear] = useState([]);
  const [rec, setRec] = useState([]);

  useEffect(() => { 
    api('/products').then(setAll); 
    api(`/near?lat=${CENTER[0]}&lng=${CENTER[1]}&radius=5`).then(r => setNear(r.slice(0, 3))).catch(() => {});
  }, []);

  useEffect(() => { api('/recommended').then(setRec).catch(() => {}); }, [ctx.user]);

  const ask = () => q.trim() ? ctx.go('ask', { q: q.trim() }) : setHint('Please type something, e.g., dress under 1000');
  const mine = (rec.length ? rec : all).filter(p => p.store_id === 1);
  
  const row = (title, items, arg) => items.length > 0 && (
    <section>
      <div className="sec"><h2>{title}</h2><a href="#" onClick={e => { e.preventDefault(); ctx.go('shop', arg); }}>View all</a></div>
      <div className="grid">{items.slice(0, 5).map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</div>
    </section>
  );

  return (
    <main>
      <section className="hero">
        <h1>What are you looking for today?</h1>
        <div className="ask">
          <input value={q} placeholder="Budget 2000, birthday tomorrow, pink/black" onChange={e => { setQ(e.target.value); setHint(''); }} onKeyDown={e => e.key === 'Enter' && ask()} />
          <button onClick={ask}>Ask AuraVerse</button>
        </div>
        {hint && <p className="err">{hint}</p>}
        <div className="row">
          <button className="ghost" onClick={() => document.getElementById('moods').scrollIntoView({ behavior: 'smooth' })}>Explore My Style</button>
          <button className="ghost" onClick={() => ctx.go('shop')}>Shop Now</button>
        </div>
        <div className="chips"><span>What's your vibe?</span>{MOODS.map(m => <button key={m} onClick={() => ctx.go('shop', { mood: m })}>{m}</button>)}</div>
      </section>

      {row('Made for You by AuraVerse', mine, null)}
      {row('AuraVerse Exclusives', mine.filter(p => ['New', 'Trending', 'Best seller'].includes(p.badge)), { sort: 'newest' })}
      
      <section>
        <div className="sec">
          <h2>Discover Near You</h2>
          <a href="#" onClick={e => { e.preventDefault(); ctx.go('near'); }}>Open map</a>
        </div>
        <div className="grid">
          {near.map(p => (
            <div className="card link" key={p.kind + p.id} onClick={() => ctx.go('near')}>
              <b>{p.name}</b>
              <small>{p.km} km · {p.open ? 'Open' : 'Closed'} · ★ {p.rating}</small>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className="sec"><h2>Complete Your Look</h2></div>
        <div className="card"><p>Dress, bag, shoes, jewellery and perfume together, always within your budget.</p><button onClick={() => ctx.go('ask', { tab: 'budget' })}>Build my look</button></div>
      </section>
      <section>
        <div className="sec"><h2>Find a Gift</h2></div>
        <div className="card"><p>Four quick steps: who, occasion, budget, style.</p><button onClick={() => ctx.go('ask', { tab: 'gift' })}>Open Gift Finder</button></div>
      </section>

      <section id="moods">
        <div className="sec"><h2>Shop by Mood</h2></div>
        <div className="chips">{MOODS.map(m => <button key={m} onClick={() => ctx.go('shop', { mood: m })}>{m}</button>)}</div>
      </section>

      {row("Today's Offers", all.filter(p => p.old_price > p.price), { sale: true })}
      
      <section className="helpbar">
        <b>Need help? Ask AuraVerse AI</b>
        <button onClick={() => ctx.go('ask')}>Ask now</button>
      </section>
    </main>
  );
}