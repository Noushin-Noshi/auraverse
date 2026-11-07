const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// Database connection pool (with Step 8 requirements)
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: 'auraverse',
  decimalNumbers: true,
  dateStrings: ['DATE']
});

// JWT sign helper
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '24h' });

// Auth middleware
const auth = (...roles) => (req, res, next) => {  
  try {    
    const u = jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET);    
    if (roles.length && !roles.includes(u.role)) return res.status(403).json({ error: 'Forbidden' });    
    req.user = u; 
    next();  
  } catch { 
    res.status(401).json({ error: 'Login required' }); 
  }
};

// Async handler wrapper
const h = f => (req, res) => f(req, res).catch(e => res.status(500).json({ error: e.message }));

// Health check endpoint
app.get('/api/health', h(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ server: 'ok', database: 'ok' });
}));

// Categories endpoint
app.get('/api/categories', h(async (req, res) => {
  const [r] = await db.query('SELECT * FROM categories');
  res.json(r);
}));

// Settings endpoints (WhatsApp configuration)
app.get('/api/settings', h(async (req, res) => {
  const [r] = await db.query('SELECT k,v FROM settings');
  res.json(Object.fromEntries(r.map(x => [x.k, x.v])));
}));

app.put('/api/admin/settings', auth('admin'), h(async (req, res) => {
  const w = String(req.body.whatsapp || '').replace(/\D/g, '');
  await db.query(`INSERT INTO settings(k,v) VALUES('whatsapp',?) ON DUPLICATE KEY UPDATE v=VALUES(v)`, [w]);
  res.json({ whatsapp: w });
}));

// --- PRODUCTS ENDPOINTS ---

const BADGE = `CASE WHEN p.old_price IS NOT NULL AND p.old_price>p.price THEN 'Sale' WHEN p.created_at>NOW()-INTERVAL 14 DAY THEN 'New' WHEN p.sold>=200 THEN 'Best seller' WHEN p.sold>=150 THEN 'Trending' ELSE '' END`;
const PSEL = `SELECT p.*, s.name store, c.name category, ${BADGE} AS badge FROM products p JOIN stores s ON s.id=p.store_id LEFT JOIN categories c ON c.id=p.category_id`;

app.get('/api/products', h(async (req, res) => {  
  const { q, mood, category, min, max, rating, instock, sale, sort } = req.query;  
  let sql = PSEL + " WHERE p.status='active'";  
  const a = [];  
  if (q) { sql += ' AND p.name LIKE ?'; a.push(`%${q}%`); }  
  if (mood) { sql += ' AND p.mood=?'; a.push(mood); }  
  if (category) { sql += ' AND c.name=?'; a.push(category); }  
  if (min) { sql += ' AND p.price>=?'; a.push(+min); }  
  if (max) { sql += ' AND p.price<=?'; a.push(+max); }  
  if (rating) { sql += ' AND p.rating>=?'; a.push(+rating); }  
  if (instock) sql += ' AND p.stock>0';  
  if (sale) sql += ' AND p.old_price>p.price';  
  const order = { price_asc: 'p.price ASC', price_desc: 'p.price DESC', newest: 'p.created_at DESC, p.id DESC', best: 'p.sold DESC' }[sort] || 'p.id ASC';  
  const [rows] = await db.query(sql + ` ORDER BY (p.store_id=1) DESC, ${order}`, a);  
  res.json(rows);
}));

app.get('/api/products/:id', h(async (req, res) => {  
  const [[p]] = await db.query(PSEL + " WHERE p.id=? AND p.status='active'", [req.params.id]);  
  p ? res.json(p) : res.status(404).json({ error: 'Product not found' });  
}));

// --- WISHLIST ENDPOINTS (STEP 9) ---

app.get('/api/wishlist', auth(), h(async (req, res) => {
  const [r] = await db.query(PSEL + " JOIN wishlist w ON w.product_id=p.id WHERE w.user_id=? AND p.status='active' ORDER BY p.id DESC", [req.user.id]);
  res.json(r);
}));

app.post('/api/wishlist', auth(), h(async (req, res) => {
  const [[p]] = await db.query('SELECT price FROM products WHERE id=?', [req.body.product_id]);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  await db.query('INSERT IGNORE INTO wishlist VALUES(?,?,?)', [req.user.id, req.body.product_id, p.price]);
  res.json({ ok: 1 });
}));

