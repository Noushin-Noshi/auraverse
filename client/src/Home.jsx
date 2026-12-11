import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import HeroArt from './HeroArt.jsx';
import { CENTER } from './NearMe.jsx';
import { Grid } from './ui.jsx';

const MOODS = [
  ['Cute', '🎀', 'from-pink-100 to-rose-200'], ['Elegant', '👑', 'from-amber-100 to-yellow-200'], ['Minimal', '🤍', 'from-stone-100 to-stone-200'],
  ['Modest', '🌙', 'from-indigo-100 to-violet-200'], ['Party', '🪩', 'from-fuchsia-100 to-purple-200'], ['Casual', '☕', 'from-orange-100 to-amber-200'],
];
const TRUST = [['🚚', 'Fast local delivery'], ['💳', 'Cash on delivery'], ['↩️', '7-day easy returns'], ['⭐', 'Verified reviews']];
const EXAMPLES = ['Budget 2000, birthday tomorrow, pink', 'A red dress for my sister’s wedding', 'ami ekta kalo bag chai', 'Gift for my mother under 1500', 'Something cute for a picnic'];

function Section({ title, sub, action, onAction, children }) {
  return (
    <section className="wrap py-8">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div><h2 className="h-sec">{title}</h2>{sub && <p className="muted mt-1">{sub}</p>}</div>
        {action && <button onClick={onAction} className="shrink-0 text-sm font-semibold text-plum-600 hover:text-plum-800">{action} →</button>}
      </div>
      {children}
    </section>
  );
}

