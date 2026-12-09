import { useEffect, useState } from 'react';

const LETTERS = 'AuraVerse'.split('');
const DOTS = [
  ['8%', '18%', '0s', 'text-amber-200'], ['86%', '14%', '.6s', 'text-white'], ['14%', '78%', '1.1s', 'text-pink-200'],
  ['82%', '72%', '.3s', 'text-amber-200'], ['50%', '8%', '1.4s', 'text-white'], ['30%', '90%', '.9s', 'text-white'],
  ['70%', '88%', '1.7s', 'text-pink-200'], ['92%', '44%', '.2s', 'text-amber-200'], ['4%', '48%', '1.3s', 'text-white'],
];

// Welcome screen shown once per visit, then the homepage opens
export default function Splash({ onDone }) {
  const [leaving, setLeaving] = useState(false);
  const [showBtn, setShowBtn] = useState(false);

  useEffect(() => {
    const t1 = setTimeout(() => setShowBtn(true), 1700);
    const t2 = setTimeout(() => setLeaving(true), 3700);
    const t3 = setTimeout(onDone, 4400);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  const enter = () => { setLeaving(true); setTimeout(onDone, 650); };

  return (
    <div className={'fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-plum-900 via-plum-800 to-plum-600 transition-all duration-700 ' + (leaving ? 'pointer-events-none scale-110 opacity-0' : 'opacity-100')}>
      {/* glowing blobs */}
      <div className="absolute -left-24 -top-24 h-96 w-96 animate-blob rounded-full bg-pink-500/30 blur-3xl" />
      <div className="absolute -bottom-32 -right-20 h-[28rem] w-[28rem] animate-blob rounded-full bg-amber-400/20 blur-3xl" style={{ animationDelay: '-5s' }} />
      <div className="absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-fuchsia-500/20 blur-3xl" />

      {/* twinkling stars */}
      {DOTS.map(([l, t, d, c], i) => (
        <span key={i} className={'absolute animate-twinkle text-2xl ' + c} style={{ left: l, top: t, animationDelay: d }}>✦</span>
      ))}

      {/* logo */}
      <div className="relative mb-6 animate-pop-in">
        <span className="absolute inset-0 animate-ping-soft rounded-full bg-pink-300/40" />
        <div className="relative grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-pink-300 via-plum-400 to-plum-600 text-5xl text-white shadow-glow ring-4 ring-white/30">
          <span className="animate-twinkle">✦</span>
        </div>
      </div>

      <p className="animate-fade-up text-sm font-semibold uppercase tracking-[0.5em] text-pink-200" style={{ animationDelay: '.4s' }}>Welcome to</p>

      <h1 className="mt-2 flex text-6xl font-extrabold sm:text-8xl">
        {LETTERS.map((c, i) => (
          <span key={i} className="inline-block animate-letter-in" style={{ animationDelay: `${0.5 + i * 0.09}s` }}><span className="shimmer-text">{c}</span></span>
        ))}
      </h1>

      <p className="mt-4 animate-fade-up px-6 text-center text-base text-pink-100/90 sm:text-lg" style={{ animationDelay: '1.5s' }}>
        Everything she needs, around her, made personal.
      </p>

      <div className="mt-10 h-1.5 w-56 overflow-hidden rounded-full bg-white/20">
        <div className="h-full animate-progress rounded-full bg-gradient-to-r from-pink-300 via-amber-200 to-white" />
      </div>

      <button onClick={enter} className={'mt-8 rounded-full bg-white/95 px-7 py-2.5 text-sm font-semibold text-plum-800 shadow-glow transition-all duration-500 hover:scale-105 ' + (showBtn ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0')}>
        Enter the store →
      </button>
    </div>
  );
}