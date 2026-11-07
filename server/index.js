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

// Database connection pool
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: 'auraverse',
  decimalNumbers: true,
  dateStrings: ['DATE'],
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

// Async handler wrapper (errors are also printed in the terminal)
const h = f => (req, res) => f(req, res).catch(e => { console.error(e); res.status(500).json({ error: e.message }); });

// Health check
app.get('/api/health', h(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ server: 'ok', database: 'ok' });
}));

// Categories
app.get('/api/categories', h(async (req, res) => {
  const [r] = await db.query('SELECT * FROM categories');
  res.json(r);
}));

// Settings (WhatsApp number, delivery fee)
app.get('/api/settings', h(async (req, res) => {
  const [r] = await db.query('SELECT k,v FROM settings');
  res.json(Object.fromEntries(r.map(x => [x.k, x.v])));
}));

app.put('/api/admin/settings', auth('admin'), h(async (req, res) => {
  const w = String(req.body.whatsapp || '').replace(/\D/g, '');
  await db.query(`INSERT INTO settings(k,v) VALUES('whatsapp',?) ON DUPLICATE KEY UPDATE v=VALUES(v)`, [w]);
  res.json({ whatsapp: w });
}));

// ---------- PRODUCTS ----------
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
  if (p) db.query('INSERT INTO product_views(product_id) VALUES(?)', [p.id]).catch(() => {});
  p ? res.json(p) : res.status(404).json({ error: 'Product not found' });
}));

// ---------- WISHLIST ----------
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

// ---------- AUTH ----------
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

// ---------- CART ----------
app.get('/api/cart', auth(), h(async (req, res) => {
  const [r] = await db.query('SELECT c.product_id,c.qty,p.name,p.price,p.stock,p.image,p.store_id,s.name store FROM cart c JOIN products p ON p.id=c.product_id JOIN stores s ON s.id=p.store_id WHERE c.user_id=? ORDER BY p.store_id', [req.user.id]);
  res.json(r);
}));

app.post('/api/cart', auth(), h(async (req, res) => {
  const { product_id, qty = 1 } = req.body;
  const [[p]] = await db.query('SELECT stock FROM products WHERE id=?', [product_id]);
  if (!p || p.stock < 1) return res.status(400).json({ error: 'Out of stock' });
  await db.query('INSERT INTO cart VALUES(?,?,?) ON DUPLICATE KEY UPDATE qty=LEAST(qty+VALUES(qty),?)', [req.user.id, product_id, qty, p.stock]);
  res.json({ ok: 1 });
}));

app.put('/api/cart/:pid', auth(), h(async (req, res) => {
  const [[p]] = await db.query('SELECT stock FROM products WHERE id=?', [req.params.pid]);
  const qty = Math.max(1, Math.min(+req.body.qty || 1, p ? p.stock : 1));
  await db.query('UPDATE cart SET qty=? WHERE user_id=? AND product_id=?', [qty, req.user.id, req.params.pid]);
  res.json({ qty });
}));

app.delete('/api/cart/:pid', auth(), h(async (req, res) => {
  await db.query('DELETE FROM cart WHERE user_id=? AND product_id=?', [req.user.id, req.params.pid]);
  res.json({ ok: 1 });
}));

// ---------- ADDRESS BOOK ----------
app.get('/api/addresses', auth(), h(async (req, res) => {
  const [r] = await db.query('SELECT * FROM addresses WHERE user_id=? ORDER BY id DESC', [req.user.id]);
  res.json(r);
}));

app.post('/api/addresses', auth(), h(async (req, res) => {
  const { label, line, city, phone } = req.body;
  if (!line || !city || !phone) return res.status(400).json({ error: 'Address, city and phone are required' });
  const [r] = await db.query('INSERT INTO addresses(user_id,label,line,city,phone) VALUES(?,?,?,?,?)', [req.user.id, label || 'Home', line, city, phone]);
  res.json({ id: r.insertId });
}));