export default function Home({ ctx }) {
  const [all, setAll] = useState([]), [rec, setRec] = useState([]), [near, setNear] = useState([]);
  const [q, setQ] = useState(''), [hint, setHint] = useState('');
  const [ex, setEx] = useState(0);
  useEffect(() => { const t = setInterval(() => setEx(i => (i + 1) % EXAMPLES.length), 3200); return () => clearInterval(t); }, []);

  useEffect(() => {
    api('/products').then(setAll).catch(() => {});
    api(`/near?lat=${CENTER[0]}&lng=${CENTER[1]}&radius=5`).then(r => setNear(r.slice(0, 3))).catch(() => {});
  }, []);
  useEffect(() => { api('/recommended').then(setRec).catch(() => {}); }, [ctx.user]);

  const ask = () => q.trim() ? ctx.go('ask', { q: q.trim() }) : setHint('Please type what you are looking for, for example: dress under 1000');
  const mine = (rec.length ? rec : all).filter(p => p.store_id === 1);
  const exclusives = mine.filter(p => ['New', 'Trending', 'Best seller'].includes(p.badge));
  const offers = all.filter(p => p.old_price > p.price);
  const row = items => <Grid>{items.slice(0, 5).map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</Grid>;

  return (
    <>
      {/* ---------- hero ---------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -left-20 top-10 h-72 w-72 animate-blob rounded-full bg-pink-300/40 blur-3xl" />
        <div className="pointer-events-none absolute -right-10 top-40 h-80 w-80 animate-blob rounded-full bg-amber-200/50 blur-3xl" style={{ animationDelay: '-4s' }} />
        <div className="wrap relative grid items-center gap-6 py-8 lg:grid-cols-2 lg:py-14">
          <div className="animate-fade-up">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-plum-700 shadow-sm ring-1 ring-plum-100">✨ Your personal AI shopping stylist</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-[1.1] text-plum-900 sm:text-5xl xl:text-6xl">
              What are you <span className="gradient-text">looking for</span> today?
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-plum-800/80">
              Tell AuraVerse your budget, occasion and favourite colours. We pick outfits from our own collection and from boutiques around you.
            </p>

            <div className="mt-6 flex max-w-xl items-center gap-2 rounded-full bg-white p-1.5 shadow-glow ring-2 ring-plum-200 transition focus-within:ring-plum-500">
              <span className="pl-3 text-xl">✨</span>
              <input value={q} onChange={e => { setQ(e.target.value); setHint(''); }} onKeyDown={e => e.key === 'Enter' && ask()}
                placeholder={EXAMPLES[ex]} className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-plum-300" />
              <button className="btn shrink-0" onClick={ask}>Ask AuraVerse</button>
            </div>
            {hint && <p className="err mt-2">{hint}</p>}

            <div className="mt-5 flex flex-wrap gap-3">
              <button className="btn-ghost" onClick={() => document.getElementById('moods')?.scrollIntoView({ behavior: 'smooth' })}>Explore My Style</button>
              <button className="btn-ghost" onClick={() => ctx.go('shop')}>Shop Now</button>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-plum-600">What&apos;s your vibe?</span>
              {MOODS.map(([m]) => <button key={m} className="chip" onClick={() => ctx.go('shop', { mood: m })}>{m}</button>)}
            </div>
          </div>

          <div className="relative animate-pop-in" style={{ animationDelay: '.2s' }}>
            <HeroArt className="mx-auto w-full max-w-xl drop-shadow-2xl" />
            <div className="absolute left-0 top-10 hidden animate-float rounded-2xl bg-white/95 px-4 py-2 text-xs shadow-soft ring-1 ring-plum-100 sm:block">
              <b className="block text-sm text-plum-800">★ 4.9 rating</b>Loved by local shoppers
            </div>
            <div className="absolute bottom-20 right-0 hidden animate-float-slow rounded-2xl bg-white/95 px-4 py-2 text-xs shadow-soft ring-1 ring-plum-100 sm:block">
              <b className="block text-sm text-plum-800">🚚 45 min</b>Delivery from nearby shops
            </div>
          </div>
        </div>
      </section>

      {/* ---------- trust strip ---------- */}
      <div className="wrap">
        <div className="grid grid-cols-2 gap-3 rounded-3xl bg-white/80 p-4 shadow-soft ring-1 ring-plum-100 backdrop-blur sm:grid-cols-4">
          {TRUST.map(([i, t]) => (
            <div key={t} className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-2xl bg-plum-50 text-xl">{i}</span><span className="text-sm font-semibold text-plum-800">{t}</span></div>
          ))}
        </div>
      </div>

      {/* ---------- products ---------- */}
      {mine.length > 0 && (
        <Section title="Made for You by AuraVerse" sub={`All ${mine.length} products from our own collection, ranked for you`} action="Open shop" onAction={() => ctx.go('shop')}>
          <Grid>{mine.map(p => <ProductCard key={p.id} p={p} {...cardProps(ctx, p)} />)}</Grid>
        </Section>
      )}
      {exclusives.length > 0 && <Section title="AuraVerse Exclusives" sub="New, trending and best-selling pieces" action="See newest" onAction={() => ctx.go('shop', { sort: 'newest' })}>{row(exclusives)}</Section>}

      {near.length > 0 && (
        <Section title="Discover Near You" sub="Boutiques and malls close to you" action="Open map" onAction={() => ctx.go('near')}>
          <div className="grid gap-4 sm:grid-cols-3">
            {near.map(p => (
              <button key={p.kind + p.id} onClick={() => ctx.go('near')} className="card flex items-center gap-4 text-left transition hover:-translate-y-1 hover:shadow-glow">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-plum-100 to-pink-200 text-2xl">{p.kind === 'mall' ? '🏬' : '🛍'}</span>
                <span className="min-w-0">
                  <b className="block truncate text-plum-900">{p.name}</b>
                  <span className="text-xs text-plum-700/70">{p.km} km · ★ {p.rating}</span>
                  <span className={'ml-2 pill ' + (p.open ? 'bg-emerald-500' : 'bg-plum-300')}>{p.open ? 'Open' : 'Closed'}</span>
                </span>
              </button>
            ))}
          </div>
        </Section>
      )}

      {/* ---------- complete your look + gift finder ---------- */}
      <section className="wrap grid gap-5 py-8 md:grid-cols-2">
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-plum-800 via-plum-700 to-plum-500 p-8 text-white shadow-soft">
          <span className="absolute -right-6 -top-6 animate-spin-slow text-8xl opacity-20">✦</span>
          <h2 className="text-3xl font-bold">Complete Your Look</h2>
          <p className="mt-2 max-w-sm text-sm text-pink-100">Dress, bag, shoes, jewellery and perfume together, and always inside your budget.</p>
          <button className="mt-5 rounded-full bg-white px-6 py-2.5 text-sm font-semibold text-plum-800 shadow transition hover:scale-105" onClick={() => ctx.go('ask', { tab: 'budget' })}>Build my look</button>
        </div>
        <div className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-amber-100 via-pink-100 to-rose-200 p-8 shadow-soft">
          <span className="absolute -right-4 -top-4 animate-float text-8xl opacity-40">🎁</span>
          <h2 className="text-3xl font-bold text-plum-800">Find a Gift</h2>
          <p className="mt-2 max-w-sm text-sm text-plum-800/80">Four quick questions: who, occasion, budget and style. We do the rest.</p>
          <button className="btn mt-5" onClick={() => ctx.go('ask', { tab: 'gift' })}>Open Gift Finder</button>
        </div>
      </section>

      {/* ---------- shop by mood ---------- */}
      <Section title="Shop by Mood" sub="Pick the vibe, we pick the pieces">
        <div id="moods" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
          {MOODS.map(([m, e, g]) => (
            <button key={m} onClick={() => ctx.go('shop', { mood: m })} className={'group rounded-3xl bg-gradient-to-br p-5 text-center shadow-soft ring-1 ring-white transition hover:-translate-y-1.5 hover:shadow-glow ' + g}>
              <span className="block text-4xl transition group-hover:scale-125">{e}</span>
              <span className="mt-2 block text-sm font-semibold text-plum-900">{m}</span>
            </button>
          ))}
        </div>
      </Section>

      {offers.length > 0 && <Section title="Today's Offers" sub="Limited-time prices" action="All offers" onAction={() => ctx.go('shop', { sale: true })}>{row(offers)}</Section>}

      {/* ---------- help bar ---------- */}
      <section className="wrap pb-4 pt-8">
        <div className="flex flex-col items-center justify-between gap-4 rounded-[2rem] bg-gradient-to-r from-plum-100 via-pink-100 to-amber-100 p-6 text-center sm:flex-row sm:text-left">
          <div><h3 className="text-2xl font-bold text-plum-800">Need help choosing?</h3><p className="muted">Ask AuraVerse AI. It answers in seconds, in English or Bangla.</p></div>
          <button className="btn" onClick={() => ctx.go('ask')}>Ask now</button>
        </div>
      </section>
    </>
  );
}
