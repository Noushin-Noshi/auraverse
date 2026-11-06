require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: 'auraverse',
});

const app = express();
app.use(cors(), express.json());

// --- Helper Functions & Middleware (সবার উপরে থাকতে হবে) ---
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '24h' });

const auth = (...roles) => (req, res, next) => {  
  try {    
    const u = jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET);    
    if (roles.length && !roles.includes(u.role)) return res.status(403).json({ error: 'Forbidden' });    
    req.user = u; next();  
  } catch { res.status(401).json({ error: 'Login required' }); }
};

const h = f => (req, res) => f(req, res).catch(e => res.status(500).json({ error: e.message }));

// --- Routes ---
app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ server: 'ok', database: 'ok' });
  } catch (e) {
    res.status(500).json({ server: 'ok', database: e.message });
  }
});

app.get('/api/products', h(async (req, res) => {
  const { q, mood, sort } = req.query;
  let sql = "SELECT p.*, s.name store FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active'";
  const a = [];
  if (q) { sql += ' AND p.name LIKE ?'; a.push(`%${q}%`); }
  if (mood) { sql += ' AND p.mood=?'; a.push(mood); }
  const o = { price_asc: 'p.price ASC', price_desc: 'p.price DESC', newest: 'p.id DESC' }[sort] || 'p.id ASC';
  const [rows] = await db.query(sql + ` ORDER BY (p.store_id=1) DESC, ${o}`, a);
  res.json(rows);
}));

app.post('/api/register', h(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6) return res.status(400).json({ error: 'Name, email, password (6+) required' });
  const [[ex]] = await db.query('SELECT id FROM users WHERE email=?', [email]);
  if (ex) return res.status(400).json({ error: 'Email already used' });
  const [r] = await db.query('INSERT INTO users(name,email,password) VALUES(?,?,?)', [name, email, await bcrypt.hash(password, 10)]);
  const u = { id: r.insertId, role: 'customer', name };
  res.json({ token: sign(u), user: u });
}));

app.post('/api/login', h(async (req, res) => {
  const [[u]] = await db.query('SELECT * FROM users WHERE email=?', [req.body.email]);
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password))) return res.status(401).json({ error: 'Wrong email or password' });
  res.json({ token: sign(u), user: { id: u.id, role: u.role, name: u.name } });
}));

// default admin: admin@auraverse.com / admin123
(async () => {
  const [[a]] = await db.query("SELECT id FROM users WHERE role='admin'");
  if (!a) await db.query("INSERT INTO users(name,email,password,role) VALUES('Admin','admin@auraverse.com',?,'admin')", [await bcrypt.hash('admin123', 10)]);
})().catch(console.error);

app.get('/api/cart', auth(), h(async (req, res) => {
  const [r] = await db.query('SELECT c.product_id,c.qty,p.name,p.price,p.image FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=?', [req.user.id]);
  res.json(r);
}));

app.post('/api/cart', auth(), h(async (req, res) => {
  const { product_id, qty = 1 } = req.body;
  const [[p]] = await db.query('SELECT stock FROM products WHERE id=?', [product_id]);
  if (!p || p.stock < 1) return res.status(400).json({ error: 'Out of stock' });
  await db.query('INSERT INTO cart VALUES(?,?,?) ON DUPLICATE KEY UPDATE qty=LEAST(qty+VALUES(qty),?)', [req.user.id, product_id, qty, p.stock]);
  res.json({ ok: 1 });
}));

app.delete('/api/cart/:pid', auth(), h(async (req, res) => {
  await db.query('DELETE FROM cart WHERE user_id=? AND product_id=?', [req.user.id, req.params.pid]);
  res.json({ ok: 1 });
}));

// checkout: one order, split into sub-orders per store, stock updated in a transaction
app.post('/api/orders', auth(), h(async (req, res) => {
  if (!req.body.address) return res.status(400).json({ error: 'Address required' });
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [items] = await c.query('SELECT c.product_id,c.qty,p.price,p.store_id FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=? FOR UPDATE', [req.user.id]);
    if (!items.length) throw Error('Cart is empty');
    const total = items.reduce((s, i) => s + i.price * i.qty, 0);
    const [o] = await c.query('INSERT INTO orders(user_id,total,address) VALUES(?,?,?)', [req.user.id, total, req.body.address]);
    const subs = {};
    for (const i of items) {
      const [st] = await c.query("UPDATE products SET stock=stock-? WHERE id=? AND stock>=? AND status='active'", [i.qty, i.product_id, i.qty]);
      if (!st.affectedRows) throw Error('Not enough stock for product #' + i.product_id);
      if (!subs[i.store_id]) {
        const [s] = await c.query('INSERT INTO sub_orders(order_id,store_id) VALUES(?,?)', [o.insertId, i.store_id]);
        subs[i.store_id] = s.insertId;
        await c.query('INSERT INTO tracking(sub_order_id,stage) VALUES(?,1)', [s.insertId]);
      }
      await c.query('INSERT INTO order_items(sub_order_id,product_id,qty,price) VALUES(?,?,?,?)', [subs[i.store_id], i.product_id, i.qty, i.price]);
    }
    await c.query('DELETE FROM cart WHERE user_id=?', [req.user.id]);
    await c.commit();
    res.json({ order_id: o.insertId });
  } catch (e) { await c.rollback(); res.status(400).json({ error: e.message }); }
  finally { c.release(); }
}));

app.listen(process.env.PORT || 5000, () => console.log('API running'));