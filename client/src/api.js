export const API = import.meta.env.VITE_API || 'http://localhost:5000/api';
const wait = ms => new Promise(r => setTimeout(r, ms));

export const api = async (p, m = 'GET', b, tries = 0) => {
  let r;
  try {
    r = await fetch(API + p, {
      method: m,
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + (localStorage.token || '') },
      body: b && JSON.stringify(b),
    });
  } catch {
    // the free server sleeps when idle and needs about a minute to wake up
    if (m === 'GET' && tries < 2) { await wait(3000); return api(p, m, b, tries + 1); }
    throw Error('Cannot reach the server right now. It may be waking up. Please wait a minute and try again.');
  }
  let d;
  try { d = await r.json(); } catch { throw Error('The server is waking up. Please try again in a minute.'); }
  if (!r.ok) throw Error(d.error);
  return d;
};
