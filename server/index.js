require('dotenv').config();
const express = require('express');
const cors = require('cors');
const mysql = require('mysql2/promise');

const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: 'auraverse',
});

const app = express();
app.use(cors(), express.json());

app.get('/api/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ server: 'ok', database: 'ok' });
  } catch (e) {
    res.status(500).json({ server: 'ok', database: e.message });
  }
});

app.getapp.get('/api/products', h(async (req, res) => {
  const { q, mood, sort } = req.query;
  let sql = "SELECT p.*, s.name store FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active'";
  const a = [];
  if (q) { sql += ' AND p.name LIKE ?'; a.push(`%${q}%`); }
  if (mood) { sql += ' AND p.mood=?'; a.push(mood); }
  const o = { price_asc: 'p.price ASC', price_desc: 'p.price DESC', newest: 'p.id DESC' }[sort] || 'p.id ASC';
  const [rows] = await db.query(sql + ` ORDER BY (p.store_id=1) DESC, ${o}`, a);
  res.json(rows);
}));

const bcrypt = require('bcrypt'), jwt = require('jsonwebtoken');
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '24h' });
const auth = (...roles) => (req, res, next) => {
  try {
    const u = jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET);
    if (roles.length && !roles.includes(u.role)) return res.status(403).json({ error: 'Forbidden' });
    req.user = u; next();
  } catch { res.status(401).json({ error: 'Login required' }); }
};
const h = f => (req, res) => f(req, res).catch(e => res.status(500).json({ error: e.message }));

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
app.listen(process.env.PORT || 5000, () => console.log('API running'));