app.delete('/api/addresses/:id', auth(), h(async (req, res) => {
  await db.query('DELETE FROM addresses WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
  res.json({ ok: 1 });
}));

// ---------- COUPONS ----------
const couponCheck = async (conn, uid, code, subtotal) => {
  if (!code) return { discount: 0 };
  const [[c]] = await conn.query('SELECT * FROM coupons WHERE code=?', [code.trim().toUpperCase()]);
  if (!c) throw Error('Coupon code not found');
  if (c.expires && c.expires < new Date().toLocaleDateString('en-CA')) throw Error('This coupon has expired');
  if (c.usage_limit && c.used >= c.usage_limit) throw Error('This coupon has reached its usage limit');
  const [[u]] = await conn.query('SELECT 1 x FROM coupon_uses WHERE user_id=? AND coupon_id=?', [uid, c.id]);
  if (u) throw Error('You have already used this coupon');
  const discount = c.kind === 'percent' ? Math.round(subtotal * c.value / 100) : Math.min(c.value, subtotal);
  return { id: c.id, code: c.code, discount };
};

app.post('/api/coupons/check', auth(), h(async (req, res) => {
  try {
    const [[r]] = await db.query('SELECT COALESCE(SUM(c.qty*p.price),0) t FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=?', [req.user.id]);
    const c = await couponCheck(db, req.user.id, req.body.code, +r.t);
    res.json({ code: c.code, discount: c.discount });
  } catch (e) { res.status(400).json({ error: e.message }); }
}));

app.get('/api/admin/coupons', auth('admin'), h(async (req, res) => {
  const [r] = await db.query('SELECT * FROM coupons ORDER BY id DESC');
  res.json(r);
}));

app.post('/api/admin/coupons', auth('admin'), h(async (req, res) => {
  const { code, kind, value, expires, usage_limit } = req.body;
  if (!code || !(+value > 0)) return res.status(400).json({ error: 'Code and value are required' });
  await db.query('INSERT INTO coupons(code,kind,value,expires,usage_limit) VALUES(?,?,?,?,?)', [code.trim().toUpperCase(), kind === 'percent' ? 'percent' : 'flat', +value, expires || null, +usage_limit || 0]);
  res.json({ ok: 1 });
}));

app.delete('/api/admin/coupons/:id', auth('admin'), h(async (req, res) => {
  await db.query('DELETE FROM coupons WHERE id=?', [req.params.id]);
  res.json({ ok: 1 });
}));

// ---------- CHECKOUT ----------
app.post('/api/orders', auth(), h(async (req, res) => {
  const [[ad]] = await db.query('SELECT * FROM addresses WHERE id=? AND user_id=?', [req.body.address_id, req.user.id]);
  if (!ad) return res.status(400).json({ error: 'Please choose a delivery address' });
  const addr = `${ad.label}: ${ad.line}, ${ad.city} · ${ad.phone}`;
  const [[fee]] = await db.query("SELECT v FROM settings WHERE k='delivery_fee'");
  const delivery = +(fee ? fee.v : 0);
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [items] = await c.query('SELECT c.product_id, c.qty, p.price, p.store_id FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=? FOR UPDATE', [req.user.id]);
    if (!items.length) throw Error('Cart is empty');

    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    const cp = await couponCheck(c, req.user.id, req.body.coupon, subtotal);
    const total = subtotal + delivery - cp.discount;

    const [o] = await c.query('INSERT INTO orders(user_id,total,subtotal,delivery_fee,discount,coupon_id,address) VALUES(?,?,?,?,?,?,?)', [req.user.id, total, subtotal, delivery, cp.discount, cp.id || null, addr]);

    if (cp.id) {
      await c.query('INSERT INTO coupon_uses VALUES(?,?)', [req.user.id, cp.id]);
      await c.query('UPDATE coupons SET used=used+1 WHERE id=?', [cp.id]);
    }

    const subs = {};
    for (const i of items) {
      const [st] = await c.query("UPDATE products SET stock=stock-?, sold=sold+? WHERE id=? AND stock>=? AND status='active'", [i.qty, i.qty, i.product_id, i.qty]);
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
    res.json({ order_id: o.insertId, total });
  } catch (e) {
    await c.rollback();
    res.status(400).json({ error: e.message });
  } finally {
    c.release();
  }
}));

// ---------- ORDERS + TRACKING ----------
const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];
const SUB = `SELECT so.*, o.address, o.created_at, s.name store FROM sub_orders so JOIN orders o ON o.id=so.order_id JOIN stores s ON s.id=so.store_id`;

// STEP 15: orders now also carry review info, the 7-day return window and the return status
const details = async subs => {
  for (const s of subs) {
    [s.items] = await db.query('SELECT i.id,i.qty,i.price,p.id product_id,p.name,EXISTS(SELECT 1 FROM reviews r WHERE r.order_item_id=i.id) reviewed FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.sub_order_id=?', [s.id]);
    [s.events] = await db.query('SELECT stage,created_at FROM tracking WHERE sub_order_id=? ORDER BY stage', [s.id]);
    const d = s.events.find(e => e.stage === 7);
    s.days_left = d ? Math.max(0, 7 - Math.floor((Date.now() - new Date(d.created_at)) / 864e5)) : 0;
    const [[rr]] = await db.query('SELECT id,status,reason,refund_type FROM return_requests WHERE sub_order_id=?', [s.id]);
    s.return = rr || null;
    if (rr) { const [e] = await db.query('SELECT status,created_at FROM return_events WHERE return_id=? ORDER BY id', [rr.id]); s.return.events = e; }
    s.stage_name = STAGES[s.status - 1];
  }
  return subs;
};

app.get('/api/orders', auth(), h(async (req, res) => {
  const [subs] = await db.query(SUB + ' WHERE o.user_id=? ORDER BY so.id DESC', [req.user.id]);
  res.json(await details(subs));
}));

// admin sees all orders, a seller sees only their own shop's orders
app.get('/api/admin/orders', auth('admin', 'seller'), h(async (req, res) => {
  const [subs] = req.user.role === 'seller'
    ? await db.query(SUB + ' WHERE s.owner_id=? ORDER BY so.id DESC', [req.user.id])
    : await db.query(SUB + ' ORDER BY so.id DESC');
  res.json(await details(subs));
}));

app.get('/api/orders/:id/track-link', auth(), h(async (req, res) => {
  const [[s]] = await db.query('SELECT so.id FROM sub_orders so JOIN orders o ON o.id=so.order_id WHERE so.id=? AND o.user_id=?', [req.params.id, req.user.id]);
  if (!s) return res.status(404).json({ error: 'Order not found' });
  res.json({ token: jwt.sign({ sub: s.id, t: 'track' }, process.env.JWT_SECRET, { expiresIn: '30d' }) });
}));

app.get('/api/track/:token', h(async (req, res) => {
  let id;
  try { const d = jwt.verify(req.params.token, process.env.JWT_SECRET); if (d.t !== 'track') throw 0; id = d.sub; }
  catch { return res.status(401).json({ error: 'Invalid or expired tracking link' }); }
  const [s] = await db.query(SUB + ' WHERE so.id=?', [id]);
  if (!s.length) return res.status(404).json({ error: 'Order not found' });
  const [d] = await details(s);
  delete d.address;
  delete d.return; // STEP 15: the public link must not show return details
  res.json(d);
}));

