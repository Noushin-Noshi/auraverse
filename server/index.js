// ================= AuraVerse API (Steps 1-19) =================
const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

dotenv.config();

const app = express();
app.set('trust proxy', 1);
const allowedOrigins = (process.env.CLIENT_URL || '').split(',').map(x => x.trim().replace(/\/+$/, '')).filter(Boolean);
app.use(cors({
  origin: (origin, cb) => cb(null, !origin || !allowedOrigins.length || allowedOrigins.includes(origin) || /^https?:\/\/localhost(:\d+)?$/.test(origin) || /^https:\/\/[a-z0-9-]+\.netlify\.app$/.test(origin)),
}));
app.use(express.json({ limit: '8mb' }));

// tiny in-memory rate limiter (login, register and AI routes)
const rl = (max, ms) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now(), a = (hits.get(req.ip) || []).filter(t => now - t < ms);
    if (a.length >= max) return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    a.push(now); hits.set(req.ip, a); next();
  };
};
app.use('/api/ai', rl(40, 60 * 1000));
app.use('/api/search', rl(120, 60 * 1000));
app.use('/api/login', rl(10, 15 * 60 * 1000));
app.use('/api/register', rl(10, 60 * 60 * 1000));

// Smart Score is recalculated after every new order or review
app.use((req, res, next) => {
  if (req.method === 'POST' && (req.path === '/api/orders' || req.path === '/api/reviews')) {
    res.on('finish', () => { if (res.statusCode < 300) recomputeScores().catch(console.error); });
  }
  next();
});

// Database connection pool
const db = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  port: +process.env.DB_PORT || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'auraverse',
  decimalNumbers: true,
  dateStrings: ['DATE'],
  ssl: process.env.DB_SSL ? { rejectUnauthorized: false } : undefined,
});

// ---------- helpers ----------
const sign = u => jwt.sign({ id: u.id, role: u.role, name: u.name }, process.env.JWT_SECRET, { expiresIn: '24h' });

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

// errors are printed in the terminal and returned as JSON
const h = f => (req, res) => f(req, res).catch(e => { console.error(e); res.status(500).json({ error: e.message }); });

// the logged-in user if there is a valid token, otherwise null (for public routes)
const optUser = req => { try { return jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET); } catch { return null; } };

// ---------- health, categories, settings ----------
app.get('/api/health', h(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ server: 'ok', database: 'ok' });
}));

// A plain-language health report: open /api/diagnose in the browser to see what is wrong (no secrets are shown, only yes/no).
app.get('/api/diagnose', async (req, res) => {
  const e = process.env, tips = [];
  const out = {
    server: 'ok', time: new Date().toISOString(),
    settings: {
      DB_HOST: e.DB_HOST ? 'set' : 'MISSING', DB_PORT: e.DB_PORT || '(default 3306)', DB_USER: e.DB_USER ? 'set' : 'MISSING', DB_PASS: e.DB_PASS ? 'set' : '(empty)',
      DB_NAME: e.DB_NAME || '(default auraverse)', DB_SSL: e.DB_SSL ? 'on' : 'off', JWT_SECRET: e.JWT_SECRET ? 'set' : 'MISSING',
      CLIENT_URL: e.CLIENT_URL || '(not set, any website is allowed)', GEMINI_API_KEY: e.GEMINI_API_KEY ? 'set' : 'not set (AI uses the built-in mode)', CARD_PAYMENT: e.SSLCOMMERZ_STORE_ID ? 'on' : 'off',
    },
    tips,
  };
  if (!e.JWT_SECRET) tips.push('JWT_SECRET is missing, so nobody can log in. Add it in the host Environment settings.');
  if (e.RENDER && (!e.DB_HOST || e.DB_HOST === 'localhost' || e.DB_HOST === '127.0.0.1')) tips.push('DB_HOST is missing or "localhost". A hosted server cannot use the database on your laptop. Use the Aiven host name.');
  try {
    await db.query('SELECT 1');
    out.database = 'connected';
    const n = async sql => (await db.query(sql))[0][0].n;
    out.counts = { users: await n('SELECT COUNT(*) n FROM users'), admins: await n("SELECT COUNT(*) n FROM users WHERE role='admin'"), products: await n("SELECT COUNT(*) n FROM products WHERE status='active'"), orders: await n('SELECT COUNT(*) n FROM orders') };
    if (!out.counts.products) tips.push('The database has no products. Import your data (DBeaver) or add products from Admin.');
    if (!out.counts.admins) tips.push('There is no admin account yet. Restart the server once, or set ADMIN_PASSWORD.');
    if (e.CLIENT_URL && /\/\s*$/.test(e.CLIENT_URL)) tips.push('CLIENT_URL ends with "/". It still works, but you can remove the last "/".');
  } catch (err) {
    out.database = 'ERROR: ' + err.message;
    if (/ECONNREFUSED|ETIMEDOUT/.test(err.message)) tips.push('The server cannot reach the database. Check DB_HOST and DB_PORT (Aiven uses its own port, not 3306).');
    else if (/ENOTFOUND/.test(err.message)) tips.push('DB_HOST is spelled wrong or not found.');
    else if (/Access denied/i.test(err.message)) tips.push('DB_USER or DB_PASS is wrong. Copy them again from Aiven.');
    else if (/Unknown database/i.test(err.message)) tips.push('DB_NAME is wrong. On Aiven it is usually defaultdb.');
    else if (/SSL|secure/i.test(err.message)) tips.push('Set DB_SSL=true (Aiven needs a secure connection).');
    else tips.push('Read the database error above and compare with your Aiven connection details.');
  }
  if (!tips.length) tips.push('Everything looks fine.');
  res.json(out);
});

app.get('/api/categories', h(async (req, res) => {
  const [r] = await db.query('SELECT * FROM categories');
  res.json(r);
}));

app.get('/api/settings', h(async (req, res) => {
  const [r] = await db.query('SELECT k,v FROM settings');
  res.json({ ...Object.fromEntries(r.map(x => [x.k, x.v])), card_enabled: SSL().id ? '1' : '' });
}));

app.put('/api/admin/settings', auth('admin'), h(async (req, res) => {
  const b = req.body, out = {};
  const put = (k, v) => db.query('INSERT INTO settings(k,v) VALUES(?,?) ON DUPLICATE KEY UPDATE v=VALUES(v)', [k, v]);
  if ('whatsapp' in b) { out.whatsapp = String(b.whatsapp || '').replace(/\D/g, ''); await put('whatsapp', out.whatsapp); }
  for (const k of ['bkash_number', 'nagad_number']) if (k in b) { out[k] = String(b[k] || '').replace(/\D/g, '').slice(0, 15); await put(k, out[k]); }
  for (const k of ['bkash_type', 'nagad_type']) if (k in b) { out[k] = ['Personal', 'Merchant'].includes(b[k]) ? b[k] : 'Personal'; await put(k, out[k]); }
  res.json(out);
}));


// ---------- products ----------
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
  if (p) db.query('INSERT INTO product_views(product_id,user_id) VALUES(?,?)', [p.id, (optUser(req) || {}).id || null]).catch(() => {});
  p ? res.json(p) : res.status(404).json({ error: 'Product not found' });
}));

// ---------- wishlist ----------
app.get('/api/wishlist', auth(), h(async (req, res) => {
  const [r] = await db.query(PSEL + " JOIN wishlist w ON w.product_id=p.id WHERE w.user_id=? AND p.status='active' ORDER BY p.id DESC", [req.user.id]);
  res.json(r);
}));

app.post('/api/wishlist', auth(), h(async (req, res) => {
  const [[p]] = await db.query('SELECT price FROM products WHERE id=?', [req.body.product_id]);
  if (!p) return res.status(404).json({ error: 'Product not found' });
  await db.query('INSERT IGNORE INTO wishlist(user_id,product_id,price_at_save) VALUES(?,?,?)', [req.user.id, req.body.product_id, p.price]);
  res.json({ ok: 1 });
}));

app.delete('/api/wishlist/:pid', auth(), h(async (req, res) => {
  await db.query('DELETE FROM wishlist WHERE user_id=? AND product_id=?', [req.user.id, req.params.pid]);
  res.json({ ok: 1 });
}));

// ---------- auth ----------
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

// fresh token + role (needed after the admin approves a seller)
app.get('/api/me', auth(), h(async (req, res) => {
  const [[u]] = await db.query('SELECT id,name,role FROM users WHERE id=?', [req.user.id]);
  if (!u) return res.status(401).json({ error: 'Login required' });
  const [[st]] = await db.query('SELECT id,name,status,note FROM stores WHERE owner_id=?', [u.id]);
  res.json({ token: sign(u), user: u, store: st || null });
}));

app.post('/api/change-password', auth(), h(async (req, res) => {
  const { old_password, new_password } = req.body;
  if (!new_password || new_password.length < 8) return res.status(400).json({ error: 'New password must be at least 8 characters' });
  const [[u]] = await db.query('SELECT password FROM users WHERE id=?', [req.user.id]);
  if (!u || !(await bcrypt.compare(old_password || '', u.password))) return res.status(400).json({ error: 'Current password is wrong' });
  await db.query('UPDATE users SET password=? WHERE id=?', [await bcrypt.hash(new_password, 10), req.user.id]);
  res.json({ ok: 1 });
}));

// ---------- cart ----------
app.get('/api/cart', auth(), h(async (req, res) => {
  const [r] = await db.query('SELECT c.product_id,c.qty,p.name,p.price,p.stock,p.image,p.store_id,s.name store FROM cart c JOIN products p ON p.id=c.product_id JOIN stores s ON s.id=p.store_id WHERE c.user_id=? ORDER BY p.store_id', [req.user.id]);
  res.json(r);
}));

