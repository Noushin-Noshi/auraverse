import { useState } from 'react';
import { api } from './api.js';
import HeroArt from './HeroArt.jsx';

export default function Auth({ onLogin }) {
  const [reg, setReg] = useState(false), [f, setF] = useState({}), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const s = k => e => setF({ ...f, [k]: e.target.value });
  const go = async () => {
    setBusy(true); setErr('');
    try {
      const d = await api(reg ? '/register' : '/login', 'POST', f);
      localStorage.token = d.token; localStorage.user = JSON.stringify(d.user); onLogin(d.user);
    } catch (e) { setErr(e.message); }
    setBusy(false);
  };
  return (
    <div className="page">
      <div className="mx-auto grid max-w-4xl overflow-hidden rounded-[2rem] bg-white shadow-soft ring-1 ring-plum-100 md:grid-cols-2">
        <div className="relative hidden flex-col items-center justify-center gap-4 bg-gradient-to-br from-plum-100 via-pink-100 to-amber-50 p-8 md:flex">
          <HeroArt className="w-full max-w-xs" />
          <p className="text-center font-display text-xl font-bold text-plum-800">{reg ? 'Join the AuraVerse family' : 'Welcome back, gorgeous'}</p>
          <p className="muted text-center">Save your favourites, track orders and get alerts when prices drop.</p>
        </div>
        <div className="flex flex-col justify-center gap-4 p-8">
          <div>
            <h1 className="text-3xl font-bold text-plum-800">{reg ? 'Create your account' : 'Login to AuraVerse'}</h1>
            <p className="muted mt-1">{reg ? 'It only takes a minute.' : 'Good to see you again.'}</p>
          </div>
          {reg && <label className="label">Full name<input className="input" name="name" autoComplete="name" placeholder="Your name" onChange={s('name')} /></label>}
          <label className="label">Email<input className="input" type="email" name="email" autoComplete="email" placeholder="you@example.com" onChange={s('email')} /></label>
          <label className="label">Password<input className="input" type="password" name="password" autoComplete={reg ? 'new-password' : 'current-password'} placeholder="At least 6 characters" onChange={s('password')} onKeyDown={e => e.key === 'Enter' && go()} /></label>
          {err && <p className="err">{err}</p>}
          <button className="btn" onClick={go} disabled={busy}>{busy ? 'Please wait…' : reg ? 'Sign up' : 'Login'}</button>
          <button className="text-sm font-medium text-plum-600 hover:text-plum-800" onClick={() => { setReg(!reg); setErr(''); }}>
            {reg ? 'Already have an account? Login' : 'New here? Create an account'}
          </button>
        </div>
      </div>
    </div>
  );
}