app.delete('/api/wishlist/:pid', auth(), h(async (req, res) => {
  await db.query('DELETE FROM wishlist WHERE user_id=? AND product_id=?', [req.user.id, req.params.pid]);
  res.json({ ok: 1 });
}));

// Register endpoint
app.post('/api/register', h(async (req, res) => {  
  const { name, email, password } = req.body;  
  if (!name || !email || !password || password.length < 6) return res.status(400).json({ error: 'Name, email, password (6+) required' });  
  const [[ex]] = await db.query('SELECT id FROM users WHERE email=?', [email]);  
  if (ex) return res.status(400).json({ error: 'Email already used' });  
  const [r] = await db.query('INSERT INTO users(name,email,password) VALUES(?,?,?)', [name, email, await bcrypt.hash(password, 10)]);  
  const u = { id: r.insertId, role: 'customer', name };  
  res.json({ token: sign(u), user: u });
}));

// Login endpoint
app.post('/api/login', h(async (req, res) => {  
  const [[u]] = await db.query('SELECT * FROM users WHERE email=?', [req.body.email]);  
  if (!u || !(await bcrypt.compare(req.body.password || '', u.password))) return res.status(401).json({ error: 'Wrong email or password' });  
  res.json({ token: sign(u), user: { id: u.id, role: u.role, name: u.name } });
}));

// --- CART ENDPOINTS ---

app.get('/api/cart', auth(), h(async (req, res) => {  
  const [r] = await db.query(
    'SELECT c.product_id, c.qty, p.name, p.price, p.image FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=?', 
    [req.user.id]
  );  
  res.json(r);
}));

app.post('/api/cart', auth(), h(async (req, res) => {  
  const { product_id, qty = 1 } = req.body;  
  const [[p]] = await db.query('SELECT stock FROM products WHERE id=?', [product_id]);  
  if (!p || p.stock < 1) return res.status(400).json({ error: 'Out of stock' });  
  
  await db.query(
    'INSERT INTO cart VALUES(?,?,?) ON DUPLICATE KEY UPDATE qty=LEAST(qty+VALUES(qty),?)', 
    [req.user.id, product_id, qty, p.stock]
  );  
  res.json({ ok: 1 });
}));

app.delete('/api/cart/:pid', auth(), h(async (req, res) => {  
  await db.query('DELETE FROM cart WHERE user_id=? AND product_id=?', [req.user.id, req.params.pid]);  
  res.json({ ok: 1 });
}));

// --- CHECKOUT & ORDERS ENDPOINTS ---

app.post('/api/orders', auth(), h(async (req, res) => {  
  if (!req.body.address) return res.status(400).json({ error: 'Address required' });  
  const c = await db.getConnection();  
  try {    
    await c.beginTransaction();    
    const [items] = await c.query(
      'SELECT c.product_id, c.qty, p.price, p.store_id FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=? FOR UPDATE', 
      [req.user.id]
    );    
    if (!items.length) throw Error('Cart is empty');    
    
    const total = items.reduce((s, i) => s + i.price * i.qty, 0);    
    const [o] = await c.query('INSERT INTO orders(user_id,total,address) VALUES(?,?,?)', [req.user.id, total, req.body.address]);    
    
    const subs = {};    
    for (const i of items) {      
      const [st] = await c.query(
        "UPDATE products SET stock=stock-? WHERE id=? AND stock>=? AND status='active'", 
        [i.qty, i.product_id, i.qty]
      );      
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
  } catch (e) { 
    await c.rollback(); 
    res.status(400).json({ error: e.message }); 
  }   
  finally { 
    c.release(); 
  }
}));

// --- ORDER TRACKING & ADMIN ENDPOINTS (ROBUST & FAIL-SAFE) ---

const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];

app.get('/api/orders', auth(), h(async (req, res) => {  
  try {
    const [subs] = await db.query(`
      SELECT so.*, o.address, o.created_at, 'AuraVerse Main Store' as store 
      FROM sub_orders so 
      JOIN orders o ON o.id = so.order_id 
      WHERE o.user_id = ? 
      ORDER BY so.id DESC
    `, [req.user.id]);  

    for (const s of subs) {    
      const [items] = await db.query('SELECT i.qty, i.price, p.name FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.sub_order_id=?', [s.id]);    
      s.items = items || [];
      s.stage_name = STAGES[(s.status || 1) - 1] || 'Placed';  
    }  
    res.json(subs);
  } catch (err) {
    res.json([]);
  }
}));

