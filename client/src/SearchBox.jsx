import { useState, useEffect, useRef } from 'react';
import { api } from './api.js';

// search box with live suggestions: products, completed phrases and "did you mean" help
export default function SearchBox({ go, className = '', placeholder = 'Search dresses, bags, shops' }) {
  const [q, setQ] = useState(''), [open, setOpen] = useState(false), [data, setData] = useState(null);
  const box = useRef(), timer = useRef();

  useEffect(() => {
    const h = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const change = v => {
    setQ(v);
    clearTimeout(timer.current);
    if (v.trim().length < 2) { setData(null); setOpen(false); return; }
    timer.current = setTimeout(() => api('/search/suggest?q=' + encodeURIComponent(v.trim())).then(d => { setData(d); setOpen(true); }).catch(() => {}), 220);
  };
  const submit = (t = q) => { if (!t.trim()) return; setOpen(false); go('shop', { q: t.trim() }); };
  const ask = () => { setOpen(false); go('ask', { q: q.trim() }); };

  return (
    <div ref={box} className={'relative ' + className}>
      <input type="search" name="av-product-search" aria-label="Search products" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-lpignore="true" data-form-type="other"
        className="input rounded-full bg-plum-50/80 pl-10" placeholder={placeholder} value={q} onChange={e => change(e.target.value)}
        onFocus={() => data && setOpen(true)} onKeyDown={e => e.key === 'Enter' && submit()} />
      <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-plum-400">🔍</span>

      {open && data && (
        <div className="card absolute left-0 right-0 top-full z-50 mt-2 max-h-[70vh] animate-slide-down space-y-1 overflow-y-auto p-2 shadow-glow">
          {data.corrected && <p className="px-3 pt-1 text-xs text-plum-500">Did you mean <b className="text-plum-700">{data.corrected}</b>?</p>}
          {data.terms.map(t => (
            <button key={t} onClick={() => submit(t)} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm text-plum-800 hover:bg-plum-50"><span className="text-plum-300">🔍</span>{t}</button>
          ))}
          {data.products.map(p => (
            <button key={p.id} onClick={() => { setOpen(false); go('product', p.id); }} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-plum-50">
              <img src={p.image} alt="" className="h-10 w-10 rounded-lg object-cover" />
              <span className="min-w-0 flex-1 truncate text-sm font-medium text-plum-900">{p.name}</span>
              <span className="text-xs font-semibold text-plum-600">BDT {p.price}</span>
            </button>
          ))}
          <button onClick={() => submit()} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-semibold text-plum-700 hover:bg-plum-50">See all results for “{q.trim()}” →</button>
          <button onClick={ask} className="flex w-full items-center gap-2 rounded-xl bg-gradient-to-r from-plum-50 to-pink-50 px-3 py-2 text-left text-sm font-semibold text-plum-700 hover:from-plum-100">✨ Not sure? Ask our AI stylist about “{q.trim()}”</button>
          {!data.products.length && !data.terms.length && <p className="px-3 py-2 text-xs text-plum-500">No direct match, but press Enter and I will show similar items.</p>}
        </div>
      )}
    </div>
  );
}
