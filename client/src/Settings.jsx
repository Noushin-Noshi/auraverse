import { useState } from 'react';

export default function Settings({ wa, onWa }) {
  const [val, setVal] = useState(wa || '');
  const [msg, setMsg] = useState('');

  const save = e => {
    e.preventDefault();
    if (onWa) onWa(val);
    setMsg('Settings updated successfully ✓');
    setTimeout(() => setMsg(''), 2500);
  };

  return (
    <div>
      <h3>Admin Settings</h3>
      <form className="card form" onSubmit={save}>
        <label>WhatsApp Notification Number</label>
        <input 
          type="text" 
          placeholder="e.g. +8801XXXXXXXXX" 
          value={val} 
          onChange={e => setVal(e.target.value)} 
        />
        <button type="submit">Save Changes</button>
        {msg && <p>{msg}</p>}
      </form>
    </div>
  );
}