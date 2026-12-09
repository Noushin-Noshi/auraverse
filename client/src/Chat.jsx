import { useState, useEffect, useRef } from 'react';
import { api } from './api.js';
import ProductCard, { cardProps } from './ProductCard.jsx';
import Bundle from './Bundle.jsx';
import { CENTER } from './NearMe.jsx';

const POS = { lat: CENTER[0], lng: CENTER[1] };
const START = ['Birthday party outfit', 'Wedding look under 3000', 'Gift for my sister', 'Show me trending'];
const HINTS = ['ami ekta lal dress chai', 'something cute for a picnic', 'black bag under 600', 'what is the delivery charge?'];

// A conversation with the AI stylist. It understands any wording (English, Bangla, Banglish, typos),
// remembers the last request ("cheaper", "in black", "show more") and asks when it needs more details.
export default function Chat({ ctx, init }) {
  const [msgs, setMsgs] = useState([{ role: 'bot', reply: 'Hi! I am your AuraVerse stylist ✨ Tell me what you are looking for in your own words. English, Bangla or Banglish all work, and I will understand.', followups: START }]);
  const [input, setInput] = useState(''), [busy, setBusy] = useState(false);
  const cx = useRef({}), box = useRef();

  const send = async text => {
    const t = (text ?? input).trim();
    if (!t || busy) return;
    setInput(''); setBusy(true);
    setMsgs(m => [...m, { role: 'user', reply: t }]);
    try {
      const r = await api('/ai/chat', 'POST', { message: t, context: cx.current, ...POS });
      cx.current = r.context || {};
      setMsgs(m => [...m, { role: 'bot', ...r }]);
    } catch (e) {
      setMsgs(m => [...m, { role: 'bot', reply: 'Sorry, something went wrong: ' + e.message, followups: START }]);
    }
    setBusy(false);
  };
  useEffect(() => { if (init) send(init); }, []);
  useEffect(() => { if (box.current) box.current.scrollTo({ top: box.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);

  return (
    <div className="card flex h-[72vh] max-w-3xl flex-col overflow-hidden p-0">
      <div ref={box} className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
        {msgs.map((m, i) => {
          if (m.role === 'user') return (
            <div key={i} className="flex justify-end">
              <p className="max-w-[80%] rounded-3xl rounded-br-md bg-gradient-to-r from-plum-700 to-plum-500 px-4 py-2.5 text-sm text-white shadow">{m.reply}</p>
            </div>
          );
          const list = [...((m.products && m.products.aura) || []), ...((m.products && m.products.near) || [])];
          const last = i === msgs.length - 1 && !busy;
          return (
            <div key={i} className="flex gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-plum-400 to-plum-700 text-white shadow-glow">✦</span>
              <div className="min-w-0 flex-1 space-y-3">
                <div className="max-w-[90%] rounded-3xl rounded-tl-md bg-plum-50 px-4 py-3 text-sm leading-relaxed text-plum-900">{m.reply}</div>
                {m.summary && <p className="px-1 text-xs text-plum-500">{m.summary}</p>}
                {m.bundles && m.bundles.length > 0 && <div className="grid gap-3 lg:grid-cols-2">{m.bundles.map((b, k) => <Bundle key={k} b={b} ctx={ctx} />)}</div>}
                {list.length > 0 && (
                  <div className="-mx-1 flex gap-3 overflow-x-auto px-1 pb-2">
                    {list.map(p => (
                      <div key={p.id} className="w-44 shrink-0">
                        <ProductCard p={p} {...cardProps(ctx, p)} />
                        {p.km != null && <p className="mt-1 text-center text-xs text-plum-500">{p.km} km away · {p.store}</p>}
                      </div>
                    ))}
                  </div>
                )}
                {last && m.followups && m.followups.length > 0 && (
                  <div className="flex flex-wrap gap-2">{m.followups.map(f => <button key={f} className="chip" onClick={() => send(f)}>{f}</button>)}</div>
                )}
              </div>
            </div>
          );
        })}
        {busy && (
          <div className="flex gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-plum-400 to-plum-700 text-white">✦</span>
            <div className="flex items-center gap-1.5 rounded-3xl rounded-tl-md bg-plum-50 px-4 py-4">
              {[0, 1, 2].map(n => <span key={n} className="h-2 w-2 animate-bounce rounded-full bg-plum-400" style={{ animationDelay: `${n * 0.15}s` }} />)}
            </div>
          </div>
        )}
      </div>

      <div className="border-t border-plum-100 bg-white/80 p-3">
        <div className="flex items-center gap-2 rounded-full bg-white p-1.5 shadow-soft ring-2 ring-plum-200 focus-within:ring-plum-400">
          <span className="pl-3 text-lg">✨</span>
          <input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && send()} placeholder="Type anything… e.g. a red dress for my sister's wedding"
            className="min-w-0 flex-1 bg-transparent px-2 py-2.5 text-sm outline-none placeholder:text-plum-300" />
          <button className="btn shrink-0" onClick={() => send()} disabled={busy || !input.trim()}>Send</button>
        </div>
        <p className="mt-2 px-2 text-xs text-plum-400">Try: {HINTS.map((h, i) => <button key={h} className="mr-2 underline decoration-dotted hover:text-plum-600" onClick={() => send(h)}>{h}{i < HINTS.length - 1 ? ',' : ''}</button>)}</p>
      </div>
    </div>
  );
}