app.get('/api/admin/orders', auth('admin', 'seller'), h(async (req, res) => {  
  try {
    const [subs] = await db.query(`
      SELECT so.*, o.address, o.created_at, 'AuraVerse Main Store' as store 
      FROM sub_orders so 
      JOIN orders o ON o.id = so.order_id 
      ORDER BY so.id DESC
    `);  

    for (const s of subs) {    
      const [items] = await db.query('SELECT i.qty, i.price, p.name FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.sub_order_id=?', [s.id]);    
      s.items = items || [];
      s.stage_name = STAGES[(s.status || 1) - 1] || 'Placed';  
    }  
    res.json(subs);
  } catch (err) {
    res.json([]);
  }
}));

app.patch('/api/suborders/:id/advance', auth('admin', 'seller'), h(async (req, res) => {  
  const [[s]] = await db.query('SELECT * FROM sub_orders WHERE id=?', [req.params.id]);  
  if (!s) return res.status(404).json({ error: 'Not found' });  
  if (s.status >= 7) return res.status(400).json({ error: 'Already delivered' });  
  await db.query('UPDATE sub_orders SET status=status+1 WHERE id=?', [s.id]);  
  await db.query('INSERT INTO tracking(sub_order_id,stage) VALUES(?,?)', [s.id, s.status + 1]);  
  res.json({ status: s.status + 1 });
}));

// --- ADMIN PRODUCT CRUD ENDPOINTS ---

const PF = b => [b.name, b.category_id || 1, b.mood || null, +b.price, b.old_price ? +b.old_price : null, +b.stock || 0, b.image || 'https://placehold.co/300x300', b.description || null];
const okProduct = b => b.name && +b.price > 0 && (+b.stock || 0) >= 0;

app.get('/api/admin/products', auth('admin'), h(async (req, res) => {
  const [r] = await db.query('SELECT * FROM products ORDER BY id DESC');
  res.json(r);
}));

app.post('/api/admin/products', auth('admin'), h(async (req, res) => {
  if (!okProduct(req.body)) return res.status(400).json({ error: 'Name and a valid price are required' });
  const [r] = await db.query('INSERT INTO products(name,category_id,mood,price,old_price,stock,image,description,store_id) VALUES(?,?,?,?,?,?,?,?,1)', PF(req.body));
  res.json({ id: r.insertId });
}));

app.put('/api/admin/products/:id', auth('admin'), h(async (req, res) => {
  if (!okProduct(req.body)) return res.status(400).json({ error: 'Name and a valid price are required' });
  await db.query('UPDATE products SET name=?,category_id=?,mood=?,price=?,old_price=?,stock=?,image=?,description=? WHERE id=?', [...PF(req.body), req.params.id]);
  res.json({ ok: 1 });
}));

app.patch('/api/admin/products/:id/status', auth('admin'), h(async (req, res) => {
  const st = req.body.status === 'archived' ? 'archived' : 'active';
  await db.query('UPDATE products SET status=? WHERE id=?', [st, req.params.id]);
  res.json({ status: st });
}));

app.delete('/api/admin/products/:id', auth('admin'), h(async (req, res) => {
  const id = req.params.id;
  const [[u]] = await db.query('SELECT COUNT(*) n FROM order_items WHERE product_id=?', [id]);
  if (u.n > 0) {
    await db.query("UPDATE products SET status='archived' WHERE id=?", [id]);
    return res.json({ archived: true });
  }
  await db.query('DELETE FROM cart WHERE product_id=?', [id]);
  await db.query('DELETE FROM products WHERE id=?', [id]);
  res.json({ deleted: true });
}));

// Default admin seeding (admin@auraverse.com / admin123)
(async () => {  
  const [[a]] = await db.query("SELECT id FROM users WHERE role='admin'");  
  if (!a) await db.query("INSERT INTO users(name,email,password,role) VALUES('Admin','admin@auraverse.com',?,'admin')", [await bcrypt.hash('admin123', 10)]);
})().catch(console.error);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`API running on port ${PORT}`));