app.post('/api/cart', auth(), h(async (req, res) => {
  const { product_id, qty = 1 } = req.body;
  const [[p]] = await db.query("SELECT stock FROM products WHERE id=? AND status='active'", [product_id]);
  if (!p || p.stock < 1) return res.status(400).json({ error: 'Out of stock' });
  await db.query('INSERT INTO cart(user_id,product_id,qty) VALUES(?,?,?) ON DUPLICATE KEY UPDATE qty=LEAST(qty+VALUES(qty),?)', [req.user.id, product_id, qty, p.stock]);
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

// ---------- address book ----------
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

// ---------- coupons ----------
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

// ---------- payments: Cash on delivery, bKash / Nagad (customer sends money, admin verifies the Transaction ID), Card (SSLCommerz) ----------
const SSL = () => ({ id: process.env.SSLCOMMERZ_STORE_ID, pass: process.env.SSLCOMMERZ_STORE_PASS, live: process.env.SSLCOMMERZ_LIVE === 'true' });
const sslBase = () => SSL().live ? 'https://securepay.sslcommerz.com' : 'https://sandbox.sslcommerz.com';
const clientUrl = () => (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/$/, '');

// cancels the not-yet-confirmed parts of an order and puts the stock back
const cancelOrder = async (orderId, payStatus) => {
  const [subs] = await db.query('SELECT id,status,cancelled FROM sub_orders WHERE order_id=?', [orderId]);
  for (const s of subs) {
    if (s.cancelled || s.status !== 1) continue;
    const [items] = await db.query('SELECT product_id,qty FROM order_items WHERE sub_order_id=?', [s.id]);
    for (const i of items) await db.query('UPDATE products SET stock=stock+?, sold=GREATEST(sold-?,0) WHERE id=?', [i.qty, i.qty, i.product_id]);
    await db.query('UPDATE sub_orders SET cancelled=1 WHERE id=?', [s.id]);
  }
  await db.query('UPDATE orders SET payment_status=? WHERE id=?', [payStatus, orderId]);
};

// starts a card payment session and returns the page the customer must be sent to
const initCard = async (order, usr, ad, req) => {
  const s = SSL(), tran = `AV${order.id}-${Date.now()}`;
  const base = (process.env.PUBLIC_API_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  const body = new URLSearchParams({
    store_id: s.id, store_passwd: s.pass, total_amount: String(order.total), currency: 'BDT', tran_id: tran,
    success_url: `${base}/api/pay/card/success`, fail_url: `${base}/api/pay/card/fail`, cancel_url: `${base}/api/pay/card/cancel`, ipn_url: `${base}/api/pay/card/ipn`,
    cus_name: usr.name || 'Customer', cus_email: usr.email || 'customer@example.com', cus_add1: ad.line, cus_city: ad.city, cus_country: 'Bangladesh', cus_phone: ad.phone,
    shipping_method: 'NO', product_name: `AuraVerse order ${order.id}`, product_category: 'Fashion', product_profile: 'general',
  });
  const r = await fetch(`${sslBase()}/gwprocess/v4/api.php`, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
  const d = await r.json();
  if (!d.GatewayPageURL) throw Error(d.failedreason || 'The card payment page is not available right now');
  await db.query('UPDATE orders SET payment_ref=? WHERE id=?', [tran, order.id]);
  return d.GatewayPageURL;
};

// the gateway is asked again whether the payment is real (the browser's word is never trusted)
const confirmCard = async body => {
  const s = SSL();
  if (!s.id || !body || !body.val_id) return null;
  const r = await fetch(`${sslBase()}/validator/api/validationserverAPI.php?val_id=${encodeURIComponent(body.val_id)}&store_id=${encodeURIComponent(s.id)}&store_passwd=${encodeURIComponent(s.pass)}&v=1&format=json`);
  const d = await r.json();
  if (!['VALID', 'VALIDATED'].includes(d.status)) return null;
  const [[o]] = await db.query("SELECT id,user_id,total,payment_status FROM orders WHERE payment='Card' AND payment_ref=?", [d.tran_id]);
  if (!o || +d.amount < +o.total - 0.5) return null;
  if (o.payment_status !== 'paid') {
    await db.query("UPDATE orders SET payment_status='paid', paid_at=NOW() WHERE id=?", [o.id]);
    await notify(o.user_id, 'order', `Payment received for order #${o.id} ✓`, 'orders');
  }
  return o.id;
};
const form = express.urlencoded({ extended: true });
app.post('/api/pay/card/success', form, async (req, res) => {
  try { const id = await confirmCard(req.body); res.redirect(303, `${clientUrl()}/#pay-${id ? 'ok' : 'fail'}`); }
  catch (e) { console.error(e); res.redirect(303, `${clientUrl()}/#pay-fail`); }
});
app.post('/api/pay/card/ipn', form, h(async (req, res) => { await confirmCard(req.body); res.json({ ok: 1 }); }));
const failCard = async (req, res) => {
  try {
    const tran = req.body && req.body.tran_id;
    if (tran) { const [[o]] = await db.query("SELECT id,payment_status FROM orders WHERE payment='Card' AND payment_ref=?", [tran]); if (o && o.payment_status === 'awaiting') await cancelOrder(o.id, 'failed'); }
  } catch (e) { console.error(e); }
  res.redirect(303, `${clientUrl()}/#pay-fail`);
};
app.post('/api/pay/card/fail', form, failCard);
app.post('/api/pay/card/cancel', form, failCard);

// admin checks the bKash / Nagad Transaction ID in the real app, then confirms or rejects
app.patch('/api/admin/orders/:id/payment', auth('admin'), h(async (req, res) => {
  const [[o]] = await db.query('SELECT id,user_id,payment,payment_status FROM orders WHERE id=?', [req.params.id]);
  if (!o) return res.status(404).json({ error: 'Order not found' });
  if (!['bKash', 'Nagad'].includes(o.payment)) return res.status(400).json({ error: 'Only bKash and Nagad payments are verified by hand' });
  if (o.payment_status !== 'pending') return res.status(400).json({ error: 'This payment was already decided' });
  const st = req.body.status;
  if (st === 'paid') await db.query("UPDATE orders SET payment_status='paid', paid_at=NOW() WHERE id=?", [o.id]);
  else if (st === 'rejected') await cancelOrder(o.id, 'rejected');
  else return res.status(400).json({ error: 'Bad status' });
  await notify(o.user_id, 'order', `Payment for order #${o.id}: ${st === 'paid' ? 'confirmed ✓' : 'could not be verified, so the order was cancelled'}`, 'orders');
  res.json({ ok: 1 });
}));

// ---------- checkout: one order, split per shop, stock changed inside a transaction ----------
app.post('/api/orders', auth(), h(async (req, res) => {
  const [[ad]] = await db.query('SELECT * FROM addresses WHERE id=? AND user_id=?', [req.body.address_id, req.user.id]);
  if (!ad) return res.status(400).json({ error: 'Please choose a delivery address' });
  const addr = `${ad.label}: ${ad.line}, ${ad.city} · ${ad.phone}`;

  const pm = req.body.payment && typeof req.body.payment === 'object' ? req.body.payment : {};
  const method = ['COD', 'bKash', 'Nagad', 'Card'].includes(pm.method) ? pm.method : 'COD';
  let ref = null, from = null;
  if (method === 'bKash' || method === 'Nagad') {
    const S = await getSettingsMap();
    if (!S[method.toLowerCase() + '_number']) return res.status(400).json({ error: `${method} payments are not set up yet` });
    ref = String(pm.ref || '').trim().toUpperCase(); from = String(pm.from || '').replace(/\D/g, '');
    if (!/^[A-Z0-9]{6,20}$/.test(ref)) return res.status(400).json({ error: 'Please enter a valid Transaction ID' });
    if (!/^01\d{9}$/.test(from)) return res.status(400).json({ error: 'Please enter the 11-digit number you paid from (01XXXXXXXXX)' });
    const [[dup]] = await db.query("SELECT id FROM orders WHERE payment IN ('bKash','Nagad') AND payment_ref=?", [ref]);
    if (dup) return res.status(400).json({ error: 'This Transaction ID was already used' });
  }
  if (method === 'Card' && !SSL().id) return res.status(400).json({ error: 'Card payments are not available yet' });
  const payStatus = method === 'COD' ? 'cod' : method === 'Card' ? 'awaiting' : 'pending';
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

    const [o] = await c.query('INSERT INTO orders(user_id,total,subtotal,delivery_fee,discount,coupon_id,address,payment,payment_status,payment_ref,payment_from) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [req.user.id, total, subtotal, delivery, cp.discount, cp.id || null, addr, method, payStatus, ref, from]);

    if (cp.id) {
      await c.query('INSERT INTO coupon_uses(user_id,coupon_id) VALUES(?,?)', [req.user.id, cp.id]);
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
    if (method === 'Card') {
      try {
        const [[usr]] = await db.query('SELECT name,email FROM users WHERE id=?', [req.user.id]);
        return res.json({ order_id: o.insertId, total, gateway_url: await initCard({ id: o.insertId, total }, usr, ad, req) });
      } catch (e) { await cancelOrder(o.insertId, 'failed'); return res.status(400).json({ error: e.message }); }
    }
    res.json({ order_id: o.insertId, total });
  } catch (e) {
    await c.rollback();
    res.status(400).json({ error: e.message });
  } finally {
    c.release();
  }
}));

// ---------- orders + tracking ----------
const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];
const SUB = `SELECT so.*, o.address, o.created_at, o.payment, o.payment_status, o.payment_ref, o.payment_from, s.name store FROM sub_orders so JOIN orders o ON o.id=so.order_id JOIN stores s ON s.id=so.store_id`;

// each order also carries review info, the 7-day return window and the return status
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

// admin sees all orders, a seller sees only the orders of their own shop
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
  delete d.return; // the public link must not show return details
  delete d.payment_ref; delete d.payment_from;
  res.json(d);
}));

// ---------- offers (scheduled discounts) ----------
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
setTimeout(() => runOffers().catch(console.error), 8000); // after the database check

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

// ---------- categories (admin) ----------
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

// ---------- admin dashboard numbers ----------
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

// ---------- admin product CRUD ----------
const PF = b => [b.name, b.category_id || 1, b.mood || null, +b.price, b.old_price ? +b.old_price : null, +b.stock || 0, b.image || 'https://placehold.co/600x600/fbcfe8/7f2763?text=New+product', b.description || null];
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

// delete: a product that has past orders is archived instead (order history must stay)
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

// ---------- sellers + shop applications ----------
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

// order stages: strictly in order, only the shop owner or admin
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

// ---------- public shops + storefront ----------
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
  await db.query('INSERT IGNORE INTO store_follows(user_id,store_id) VALUES(?,?)', [req.user.id, req.params.id]);
  res.json({ ok: 1 });
}));

app.delete('/api/stores/:id/follow', auth(), h(async (req, res) => {
  await db.query('DELETE FROM store_follows WHERE user_id=? AND store_id=?', [req.user.id, req.params.id]);
  res.json({ ok: 1 });
}));

// ---------- Near Me, malls, store locations ----------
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

// ================= notifications =================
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
setTimeout(() => runAlerts().catch(console.error), 8000); // after the database check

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
  await db.query('INSERT INTO notification_prefs(user_id,type,enabled) VALUES(?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)', [req.user.id, type, enabled ? 1 : 0]);
  res.json({ ok: 1 });
}));

app.post('/api/admin/broadcast', auth('admin'), h(async (req, res) => {
  const { message, segment } = req.body;
  if (!message) return res.status(400).json({ error: 'Message required' });
  const seg = { buyers: ' AND EXISTS(SELECT 1 FROM orders o WHERE o.user_id=u.id)', wishlist: ' AND EXISTS(SELECT 1 FROM wishlist w WHERE w.user_id=u.id)' }[segment] || '';
  const [r] = await db.query(`INSERT INTO notifications(user_id,type,message) SELECT u.id,'sale',? FROM users u LEFT JOIN notification_prefs np ON np.user_id=u.id AND np.type='sale' WHERE u.role='customer' AND COALESCE(np.enabled,1)=1${seg}`, [message]);
  res.json({ sent: r.affectedRows });
}));

// ================= reviews, returns, support tickets =================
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

// ================= AI shopper (Copilot, Smart Budget, Complete Look, Gift Finder) =================
// <<AI-PURE-START
const MOODS = ['Cute', 'Elegant', 'Minimal', 'Modest', 'Party', 'Casual'];
const KINDS = {
  dress: /\b(dress|kurti|abaya|saree|sari|gown|top|kameez|salwar|maxi|skirt)/i,
  bag: /\b(bag|handbag|clutch|purse|tote)/i,
  shoes: /\b(shoe|heel|sandal|sneaker|flat|boot|slipper)/i,
  jewellery: /\b(earring|necklace|ring|bracelet|jewel|pearl|bangle|pendant)/i,
  perfume: /\b(perfume|attar|fragrance|mist|oud|cologne)/i,
  hijab: /\b(hijab|scarf|dupatta|shawl)/i,
  beauty: /\b(lip|makeup|foundation|cream|serum|skincare|kajal|mascara|blush)/i,
};
const COLORS = ['pink', 'black', 'white', 'red', 'blue', 'green', 'yellow', 'purple', 'brown', 'gold', 'silver', 'beige', 'maroon', 'peach', 'lilac', 'sage', 'sand', 'grey', 'orange', 'navy', 'cream'];
const colorRe = Object.fromEntries(COLORS.map(c => [c, new RegExp('\\b' + c + '\\b', 'i')]));
const textOf = p => `${p.name} ${p.description || ''}`;
const kindOf = p => Object.keys(KINDS).find(k => KINDS[k].test(textOf(p))) || 'other';
const colorsOf = p => COLORS.filter(c => colorRe[c].test(textOf(p)));

