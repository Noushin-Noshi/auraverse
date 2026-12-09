import { useState, useEffect, useRef } from 'react';

// [key, name, three swatch colours]
export const THEMES = [
  ['rose', 'Rose Plum', ['#e075b4', '#b02d77', '#fbcfe8']],
  ['lavender', 'Lavender Dream', ['#a68bfa', '#7144dc', '#ddd3fe']],
  ['peach', 'Peach Sunset', ['#fb8461', '#d44527', '#ffd0b8']],
  ['berry', 'Berry Bliss', ['#f85cb1', '#c91d77', '#ffc2e2']],
  ['ocean', 'Ocean Mist', ['#47c3ba', '#1b8680', '#b3ebe5']],
];

export default function ThemePicker() {
  const [open, setOpen] = useState(false), [cur, setCur] = useState(localStorage.theme || 'rose');
  const box = useRef();
  useEffect(() => {
    const h = e => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  const pick = k => { document.documentElement.setAttribute('data-theme', k); localStorage.theme = k; setCur(k); setOpen(false); };

  return (
    <div ref={box} className="relative">
      <button onClick={() => setOpen(!open)} aria-label="Change colour theme" title="Change colour theme" className="grid h-10 w-10 place-items-center rounded-full text-xl transition hover:bg-plum-50">🎨</button>
      {open && (
        <div className="card absolute right-0 top-full z-50 mt-2 w-64 animate-slide-down space-y-1 p-2 shadow-glow">
          <p className="px-2 pt-1 text-xs font-semibold uppercase tracking-widest text-plum-500">Colour theme</p>
          {THEMES.map(([k, name, sw]) => (
            <button key={k} onClick={() => pick(k)} className={'flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left text-sm transition ' + (cur === k ? 'bg-plum-50 font-semibold text-plum-800' : 'text-plum-700 hover:bg-plum-50')}>
              <span className="flex -space-x-1.5">{sw.map(c => <span key={c} className="h-5 w-5 rounded-full ring-2 ring-white" style={{ background: c }} />)}</span>
              <span className="flex-1">{name}</span>
              {cur === k && <span className="text-plum-500">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}