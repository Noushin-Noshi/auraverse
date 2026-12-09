// Illustration: a happy girl sitting on a pouf, surrounded by shopping bags, a dress, perfume,
// lipstick, earrings, a gift box and heels. Everything floats softly (see tailwind.config.cjs).
const Spark = ({ x, y, s = 1, fill = '#ffffff', delay = '0s' }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="svg-box animate-twinkle" style={{ animationDelay: delay }} fill={fill} d="M0 -15 Q2 -2 15 0 Q2 2 0 15 Q-2 2 -15 0 Q-2 -2 0 -15Z" />
  </g>
);
const Heart = ({ x, y, s = 1, delay = '0s' }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className="svg-box animate-float" style={{ animationDelay: delay }} fill="#ff6b9a" d="M0 7 C-15 -6 -9 -17 0 -9 C9 -17 15 -6 0 7Z" />
  </g>
);

export default function HeroArt({ className = '' }) {
  return (
    <svg viewBox="0 0 600 580" className={className} role="img" aria-label="A girl sitting happily surrounded by shopping bags, a dress, perfume, lipstick, earrings and a gift box">
      <defs>
        <radialGradient id="av-bg" cx="50%" cy="45%" r="60%"><stop offset="0" stopColor="#fff1f6" /><stop offset=".6" stopColor="#ffd3e4" /><stop offset="1" stopColor="#f7a9c9" /></radialGradient>
        <linearGradient id="av-dress" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ff9cc2" /><stop offset="1" stopColor="#d4478a" /></linearGradient>
        <linearGradient id="av-bagPink" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffc2d8" /><stop offset="1" stopColor="#f27aa8" /></linearGradient>
        <linearGradient id="av-bagLilac" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#d6c4ff" /><stop offset="1" stopColor="#8c68d6" /></linearGradient>
        <linearGradient id="av-bagPeach" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#ffe0bd" /><stop offset="1" stopColor="#ff9f63" /></linearGradient>
        <linearGradient id="av-glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fde0ef" /><stop offset="1" stopColor="#e68bbb" /></linearGradient>
        <linearGradient id="av-pouf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#b4528f" /><stop offset="1" stopColor="#6b2257" /></linearGradient>
        <linearGradient id="av-skirtL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#d9c8ff" /><stop offset="1" stopColor="#9b7be6" /></linearGradient>
      </defs>

      {/* soft backdrop */}
      <circle cx="300" cy="290" r="255" fill="url(#av-bg)" />
      <circle className="svg-box animate-spin-slow" cx="300" cy="290" r="278" fill="none" stroke="#ffffff" strokeOpacity=".8" strokeWidth="2" strokeDasharray="3 10" strokeLinecap="round" />
      <ellipse cx="300" cy="528" rx="250" ry="26" fill="#7a2a5c" opacity=".13" />

      {/* dress on a hanger */}
      <g className="animate-float">
        <path d="M122 70 q0 -16 13 -16 q13 0 13 13" fill="none" stroke="#d1a64a" strokeWidth="4" strokeLinecap="round" />
        <path d="M135 76 L84 104 L186 104 Z" fill="none" stroke="#d1a64a" strokeWidth="4" strokeLinejoin="round" />
        <path d="M108 108 Q135 100 162 108 L156 150 L114 150 Z" fill="#b79af0" />
        <path d="M114 150 Q94 204 80 238 Q135 258 190 238 Q176 204 156 150 Z" fill="url(#av-skirtL)" />
        <rect x="112" y="146" width="46" height="9" rx="4" fill="#ff8fb8" />
        <path d="M128 160 Q124 205 118 240" stroke="#ffffff" strokeOpacity=".35" strokeWidth="3" fill="none" />
      </g>

      {/* pearl earrings */}
      <g className="animate-float-slow" style={{ animationDelay: '-2s' }}>
        <circle cx="216" cy="142" r="13" fill="none" stroke="#d1a64a" strokeWidth="4" />
        <circle cx="216" cy="166" r="7" fill="#ffffff" stroke="#eadfcd" strokeWidth="2" />
        <circle cx="240" cy="108" r="10" fill="none" stroke="#d1a64a" strokeWidth="3" />
        <circle cx="240" cy="127" r="5.5" fill="#ffffff" stroke="#eadfcd" strokeWidth="2" />
      </g>

      {/* perfume */}
      <g className="animate-float-slow" style={{ animationDelay: '-3.5s' }}>
        <rect x="462" y="94" width="34" height="22" rx="6" fill="#e3a93c" />
        <rect x="470" y="114" width="18" height="16" fill="#f4cb70" />
        <rect x="448" y="128" width="62" height="76" rx="16" fill="url(#av-glass)" />
        <rect x="456" y="138" width="7" height="46" rx="3.5" fill="#ffffff" opacity=".6" />
        <path d="M479 168 C467 156 470 146 479 153 C488 146 491 156 479 168Z" fill="#ffffff" opacity=".9" />
      </g>

      {/* lipstick */}
      <g className="animate-float" style={{ animationDelay: '-1.5s' }}>
        <path d="M394 208 L394 186 Q403 174 412 186 L412 208 Z" fill="#e0405f" />
        <rect x="392" y="206" width="22" height="11" rx="2" fill="#e3a93c" />
        <rect x="392" y="216" width="22" height="40" rx="4" fill="#2b1a24" />
      </g>

      {/* big bags behind her */}
      <g className="animate-float-slow" style={{ animationDelay: '-1s' }}>
        <g transform="rotate(-7 112 355)">
          <path d="M84 290 C84 258 140 258 140 290" fill="none" stroke="#d4478a" strokeWidth="5" strokeLinecap="round" />
          <rect x="56" y="288" width="112" height="140" rx="10" fill="url(#av-bagPink)" />
          <rect x="56" y="288" width="112" height="16" rx="8" fill="#ffffff" opacity=".35" />
          <path d="M112 392 C92 374 97 356 112 366 C127 356 132 374 112 392Z" fill="#ffffff" />
        </g>
      </g>
      <g className="animate-float-slow" style={{ animationDelay: '-4s' }}>
        <g transform="rotate(7 488 345)">
          <path d="M460 270 C460 238 516 238 516 270" fill="none" stroke="#6c4bb5" strokeWidth="5" strokeLinecap="round" />
          <rect x="430" y="268" width="116" height="150" rx="10" fill="url(#av-bagLilac)" />
          <rect x="430" y="268" width="116" height="16" rx="8" fill="#ffffff" opacity=".3" />
          <path d="M488 350 L497 372 L520 374 L502 388 L508 410 L488 398 L468 410 L474 388 L456 374 L479 372 Z" fill="#ffffff" opacity=".9" />
        </g>
      </g>

      {/* pouf cushion */}
      <ellipse cx="300" cy="492" rx="130" ry="18" fill="#4d1640" opacity=".35" />
      <path d="M185 432 Q185 404 300 404 Q415 404 415 432 L410 470 Q300 500 190 470 Z" fill="url(#av-pouf)" />
      <ellipse cx="300" cy="430" rx="115" ry="20" fill="#c06aa0" />

      {/* the girl */}
      <g className="animate-breathe">
        <path d="M250 196 Q244 126 300 122 Q356 126 350 196 Q358 252 338 296 L262 296 Q242 252 250 196 Z" fill="#3b1f2b" />
        <path d="M268 338 C250 384 206 422 188 440 Q300 476 412 440 C394 422 350 384 332 338 Z" fill="url(#av-dress)" />
        <path d="M300 346 Q295 404 289 452" stroke="#ffffff" strokeOpacity=".3" strokeWidth="3" fill="none" />
        <path d="M276 350 Q262 404 240 446" stroke="#ffffff" strokeOpacity=".22" strokeWidth="3" fill="none" />
        <path d="M324 350 Q338 404 360 446" stroke="#ffffff" strokeOpacity=".22" strokeWidth="3" fill="none" />
        <rect x="287" y="224" width="26" height="44" rx="11" fill="#f1c3a0" />
        <path d="M260 262 Q300 246 340 262 L335 340 L265 340 Z" fill="#fff4ea" />
        <rect x="263" y="330" width="74" height="11" rx="5" fill="#d4478a" />
        <path d="M258 280 Q226 322 256 364" stroke="#f6d3b8" strokeWidth="21" strokeLinecap="round" fill="none" />
        <path d="M342 280 Q374 322 344 364" stroke="#f6d3b8" strokeWidth="21" strokeLinecap="round" fill="none" />
        <circle cx="256" cy="272" r="17" fill="#fff4ea" />
        <circle cx="344" cy="272" r="17" fill="#fff4ea" />
        <path d="M279 354 C279 322 321 322 321 354" fill="none" stroke="#e3a93c" strokeWidth="5" strokeLinecap="round" />
        <rect x="262" y="352" width="76" height="52" rx="13" fill="#7a2a5c" />
        <rect x="262" y="352" width="76" height="16" rx="8" fill="#9b3d78" />
        <circle cx="300" cy="378" r="5.5" fill="#e3a93c" />
        <circle cx="256" cy="366" r="11" fill="#f6d3b8" />
        <circle cx="344" cy="366" r="11" fill="#f6d3b8" />
        <circle cx="300" cy="194" r="45" fill="#f6d3b8" />
        <circle cx="300" cy="126" r="21" fill="#3b1f2b" />
        <path d="M255 192 Q257 146 300 146 Q343 146 345 192 Q327 168 300 166 Q273 168 255 192 Z" fill="#3b1f2b" />
        <ellipse cx="300" cy="144" rx="23" ry="7" fill="#d4478a" />
        <path d="M279 196 Q287 205 295 196" stroke="#3b1f2b" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        <path d="M305 196 Q313 205 321 196" stroke="#3b1f2b" strokeWidth="3.4" fill="none" strokeLinecap="round" />
        <circle cx="271" cy="210" r="8" fill="#ff8fb8" opacity=".55" />
        <circle cx="329" cy="210" r="8" fill="#ff8fb8" opacity=".55" />
        <path d="M300 201 q-3 8 2 9" stroke="#d9a07f" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M289 215 Q300 230 311 215 Q300 220 289 215 Z" fill="#e0405f" />
        <circle cx="256" cy="209" r="4.5" fill="#ffffff" stroke="#d1a64a" strokeWidth="1.5" />
        <circle cx="344" cy="209" r="4.5" fill="#ffffff" stroke="#d1a64a" strokeWidth="1.5" />
      </g>

      {/* heel, small bag and gift box in front */}
      <g className="animate-float" style={{ animationDelay: '-2.5s' }}>
        <path d="M32 450 C28 470 40 476 62 482 C92 492 124 502 152 508 C164 510 170 500 160 494 C136 482 108 470 90 456 C80 448 72 440 56 438 C44 436 34 440 32 450 Z" fill="#d4478a" />
        <path d="M92 462 C110 476 132 488 150 497" stroke="#ffffff" strokeOpacity=".45" strokeWidth="3" fill="none" strokeLinecap="round" />
        <path d="M62 482 C92 492 124 502 152 508" stroke="#7a2a5c" strokeWidth="4" fill="none" strokeLinecap="round" />
        <path d="M44 474 L34 512 L46 512 L58 478 Z" fill="#7a2a5c" />
      </g>
      <g className="animate-float-slow" style={{ animationDelay: '-0.5s' }}>
        <path d="M154 436 C154 414 190 414 190 436" fill="none" stroke="#e88a4a" strokeWidth="4" strokeLinecap="round" />
        <rect x="138" y="434" width="68" height="84" rx="9" fill="url(#av-bagPeach)" />
        <path d="M172 492 C162 482 164 472 172 477 C180 472 182 482 172 492Z" fill="#ffffff" />
      </g>
      <g className="animate-float" style={{ animationDelay: '-3s' }}>
        <rect x="424" y="456" width="80" height="62" rx="6" fill="#ffc79b" />
        <rect x="418" y="436" width="92" height="26" rx="6" fill="#ffa66b" />
        <rect x="453" y="436" width="18" height="82" fill="#d4478a" />
        <ellipse cx="445" cy="428" rx="17" ry="10" transform="rotate(-22 445 428)" fill="#d4478a" />
        <ellipse cx="479" cy="428" rx="17" ry="10" transform="rotate(22 479 428)" fill="#d4478a" />
        <circle cx="462" cy="432" r="7" fill="#b93675" />
      </g>

      {/* sparkles and hearts */}
      <Spark x={70} y={70} s={1} />
      <Spark x={548} y={150} s={0.8} delay="-1s" />
      <Spark x={330} y={62} s={0.6} delay="-0.5s" />
      <Spark x={36} y={300} s={0.7} delay="-1.6s" />
      <Spark x={520} y={60} s={0.9} fill="#e3a93c" delay="-0.8s" />
      <Spark x={566} y={470} s={0.7} fill="#e3a93c" delay="-1.2s" />
      <Spark x={110} y={552} s={0.6} fill="#e3a93c" delay="-2s" />
      <Heart x={372} y={112} />
      <Heart x={196} y={262} s={0.8} delay="-1.5s" />
      <Heart x={560} y={330} s={0.7} delay="-3s" />
    </svg>
  );
}