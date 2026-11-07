import { useState } from 'react';
import { api } from './api.js';
export default function Auth({ onLogin }) {  
  const [reg, setReg] = useState(false), [f, setF] = useState({}), [err, setErr] = useState('');  
  const s = k => e => setF({ ...f, [k]: e.target.value });  
  const go = async () => {    
    try {      
      const d = await api(reg ? '/register' : '/login', 'POST', f);      
      localStorage.token = d.token; localStorage.user = JSON.stringify(d.user); onLogin(d.user);    
    } catch (e) { setErr(e.message); }  
  };  
  return (    
    <main>      
      <h2>{reg ? 'Register' : 'Login'}</h2>      
      <div className="row">        
        {reg && <input placeholder="Name" onChange={s('name')} />}        
        <input placeholder="Email" onChange={s('email')} />        
        <input type="password" placeholder="Password" onChange={s('password')} />        
        <button onClick={go}>{reg ? 'Sign up' : 'Login'}</button>      
      </div>      
      <p className="err">{err}</p>      
      <a href="#" onClick={e => { e.preventDefault(); setReg(!reg); }}>{reg ? 'Have an account? Login' : 'New here? Register'}</a>    
    </main>  
  );
}