const BN = { 'ড্রেস': 'dress', 'জামা': 'dress', 'কুর্তি': 'kurti', 'ব্যাগ': 'bag', 'জুতা': 'shoes', 'স্যান্ডেল': 'sandal', 'পারফিউম': 'perfume', 'গয়না': 'jewellery', 'দুল': 'earring', 'হিজাব': 'hijab', 'গোলাপি': 'pink', 'কালো': 'black', 'সাদা': 'white', 'লাল': 'red', 'নীল': 'blue', 'সবুজ': 'green', 'হলুদ': 'yellow', 'বেগুনি': 'purple' };
const OCC = { birthday: 'Party', party: 'Party', eid: 'Elegant', wedding: 'Elegant', graduation: 'Elegant', anniversary: 'Elegant', date: 'Elegant' };
const STOP = new Set(['the', 'and', 'for', 'with', 'under', 'budget', 'tomorrow', 'need', 'want', 'looking', 'find', 'some', 'please', 'taka', 'bdt', 'tk', 'within', 'below', 'than', 'that', 'this', 'have', 'you', 'can', 'get', 'show', 'give', 'any', 'around', 'about', 'sister', 'mother', 'friend']);

// fallback parser (no AI needed): numbers, colours, moods, product types and basic Bangla
const parseRules = text => {
  let s = text.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).toLowerCase();
  for (const [bn, en] of Object.entries(BN)) s = s.split(bn).join(' ' + en + ' ');
  const nums = (s.match(/\d[\d,]*/g) || []).map(x => +x.replace(/,/g, '')).filter(n => n >= 100);
  const words = s.split(/[^a-z0-9]+/).filter(Boolean);
  const occ = words.find(w => OCC[w]) || null;
  const moods = MOODS.filter(m => words.includes(m.toLowerCase()));
  if (!moods.length && occ) moods.push(OCC[occ]);
  return {
    budget: nums[0] || null, occasion: occ, moods,
    colors: COLORS.filter(c => words.includes(c)),
    kinds: Object.keys(KINDS).filter(k => KINDS[k].test(s)),
    keywords: words.filter(w => w.length > 2 && !STOP.has(w) && !OCC[w] && !COLORS.includes(w) && !/^\d+$/.test(w) && !MOODS.some(m => m.toLowerCase() === w)).slice(0, 8),
  };
};

