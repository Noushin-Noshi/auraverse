import { useState, useEffect } from 'react';
import { API } from './api.js';

// Shows a friendly note while the free server wakes up, and says exactly what is wrong if it never answers.
export default function ApiStatus() {
  const [state, setState] = useState('checking'), [msg, setMsg] = useState(''), [secs, setSecs] = useState(0);
  const noEnv = API.includes('localhost') && !['localhost', '127.0.0.1'].includes(location.hostname);

  useEffect(() => {
    if (noEnv) return;
    let stop = false, wasDown = false;
    const t0 = Date.now(), tick = setInterval(() => setSecs(Math.floor((Date.now() - t0) / 1000)), 1000);
    (async () => {
      while (!stop) {
        try {
          const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 15000);
          const r = await fetch(API + '/health', { signal: ctl.signal });
          clearTimeout(to);
          const d = await r.json();
          if (d.database === 'ok') { if (wasDown) location.reload(); else setState('ok'); return; }
          wasDown = true; setState('db'); setMsg(d.error || 'unknown error');
        } catch { wasDown = true; setState('down'); }
        await new Promise(res => setTimeout(res, 4000));
      }
    })();
    return () => { stop = true; clearInterval(tick); };
  }, []);

  if (!noEnv && state === 'ok') return null;
  let text;
  if (noEnv) text = 'This site was built without VITE_API, so it is looking for the server on localhost. In Netlify, set VITE_API to your Render address ending with /api, then redeploy.';
  else if (state === 'db') text = `The server is running but cannot reach the database: ${msg}`;
  else if (secs < 90) text = `Connecting to the AuraVerse server… the free server sleeps when idle and can take up to a minute to wake up (${secs}s).`;
  else text = `Cannot reach the server at ${API}. Check that the Render service is running and that VITE_API is correct.`;
  return <div className="bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-900">{text}</div>;
}
