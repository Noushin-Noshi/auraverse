import { useState, useEffect } from 'react';
import { api } from './api.js';

export default function Coupons() {
  const [coupons, setCoupons] = useState([]);
  const [form, setForm] = useState({ code: '', kind: 'flat', value: '', expires: '', usage_limit: '' });
  const [msg, setMsg] = useState('');

  const load = () => {
    api('/admin/coupons').then(setCoupons).catch(() => {});
  };

  useEffect(() => { load(); }, []);

  const submit = async e => {
    e.preventDefault();
    try {
      await api('/admin/coupons', 'POST', form);
      setForm({ code: '', kind: 'flat', value: '', expires: '', usage_limit: '' });
      setMsg('Coupon created successfully ✓');
      load();
      setTimeout(() => setMsg(''), 2500);
    } catch (e) {
      setMsg(e.message);
    }
  };

  const remove = async id => {
    if (!confirm('Are you sure you want to delete this coupon?')) return;
    try {
      await api(`/admin/coupons/${id}`, 'DELETE');
      load();
    } catch (e) {
      alert(e.message);
    }
  };

  return (
    <div>
      <h3>Manage Coupons</h3>
      <form className="card form" onSubmit={submit} style={{ marginBottom: 20 }}>
        <h4>Create New Coupon</h4>
        <input placeholder="Coupon Code (e.g. EID500)" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })} required />
        <select value={form.kind} onChange={e => setForm({ ...form, kind: e.target.value })}>
          <option value="flat">Flat Discount (BDT)</option>
          <option value="percent">Percentage Discount (%)</option>
        </select>
        <input type="number" placeholder="Value (Amount or %)" value={form.value} onChange={e => setForm({ ...form, value: e.target.value })} required />
        <input type="date" placeholder="Expiry Date" value={form.expires} onChange={e => setForm({ ...form, expires: e.target.value })} />
        <input type="number" placeholder="Usage Limit (0 for unlimited)" value={form.usage_limit} onChange={e => setForm({ ...form, usage_limit: e.target.value })} />
        <button type="submit">Create Coupon</button>
        {msg && <p>{msg}</p>}
      </form>

      <h4>Existing Coupons</h4>
      {!coupons.length && <p>No coupons found.</p>}
      {coupons.map(c => (
        <div className="card" key={c.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <div>
            <b>{c.code}</b> ({c.kind === 'percent' ? `${c.value}% off` : `BDT ${c.value} off`})
            <br />
            <small>Used: {c.used} {c.usage_limit ? `/ ${c.usage_limit}` : ''} | Expires: {c.expires || 'Never'}</small>
          </div>
          <button style={{ background: '#d9534f', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: 4, cursor: 'pointer' }} onClick={() => remove(c.id)}>Delete</button>
        </div>
      ))}
    </div>
  );
}