// Gemini call: returns parsed JSON, or null when there is no key, a timeout or any error
const gemini = async (parts, ms = 4000) => {
  if (!process.env.GEMINI_API_KEY) return null;
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${process.env.GEMINI_MODEL || 'gemini-3.5-flash'}:generateContent`, {
      method: 'POST', signal: ctl.signal,
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ parts }], generationConfig: { responseMimeType: 'application/json', temperature: 0.2 } }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    return JSON.parse(d.candidates[0].content.parts.map(p => p.text || '').join(''));
  } catch { return null; } finally { clearTimeout(t); }
};

// the AI only reads the sentence; values are accepted only from our own allowed lists
const intentOf = async text => {
  const r = parseRules(text);
  const ai = await gemini([{ text: `Extract shopping filters from this customer request (English or Bangla). Return ONLY JSON: {"budget": number|null, "occasion": string|null, "colors": string[], "moods": string[], "kinds": string[], "keywords": string[]}. moods must be from ${JSON.stringify(MOODS)}. kinds must be from ${JSON.stringify(Object.keys(KINDS))}. colors must be English colour words. keywords are English product words. Request: ${JSON.stringify(text)}` }]);
  if (!ai) return { ...r, ai: false };
  const pick = (a, allowed) => (Array.isArray(a) ? a : []).map(x => String(x).toLowerCase()).filter(x => allowed.includes(x));
  const cap = s => s[0].toUpperCase() + s.slice(1);
  const uni = (a, b) => [...new Set([...a, ...b])];
  return {
    budget: +ai.budget > 0 ? +ai.budget : r.budget,
    occasion: ai.occasion ? String(ai.occasion).slice(0, 30) : r.occasion,
    colors: uni(pick(ai.colors, COLORS), r.colors),
    moods: uni(pick(ai.moods, MOODS.map(m => m.toLowerCase())).map(cap), r.moods),
    kinds: uni(pick(ai.kinds, Object.keys(KINDS)), r.kinds),
    keywords: uni((Array.isArray(ai.keywords) ? ai.keywords : []).map(x => String(x).toLowerCase().slice(0, 20)).slice(0, 6), r.keywords),
    ai: true,
  };
};

const scoreOf = (p, f) => {
  let s = (p.store_id === 1 ? 1 : 0) + (p.rating || 0) / 5 + Math.min(p.sold || 0, 300) / 300 + (p.smart_score || 0) / 50;
  if (f.kinds.includes(p._kind)) s += 4;
  s += 3 * f.colors.filter(c => p._colors.includes(c)).length;
  if (f.moods.includes(p.mood)) s += 2;
  const t = textOf(p).toLowerCase();
  s += 2 * f.keywords.filter(k => t.includes(k)).length;
  return s;
};
const hits = (p, f) => f.kinds.includes(p._kind) || f.colors.some(c => p._colors.includes(c)) || f.moods.includes(p.mood) || f.keywords.some(k => textOf(p).toLowerCase().includes(k));
const NOF = { kinds: [], colors: [], moods: [], keywords: [] };
const withScores = (pool, f) => pool.map(p => ({ ...p, _score: scoreOf(p, f) }));

// bundle builder: one item per slot, total never above the budget, every item in stock
const SLOTS = [['dress'], ['bag'], ['shoes'], ['jewellery'], ['perfume', 'hijab']];
const GIFT_SLOTS = [['perfume'], ['jewellery'], ['bag', 'hijab'], ['beauty']];
const buildLooks = (pool, { budget = Infinity, anchor = null, slots = SLOTS, need = 2, limit = 1 } = {}) => {
  const skip = anchor ? slots.findIndex(k => k.includes(anchor._kind)) : -1;
  const opts = slots.map((kinds, i) => i === skip ? [] : pool
    .filter(p => kinds.includes(p._kind) && p.stock > 0 && (!anchor || p.id !== anchor.id))
    .sort((a, b) => b._score - a._score || a.price - b.price).slice(0, 4));
  let combos = [[]];
  opts.forEach(o => { combos = combos.flatMap(c => [c, ...o.map(x => [...c, x])]); });
  const all = combos.map(c => (anchor ? [anchor, ...c] : c))
    .filter(c => c.length >= need && c.reduce((s, p) => s + p.price, 0) <= budget)
    .map(c => ({ items: c, total: c.reduce((s, p) => s + p.price, 0), value: c.length * 100 + c.reduce((s, p) => s + p._score, 0) }))
    .sort((a, b) => b.value - a.value || b.total - a.total);
  const out = [];
  for (const b of all) {
    const ids = new Set(b.items.map(p => p.id));
    if (out.every(o => o.items.filter(p => ids.has(p.id)).length <= Math.floor(o.items.length / 2))) out.push(b);
    if (out.length >= limit) break;
  }
  return out;
};
const titleOf = (b, i) => {
  const m = {};
  b.items.forEach(p => { if (p.mood) m[p.mood] = (m[p.mood] || 0) + 1; });
  const t = Object.entries(m).sort((x, y) => y[1] - x[1])[0];
  return `${t ? t[0] : 'Everyday'} look ${i + 1}`;
};
const slim = p => ({ id: p.id, name: p.name, price: p.price, old_price: p.old_price, image: p.image, stock: p.stock, store: p.store, store_id: p.store_id, kind: p._kind, mood: p.mood, badge: p.badge, rating: p.rating, sold: p.sold, km: p.km });
const bundleOut = (b, i) => ({ title: titleOf(b, i), total: b.total, items: b.items.map(slim) });
const haversine = (a, b, c, d) => {
  const r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b);
  const x = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
};

// ---------- smart understanding: any wording, Bangla/Banglish, typos, occasions, follow-ups ----------
const SYN_KIND = {
  dress: ['dress', 'dresses', 'frock', 'gown', 'kurti', 'kurta', 'abaya', 'saree', 'sari', 'sharee', 'kameez', 'kamiz', 'salwar', 'lehenga', 'lehnga', 'maxi', 'tunic', 'skirt', 'top', 'tops', 'jama', 'jamakapor', 'kapor', 'poshak', 'onepiece', 'clothes', 'clothing', 'outfits'],
  bag: ['bag', 'bags', 'handbag', 'purse', 'clutch', 'tote', 'backpack', 'baag', 'thela'],
  shoes: ['shoe', 'shoes', 'heel', 'heels', 'sandal', 'sandals', 'sneaker', 'sneakers', 'flat', 'flats', 'boot', 'boots', 'slipper', 'slippers', 'joota', 'juta', 'jutha', 'chappal', 'footwear'],
  jewellery: ['jewellery', 'jewelry', 'jewel', 'earring', 'earrings', 'necklace', 'ring', 'rings', 'bracelet', 'bangle', 'pendant', 'chain', 'gohona', 'gahona', 'jhumka', 'tikli', 'accessories', 'accessory'],
  perfume: ['perfume', 'perfumes', 'attar', 'atar', 'fragrance', 'scent', 'mist', 'cologne', 'sugondhi', 'deodorant'],
  hijab: ['hijab', 'scarf', 'scarves', 'dupatta', 'orna', 'shawl', 'burqa', 'niqab'],
  beauty: ['lipstick', 'lip', 'makeup', 'cosmetic', 'cosmetics', 'foundation', 'kajal', 'mascara', 'blush', 'skincare', 'serum', 'cream', 'lotion', 'beauty', 'gloss', 'tint'],
};
const SYN_COLOR = { gulabi: 'pink', golapi: 'pink', rose: 'pink', lal: 'red', kalo: 'black', shada: 'white', sada: 'white', nil: 'blue', sobuj: 'green', shobuj: 'green', holud: 'yellow', beguni: 'purple', violet: 'purple', komola: 'orange', gray: 'grey', golden: 'gold', rupali: 'silver', offwhite: 'cream', ivory: 'cream' };
const SYN_MOOD = {
  cute: 'Cute', sweet: 'Cute', pretty: 'Cute', girly: 'Cute', adorable: 'Cute',
  elegant: 'Elegant', classy: 'Elegant', graceful: 'Elegant', sophisticated: 'Elegant', royal: 'Elegant', formal: 'Elegant', luxury: 'Elegant', luxurious: 'Elegant', stylish: 'Elegant', fancy: 'Elegant',
  minimal: 'Minimal', simple: 'Minimal', plain: 'Minimal', clean: 'Minimal', basic: 'Minimal',
  modest: 'Modest', conservative: 'Modest', covered: 'Modest', hijabi: 'Modest',
  party: 'Party', glam: 'Party', glamorous: 'Party', sparkly: 'Party', clubbing: 'Party',
  casual: 'Casual', everyday: 'Casual', daily: 'Casual', comfy: 'Casual', comfortable: 'Casual', relaxed: 'Casual',
};
const OCCASIONS = {
  wedding: ['Elegant', ['dress', 'jewellery', 'shoes', 'bag']], eid: ['Elegant', ['dress', 'jewellery', 'perfume']], birthday: ['Party', ['dress', 'bag', 'jewellery']],
  party: ['Party', ['dress', 'bag', 'shoes']], date: ['Elegant', ['dress', 'perfume', 'jewellery']], office: ['Minimal', ['dress', 'bag', 'shoes']],
  graduation: ['Elegant', ['dress', 'shoes', 'bag']], casual: ['Casual', ['dress', 'bag', 'shoes']],
};
const OCC_ALIAS = { reception: 'wedding', engagement: 'wedding', holud: 'wedding', mehendi: 'wedding', mehedi: 'wedding', walima: 'wedding', biye: 'wedding', shadi: 'wedding', bridal: 'wedding', eidul: 'eid', fitr: 'eid', adha: 'eid', bday: 'birthday', janmodin: 'birthday', partay: 'party', dinner: 'date', anniversary: 'date', valentine: 'date', valentines: 'date', interview: 'office', meeting: 'office', work: 'office', convocation: 'graduation', picnic: 'casual', outing: 'casual', hangout: 'casual', trip: 'casual', travel: 'casual', campus: 'casual', college: 'casual', university: 'casual' };
const RELATIONS = { mother: 'Mother', mom: 'Mother', mum: 'Mother', mama: 'Mother', ammu: 'Mother', amma: 'Mother', maa: 'Mother', sister: 'Sister', sis: 'Sister', apu: 'Sister', apa: 'Sister', bon: 'Sister', bone: 'Sister', friend: 'Best Friend', bestie: 'Best Friend', bff: 'Best Friend', bondhu: 'Best Friend', wife: 'Partner', girlfriend: 'Partner', gf: 'Partner', partner: 'Partner', fiancee: 'Partner', bou: 'Partner', lover: 'Partner' };
const HELP = {
  delivery: ['deliver', 'delivery', 'shipping', 'courier', 'charge', 'how long', 'when will', 'kokhon pabo', 'home delivery'],
  return: ['return', 'refund', 'exchange', 'replace', 'wrong product', 'damaged', 'ferot'],
  payment: ['payment', 'pay ', 'cod', 'cash on delivery', 'bkash', 'nagad', 'card', 'taka dite'],
  track: ['track', 'where is my order', 'order status', 'my order', 'order kothay'],
  contact: ['contact', 'whatsapp', 'phone', 'call you', 'human', 'agent', 'support', 'complain', 'number'],
  hours: ['opening', 'open now', 'closing', 'hours', 'address', 'where are you', 'location', 'shop kothay'],
  coupon: ['coupon', 'promo', 'voucher', 'discount code', 'offer code'],
  account: ['password', 'login', 'register', 'sign up', 'signup', 'account'],
  seller: ['become a seller', 'open a shop', 'sell on', 'seller'],
};
const GREETINGS = ['hi', 'hello', 'hey', 'hiya', 'helo', 'hlw', 'salam', 'assalamualaikum', 'assalamu', 'namaskar', 'sup', 'yo', 'hola'];
const THANKS = ['thanks', 'thank', 'thx', 'dhonnobad', 'shukriya', 'bye', 'goodbye', 'okay thanks', 'great thanks'];
const STOPWORDS = new Set('this that with from have want need show give like some any look looking find please something anything nothing under over about below above within around price cost good best nice great what which where when will would could should your you they them then than here there also just very much more most less only into onto each every other another same different buy get take make made wear wearing suit suits size color colour shop store online thing things item items product products order orders help tell know think mine mind able kind type style styles trend trending popular sale offer offers discount deal deals free fast late soon today tomorrow tonight night week month year days time moment amount money taka budget prefer maybe really quite still even ever never always again back away down while after before since until because though both either neither whole half full long short small big large tiny tall wide cheaper cheap expensive pricier premium costly show shows showing suggest recommend suggestion idea ideas the and for are was were can could not yes let lets ours his her their these those too yet nor but its who whom whose whats hows whys wheres thats theres im ive dont cant wont isnt arent didnt ami amar amake tumi apni apnar tomar ekta ekti ekta kono kichu kothay koto kemon ache nai nei hobe hoy kore korbo korte dao den dibe dite lagbe chai chaichi chacchi chacchhi jonno diye theke moddhe niche upor sundor shundor bhalo valo dekhao dekhan dekhaw bolo bolun pabo paben pai kinbo kinte kena'.split(' '));

const KIND_WORD = {}; for (const [k, ws] of Object.entries(SYN_KIND)) ws.forEach(w => { KIND_WORD[w] = k; });
const COLOR_WORD = {}; COLORS.forEach(c => { COLOR_WORD[c] = c; }); Object.assign(COLOR_WORD, SYN_COLOR);
const INTENT_WORDS = new Set([...GREETINGS, ...THANKS, 'gift', 'present', 'surprise', 'outfit', 'look', 'complete', 'similar', 'cheaper', 'more', 'another', 'else']);
const VOCAB_ARR = [...new Set([...Object.keys(KIND_WORD), ...Object.keys(COLOR_WORD), ...Object.keys(SYN_MOOD), ...Object.keys(OCCASIONS), ...Object.keys(OCC_ALIAS), ...Object.keys(RELATIONS), ...GREETINGS, 'gift', 'present', 'surprise', 'outfit', 'delivery', 'return', 'refund', 'payment', 'tracking'])].filter(w => w.length >= 3);
const VOCAB = new Set(VOCAB_ARR);

const lev = (a, b) => {
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
};
// fixes typos such as "dres" -> "dress" or "satn" -> "satin" (first letter must match, so wild guesses are avoided)
const correct = (w, extra = []) => {
  if (w.length < 4 || /\d/.test(w) || STOPWORDS.has(w) || VOCAB.has(w) || extra.includes(w)) return w;
  const lim = w.length <= 5 ? 1 : 2;
  let best = null, bd = 9;
  for (const v of [...VOCAB_ARR, ...extra]) {
    if (Math.abs(v.length - w.length) > lim || v[0] !== w[0]) continue;
    const d = lev(w, v);
    if (d < bd && d <= lim) { bd = d; best = v; }
  }
  return best || w;
};

const understand = (text, extra = []) => {
  const original = String(text || '');
  let s = original.replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).toLowerCase();
  for (const [bn, en] of Object.entries(BN)) s = s.split(bn).join(' ' + en + ' ');
  s = s.replace(/(\d),(\d)/g, '$1$2').replace(/['’]s\b/g, '').replace(/['’]/g, '').replace(/[^a-z0-9.\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const raw = s.split(' ').filter(Boolean), words = raw.map(w => correct(w, extra)), t2 = words.join(' ');
  const corrected = words.some((w, i) => w !== raw[i]);
  const has = re => re.test(t2);

  // budget: "under 1500", "2000 er moddhe", "1.5k", "between 500 and 900", "above 1000"
  let budget = null, minPrice = null;
  const rg = t2.match(/(\d{3,})\s*(?:to|and|theke|se)\s*(\d{3,})/);
  if (rg) { minPrice = Math.min(+rg[1], +rg[2]); budget = Math.max(+rg[1], +rg[2]); }
  else {
    for (const m of t2.matchAll(/(\d+(?:\.\d+)?)\s*(k|hajar)?(?![a-z0-9])/g)) {
      const v = +m[1] * (m[2] ? 1000 : 1);
      if (v < 100) continue;
      const before = t2.slice(Math.max(0, m.index - 16), m.index), after = t2.slice(m.index + m[0].length, m.index + m[0].length + 14);
      if (/(over|above|more than|at least|atleast|minimum|min|from)\s*$/.test(before) || /^\s*(er )?(upor|upore|beshi|plus|or more)/.test(after)) minPrice = v; else budget = v;
      break;
    }
  }

  const kinds = new Set(), colors = new Set(), moods = new Set(), used = new Set();
  let occasion = null, who = null;
  words.forEach((w, i) => {
    if (KIND_WORD[w]) { kinds.add(KIND_WORD[w]); used.add(i); }
    if (COLOR_WORD[w]) { colors.add(COLOR_WORD[w]); used.add(i); }
    if (SYN_MOOD[w]) { moods.add(SYN_MOOD[w]); used.add(i); }
    const oc = OCCASIONS[w] ? w : OCC_ALIAS[w];
    if (oc && !occasion) { occasion = oc; used.add(i); }
    if (RELATIONS[w] && !who) { who = RELATIONS[w]; used.add(i); }
  });
  if (/body mist|one piece/.test(t2)) { kinds.add(/mist/.test(t2) ? 'perfume' : 'dress'); }
  const keywords = words.filter((w, i) => !used.has(i) && w.length > 2 && !STOPWORDS.has(w) && !INTENT_WORDS.has(w) && !/^[\d.]+$/.test(w) && !GREETINGS.includes(w) && (!extra.length || extra.includes(w))).slice(0, 6);

  const flags = {
    cheaper: has(/\b(cheaper|cheap|lower price|less expensive|kom dam|sosta|shasto|affordable|budget friendly)\b/),
    pricier: has(/\b(expensive|pricier|premium|costly|better quality|beshi dam|dami)\b/),
    more: has(/\b(more|another|else|other|different|next)\b/),
    similar: has(/\b(similar|same as|alternative|like this|something like)\b/),
    look: has(/\b(outfit|complete look|full look|head to toe|combo|bundle|what should i wear)\b/),
    gift: has(/\b(gift|present|surprise|upohar)\b/),
  };
  let topic = null;
  for (const [tp, ph] of Object.entries(HELP)) if (ph.some(p => t2.includes(p.trim()) && (p.endsWith(' ') ? t2.includes(p) : true))) { topic = tp; break; }
  const onlyGreet = words.length > 0 && words.slice(0, 3).some(w => GREETINGS.includes(w)) && !kinds.size && !colors.size && !moods.size && !occasion && !topic;
  const [om, ok] = occasion ? OCCASIONS[occasion] : [null, []];
  const crit = kinds.size || colors.size || moods.size || keywords.length || occasion || budget || minPrice;

  let intent = 'vague';
  if (onlyGreet) intent = 'greeting';
  else if (words.some(w => THANKS.includes(w)) && !kinds.size && !topic) intent = 'thanks';
  else if (topic && !kinds.size && !flags.gift) intent = 'help';
  else if (flags.gift || (who && !kinds.size && !occasion)) intent = 'gift';
  else if (flags.look) intent = 'look';
  else if (flags.similar) intent = 'similar';
  else if (crit) intent = 'shop';
  else if (flags.cheaper || flags.pricier || flags.more) intent = 'refine';

  return { original, text: t2, corrected, intent, topic, budget, minPrice, colors: [...colors], moods: [...moods], kinds: [...kinds], keywords, occasion, softMood: om, softKinds: ok, who, flags };
};

const pop = p => (p.store_id === 1 ? 1 : 0) + (p.rating || 0) / 5 + Math.min(p.sold || 0, 300) / 300 + (p.smart_score || 0) / 50;

// exact matches (every wish satisfied) and similar ones (some wishes satisfied), best first
const rank = (pool, u, { seen = [] } = {}) => {
  const exact = [], similar = [];
  const crit = u.kinds.length || u.colors.length || u.moods.length || u.keywords.length || u.budget || u.minPrice;
  for (const p of pool) {
    if (seen.includes(p.id)) continue;
    const t = `${textOf(p)} ${p.category || ''} ${p.mood || ''}`.toLowerCase();
    const kOK = !u.kinds.length || u.kinds.includes(p._kind), cOK = u.colors.every(c => p._colors.includes(c)), mOK = !u.moods.length || u.moods.includes(p.mood);
    const wOK = u.keywords.every(k => t.includes(k)), pOK = (!u.budget || p.price <= u.budget) && (!u.minPrice || p.price >= u.minPrice);
    let s = pop(p), hit = 0;
    if (u.kinds.includes(p._kind)) { s += 4; hit++; }
    const cm = u.colors.filter(c => p._colors.includes(c)).length; s += 3 * cm; hit += cm;
    if (u.moods.includes(p.mood)) { s += 2; hit++; }
    const km = u.keywords.filter(k => t.includes(k)).length; s += 3 * km; hit += km;
    if (u.softMood && p.mood === u.softMood) { s += 1.5; hit += 0.5; }
    if (u.softKinds.includes(p._kind)) { s += 1; hit += 0.5; }
    if (crit && kOK && cOK && mOK && wOK && pOK) exact.push([p, s]);
    else if (hit > 0 && (!u.budget || p.price <= u.budget * 1.3)) similar.push([p, s]);
    else if (!crit && (u.softMood || u.softKinds.length) && hit > 0) similar.push([p, s]);
  }
  const by = (a, b) => b[1] - a[1];
  return { exact: exact.sort(by).map(x => x[0]), similar: similar.sort(by).map(x => x[0]) };
};

const KIND_LABEL = { dress: 'dress', bag: 'bag', shoes: 'shoes', jewellery: 'jewellery', perfume: 'perfume', hijab: 'hijab or scarf', beauty: 'beauty item' };
const describe = u => [u.colors.join(' and '), u.moods.map(m => m.toLowerCase()).join(' '), u.kinds.map(k => KIND_LABEL[k] || k).join(' or ') || u.keywords.join(' '), u.occasion && !u.moods.some(m => m.toLowerCase() === u.occasion) ? `for ${u.occasion}` : '', u.budget ? `under BDT ${u.budget}` : '', u.minPrice ? `above BDT ${u.minPrice}` : ''].filter(Boolean).join(' ').trim() || 'what you described';

const FAQ = S => ({
  delivery: `Delivery costs BDT ${S.delivery_fee || 60} per order. Shops near you usually deliver in about 45 minutes, other shops take 1 to 3 days. You pay cash on delivery.`,
  return: 'You can return an item within 7 days after it is delivered. Open My orders, tap Return / refund, pick a reason and we will guide you.',
  payment: 'Right now we accept Cash on Delivery. bKash, Nagad and card payments are coming soon.',
  track: 'Open Profile, then My orders, to see a live 7-step timeline. You can also share a tracking link with anyone.',
  contact: S.whatsapp ? `Chat with us on WhatsApp: +${S.whatsapp}. You can also open Help and create a support ticket.` : 'Open Help and create a support ticket. Our team will reply.',
  hours: 'Every shop shows its opening hours on the Near Me map, with an Open or Closed label.',
  coupon: 'Type your coupon code in the cart before you place the order. Watch your notifications for sale announcements.',
  account: 'Use Login or Create an account at the top of the page. You can change your password in Profile.',
  seller: 'Open Profile and choose Become a seller. Your shop goes live after admin approval.',
});
const CHIPS_START = ['Birthday party outfit', 'Wedding look under 3000', 'Gift for my sister', 'Show me trending'];
const WHO_KINDS = { Mother: ['hijab', 'perfume'], Sister: ['bag', 'beauty', 'jewellery'], 'Best Friend': ['jewellery', 'beauty', 'bag'], Partner: ['perfume', 'jewellery'] };

// turns a vague follow-up ("cheaper", "in black", "under 1000", "show more") into a full request using the last one
const applyContext = (u, ctx) => {
  const p = ctx && ctx.filters;
  if (!p) return u;
  const weak = !u.kinds.length && !u.keywords.length && !['greeting', 'thanks', 'help', 'similar'].includes(u.intent);
  const follow = weak && (u.flags.cheaper || u.flags.pricier || u.flags.more || u.colors.length || u.moods.length || u.budget || u.minPrice || u.who || u.occasion);
  if (!follow) return u;
  const r = { ...u, followed: true };
  r.kinds = p.kinds || []; r.keywords = p.keywords || [];
  if (!r.colors.length) r.colors = p.colors || [];
  if (!r.moods.length) r.moods = p.moods || [];
  if (!r.occasion) { r.occasion = p.occasion || null; r.softMood = p.softMood || null; r.softKinds = p.softKinds || []; }
  if (!r.who) r.who = ctx.who || null;
  if (!r.budget && !u.flags.cheaper) r.budget = p.budget || null;
  if (!r.minPrice && !u.flags.pricier) r.minPrice = p.minPrice || null;
  if (u.flags.cheaper) r.budget = Math.max(150, Math.round((ctx.minShown && ctx.maxShown ? (ctx.minShown + ctx.maxShown) / 2 : (p.budget || ctx.maxShown || 2000)) * 0.7 / 50) * 50);
  if (u.flags.pricier) r.minPrice = Math.round((ctx.maxShown || p.budget || 1000) * 0.8 / 50) * 50;
  r.intent = ctx.intent === 'gift' || ctx.intent === 'look' ? ctx.intent : 'shop';
  return r;
};

// builds the whole answer; G(products, body) turns a product list into {aura, near}
const respond = async (u, ctx, pool, S, body, G) => {
  const seen = u.flags.more ? (ctx.seen || []) : [];
  const filters = { kinds: u.kinds, colors: u.colors, moods: u.moods, keywords: u.keywords, budget: u.budget, minPrice: u.minPrice, occasion: u.occasion, softMood: u.softMood, softKinds: u.softKinds };
  const fin = (o, shown = []) => {
    const prices = shown.map(p => p.price);
    return { intent: u.intent, reply: '', summary: '', products: null, bundles: null, look: null, followups: [], ...o,
      context: { filters, who: u.who, intent: u.intent, seen: [...seen, ...shown.map(p => p.id)].slice(-40), minShown: prices.length ? Math.min(...prices) : null, maxShown: prices.length ? Math.max(...prices) : null } };
  };
  const trending = () => pool.slice().sort((a, b) => pop(b) - pop(a));
  const lead = u.who ? `your ${u.who.toLowerCase()}` : 'them';

  if (u.intent === 'greeting') return fin({ reply: 'Hi there! 👋 I am your AuraVerse stylist. Tell me what you are looking for, in English or Bangla, and I will find it.', followups: CHIPS_START });
  if (u.intent === 'thanks') return fin({ reply: 'You are most welcome! 💜 Come back any time you need an outfit idea.', followups: ['Show me trending', 'Gift for my sister'] });
  if (u.intent === 'help') {
    const f = FAQ(S), t = u.topic && f[u.topic] ? u.topic : null;
    return fin({ reply: t ? f[t] : 'I can help with delivery, returns, payment, tracking and more. What would you like to know?', followups: t ? ['Show me trending', 'Birthday party outfit'] : ['Delivery charge', 'How do I return an item', 'Payment methods', 'Track my order'] });
  }

  if (u.intent === 'gift') {
    if (!u.who) return fin({ reply: 'A gift, lovely! 🎁 Who is it for?', followups: ['Gift for my mother', 'Gift for my sister', 'Gift for my best friend', 'Gift for my wife'] });
    const kinds = WHO_KINDS[u.who], moods = u.moods.length ? u.moods : (u.softMood ? [u.softMood] : []);
    const sc = withScores(pool, { ...NOF, kinds, moods });
    if (!u.budget) {
      const top = sc.filter(p => kinds.includes(p._kind)).sort((a, b) => b._score - a._score).slice(0, 4);
      return fin({ reply: `Great choice! Here are gift ideas for ${lead}. What is your budget?`, products: await G(top, body), followups: ['Under 500', 'Under 1000', 'Under 2000'] }, top);
    }
    let bundles = buildLooks(sc, { budget: u.budget, slots: GIFT_SLOTS, limit: 3 }).map(bundleOut);
    if (!bundles.length) bundles = sc.filter(p => GIFT_SLOTS.flat().includes(p._kind) && p.price <= u.budget).sort((a, b) => b._score - a._score).slice(0, 3).map(p => ({ total: p.price, items: [slim(p)] }));
    bundles.forEach((b, i) => { b.title = `${u.occasion ? u.occasion[0].toUpperCase() + u.occasion.slice(1) : 'Gift'} idea ${i + 1} for ${u.who}`; });
    return fin({ reply: bundles.length ? `Here are gift ideas for ${lead} within BDT ${u.budget}.` : 'I could not make a gift bundle within that budget. Try a slightly higher amount.', bundles, followups: ['Cheaper', 'Show more', 'Show me trending'] },
      bundles.flatMap(b => b.items));
  }

  if (u.intent === 'look') {
    const moods = u.moods.length ? u.moods : (u.softMood ? [u.softMood] : []);
    const sc = withScores(pool, { ...NOF, kinds: [], colors: u.colors, moods, keywords: [] });
    const bundles = buildLooks(sc, { budget: u.budget || Infinity, limit: u.budget ? 3 : 1 }).map(bundleOut);
    return fin({ reply: bundles.length ? (u.budget ? `Complete looks within BDT ${u.budget}:` : 'Here is a complete look. Tell me your budget and I will tailor it.') : 'I could not build a full look yet. Try a higher budget.', bundles, followups: u.budget ? ['Cheaper', 'In black', 'Show more'] : ['Under 1500', 'Under 3000', 'Under 5000'] },
      bundles.flatMap(b => b.items));
  }

  if (u.intent === 'similar' && u.keywords.length) {
    const kw = u.keywords, a = pool.find(p => kw.every(k => textOf(p).toLowerCase().includes(k))) || pool.find(p => kw.some(k => p.name.toLowerCase().includes(k)));
    if (a) {
      const sc = withScores(pool.filter(p => p.id !== a.id), { ...NOF, kinds: [a._kind], colors: a._colors, moods: a.mood ? [a.mood] : [] }).sort((x, y) => y._score - x._score).slice(0, 6);
      return fin({ reply: `Pieces similar to ${a.name}:`, products: await G(sc, body), followups: ['Cheaper', 'Show more', 'Show me trending'] }, sc);
    }
  }

  const any = u.kinds.length || u.colors.length || u.moods.length || u.keywords.length || u.softMood || u.softKinds.length || u.budget || u.minPrice;
  if (!any) {
    const t = trending().slice(0, 4);
    return fin({ reply: 'I would love to help! What is the occasion, and roughly what budget do you have? Meanwhile, here is what shoppers love right now.', products: await G(t, body), followups: CHIPS_START }, t);
  }
  const { exact, similar } = rank(pool, u, { seen });
  const crit = u.kinds.length || u.colors.length || u.moods.length || u.keywords.length || u.budget || u.minPrice;
  if (!crit && u.occasion && similar.length) {
    const top = similar.slice(0, 6);
    return fin({ reply: `Here are my picks for a ${u.occasion}.`, summary: `${similar.length} ideas from AuraVerse and nearby shops.`, products: await G(top, body), followups: ['Under 1000', 'Under 2000', 'In black', 'Show more'] }, top);
  }
  if (exact.length) {
    const top = exact.slice(0, 6), fu = [];
    if (!u.budget) fu.push('Under 1000', 'Under 2000');
    if (!u.colors.length) fu.push('In black', 'In pink');
    if (!u.moods.length) fu.push('Elegant style');
    fu.push('Cheaper', 'Show more');
    return fin({ reply: `Here are my picks for ${describe(u)}.`, summary: `${exact.length} match${exact.length > 1 ? 'es' : ''} from AuraVerse and nearby shops.`, products: await G(top, body), followups: fu.slice(0, 5) }, top);
  }
  if (similar.length) {
    const top = similar.slice(0, 6); let note = '';
    if (u.budget) { const r2 = rank(pool, { ...u, budget: null }, { seen }); if (r2.exact.length) note = `Matches start from about BDT ${Math.ceil(Math.min(...r2.exact.map(p => p.price)) / 50) * 50}.`; }
    return fin({ reply: `I could not find an exact match for ${describe(u)}, but these are close.`, summary: note, products: await G(top, body), followups: ['Show me trending', 'Birthday party outfit', 'Gift for my sister'] }, top);
  }
  const t = trending().slice(0, 4);
  if (u.flags.more && u.followed) return fin({ reply: 'That is everything I have for that right now. Want to try a different style, colour or budget? Here is what shoppers love.', products: await G(t, body), followups: CHIPS_START }, t);
  return fin({ reply: 'I could not find anything like that yet. Tell me the occasion or your budget and I will look again. Here is what shoppers love right now.', products: await G(t, body), followups: CHIPS_START }, t);
};

// AI-PURE-END>>

const loadPool = async () => {
  const [rows] = await db.query(PSEL + " WHERE p.status='active' AND p.stock>0");
  return rows.map(p => ({ ...p, _kind: kindOf(p), _colors: colorsOf(p) }));
};

const groups = async (matches, body, n = 6) => {
  const [st] = await db.query('SELECT id,lat,lng FROM stores');
  const loc = Object.fromEntries(st.map(s => [s.id, s])), lat = +body.lat, lng = +body.lng;
  const km = p => { const s = loc[p.store_id]; return isFinite(lat) && isFinite(lng) && s && s.lat != null ? Math.round(haversine(lat, lng, +s.lat, +s.lng) * 10) / 10 : null; };
  return {
    aura: matches.filter(p => p.store_id === 1).slice(0, n).map(slim),
    near: matches.filter(p => p.store_id !== 1).slice(0, n).map(p => slim({ ...p, km: km(p) })),
  };
};

const logAI = (req, type, prompt, result, used) => db.query('INSERT INTO ai_recommendations(user_id,type,prompt,result_json,used_ai) VALUES(?,?,?,?,?)',
  [(optUser(req) || {}).id || null, type, String(prompt).slice(0, 500), JSON.stringify(result), used ? 1 : 0]).catch(() => {});

app.post('/api/ai/copilot', h(async (req, res) => {
  const text = String(req.body.prompt || '').trim().slice(0, 300);
  if (!text) return res.status(400).json({ error: 'Please type what you are looking for' });
  const f = await intentOf(text);
  const pool = withScores(await loadPool(), f);
  const any = f.kinds.length || f.colors.length || f.moods.length || f.keywords.length;
  const matches = any ? pool.filter(p => hits(p, f) && (!f.budget || p.price <= f.budget)).sort((a, b) => b._score - a._score) : [];
  if (!matches.length) {
    const tips = [];
    if (any && f.budget) { const m = pool.filter(p => hits(p, f)); if (m.length) tips.push(`${m.length} matching product(s) exist above your budget. The cheapest is BDT ${Math.min(...m.map(p => p.price))}.`); }
    if (f.colors.length) { const g = { ...f, colors: [] }; const m = pool.filter(p => hits(p, g) && (!f.budget || p.price <= f.budget)); if (m.length) tips.push(`Without the colour there are ${m.length} matching product(s).`); }
    if (!any) tips.push('Try words like: pink dress under 1500, elegant bag, party shoes.');
    logAI(req, 'copilot', text, { ids: [] }, f.ai);
    return res.json({ ok: false, message: 'I could not find an exact match.', tips, filters: f, ai: f.ai });
  }
  const g = await groups(matches, req.body);
  const [lk] = buildLooks(pool, { budget: f.budget || Infinity, limit: 1 });
  logAI(req, 'copilot', text, { ids: matches.slice(0, 12).map(p => p.id) }, f.ai);
  res.json({ ok: true, message: `I found ${matches.length} matching product${matches.length > 1 ? 's' : ''} from AuraVerse and nearby stores.`, filters: f, ai: f.ai, ...g, look: lk ? bundleOut(lk, 0) : null });
}));

app.post('/api/ai/budget', h(async (req, res) => {
  const budget = +req.body.budget;
  if (!(budget >= 300 && budget <= 100000)) return res.status(400).json({ error: 'Enter a budget between BDT 300 and 100000' });
  const bundles = buildLooks(withScores(await loadPool(), NOF), { budget, limit: 3 });
  logAI(req, 'budget', String(budget), { bundles: bundles.map(b => b.items.map(p => p.id)) }, 0);
  res.json({ bundles: bundles.map(bundleOut), message: 'I could not make a bundle within this budget. Try a slightly higher amount.' });
}));

app.post('/api/ai/look', h(async (req, res) => {
  const all = await loadPool();
  const a0 = all.find(p => p.id === +req.body.product_id);
  if (!a0) return res.json({ look: null, message: 'This product is not available right now.' });
  const pool = withScores(all, { ...NOF, moods: a0.mood ? [a0.mood] : [] });
  const anchor = pool.find(p => p.id === a0.id);
  const [b] = buildLooks(pool, { budget: +req.body.budget > 0 ? +req.body.budget : Infinity, anchor, limit: 1 });
  logAI(req, 'look', String(a0.id), { ids: b ? b.items.map(p => p.id) : [] }, 0);
  res.json({ anchor: a0.name, look: b ? bundleOut(b, 0) : null, message: 'Not enough matching items in stock to build a look yet.' });
}));

const WHO = { Mother: ['hijab', 'perfume'], Sister: ['bag', 'beauty', 'jewellery'], 'Best Friend': ['jewellery', 'beauty', 'bag'], Partner: ['perfume', 'jewellery'] };
app.post('/api/ai/gift', h(async (req, res) => {
  const { who, occasion, style } = req.body, budget = +req.body.budget;
  if (!WHO[who]) return res.status(400).json({ error: 'Choose who the gift is for' });
  if (!(budget >= 200 && budget <= 100000)) return res.status(400).json({ error: 'Enter a budget between BDT 200 and 100000' });
  const pool = withScores(await loadPool(), { ...NOF, kinds: WHO[who], moods: MOODS.includes(style) ? [style] : [] });
  let bundles = buildLooks(pool, { budget, slots: GIFT_SLOTS, limit: 3 }).map(bundleOut);
  if (!bundles.length) bundles = pool.filter(p => GIFT_SLOTS.flat().includes(p._kind) && p.price <= budget).sort((a, b) => b._score - a._score).slice(0, 3).map(p => ({ total: p.price, items: [slim(p)] }));
  bundles.forEach((b, i) => { b.title = `${occasion || 'Gift'} idea ${i + 1} for ${who}`; });
  logAI(req, 'gift', `${who}/${occasion}/${budget}/${style}`, { n: bundles.length }, 0);
  res.json({ bundles, message: 'No gift fits this budget yet. Try a higher budget.' });
}));

// ================= smart search + conversational assistant =================
const loadAll = async () => {
  const [rows] = await db.query(PSEL + " WHERE p.status='active'");
  return rows.map(p => ({ ...p, _kind: kindOf(p), _colors: colorsOf(p) }));
};
const catalogVocab = pool => [...new Set(pool.flatMap(p => `${textOf(p)} ${p.category || ''}`.toLowerCase().split(/[^a-z]+/).filter(w => w.length >= 3)))];
const getSettingsMap = async () => { const [r] = await db.query('SELECT k,v FROM settings'); return Object.fromEntries(r.map(x => [x.k, x.v])); };
const understood = u => ({ kinds: u.kinds, colors: u.colors, moods: u.moods, budget: u.budget, minPrice: u.minPrice, occasion: u.occasion, keywords: u.keywords });

// search page: exact matches first, then similar ones, then what shoppers love (never an empty page)
app.get('/api/search', h(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 120);
  const pool = await loadAll();
  const u = understand(q, catalogVocab(pool));
  const { exact, similar } = rank(pool, u);
  const first = list => [...list.filter(p => p.stock > 0), ...list.filter(p => p.stock <= 0)];
  const out = { q, corrected: u.corrected ? u.text : null, understood: understood(u), exact: first(exact).slice(0, 30).map(slim), similar: first(similar).slice(0, 12).map(slim), trending: [] };
  if (!exact.length && !similar.length) out.trending = pool.filter(p => p.stock > 0).sort((a, b) => pop(b) - pop(a)).slice(0, 8).map(slim);
  res.json(out);
}));

// live suggestions while typing (products + completed search phrases)
app.get('/api/search/suggest', h(async (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 60);
  if (q.length < 2) return res.json({ products: [], terms: [], corrected: null });
  const pool = await loadAll();
  const u = understand(q, catalogVocab(pool));
  const { exact, similar } = rank(pool, u);
  const products = [...exact, ...similar].filter(p => p.stock > 0).slice(0, 5).map(p => ({ id: p.id, name: p.name, price: p.price, image: p.image, kind: p._kind }));
  const parts = q.toLowerCase().split(/\s+/), last = parts.pop(), head = parts.join(' ');
  const bank = [...new Set([...Object.keys(SYN_KIND), ...Object.values(SYN_KIND).flat().filter(w => w.length > 3), ...COLORS, ...MOODS.map(m => m.toLowerCase()), ...pool.map(p => (p.category || '').toLowerCase()).filter(Boolean)])];
  const terms = bank.filter(t => t !== last && (t.startsWith(last) || (last.length >= 4 && t[0] === last[0] && lev(t, last) <= 1))).slice(0, 4).map(t => (head ? head + ' ' : '') + t);
  res.json({ products, terms, corrected: u.corrected ? u.text : null });
}));

const INTENTS = ['greeting', 'thanks', 'help', 'gift', 'look', 'shop', 'similar', 'refine', 'clarify'];
// optional: the AI reads any wording (English, Bangla, Banglish, typos). Its answer is only accepted from our own lists.
const aiNLU = async (text, ctx) => {
  const r = await gemini([{ text: `You are the shopping assistant of AuraVerse, a women's fashion and lifestyle store in Bangladesh. The customer may write in English, Bangla or Banglish, with typos, slang or vague wishes. Work out what they want.${ctx && ctx.intent ? ` The previous topic was: ${ctx.intent}.` : ''} Return ONLY JSON: {"intent": one of ${JSON.stringify(INTENTS)}, "help_topic": one of ${JSON.stringify(Object.keys(HELP))} or null, "budget": number|null, "min_price": number|null, "occasion": one of ${JSON.stringify(Object.keys(OCCASIONS))} or null, "colors": string[], "moods": string[], "kinds": string[], "gift_for": one of ${JSON.stringify(Object.keys(WHO_KINDS))} or null, "reply": string, "followups": string[]}. moods must be from ${JSON.stringify(MOODS)}. kinds must be from ${JSON.stringify(Object.keys(KINDS))}. colors must be English colour words. "reply" is ONE or TWO short, warm sentences that acknowledge the wish (English unless the customer wrote Bangla). Never name products or prices and never claim something is in stock. "followups" are up to 4 short messages the customer could tap next. Customer message: ${JSON.stringify(text)}` }], 4500);
  if (!r || typeof r !== 'object') return null;
  const pick = (a, allowed) => (Array.isArray(a) ? a : []).map(x => String(x).toLowerCase()).filter(x => allowed.includes(x));
  return {
    intent: INTENTS.includes(r.intent) ? r.intent : null, topic: HELP[r.help_topic] ? r.help_topic : null,
    budget: +r.budget > 0 ? +r.budget : null, minPrice: +r.min_price > 0 ? +r.min_price : null,
    occasion: OCCASIONS[r.occasion] ? r.occasion : null, colors: pick(r.colors, COLORS), kinds: pick(r.kinds, Object.keys(KINDS)),
    moods: pick(r.moods, MOODS.map(m => m.toLowerCase())).map(m => m[0].toUpperCase() + m.slice(1)),
    who: WHO_KINDS[r.gift_for] ? r.gift_for : null,
    reply: typeof r.reply === 'string' ? r.reply.replace(/\s+/g, ' ').trim().slice(0, 280) : '',
    followups: (Array.isArray(r.followups) ? r.followups : []).map(x => String(x).trim().slice(0, 60)).filter(Boolean).slice(0, 4),
  };
};
const mergeAI = (u, ai) => {
  if (!ai) return u;
  const uni = (a, b) => [...new Set([...a, ...b])];
  const r = { ...u, colors: uni(u.colors, ai.colors), moods: uni(u.moods, ai.moods), kinds: uni(u.kinds, ai.kinds), budget: u.budget ?? ai.budget, minPrice: u.minPrice ?? ai.minPrice, who: u.who || ai.who, occasion: u.occasion || ai.occasion, topic: u.topic || ai.topic };
  if (r.occasion && !r.softMood) { const [m, k] = OCCASIONS[r.occasion]; r.softMood = m; r.softKinds = k; }
  let intent = ai.intent === 'clarify' ? 'vague' : ai.intent === 'refine' ? 'shop' : ai.intent;
  if (!intent || u.intent === 'help' || u.intent === 'greeting') intent = u.intent;
  else if (['greeting', 'thanks'].includes(intent) && (r.kinds.length || r.colors.length)) intent = u.intent;
  r.intent = intent;
  return r;
};