// ---------- OFFERS (Step 11) ----------
const runOffers = async () => {
  const [st] = await db.query('SELECT o.id,o.pct,o.product_id,p.price,p.old_price FROM offers o JOIN products p ON p.id=o.product_id WHERE o.applied=0 AND o.done=0 AND o.starts_at<=NOW() AND o.ends_at>NOW()');
  for (const o of st) {
    await db.query('UPDATE offers SET applied=1,orig_price=?,orig_old=? WHERE id=?', [o.price, o.old_price, o.id]);
    await db.query('UPDATE products SET old_price=?,price=ROUND(?*(100-?)/100) WHERE id=?', [o.price, o.price, o.pct, o.product_id]);
  }
  const [en] = await db.query('SELECT * FROM offers WHERE applied=1 AND done=0 AND ends_at<=NOW()');
  for (const o of en) {
    await db.query('UPDATE products SET price=?,old_price=? WHERE id=?', [o.orig_price, o.orig_old, o.product_id]);
    await db.query('UPDATE offers SET done=1 WHERE id=?', [o.id]);
  }
};
setInterval(() => runOffers().catch(console.error), 60000);
runOffers().catch(console.error);

const offerWhere = req => req.user.role === 'seller' ? [' WHERE st.owner_id=?', [req.user.id]] : ['', []];
app.get('/api/offers', auth('admin', 'seller'), h(async (req, res) => {
  const [w, a] = offerWhere(req);
  const [r] = await db.query(`SELECT o.*,p.name product FROM offers o JOIN products p ON p.id=o.product_id JOIN stores st ON st.id=p.store_id${w} ORDER BY o.id DESC`, a);
  res.json(r);
}));

