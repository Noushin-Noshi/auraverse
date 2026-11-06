export const API = import.meta.env.VITE_API || 'http://localhost:5000/api';

export const api = (p, m = 'GET', b) =>  
  fetch(API + p, { 
    method: m, 
    headers: { 
      'Content-Type': 'application/json', 
      Authorization: 'Bearer ' + (localStorage.token || '') 
    }, 
    body: b && JSON.stringify(b) 
  })
  .then(async r => { 
    const d = await r.json(); 
    if (!r.ok) throw Error(d.error); 
    return d; 
  });