app.post('/api/ai/chat', h(async (req, res) => {
  const text = String(req.body.message || '').trim().slice(0, 400);
  if (!text) return res.status(400).json({ error: 'Please type a message' });
  const ctx = req.body.context && typeof req.body.context === 'object' ? req.body.context : {};
  const pool = await loadPool();
  let u = understand(text, catalogVocab(pool));
  const ai = await aiNLU(text, ctx);
  u = applyContext(mergeAI(u, ai), ctx);
  const out = await respond(u, ctx, pool, await getSettingsMap(), req.body, (list, body) => groups(list, body, 6));
  if (ai && ai.reply && out.intent !== 'help') { out.summary = [out.reply, out.summary].filter(Boolean).join(' '); out.reply = ai.reply; }
  if (ai && ai.followups.length && !out.followups.length) out.followups = ai.followups;
  logAI(req, 'chat', text, { intent: out.intent }, !!ai);
  res.json({ ...out, ai: !!ai, understood: describe(u) });
}));

// ================= Smart Score, personalised ranking, visual search =================
const DEFAULT_W = { rating: 30, sales: 25, stock: 10, price: 10, reviews: 15, pref: 10 };
const getWeights = async () => {
  const [[r]] = await db.query("SELECT v FROM settings WHERE k='score_weights'");
  try { return { ...DEFAULT_W, ...JSON.parse(r ? r.v : '{}') }; } catch { return DEFAULT_W; }
};

