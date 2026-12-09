import { useState } from 'react';
import { api } from './api.js';
import Addresses from './Addresses.jsx';

function ChangePassword() {
  const [f, setF] = useState({}), [msg, setMsg] = useState('');
  const save = async () => { try { await api('/change-password', 'POST', f); setMsg('Password changed ✓'); } catch (e) { setMsg(e.message); } };
  return (
    <div className="card space-y-3">
      <h2 className="text-xl font-bold text-plum-800">Change password</h2>
      <input type="password" className="input" placeholder="Current password" onChange={e => setF({ ...f, old_password: e.target.value })} />
      <input type="password" className="input" placeholder="New password (8+ characters)" onChange={e => setF({ ...f, new_password: e.target.value })} />
      <button className="btn btn-sm" onClick={save}>Change password</button>
      {msg && <p className="text-sm font-medium text-plum-600">{msg}</p>}
    </div>
  );
}

export default function Profile({ ctx }) {
  const u = ctx.user;
  return (
    <div className="page max-w-3xl">
      <div className="card flex flex-wrap items-center gap-4">
        <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-plum-400 to-plum-700 text-2xl font-bold text-white shadow-glow">{(u.name || 'U')[0].toUpperCase()}</span>
        <div className="flex-1"><h1 className="text-2xl font-bold text-plum-800">Hello, {u.name}</h1><p className="muted capitalize">{u.role} account</p></div>
        <button className="btn-ghost btn-sm" onClick={ctx.logout}>Logout</button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[['📦', 'My orders', 'orders'], ['💝', 'Wishlist', 'wishlist'], ['🔔', 'Notifications', 'notifications'], ['🎧', 'Help', 'help']].map(([i, l, p]) => (
          <button key={p} onClick={() => ctx.go(p)} className="card flex flex-col items-center gap-1 py-5 transition hover:-translate-y-1 hover:shadow-glow">
            <span className="text-3xl">{i}</span><span className="text-sm font-semibold text-plum-800">{l}</span>
          </button>
        ))}
      </div>
      {u.role === 'customer' && (
        <button className="btn-ghost mt-4" onClick={() => ctx.go('sellerapply')}>🏪 Become a seller</button>
      )}

      <h2 className="mb-3 mt-8 text-xl font-bold text-plum-800">Saved addresses</h2>
      <div className="card"><Addresses /></div>
      <div className="mt-6"><ChangePassword /></div>
    </div>
  );
}