import { useState, useEffect } from 'react';
import { api } from './api.js';
import Visual from './Visual.jsx';
import Chat from './Chat.jsx';
import Bundle from './Bundle.jsx';
import { Loading } from './ui.jsx';

const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];
const TABS = [['chat', '✨ Chat with AI'], ['budget', '💰 Smart budget'], ['gift', '🎁 Gift finder'], ['visual', '📷 Find similar']];

function Budget({ ctx, goGift }) {
  const [b, setB] = useState(''), [r, setR] = useState(null), [err, setErr] = useState('');
  const run = async () => { setErr(''); try { setR(await api('/ai/budget', 'POST', { budget: b })); } catch (e) { setErr(e.message); } };
  return (
    <div>
      <h3 className="mb-3 text-xl font-bold text-plum-800">What is your budget?</h3>
      <div className="flex max-w-md items-center gap-2 rounded-full bg-white p-1.5 shadow-soft ring-2 ring-plum-200 focus-within:ring-plum-400">
        <span className="pl-3 font-semibold text-plum-500">BDT</span>
        <input type="number" placeholder="e.g. 1500" value={b} onChange={e => setB(e.target.value)} className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm outline-none" />
        <button className="btn shrink-0" onClick={run}>Show bundles</button>
      </div>
      {err && <p className="err mt-2">{err}</p>}
      {r && !r.bundles.length && <p className="muted mt-4">{r.message}</p>}
      <div className="mt-5 grid gap-4 md:grid-cols-2">{r && r.bundles.map((x, i) => <Bundle key={i} b={x} ctx={ctx} />)}</div>
      {r && <button className="btn-ghost mt-5" onClick={goGift}>Find a gift instead</button>}
    </div>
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
    <div>
      {!r.bundles.length && <p className="muted">{r.message}</p>}
      <div className="grid gap-4 md:grid-cols-2">{r.bundles.map((b, i) => <Bundle key={i} b={b} ctx={ctx} />)}</div>
      <button className="btn-ghost mt-5" onClick={() => { setR(null); setStep(0); setA({}); }}>Start over</button>
    </div>
  );
  return (
    <div className="card max-w-lg space-y-3">
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-plum-100"><div className="h-full rounded-full bg-gradient-to-r from-plum-700 to-plum-300 transition-all" style={{ width: (step + 1) * 25 + '%' }} /></div>
      <p className="text-xs font-semibold uppercase tracking-widest text-plum-500">Step {step + 1} of 4</p>
      <h3 className="text-2xl font-bold text-plum-800">{title}</h3>
      {opts ? opts.map(o => (
        <button key={o} onClick={() => choose(o)} className="w-full rounded-2xl border border-plum-200 bg-white px-4 py-3 text-left font-medium text-plum-800 transition hover:border-plum-400 hover:bg-plum-50">{o}</button>
      )) : (
        <div className="flex gap-2"><input type="number" className="input" placeholder="e.g. 1000" value={bv} onChange={e => setBv(e.target.value)} /><button className="btn shrink-0" onClick={() => choose(bv)}>Next</button></div>
      )}
      {err && <p className="err">{err}</p>}
      {step > 0 && <button className="text-sm font-semibold text-plum-600" onClick={() => setStep(step - 1)}>← Back</button>}
    </div>
  );
}

function LookFor({ id, ctx }) {
  const [r, setR] = useState(null), [err, setErr] = useState('');
  useEffect(() => { api('/ai/look', 'POST', { product_id: id }).then(setR).catch(e => setErr(e.message)); }, [id]);
  if (err) return <p className="err">{err}</p>;
  if (!r) return <Loading />;
  return r.look ? <Bundle b={r.look} title={`Look built around ${r.anchor}`} ctx={ctx} /> : <p className="muted">{r.message}</p>;
}

export default function Ask({ ctx, arg }) {
  const a = arg || {};
  const [tab, setTab] = useState(a.tab || 'chat');
  return (
    <div className="page">
      <div className="mb-6">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-plum-700 ring-1 ring-plum-100">✨ Powered by AI</span>
        <h1 className="mt-3 text-4xl font-bold text-plum-900">Your <span className="gradient-text">AuraVerse</span> stylist</h1>
        <p className="muted mt-1">Talk to me like a friend. I understand English, Bangla and Banglish.</p>
      </div>
      {a.look ? <LookFor id={a.look} ctx={ctx} /> : (
        <>
          <div className="mb-6 flex flex-wrap gap-2">{TABS.map(([k, l]) => <button key={k} className={tab === k ? 'chip-on' : 'chip'} onClick={() => setTab(k)}>{l}</button>)}</div>
          {tab === 'chat' && <Chat ctx={ctx} init={a.q} />}
          {tab === 'budget' && <Budget ctx={ctx} goGift={() => setTab('gift')} />}
          {tab === 'gift' && <Gift ctx={ctx} />}
          {tab === 'visual' && <Visual ctx={ctx} />}
        </>
      )}
    </div>
  );
}