const recomputeScores = async () => {
  const w = await getWeights();
  const [ps] = await db.query("SELECT p.id,p.rating,p.sold,p.stock,p.price,p.old_price,(SELECT COUNT(*) FROM reviews r WHERE r.product_id=p.id AND r.hidden=0) rc FROM products p WHERE p.status='active'");
  const maxSold = Math.max(1, ...ps.map(p => p.sold));
  for (const p of ps) {
    const disc = p.old_price > p.price ? Math.min((p.old_price - p.price) / p.old_price, 0.3) / 0.3 : 0;
    const s = w.rating * (p.rating / 5) + w.sales * (p.sold / maxSold) + w.stock * (p.stock > 0 ? Math.min(p.stock, 20) / 20 : 0) + w.price * disc + w.reviews * Math.min(p.rc, 20) / 20;
    await db.query('UPDATE products SET smart_score=? WHERE id=?', [Math.round(s * 100) / 100, p.id]);
  }
};
setInterval(() => recomputeScores().catch(console.error), 5 * 60 * 1000);
setTimeout(() => recomputeScores().catch(console.error), 8000); // after the database check

app.get('/api/admin/score-weights', auth('admin'), h(async (req, res) => res.json(await getWeights())));

app.put('/api/admin/score-weights', auth('admin'), h(async (req, res) => {
  const w = {};
  for (const k of Object.keys(DEFAULT_W)) {
    const v = +req.body[k];
    if (!(v >= 0 && v <= 100)) return res.status(400).json({ error: `${k}: enter a number from 0 to 100` });
    w[k] = v;
  }
  await db.query("INSERT INTO settings(k,v) VALUES('score_weights',?) ON DUPLICATE KEY UPDATE v=VALUES(v)", [JSON.stringify(w)]);
  await recomputeScores();
  res.json(w);
}));