app.post('/api/offers', auth('admin', 'seller'), h(async (req, res) => {
  const { product_id, pct, starts_at, ends_at } = req.body;
  if (!(pct >= 1 && pct <= 90) || !starts_at || !ends_at || new Date(ends_at) <= new Date(starts_at)) return res.status(400).json({ error: 'Discount (1-90%) and valid start/end dates are required' });
  const [[p]] = await db.query('SELECT st.owner_id FROM products p JOIN stores st ON st.id=p.store_id WHERE p.id=?', [product_id]);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  if (req.user.role === 'seller' && p.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your product' });
  await db.query('INSERT INTO offers(product_id,pct,starts_at,ends_at) VALUES(?,?,?,?)', [product_id, +pct, starts_at.replace('T', ' '), ends_at.replace('T', ' ')]);
  await runOffers();
  res.json({ ok: 1 });
}));

app.delete('/api/offers/:id', auth('admin', 'seller'), h(async (req, res) => {
  const [[o]] = await db.query('SELECT o.*,st.owner_id FROM offers o JOIN products p ON p.id=o.product_id JOIN stores st ON st.id=p.store_id WHERE o.id=?', [req.params.id]);
  if (!o) return res.status(404).json({ error: 'Not found' });
  if (req.user.role === 'seller' && o.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your offer' });
  if (o.applied && !o.done) await db.query('UPDATE products SET price=?,old_price=? WHERE id=?', [o.orig_price, o.orig_old, o.product_id]);
  await db.query('DELETE FROM offers WHERE id=?', [o.id]);
  res.json({ ok: 1 });
}));

// ---------- CATEGORIES ADMIN (Step 11) ----------
app.post('/api/admin/categories', auth('admin'), h(async (req, res) => {
  if (!req.body.name) return res.status(400).json({ error: 'Name required' });
  await db.query('INSERT INTO categories(name) VALUES(?)', [req.body.name.trim()]);
  res.json({ ok: 1 });
}));

app.put('/api/admin/categories/:id', auth('admin'), h(async (req, res) => {
  await db.query('UPDATE categories SET name=? WHERE id=?', [req.body.name, req.params.id]);
  res.json({ ok: 1 });
}));

app.delete('/api/admin/categories/:id', auth('admin'), h(async (req, res) => {
  const [[u]] = await db.query('SELECT COUNT(*) n FROM products WHERE category_id=?', [req.params.id]);
  if (u.n) return res.status(400).json({ error: `${u.n} product(s) use this category. Move them first.` });
  await db.query('DELETE FROM categories WHERE id=?', [req.params.id]);
  res.json({ ok: 1 });
}));

// ---------- ADMIN DASHBOARD STATS (Step 11) ----------
app.get('/api/admin/stats', auth('admin'), h(async (req, res) => {
  const days = { today: 1, 7: 7, 30: 30 }[req.query.range] || 7;
  const since = `CURDATE() - INTERVAL ${days - 1} DAY`;
  const [[t]] = await db.query(`SELECT COALESCE(SUM(total),0) revenue, COUNT(*) orders FROM orders WHERE created_at>=${since}`);
  const [[v]] = await db.query(`SELECT COUNT(*) views FROM product_views WHERE created_at>=${since}`);
  const [[r]] = await db.query(`SELECT COUNT(DISTINCT o.user_id) cust, COUNT(DISTINCT CASE WHEN (SELECT COUNT(*) FROM orders x WHERE x.user_id=o.user_id)>1 THEN o.user_id END) rep FROM orders o WHERE o.created_at>=${since}`);
  const [daily] = await db.query(`SELECT DATE_FORMAT(created_at,'%Y-%m-%d') d, COUNT(*) n FROM orders WHERE created_at>=${since} GROUP BY d`);
  const J = `FROM order_items i JOIN sub_orders so ON so.id=i.sub_order_id JOIN orders o ON o.id=so.order_id JOIN products p ON p.id=i.product_id LEFT JOIN categories c ON c.id=p.category_id WHERE o.created_at>=${since} AND so.cancelled=0`;
  const [popular] = await db.query(`SELECT p.name, SUM(i.qty) qty ${J} GROUP BY p.id,p.name ORDER BY qty DESC LIMIT 5`);
  const [cats] = await db.query(`SELECT COALESCE(c.name,'Other') name, SUM(i.qty) qty ${J} GROUP BY c.name ORDER BY qty DESC LIMIT 5`);
  const [low] = await db.query("SELECT id,name,stock FROM products WHERE status='active' AND stock<=5 ORDER BY stock LIMIT 10");
  res.json({ ...t, views: v.views, cust: r.cust, rep: r.rep, daily, popular, cats, low });
}));

// ---------- ADMIN PRODUCT CRUD ----------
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

// ---------- SELLER + STOREFRONT (Step 12) ----------
app.get('/api/me', auth(), h(async (req, res) => {
  const [[u]] = await db.query('SELECT id,name,role FROM users WHERE id=?', [req.user.id]);
  if (!u) return res.status(401).json({ error: 'Login required' });
  const [[st]] = await db.query('SELECT id,name,status,note FROM stores WHERE owner_id=?', [u.id]);
  res.json({ token: sign(u), user: u, store: st || null });
}));

app.post('/api/seller/apply', auth('customer'), h(async (req, res) => {
  const { name, address, whatsapp, description } = req.body;
  if (!name || !address || !whatsapp) return res.status(400).json({ error: 'Shop name, address and WhatsApp number are required' });
  const [[ex]] = await db.query('SELECT id FROM stores WHERE owner_id=?', [req.user.id]);
  if (ex) return res.status(400).json({ error: 'You already submitted a shop' });
  await db.query("INSERT INTO stores(name,owner_id,address,whatsapp,description,status) VALUES(?,?,?,?,?,'pending')", [name, req.user.id, address, String(whatsapp).replace(/\D/g, ''), description || null]);
  res.json({ ok: 1 });
}));

app.get('/api/admin/stores', auth('admin'), h(async (req, res) => {
  const [r] = await db.query("SELECT s.*,u.name owner,u.email FROM stores s LEFT JOIN users u ON u.id=s.owner_id ORDER BY FIELD(s.status,'pending','approved','rejected'), s.id DESC");
  res.json(r);
}));

app.patch('/api/admin/stores/:id/status', auth('admin'), h(async (req, res) => {
  const { status, note } = req.body;
  if (!['approved', 'rejected', 'pending'].includes(status)) return res.status(400).json({ error: 'Bad status' });
  const [[s]] = await db.query('SELECT owner_id FROM stores WHERE id=?', [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Not found' });
  await db.query('UPDATE stores SET status=?,note=? WHERE id=?', [status, note || null, req.params.id]);
  if (s.owner_id) await db.query("UPDATE users SET role=? WHERE id=? AND role<>'admin'", [status === 'approved' ? 'seller' : 'customer', s.owner_id]);
  res.json({ ok: 1 });
}));

const myStore = async req => {
  const [[s]] = await db.query("SELECT * FROM stores WHERE owner_id=? AND status='approved'", [req.user.id]);
  if (!s) throw Error('Your shop is not approved yet');
  return s;
};

app.get('/api/seller/products', auth('seller'), h(async (req, res) => {
  const s = await myStore(req);
  const [r] = await db.query('SELECT * FROM products WHERE store_id=? ORDER BY id DESC', [s.id]);
  res.json(r);
}));

app.post('/api/seller/products', auth('seller'), h(async (req, res) => {
  const s = await myStore(req);
  if (!okProduct(req.body)) return res.status(400).json({ error: 'Name and a valid price are required' });
  const [r] = await db.query('INSERT INTO products(name,category_id,mood,price,old_price,stock,image,description,store_id) VALUES(?,?,?,?,?,?,?,?,?)', [...PF(req.body), s.id]);
  res.json({ id: r.insertId });
}));

app.put('/api/seller/products/:id', auth('seller'), h(async (req, res) => {
  const s = await myStore(req);
  if (!okProduct(req.body)) return res.status(400).json({ error: 'Name and a valid price are required' });
  await db.query('UPDATE products SET name=?,category_id=?,mood=?,price=?,old_price=?,stock=?,image=?,description=? WHERE id=? AND store_id=?', [...PF(req.body), req.params.id, s.id]);
  res.json({ ok: 1 });
}));

app.patch('/api/seller/products/:id/status', auth('seller'), h(async (req, res) => {
  const s = await myStore(req);
  await db.query('UPDATE products SET status=? WHERE id=? AND store_id=?', [req.body.status === 'archived' ? 'archived' : 'active', req.params.id, s.id]);
  res.json({ ok: 1 });
}));

app.delete('/api/seller/products/:id', auth('seller'), h(async (req, res) => {
  const s = await myStore(req);
  const [[u]] = await db.query('SELECT COUNT(*) n FROM order_items WHERE product_id=?', [req.params.id]);
  if (u.n) { await db.query("UPDATE products SET status='archived' WHERE id=? AND store_id=?", [req.params.id, s.id]); return res.json({ archived: true }); }
  await db.query('DELETE FROM cart WHERE product_id=?', [req.params.id]);
  await db.query('DELETE FROM products WHERE id=? AND store_id=?', [req.params.id, s.id]);
  res.json({ deleted: true });
}));

app.get('/api/seller/summary', auth('seller'), h(async (req, res) => {
  const s = await myStore(req);
  const [[a]] = await db.query('SELECT COALESCE(SUM(CASE WHEN DATE(o.created_at)=CURDATE() THEN i.qty*i.price END),0) today, COALESCE(SUM(i.qty*i.price),0) total, COUNT(DISTINCT so.id) orders FROM sub_orders so JOIN orders o ON o.id=so.order_id JOIN order_items i ON i.sub_order_id=so.id WHERE so.store_id=? AND so.cancelled=0', [s.id]);
  const [[f]] = await db.query('SELECT COUNT(*) n FROM store_follows WHERE store_id=?', [s.id]);
  res.json({ store: s, ...a, followers: f.n });
}));

const subFor = async (req, res) => {
  const [[s]] = await db.query('SELECT so.*,st.owner_id FROM sub_orders so JOIN stores st ON st.id=so.store_id WHERE so.id=?', [req.params.id]);
  if (!s) { res.status(404).json({ error: 'Not found' }); return null; }
  if (req.user.role === 'seller' && s.owner_id !== req.user.id) { res.status(403).json({ error: 'Not your store' }); return null; }
  return s;
};

app.patch('/api/suborders/:id/advance', auth('admin', 'seller'), h(async (req, res) => {
  const s = await subFor(req, res); if (!s) return;
  if (s.cancelled) return res.status(400).json({ error: 'This order was rejected' });
  if (s.status >= 7) return res.status(400).json({ error: 'Already delivered' });
  await db.query('UPDATE sub_orders SET status=status+1 WHERE id=?', [s.id]);
  await db.query('INSERT INTO tracking(sub_order_id,stage) VALUES(?,?)', [s.id, s.status + 1]);
  res.json({ status: s.status + 1 });
}));

app.post('/api/suborders/:id/reject', auth('admin', 'seller'), h(async (req, res) => {
  const s = await subFor(req, res); if (!s) return;
  if (s.cancelled || s.status !== 1) return res.status(400).json({ error: 'Only new orders can be rejected' });
  const [items] = await db.query('SELECT product_id,qty FROM order_items WHERE sub_order_id=?', [s.id]);
  for (const i of items) await db.query('UPDATE products SET stock=stock+?, sold=GREATEST(sold-?,0) WHERE id=?', [i.qty, i.qty, i.product_id]);
  await db.query('UPDATE sub_orders SET cancelled=1 WHERE id=?', [s.id]);
  res.json({ ok: 1 });
}));

const optUser = req => { try { return jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET); } catch { return null; } };

app.get('/api/stores', h(async (req, res) => {
  const [r] = await db.query("SELECT s.id,s.name,s.description,s.address,(SELECT COUNT(*) FROM products p WHERE p.store_id=s.id AND p.status='active') products FROM stores s WHERE s.status='approved' ORDER BY (s.id=1) DESC, s.id");
  res.json(r);
}));

app.get('/api/stores/:id', h(async (req, res) => {
  const [[s]] = await db.query("SELECT * FROM stores WHERE id=? AND status='approved'", [req.params.id]);
  if (!s) return res.status(404).json({ error: 'Shop not found' });
  delete s.owner_id; delete s.note;
  const u = optUser(req);
  const [[f]] = await db.query('SELECT COUNT(*) n, MAX(user_id=?) me FROM store_follows WHERE store_id=?', [u ? u.id : 0, s.id]);
  res.json({ ...s, followers: f.n, following: !!f.me });
}));

app.get('/api/stores/:id/products', h(async (req, res) => {
  const tab = req.query.tab;
  const order = { popular: 'p.sold DESC', new: 'p.created_at DESC, p.id DESC', offers: 'p.id DESC' }[tab] || 'p.sold DESC';
  const [r] = await db.query(PSEL + " WHERE p.store_id=? AND p.status='active'" + (tab === 'offers' ? ' AND p.old_price>p.price' : '') + ' ORDER BY ' + order, [req.params.id]);
  res.json(r);
}));

app.post('/api/stores/:id/follow', auth(), h(async (req, res) => {
  await db.query('INSERT IGNORE INTO store_follows VALUES(?,?)', [req.user.id, req.params.id]);
  res.json({ ok: 1 });
}));

app.delete('/api/stores/:id/follow', auth(), h(async (req, res) => {
  await db.query('DELETE FROM store_follows WHERE user_id=? AND store_id=?', [req.user.id, req.params.id]);
  res.json({ ok: 1 });
}));

// ---------- NEAR ME, MALLS, STORE LOCATIONS (Step 13) ----------
const nowT = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'Asia/Dhaka', hourCycle: 'h23' });
const isOpen = (o, c) => { const t = nowT(); return o <= c ? (t >= o && t <= c) : (t >= o || t <= c); };
const HAV = '6371*ACOS(LEAST(1,COS(RADIANS(?))*COS(RADIANS(lat))*COS(RADIANS(lng)-RADIANS(?))+SIN(RADIANS(?))*SIN(RADIANS(lat))))';

app.get('/api/near', h(async (req, res) => {
  const lat = +req.query.lat, lng = +req.query.lng, radius = +req.query.radius || 5;
  if (!isFinite(lat) || !isFinite(lng)) return res.status(400).json({ error: 'lat and lng required' });
  const [malls] = await db.query(`SELECT id,name,address,lat,lng,open_time,close_time,rating,${HAV} AS km FROM malls HAVING km<=?`, [lat, lng, lat, radius]);
  const [shops] = await db.query(`SELECT s.id,s.name,s.category,s.address,s.lat,s.lng,s.open_time,s.close_time,s.delivery,s.delivery_min,s.rating,EXISTS(SELECT 1 FROM products p WHERE p.store_id=s.id AND p.status='active' AND p.old_price>p.price) AS offers,${HAV} AS km FROM stores s WHERE s.status='approved' AND s.lat IS NOT NULL HAVING km<=?`, [lat, lng, lat, radius]);
  const out = [
    ...malls.map(m => ({ ...m, kind: 'mall', category: 'Malls', delivery: 0, offers: 0 })),
    ...shops.map(s => ({ ...s, kind: s.id === 1 ? 'pickup' : 'shop' })),
  ].map(p => ({ ...p, km: Math.round(p.km * 10) / 10, open: isOpen(p.open_time, p.close_time), offers: !!p.offers, delivery: !!p.delivery }));
  out.sort((a, b) => a.km - b.km);
  res.json(out);
}));

app.get('/api/malls/:id', h(async (req, res) => {
  const [[m]] = await db.query('SELECT * FROM malls WHERE id=?', [req.params.id]);
  if (!m) return res.status(404).json({ error: 'Mall not found' });
  const [stores] = await db.query("SELECT id,name,category,rating FROM stores WHERE mall_id=? AND status='approved'", [m.id]);
  const counts = {};
  stores.forEach(s => { counts[s.category] = (counts[s.category] || 0) + 1; });
  res.json({ ...m, open: isOpen(m.open_time, m.close_time), counts, stores });
}));

app.put('/api/admin/stores/:id/location', auth('admin'), h(async (req, res) => {
  const b = req.body;
  await db.query('UPDATE stores SET category=?,lat=?,lng=?,mall_id=?,open_time=?,close_time=?,delivery=?,delivery_min=? WHERE id=?', [b.category || null, b.lat || null, b.lng || null, b.mall_id || null, b.open_time || '10:00:00', b.close_time || '21:00:00', b.delivery ? 1 : 0, +b.delivery_min || 45, req.params.id]);
  res.json({ ok: 1 });
}));

// ================= STEP 14: NOTIFICATIONS =================
const NTYPES = ['order', 'wishlist', 'store', 'sale'];

// notify(): respects the user's preferences; the same dedupe key never creates two alerts
const notify = async (uid, type, message, link = null, dedupe = null) => {
  const [[p]] = await db.query('SELECT enabled FROM notification_prefs WHERE user_id=? AND type=?', [uid, type]);
  if (p && !p.enabled) return;
  await db.query('INSERT IGNORE INTO notifications(user_id,type,message,link,dedupe) VALUES(?,?,?,?,?)', [uid, type, message, link, dedupe]);
};

const runAlerts = async () => {
  // 1) order stage changes + rejected orders
  const [ev] = await db.query('SELECT t.id,t.stage,so.id sid,so.order_id,o.user_id FROM tracking t JOIN sub_orders so ON so.id=t.sub_order_id JOIN orders o ON o.id=so.order_id WHERE t.notified=0');
  for (const e of ev) {
    await notify(e.user_id, 'order', `Order #${e.order_id}-${e.sid}: ${STAGES[e.stage - 1]}`, 'orders', `ev:${e.id}`);
    await db.query('UPDATE tracking SET notified=1 WHERE id=?', [e.id]);
  }
  const [cx] = await db.query('SELECT so.id sid,so.order_id,o.user_id FROM sub_orders so JOIN orders o ON o.id=so.order_id WHERE so.cancelled=1 AND so.cancel_notified=0');
  for (const e of cx) {
    await notify(e.user_id, 'order', `Order #${e.order_id}-${e.sid} was rejected by the shop`, 'orders', `cx:${e.sid}`);
    await db.query('UPDATE sub_orders SET cancel_notified=1 WHERE id=?', [e.sid]);
  }
  // 2) new products from followed shops
  const [np] = await db.query("SELECT p.id,p.name,p.store_id,s.name store FROM products p JOIN stores s ON s.id=p.store_id WHERE p.notified=0 AND p.status='active'");
  for (const p of np) {
    const [f] = await db.query('SELECT user_id FROM store_follows WHERE store_id=?', [p.store_id]);
    for (const x of f) await notify(x.user_id, 'store', `${p.store}: new arrival – ${p.name}`, `product:${p.id}`, `new:${p.id}`);
    await db.query('UPDATE products SET notified=1 WHERE id=?', [p.id]);
  }
  // 3) wishlist: price drop, low stock, back in stock
  const [w] = await db.query("SELECT w.user_id,w.product_id,w.price_at_save,w.was_out,p.name,p.price,p.stock FROM wishlist w JOIN products p ON p.id=w.product_id WHERE p.status='active'");
  for (const r of w) {
    const link = `product:${r.product_id}`;
    if (+r.price !== +r.price_at_save) {
      if (+r.price < +r.price_at_save) await notify(r.user_id, 'wishlist', `Price Drop! ${r.name} is now BDT ${r.price}`, link, `drop:${r.product_id}:${r.price}`);
      await db.query('UPDATE wishlist SET price_at_save=? WHERE user_id=? AND product_id=?', [r.price, r.user_id, r.product_id]);
    }
    if (r.stock > 0 && r.stock <= 5) await notify(r.user_id, 'wishlist', `Only ${r.stock} left: ${r.name}`, link, `low:${r.product_id}`);
    if (r.stock <= 0 && !r.was_out) await db.query('UPDATE wishlist SET was_out=1 WHERE user_id=? AND product_id=?', [r.user_id, r.product_id]);
    if (r.stock > 0 && r.was_out) {
      await notify(r.user_id, 'wishlist', `Back in stock: ${r.name}`, link);
      await db.query('UPDATE wishlist SET was_out=0 WHERE user_id=? AND product_id=?', [r.user_id, r.product_id]);
    }
  }
};
setInterval(() => runAlerts().catch(console.error), 30000);
runAlerts().catch(console.error);

app.get('/api/notifications', auth(), h(async (req, res) => {
  const [items] = await db.query('SELECT * FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50', [req.user.id]);
  const [[u]] = await db.query('SELECT COUNT(*) n FROM notifications WHERE user_id=? AND is_read=0', [req.user.id]);
  res.json({ items, unread: u.n });
}));

app.post('/api/notifications/read', auth(), h(async (req, res) => {
  if (req.body.id) await db.query('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?', [req.body.id, req.user.id]);
  else await db.query('UPDATE notifications SET is_read=1 WHERE user_id=?', [req.user.id]);
  res.json({ ok: 1 });
}));

app.get('/api/notification-prefs', auth(), h(async (req, res) => {
  const [r] = await db.query('SELECT type,enabled FROM notification_prefs WHERE user_id=?', [req.user.id]);
  const o = Object.fromEntries(NTYPES.map(t => [t, true]));
  r.forEach(x => { o[x.type] = !!x.enabled; });
  res.json(o);
}));

app.put('/api/notification-prefs', auth(), h(async (req, res) => {
  const { type, enabled } = req.body;
  if (!NTYPES.includes(type)) return res.status(400).json({ error: 'Bad type' });
  await db.query('INSERT INTO notification_prefs VALUES(?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)', [req.user.id, type, enabled ? 1 : 0]);
  res.json({ ok: 1 });
}));

app.post('/api/admin/broadcast', auth('admin'), h(async (req, res) => {
  const { message, segment } = req.body;
  if (!message) return res.status(400).json({ error: 'Message required' });
  const seg = { buyers: ' AND EXISTS(SELECT 1 FROM orders o WHERE o.user_id=u.id)', wishlist: ' AND EXISTS(SELECT 1 FROM wishlist w WHERE w.user_id=u.id)' }[segment] || '';
  const [r] = await db.query(`INSERT INTO notifications(user_id,type,message) SELECT u.id,'sale',? FROM users u LEFT JOIN notification_prefs np ON np.user_id=u.id AND np.type='sale' WHERE u.role='customer' AND COALESCE(np.enabled,1)=1${seg}`, [message]);
  res.json({ sent: r.affectedRows });
}));

// ================= STEP 15: REVIEWS, RETURNS, SUPPORT TICKETS =================

// ---------- reviews (delivered items only; ratings feed product and store scores) ----------
const refreshRatings = async (pid, sid) => {
  await db.query('UPDATE products SET rating=COALESCE((SELECT ROUND(AVG(quality),1) FROM reviews WHERE product_id=? AND hidden=0),0) WHERE id=?', [pid, pid]);
  await db.query('UPDATE stores SET rating=COALESCE((SELECT ROUND(AVG(store_rating),1) FROM reviews WHERE store_id=? AND hidden=0),0) WHERE id=?', [sid, sid]);
};

app.post('/api/reviews', auth(), h(async (req, res) => {
  const { order_item_id, quality, delivery, store_rating, comment, photos = [] } = req.body;
  const [[it]] = await db.query('SELECT i.id,i.product_id,so.status,so.store_id,so.cancelled,o.user_id FROM order_items i JOIN sub_orders so ON so.id=i.sub_order_id JOIN orders o ON o.id=so.order_id WHERE i.id=?', [order_item_id]);
  if (!it || it.user_id !== req.user.id) return res.status(404).json({ error: 'Order item not found' });
  if (it.status < 7 || it.cancelled) return res.status(400).json({ error: 'You can review only delivered items' });
  if (![quality, delivery, store_rating].every(x => x >= 1 && x <= 5)) return res.status(400).json({ error: 'Please rate all three (1-5 stars)' });
  if (photos.length > 5) return res.status(400).json({ error: 'Up to 5 photos' });
  const [[ex]] = await db.query('SELECT id FROM reviews WHERE order_item_id=?', [order_item_id]);
  if (ex) return res.status(400).json({ error: 'You already reviewed this item' });
  await db.query('INSERT INTO reviews(user_id,product_id,store_id,order_item_id,quality,delivery,store_rating,comment,photos) VALUES(?,?,?,?,?,?,?,?,?)', [req.user.id, it.product_id, it.store_id, order_item_id, quality, delivery, store_rating, comment || null, JSON.stringify(photos)]);
  await refreshRatings(it.product_id, it.store_id);
  res.json({ ok: 1 });
}));

app.get('/api/products/:id/reviews', h(async (req, res) => {
  const [r] = await db.query('SELECT r.id,r.quality,r.delivery,r.store_rating,r.comment,r.photos,r.created_at,u.name user FROM reviews r JOIN users u ON u.id=r.user_id WHERE r.product_id=? AND r.hidden=0 ORDER BY r.id DESC', [req.params.id]);
  r.forEach(x => { x.photos = JSON.parse(x.photos || '[]'); });
  res.json(r);
}));

app.get('/api/admin/reviews', auth('admin'), h(async (req, res) => {
  const [r] = await db.query('SELECT r.id,r.quality,r.comment,r.hidden,r.product_id,r.store_id,u.name user,p.name product FROM reviews r JOIN users u ON u.id=r.user_id JOIN products p ON p.id=r.product_id ORDER BY r.id DESC LIMIT 100');
  res.json(r);
}));

app.patch('/api/admin/reviews/:id/hide', auth('admin'), h(async (req, res) => {
  const [[r]] = await db.query('SELECT product_id,store_id FROM reviews WHERE id=?', [req.params.id]);
  if (!r) return res.status(404).json({ error: 'Not found' });
  await db.query('UPDATE reviews SET hidden=? WHERE id=?', [req.body.hidden ? 1 : 0, req.params.id]);
  await refreshRatings(r.product_id, r.store_id);
  res.json({ ok: 1 });
}));

// ---------- returns: 7 days after delivery, approval flow, every change logged + notified ----------
const REASONS = ['Wrong product', 'Damaged', 'Size issue', 'Other'];
const RET_FLOW = { Requested: ['Approved', 'Rejected'], Approved: ['Refunded', 'Exchanged'] };

app.post('/api/returns', auth(), h(async (req, res) => {
  const { sub_order_id, reason, refund_type } = req.body;
  if (!REASONS.includes(reason) || !['refund', 'exchange'].includes(refund_type)) return res.status(400).json({ error: 'Choose a reason and refund/exchange' });
  const [[s]] = await db.query('SELECT so.*,o.user_id FROM sub_orders so JOIN orders o ON o.id=so.order_id WHERE so.id=?', [sub_order_id]);
  if (!s || s.user_id !== req.user.id) return res.status(404).json({ error: 'Order not found' });
  if (s.status < 7 || s.cancelled) return res.status(400).json({ error: 'Return opens after delivery' });
  const [[d]] = await db.query('SELECT created_at FROM tracking WHERE sub_order_id=? AND stage=7', [s.id]);
  if (!d || Date.now() - new Date(d.created_at) > 7 * 864e5) return res.status(400).json({ error: 'The 7-day return window has closed' });
  const [[ex]] = await db.query('SELECT id FROM return_requests WHERE sub_order_id=?', [s.id]);
  if (ex) return res.status(400).json({ error: 'A return request already exists for this order' });
  const [r] = await db.query('INSERT INTO return_requests(sub_order_id,user_id,reason,refund_type) VALUES(?,?,?,?)', [s.id, req.user.id, reason, refund_type]);
  await db.query('INSERT INTO return_events(return_id,status) VALUES(?,?)', [r.insertId, 'Requested']);
  res.json({ ok: 1 });
}));

app.get('/api/admin/returns', auth('admin', 'seller'), h(async (req, res) => {
  const a = []; let w = '';
  if (req.user.role === 'seller') { w = ' WHERE st.owner_id=?'; a.push(req.user.id); }
  const [r] = await db.query(`SELECT rr.*,so.order_id,u.name customer,st.name store FROM return_requests rr JOIN sub_orders so ON so.id=rr.sub_order_id JOIN stores st ON st.id=so.store_id JOIN users u ON u.id=rr.user_id${w} ORDER BY rr.id DESC`, a);
  res.json(r);
}));

app.patch('/api/returns/:id/status', auth('admin', 'seller'), h(async (req, res) => {
  const [[r]] = await db.query('SELECT rr.*,so.order_id,st.owner_id FROM return_requests rr JOIN sub_orders so ON so.id=rr.sub_order_id JOIN stores st ON st.id=so.store_id WHERE rr.id=?', [req.params.id]);
  if (!r) return res.status(404).json({ error: 'Not found' });
  if (req.user.role === 'seller' && r.owner_id !== req.user.id) return res.status(403).json({ error: 'Not your store' });
  const next = req.body.status;
  if (!(RET_FLOW[r.status] || []).includes(next)) return res.status(400).json({ error: 'Invalid status change' });
  if ((next === 'Refunded' && r.refund_type !== 'refund') || (next === 'Exchanged' && r.refund_type !== 'exchange')) return res.status(400).json({ error: 'Does not match the refund type' });
  if (next === 'Refunded') {
    const [items] = await db.query('SELECT product_id,qty FROM order_items WHERE sub_order_id=?', [r.sub_order_id]);
    for (const i of items) await db.query('UPDATE products SET stock=stock+? WHERE id=?', [i.qty, i.product_id]);
  }
  await db.query('UPDATE return_requests SET status=? WHERE id=?', [next, r.id]);
  await db.query('INSERT INTO return_events(return_id,status) VALUES(?,?)', [r.id, next]);
  await notify(r.user_id, 'order', `Return for order #${r.order_id}-${r.sub_order_id}: ${next}`, 'orders');
  res.json({ ok: 1 });
}));

// ---------- support tickets ----------
const withReplies = async rows => {
  for (const t of rows) [t.replies] = await db.query('SELECT message,staff,created_at FROM ticket_replies WHERE ticket_id=? ORDER BY id', [t.id]);
  return rows;
};

app.post('/api/tickets', auth(), h(async (req, res) => {
  const { sub_order_id, issue } = req.body;
  if (!issue) return res.status(400).json({ error: 'Please describe the problem' });
  if (sub_order_id) {
    const [[s]] = await db.query('SELECT o.user_id FROM sub_orders so JOIN orders o ON o.id=so.order_id WHERE so.id=?', [sub_order_id]);
    if (!s || s.user_id !== req.user.id) return res.status(404).json({ error: 'Order not found' });
  }
  await db.query('INSERT INTO tickets(user_id,sub_order_id,issue) VALUES(?,?,?)', [req.user.id, sub_order_id || null, issue]);
  res.json({ ok: 1 });
}));

app.get('/api/tickets', auth(), h(async (req, res) => {
  const staff = req.user.role === 'admin';
  const [rows] = await db.query(`SELECT t.*,u.name customer FROM tickets t JOIN users u ON u.id=t.user_id${staff ? '' : ' WHERE t.user_id=?'} ORDER BY t.id DESC`, staff ? [] : [req.user.id]);
  res.json(await withReplies(rows));
}));

app.post('/api/tickets/:id/reply', auth(), h(async (req, res) => {
  const [[t]] = await db.query('SELECT * FROM tickets WHERE id=?', [req.params.id]);
  const staff = req.user.role === 'admin';
  if (!t || (!staff && t.user_id !== req.user.id)) return res.status(404).json({ error: 'Ticket not found' });
  if (!req.body.message) return res.status(400).json({ error: 'Write a message' });
  if (!staff && t.status === 'Resolved' && Date.now() - new Date(t.resolved_at) > 7 * 864e5) return res.status(400).json({ error: 'This ticket was closed more than 7 days ago. Please open a new ticket.' });
  await db.query('INSERT INTO ticket_replies(ticket_id,user_id,staff,message) VALUES(?,?,?,?)', [t.id, req.user.id, staff ? 1 : 0, req.body.message]);
  if (staff) {
    const st = ['Open', 'Processing', 'Resolved'].includes(req.body.status) ? req.body.status : 'Processing';
    await db.query("UPDATE tickets SET status=?,resolved_at=IF(?='Resolved',NOW(),NULL) WHERE id=?", [st, st, t.id]);
    await notify(t.user_id, 'order', `Ticket #${t.id}: ${st}`, 'help');
  } else if (t.status === 'Resolved') {
    await db.query("UPDATE tickets SET status='Open',resolved_at=NULL WHERE id=?", [t.id]);
  }
  res.json({ ok: 1 });
}));

// ---------- default admin (admin@auraverse.com / admin123) ----------
(async () => {
  const [[a]] = await db.query("SELECT id FROM users WHERE role='admin'");
  if (!a) await db.query("INSERT INTO users(name,email,password,role) VALUES('Admin','admin@auraverse.com',?,'admin')", [await bcrypt.hash('admin123', 10)]);
})().catch(console.error);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`API running on port ${PORT}`));