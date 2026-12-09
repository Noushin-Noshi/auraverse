/** Tailwind CSS v3 config: theme colours come from CSS variables (see src/index.css), so the whole site can switch palette live. */
const v = n => `rgb(var(--p-${n}) / <alpha-value>)`;
module.exports = {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        plum: { 50: v(50), 100: v(100), 200: v(200), 300: v(300), 400: v(400), 500: v(500), 600: v(600), 700: v(700), 800: v(800), 900: v(900) },
        blush: 'rgb(var(--blush) / <alpha-value>)',
        gold: '#e3a93c',
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Poppins', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        soft: '0 14px 34px -16px rgb(var(--p-700) / .30)',
        glow: '0 12px 44px -8px rgb(var(--p-400) / .55)',
      },
      keyframes: {
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-10px)' } },
        'float-slow': { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-16px)' } },
        breathe: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(4px)' } },
        twinkle: { '0%,100%': { opacity: '.25', transform: 'scale(.6)' }, '50%': { opacity: '1', transform: 'scale(1.15)' } },
        'spin-slow': { to: { transform: 'rotate(360deg)' } },
        'fade-up': { '0%': { opacity: '0', transform: 'translateY(26px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        'pop-in': { '0%': { opacity: '0', transform: 'scale(.6)' }, '70%': { transform: 'scale(1.08)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        shimmer: { '0%': { backgroundPosition: '-200% 0' }, '100%': { backgroundPosition: '200% 0' } },
        progress: { from: { width: '0%' }, to: { width: '100%' } },
        'letter-in': { '0%': { opacity: '0', transform: 'translateY(40px) rotate(8deg) scale(.7)' }, '100%': { opacity: '1', transform: 'translateY(0) rotate(0) scale(1)' } },
        blob: { '0%,100%': { transform: 'translate(0,0) scale(1)' }, '50%': { transform: 'translate(30px,-20px) scale(1.12)' } },
        aurora: { '0%,100%': { transform: 'translate(0,0) scale(1)' }, '33%': { transform: 'translate(60px,-40px) scale(1.15)' }, '66%': { transform: 'translate(-40px,50px) scale(.95)' } },
        'ping-soft': { '0%': { transform: 'scale(1)', opacity: '.6' }, '100%': { transform: 'scale(1.9)', opacity: '0' } },
        'slide-down': { '0%': { opacity: '0', transform: 'translateY(-8px) scale(.98)' }, '100%': { opacity: '1', transform: 'translateY(0) scale(1)' } },
      },
      animation: {
        float: 'float 5s ease-in-out infinite',
        'float-slow': 'float-slow 7s ease-in-out infinite',
        breathe: 'breathe 4s ease-in-out infinite',
        twinkle: 'twinkle 2.6s ease-in-out infinite',
        'spin-slow': 'spin-slow 60s linear infinite',
        'fade-up': 'fade-up .8s ease-out both',
        'pop-in': 'pop-in .7s cubic-bezier(.2,.9,.3,1.2) both',
        shimmer: 'shimmer 3s linear infinite',
        progress: 'progress 3.4s ease-in-out forwards',
        'letter-in': 'letter-in .7s cubic-bezier(.2,.9,.3,1.1) both',
        blob: 'blob 12s ease-in-out infinite',
        aurora: 'aurora 26s ease-in-out infinite',
        'ping-soft': 'ping-soft 2.4s ease-out infinite',
        'slide-down': 'slide-down .18s ease-out both',
      },
    },
  },
  plugins: [],
};