import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Tickets() {
  const [tickets, setTickets] = useState([]);
  const [replies, setReplies] = useState({});

  const load = () => {
    api('/admin/tickets').then(setTickets).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const reply = async id => {
    const text = replies[id];
    if (!text) return alert('Please enter a reply message');
    try {
      await api(`/admin/tickets/${id}/reply`, 'POST', { reply: text });
      setReplies({ ...replies, [id]: '' });
      load();
    } catch (e) {
      alert(e.message);
    }
  };

  return (
    <div>
      <h3>Support Tickets</h3>
      {!tickets.length && <p>No support tickets found.</p>}
      {tickets.map(t => (
        <div className="card" key={t.id} style={{ marginBottom: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <b>#{t.id} - {t.subject}</b><br />
              <small>User: {t.user_name} ({t.user_email}) | Status: <b>{t.status}</b></small>
              <p style={{ margin: '8px 0' }}><b>Message:</b> {t.message}</p>
              {t.reply && <p style={{ margin: '8px 0', color: '#5cb85c' }}><b>Reply:</b> {t.reply}</p>}
            </div>
          </div>
          {t.status !== 'closed' && (
            <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
              <input 
                type="text" 
                placeholder="Type your reply here..." 
                value={replies[t.id] || ''} 
                onChange={e => setReplies({ ...replies, [t.id]: e.target.value })} 
                style={{ flex: 1 }}
              />
              <button 
                style={{ background: '#0275d8', color: '#fff', border: 'none', padding: '6px 14px', borderRadius: 4, cursor: 'pointer' }}
                onClick={() => reply(t.id)}
              >
                Send Reply
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}