// "Smart For You": smart score + a bonus from what this customer bought, saved and viewed
app.get('/api/recommended', h(async (req, res) => {
  const u = optUser(req), w = await getWeights();
  const [rows] = await db.query(PSEL + " WHERE p.status='active'");
  const cat = {}, mood = {};
  if (u) {
    const [seen] = await db.query(`SELECT p.category_id c, p.mood m FROM products p WHERE p.id IN (SELECT product_id FROM wishlist WHERE user_id=?)
      OR p.id IN (SELECT i.product_id FROM order_items i JOIN sub_orders so ON so.id=i.sub_order_id JOIN orders o ON o.id=so.order_id WHERE o.user_id=?)
      OR p.id IN (SELECT product_id FROM (SELECT product_id FROM product_views WHERE user_id=? ORDER BY id DESC LIMIT 20) v)`, [u.id, u.id, u.id]);
    seen.forEach(s => { cat[s.c] = (cat[s.c] || 0) + 1; mood[s.m] = (mood[s.m] || 0) + 1; });
  }
  const mc = Math.max(1, ...Object.values(cat)), mm = Math.max(1, ...Object.values(mood));
  const ranked = rows.map(p => ({ ...p, fit: p.smart_score + w.pref * (0.5 * (cat[p.category_id] || 0) / mc + 0.5 * (mood[p.mood] || 0) / mm) }))
    .sort((a, b) => b.fit - a.fit);
  res.json(ranked.slice(0, 300));
}));

// visual search: the vision model only describes the photo; products still come from our database
app.post('/api/ai/visual', h(async (req, res) => {
  const { image, mime } = req.body;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(mime) || typeof image !== 'string' || !image) return res.status(400).json({ error: 'Please upload a JPG, PNG or WebP photo' });
  if (image.length * 0.75 > 5 * 1024 * 1024) return res.status(400).json({ error: 'Photo must be 5 MB or smaller' });
  if (!process.env.GEMINI_API_KEY) return res.json({ ok: false, message: 'Visual search is not switched on yet. You can still search with words.' });
  const a = await gemini([
    { text: `Describe this fashion item for a product search. Return ONLY JSON: {"kind": one of ${JSON.stringify(Object.keys(KINDS))}, "colors": string[] (English colour words), "mood": one of ${JSON.stringify(MOODS)} or null, "keywords": string[] (up to 5 English words such as pattern, fabric, style)}` },
    { inline_data: { mime_type: mime, data: image } },
  ], 8000);
  if (!a) return res.json({ ok: false, message: 'I could not read the photo right now. Please try again or search with words.' });
  const f = {
    kinds: KINDS[a.kind] ? [a.kind] : [],
    colors: (Array.isArray(a.colors) ? a.colors : []).map(x => String(x).toLowerCase()).filter(x => COLORS.includes(x)),
    moods: MOODS.includes(a.mood) ? [a.mood] : [],
    keywords: (Array.isArray(a.keywords) ? a.keywords : []).map(x => String(x).toLowerCase().slice(0, 20)).slice(0, 5),
  };
  const pool = withScores(await loadPool(), f);
  const matches = pool.filter(p => (!f.kinds.length || f.kinds.includes(p._kind)) && hits(p, f)).sort((a2, b) => b._score - a2._score).slice(0, 12);
  logAI(req, 'visual', 'photo', { ids: matches.map(p => p.id), f }, 1);
  if (!matches.length) return res.json({ ok: false, message: 'No similar items found right now. Try another photo.' });
  res.json({ ok: true, message: `${matches.length} similar item${matches.length > 1 ? 's' : ''} found.`, ...(await groups(matches, req.body, 12)) });
}));

// ================= AI business insights + restock alerts =================
// optional: AI only re-words the sentences. No customer data is sent (only counts and product names).
const rewriteWithAI = sentences => gemini([{ text: `Rewrite each sentence in simple, friendly business English for a shop owner. Keep every number exactly. Return ONLY a JSON array of ${sentences.length} strings in the same order.\n${JSON.stringify(sentences)}` }], 5000);

// a missing table (for example if an older step was skipped) just counts as 0
const countOf = async sql => { try { const [[r]] = await db.query(sql); return r.n; } catch { return 0; } };

app.get('/api/admin/insights', auth('admin'), h(async (req, res) => {
  const [[cur]] = await db.query('SELECT COALESCE(SUM(total),0) rev, COUNT(*) n FROM orders WHERE created_at>=NOW()-INTERVAL 7 DAY');
  const [[prev]] = await db.query('SELECT COALESCE(SUM(total),0) rev, COUNT(*) n FROM orders WHERE created_at>=NOW()-INTERVAL 14 DAY AND created_at<NOW()-INTERVAL 7 DAY');
  const [cv] = await db.query("SELECT COALESCE(c.name,'Other') name, SUM(v.created_at>=NOW()-INTERVAL 7 DAY) w1, SUM(v.created_at<NOW()-INTERVAL 7 DAY) w0 FROM product_views v JOIN products p ON p.id=v.product_id LEFT JOIN categories c ON c.id=p.category_id WHERE v.created_at>=NOW()-INTERVAL 14 DAY GROUP BY c.name");
  const catViews = cv.map(c => ({ name: c.name, w1: +c.w1, w0: +c.w0 }));
  const [lowConv] = await db.query("SELECT p.name, COUNT(v.id) views, (SELECT COALESCE(SUM(i.qty),0) FROM order_items i JOIN sub_orders so ON so.id=i.sub_order_id JOIN orders o ON o.id=so.order_id WHERE i.product_id=p.id AND o.created_at>=NOW()-INTERVAL 7 DAY) bought FROM products p JOIN product_views v ON v.product_id=p.id AND v.created_at>=NOW()-INTERVAL 7 DAY WHERE p.status='active' GROUP BY p.id,p.name HAVING views>=5 AND bought<=1 ORDER BY views DESC LIMIT 10");
  const lowStock = await countOf("SELECT COUNT(*) n FROM products WHERE status='active' AND stock<=5");
  const pendingReturns = await countOf("SELECT COUNT(*) n FROM return_requests WHERE status='Requested'");
  const openTickets = await countOf("SELECT COUNT(*) n FROM tickets WHERE status<>'Resolved'");

  const items = [];
  const pct = prev.rev ? Math.round((cur.rev - prev.rev) / prev.rev * 100) : null;
  if (cur.n || prev.n) {
    items.push({
      text: pct === null ? `Sales this week: BDT ${cur.rev}.` : pct >= 0 ? `Sales are up ${pct}% compared with last week.` : `Sales are down ${-pct}% compared with last week.`,
      metric: `Revenue last 7 days: BDT ${cur.rev} (${cur.n} orders). Previous 7 days: BDT ${prev.rev} (${prev.n} orders)`,
    });
  }
  const top = catViews.filter(c => c.w1 > c.w0).sort((a, b) => (b.w1 - b.w0) - (a.w1 - a.w0))[0];
  if (top) items.push({ text: `${top.name} products received more views this week.`, metric: `${top.name} views: ${top.w1} this week vs ${top.w0} last week` });
  if (lowConv.length) items.push({ text: `${lowConv.length} products have high views but low purchases. Check their price, photos or description.`, metric: lowConv.slice(0, 5).map(p => `${p.name}: ${p.views} views, ${p.bought} bought`).join(' | ') });
  if (lowStock) items.push({ text: `${lowStock} products need restocking.`, metric: `Products with stock of 5 or less: ${lowStock}` });
  if (pendingReturns) items.push({ text: `${pendingReturns} return request(s) are waiting for a decision.`, metric: `Return requests with status Requested: ${pendingReturns}` });
  if (openTickets) items.push({ text: `${openTickets} support ticket(s) are still open.`, metric: `Tickets not resolved: ${openTickets}` });
  if (!items.length) items.push({ text: 'Not enough data yet. Insights will appear after some visits and orders.', metric: 'No activity in the last 14 days' });

  // accept the AI wording only if the list is complete and every number is still there
  let ai = false;
  const re = await rewriteWithAI(items.map(i => i.text));
  if (Array.isArray(re) && re.length === items.length && re.every((t, i) => typeof t === 'string' && (items[i].text.match(/\d+/g) || []).every(n => t.includes(n)))) {
    re.forEach((t, i) => { items[i].text = t; });
    ai = true;
  }
  res.json({ items, ai });
}));

