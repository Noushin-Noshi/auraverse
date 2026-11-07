import { useState, useEffect } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import { CENTER } from './NearMe.jsx';
import Visual from './Visual.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];
const POS = { lat: CENTER[0], lng: CENTER[1] };
const TABS = [['copilot', 'Ask AuraVerse'], ['budget', 'Smart budget'], ['gift', 'Gift finder'], ['visual', 'Find similar']];

export function Bundle({ b, title, ctx }) {
  const [busy, setBusy] = useState(false);
  const addAll = async () => {
    if (!ctx.user) return ctx.go('auth');
    setBusy(true);
    try {
      for (const i of b.items) await api('/cart', 'POST', { product_id: i.id });
      ctx.refresh(); ctx.flash('Added all to cart ✓'); ctx.go('cart');
    } catch (e) { ctx.flash(e.message); }
    setBusy(false);
  };
  return (
    <div className="card bundle">
      <b>{title || b.title}</b>
      {b.items.map(i => <div className="sum" key={i.id}><span>{i.name} <small>({i.store})</small></span><span>BDT {i.price}</span></div>)}
      <div className="sum tot"><b>Total</b><b>BDT {b.total}</b></div>
      <button onClick={addAll} disabled={busy}>Add all to cart</button>
    </div>
  );
}

function Grid({ title, list, ctx }) {
  if (!list.length) return null;
  return (
    <>
      <h3>{title}</h3>
      <div className="grid">{list.map(p => (
        <div key={p.id}><ProductCard p={p} {...cardProps(ctx, p)} />{p.km != null && <small>{p.km} km away · {p.store}</small>}</div>
      ))}</div>
    </>
  );
}

function Copilot({ ctx, init }) {
  const [q, setQ] = useState(init || ''), [r, setR] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const ask = async text => {
    if (!text.trim()) return setErr('Please type what you are looking for, for example: pink dress under 1500');
    setBusy(true); setErr('');
    try { setR(await api('/ai/copilot', 'POST', { prompt: text, ...POS })); } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  useEffect(() => { if (init) ask(init); }, []);
  const f = r && r.filters;
  return (
    <>
      <div className="ask">
        <input value={q} placeholder="Budget 2000, birthday tomorrow, pink/black" onChange={e => setQ(e.target.value)} onKeyDown={e => e.key === 'Enter' && ask(q)} />
        <button onClick={() => ask(q)} disabled={busy}>{busy ? 'Thinking…' : 'Ask AuraVerse'}</button>
      </div>
      <p className="err">{err}</p>
      {r && (
        <>
          <div className="card" style={{ margin: '12px 0' }}>
            <b>{r.message}</b>
            {f && <div className="chips">{[f.budget && `Budget BDT ${f.budget}`, f.occasion, ...f.colors, ...f.moods, ...f.kinds].filter(Boolean).map(x => <button key={x} className="on" disabled>{x}</button>)}</div>}
            {(r.tips || []).map((t, i) => <p key={i}>💡 {t}</p>)}
            {!r.ai && <small>Quick search mode (AI is off, simple keyword matching used).</small>}
          </div>
          {r.look && <Bundle b={r.look} title="Best-fit look" ctx={ctx} />}
          <Grid title="From AuraVerse" list={r.aura || []} ctx={ctx} />
          <Grid title="From nearby shops" list={r.near || []} ctx={ctx} />
        </>
      )}
    </>
  );
}

function Budget({ ctx, goGift }) {
  const [b, setB] = useState(''), [r, setR] = useState(null), [err, setErr] = useState('');
  const run = async () => { setErr(''); try { setR(await api('/ai/budget', 'POST', { budget: b })); } catch (e) { setErr(e.message); } };
  return (
    <>
      <h3>Your budget (BDT)</h3>
      <div className="ask"><input type="number" placeholder="e.g. 1500" value={b} onChange={e => setB(e.target.value)} /><button onClick={run}>Show bundles</button></div>
      <p className="err">{err}</p>
      {r && !r.bundles.length && <p>{r.message}</p>}
      {r && r.bundles.map((x, i) => <Bundle key={i} b={x} ctx={ctx} />)}
      {r && <button className="ghost" onClick={goGift}>Find a gift instead</button>}
    </>
  );
}

function Gift({ ctx }) {
  const [step, setStep] = useState(0), [a, setA] = useState({}), [bv, setBv] = useState(''), [r, setR] = useState(null), [err, setErr] = useState('');
  const STEPS = [
    ['who', 'Who is it for?', ['Mother', 'Sister', 'Best Friend', 'Partner']],
    ['occasion', 'What is the occasion?', ['Birthday', 'Graduation', 'Eid', 'Just because']],
    ['budget', 'What is your budget (BDT)?', null],
    ['style', 'Pick a style', MOODS],
  ];
  const [key, title, opts] = STEPS[step];
  const choose = async v => {
    if (key === 'budget' && !(+v >= 200)) return setErr('Enter a budget of at least BDT 200');
    const n = { ...a, [key]: v };
    setA(n); setErr('');
    if (step < 3) return setStep(step + 1);
    try { setR(await api('/ai/gift', 'POST', n)); } catch (e) { setErr(e.message); }
  };
  if (r) return (
    <>
      {!r.bundles.length && <p>{r.message}</p>}
      {r.bundles.map((b, i) => <Bundle key={i} b={b} ctx={ctx} />)}
      <button className="ghost" onClick={() => { setR(null); setStep(0); setA({}); }}>Start over</button>
    </>
  );
  return (
    <>
      <div className="prog"><i style={{ width: (step + 1) * 25 + '%' }} /></div>
      <small>Step {step + 1} of 4</small>
      <h3>{title}</h3>
      {opts ? opts.map(o => <button key={o} className="opt" onClick={() => choose(o)}>{o}</button>) : (
        <div className="ask"><input type="number" placeholder="e.g. 1000" value={bv} onChange={e => setBv(e.target.value)} /><button onClick={() => choose(bv)}>Next: style</button></div>
      )}
      <p className="err">{err}</p>
      {step > 0 && <button className="ghost" onClick={() => setStep(step - 1)}>Back</button>}
    </>
  );
}

function LookFor({ id, ctx }) {
  const [r, setR] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/ai/look', 'POST', { product_id: id }).then(setR).catch(e => setErr(e.message)); }, [id]);
  if (err) return <p className="err">{err}</p>;
  if (!r) return <p>Building your look…</p>;
  return r.look ? <Bundle b={r.look} title={`Look built around ${r.anchor}`} ctx={ctx} /> : <p>{r.message}</p>;
}

export default function Ask({ ctx, arg }) {
  const a = arg || {};
  const [tab, setTab] = useState(a.tab || 'copilot');
  return (
    <main>
      <h2>AuraVerse AI Shopper</h2>
      {a.look ? <LookFor id={a.look} ctx={ctx} /> : (
        <>
          <div className="chips">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}</div>
          {tab === 'copilot' && <Copilot ctx={ctx} init={a.q} />}
          {tab === 'budget' && <Budget ctx={ctx} goGift={() => setTab('gift')} />}
          {tab === 'gift' && <Gift ctx={ctx} />}
          {tab === 'visual' && <Visual ctx={ctx} />}
        </>
      )}
    </main>
  );
}