// one alert each time a product's stock falls to 5 or less (to every admin and to the shop owner)
const runStockAlerts = async () => {
  const [low] = await db.query("SELECT p.id,p.name,p.stock,s.owner_id FROM products p JOIN stores s ON s.id=p.store_id WHERE p.status='active' AND p.stock<=5 AND p.low_flag=0");
  if (low.length) {
    const [admins] = await db.query("SELECT id FROM users WHERE role='admin'");
    for (const p of low) {
      const to = new Set([...admins.map(a => a.id), ...(p.owner_id ? [p.owner_id] : [])]);
      for (const uid of to) await notify(uid, 'stock', p.stock <= 0 ? `Out of stock: ${p.name}` : `Low stock: ${p.name} (${p.stock} left)`);
      await db.query('UPDATE products SET low_flag=1 WHERE id=?', [p.id]);
    }
  }
  await db.query('UPDATE products SET low_flag=0 WHERE stock>5 AND low_flag=1');
};
setInterval(() => runStockAlerts().catch(console.error), 30000);
setTimeout(() => runStockAlerts().catch(console.error), 8000); // after the database check

// ---------- default admin (admin@auraverse.com / admin123). Change the password from Profile! ----------
// Creates any missing table or column when the server starts (works on MySQL 8 and MariaDB), so an imported database never breaks orders.
const NEEDED_COLUMNS = [
  ['stores', 'description', 'VARCHAR(255) NULL'], ['stores', 'address', 'VARCHAR(255) NULL'], ['stores', 'whatsapp', 'VARCHAR(20) NULL'],
  ['stores', 'status', "ENUM('pending','approved','rejected') DEFAULT 'approved'"], ['stores', 'note', 'VARCHAR(255) NULL'], ['stores', 'lat', 'DECIMAL(9,6) NULL'], ['stores', 'lng', 'DECIMAL(9,6) NULL'],
  ['stores', 'category', 'VARCHAR(20) NULL'], ['stores', 'mall_id', 'INT NULL'], ['stores', 'open_time', "TIME DEFAULT '10:00:00'"], ['stores', 'close_time', "TIME DEFAULT '21:00:00'"],
  ['stores', 'delivery', 'TINYINT DEFAULT 0'], ['stores', 'delivery_min', 'INT DEFAULT 45'], ['stores', 'rating', 'DECIMAL(2,1) DEFAULT 0'],
  ['products', 'description', 'TEXT NULL'], ['products', 'rating', 'DECIMAL(2,1) DEFAULT 0'], ['products', 'sold', 'INT DEFAULT 0'], ['products', 'created_at', 'TIMESTAMP DEFAULT CURRENT_TIMESTAMP'],
  ['products', 'notified', 'TINYINT DEFAULT 0'], ['products', 'smart_score', 'DECIMAL(5,2) DEFAULT 0'], ['products', 'low_flag', 'TINYINT DEFAULT 0'],
  ['orders', 'subtotal', 'DECIMAL(10,2) DEFAULT 0'], ['orders', 'delivery_fee', 'DECIMAL(10,2) DEFAULT 0'], ['orders', 'discount', 'DECIMAL(10,2) DEFAULT 0'], ['orders', 'coupon_id', 'INT NULL'],
  ['orders', 'payment', "VARCHAR(10) DEFAULT 'COD'"], ['orders', 'payment_status', "VARCHAR(12) DEFAULT 'cod'"], ['orders', 'payment_ref', 'VARCHAR(60) NULL'], ['orders', 'payment_from', 'VARCHAR(20) NULL'], ['orders', 'paid_at', 'DATETIME NULL'],
  ['sub_orders', 'cancelled', 'TINYINT DEFAULT 0'], ['sub_orders', 'cancel_notified', 'TINYINT DEFAULT 0'], ['tracking', 'notified', 'TINYINT DEFAULT 0'],
  ['wishlist', 'was_out', 'TINYINT DEFAULT 0'], ['wishlist', 'price_at_save', 'DECIMAL(10,2) NULL'], ['product_views', 'user_id', 'INT NULL'],
];
const ensureSchema = async () => {
  try {
    const fs = require('fs'), file = require('path').join(__dirname, 'schema.sql');
    if (fs.existsSync(file)) {
      for (const raw of fs.readFileSync(file, 'utf8').split(/;\s*\n/)) {
        const st = raw.replace(/--.*$/gm, '').trim();
        if (/^CREATE TABLE/i.test(st)) await db.query(st.replace(/^CREATE TABLE\s+/i, 'CREATE TABLE IF NOT EXISTS '));
      }
    }
    for (const [t, c, def] of NEEDED_COLUMNS) {
      const [[x]] = await db.query('SELECT COUNT(*) n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?', [t, c]);
      if (!x.n) { await db.query(`ALTER TABLE \`${t}\` ADD COLUMN \`${c}\` ${def}`); console.log(`Added column ${t}.${c}`); }
    }
    for (const [k, v] of [['whatsapp', ''], ['bkash_number', ''], ['nagad_number', ''], ['bkash_type', 'Personal'], ['nagad_type', 'Personal'], ['delivery_fee', '60'], ['score_weights', JSON.stringify(DEFAULT_W)]])
      await db.query('INSERT IGNORE INTO settings(k,v) VALUES(?,?)', [k, v]);
    // shop #1 owns every product the admin adds, and the product form needs categories: create them in a brand new database
    const [[s1]] = await db.query('SELECT COUNT(*) n FROM stores WHERE id=1');
    if (!s1.n) await db.query("INSERT INTO stores(id,name,description,address,status,lat,lng,delivery,delivery_min,rating) VALUES(1,'AuraVerse','AuraVerse own products','AuraVerse pickup point','approved',24.8963,91.8706,1,45,4.9)");
    const [[c0]] = await db.query('SELECT COUNT(*) n FROM categories');
    if (!c0.n) await db.query("INSERT INTO categories(name) VALUES('Fashion'),('Beauty'),('Care'),('Lifestyle')");
    // optional: SEED_DEMO=true fills an EMPTY shop with sample products, shops and a coupon so the site looks complete
    if (process.env.SEED_DEMO === 'true') {
      const [[pc]] = await db.query('SELECT COUNT(*) n FROM products');
      if (!pc.n) {
        const [cs] = await db.query('SELECT id,name FROM categories'), cid = n => (cs.find(x => x.name === n) || cs[0]).id;
        const [[mc]] = await db.query('SELECT COUNT(*) n FROM malls');
        if (!mc.n) await db.query("INSERT INTO malls(id,name,address,lat,lng,open_time,close_time,rating) VALUES(1,'City Centre Mall','Main road',24.9050,91.8800,'10:00:00','22:00:00',4.6)");
        for (const [id, name, cat, lat, lng, mall, dl] of [[2, 'Rosewood Boutique', 'Fashion', 24.9010, 91.8650, null, 1], [3, 'Glow Beauty Corner', 'Beauty', 24.8900, 91.8720, null, 1], [4, 'Pearl House', 'Jewellery', 24.8830, 91.8600, null, 0], [5, 'Gift Corner', 'Gifts', 24.8990, 91.8780, 1, 1], [6, 'Mall Fashion Hub', 'Fashion', 24.9051, 91.8801, 1, 0]]) {
          const [[ex]] = await db.query('SELECT COUNT(*) n FROM stores WHERE id=?', [id]);
          if (!ex.n) await db.query("INSERT INTO stores(id,name,status,category,lat,lng,mall_id,delivery,delivery_min,rating) VALUES(?,?,'approved',?,?,?,?,?,45,4.5)", [id, name, cat, lat, lng, mall, dl]);
        }
        const demo = [
          [1, 'Fashion', 'Rosewood wrap dress', 'Elegant', 800, 1050, 10, 'https://placehold.co/600x600/fbcfe8/7f2763?text=Dress', 'Elegant pink wrap dress, perfect for birthdays and Eid.', 4.7, 156],
          [1, 'Fashion', 'Satin mini bag', 'Party', 450, 600, 3, 'https://placehold.co/600x600/e9d5ff/5b21b6?text=Bag', 'Black satin mini bag for parties and evenings.', 4.5, 194],
          [1, 'Fashion', 'Pearl drop earrings', 'Cute', 250, null, 20, 'https://placehold.co/600x600/fef3c7/92400e?text=Earrings', 'Cute white pearl drop earrings with a gold finish.', 4.6, 157],
          [1, 'Beauty', 'Oud rose perfume', 'Elegant', 350, null, 15, 'https://placehold.co/600x600/ffe4e6/9f1239?text=Perfume', 'Long-lasting oud and rose perfume, a lovely gift.', 4.7, 221],
          [2, 'Fashion', 'Block heel sandals', 'Casual', 1150, null, 8, 'https://placehold.co/600x600/fed7aa/9a3412?text=Heels', 'Comfortable beige block heel sandals for everyday wear.', 4.4, 88],
          [2, 'Fashion', 'Modest abaya set', 'Modest', 1900, 2200, 5, 'https://placehold.co/600x600/e5e7eb/3f1030?text=Abaya', 'Modest black abaya set with a soft scarf.', 4.6, 60],
          [3, 'Beauty', 'Glow lip tint', 'Cute', 300, null, 30, 'https://placehold.co/600x600/fecdd3/9f1239?text=Lip+tint', 'Cute pink lip tint with a natural glow.', 4.8, 120],
        ];
        for (const [sid, cat, name, mood, price, old, stock, img, desc, rating, sold] of demo)
          await db.query('INSERT INTO products(store_id,category_id,name,mood,price,old_price,stock,image,description,rating,sold) VALUES(?,?,?,?,?,?,?,?,?,?,?)', [sid, cid(cat), name, mood, price, old, stock, img, desc, rating, sold]);
        await db.query("INSERT IGNORE INTO coupons(code,kind,value,expires,usage_limit) VALUES('AURA10','flat',150,'2027-12-31',100)");
        console.log('Demo products added');
      }
    }
    console.log('Database is ready');
  } catch (e) { console.error('Database check failed:', e.message); }
};

(async () => {
  await ensureSchema();
  const [[a]] = await db.query("SELECT id FROM users WHERE role='admin'");
  if (!a) await db.query("INSERT INTO users(name,email,password,role) VALUES('Admin','admin@auraverse.com',?,'admin')", [await bcrypt.hash('admin123', 10)]);
  // emergency: set ADMIN_PASSWORD (and optionally ADMIN_EMAIL) in the host's environment to reset the admin login, then remove it
  if (process.env.ADMIN_PASSWORD) {
    const email = (process.env.ADMIN_EMAIL || 'admin@auraverse.com').toLowerCase(), hash = await bcrypt.hash(process.env.ADMIN_PASSWORD, 10);
    const [[u]] = await db.query('SELECT id FROM users WHERE email=?', [email]);
    if (u) await db.query("UPDATE users SET password=?, role='admin' WHERE id=?", [hash, u.id]);
    else await db.query("INSERT INTO users(name,email,password,role) VALUES('Admin',?,?,'admin')", [email, hash]);
    console.log('Admin login reset for', email);
  }
})().catch(console.error);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`API running on port ${PORT}`));
