const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const mysql = require('mysql2/promise');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

dotenv.config();

const app = express();

// --- Security, Rate Limiter & JSON Limits ---
app.set('trust proxy', 1);
app.use(cors({ origin: process.env.CLIENT_URL || true }), express.json({ limit: '8mb' }));
const rl = (max, ms) => {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now(), a = (hits.get(req.ip) || []).filter(t => now - t < ms);
    if (a.length >= max) return res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    a.push(now); hits.set(req.ip, a); next();
  };
};
app.use('/api/ai', rl(15, 60 * 1000));
app.use('/api/login', rl(10, 15 * 60 * 1000));
app.use('/api/register', rl(10, 60 * 60 * 1000));

// Step 17: Auto recompute scores on new orders or reviews
app.use((req, res, next) => {
  if (req.method === 'POST' && (req.path === '/api/orders' || req.path === '/api/reviews')) {
    res.on('finish', () => { if (res.statusCode < 300) recomputeScores().catch(console.error); });
  }
  next();
});

// Database connection pool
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

const optUser = req => {
  try {
    return jwt.verify((req.headers.authorization || '').slice(7), process.env.JWT_SECRET);
  } catch {
    return null;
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

// Settings endpoints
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
  if (p) db.query('INSERT INTO product_views(product_id,user_id) VALUES(?,?)', [p.id, (optUser(req) || {}).id || null]).catch(() => {});
  p ? res.json(p) : res.status(404).json({ error: 'Product not found' });  
}));

// --- WISHLIST ENDPOINTS ---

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

app.get('/api/me', auth(), h(async (req, res) => {
  const [[u]] = await db.query('SELECT id, name, email, role FROM users WHERE id=?', [req.user.id]);
  if (!u) return res.status(404).json({ error: 'User not found' });
  res.json({ token: sign(u), user: u });
}));

// --- CART ENDPOINTS ---

app.get('/api/cart', auth(), h(async (req, res) => {
  const [r] = await db.query('SELECT c.product_id,c.qty,p.name,p.price,p.stock,p.image,p.store_id,s.name store FROM cart c JOIN products p ON p.id=c.product_id JOIN stores s ON s.id=p.store_id WHERE c.user_id=? ORDER BY p.store_id', [req.user.id]);
  res.json(r);
}));

app.post('/api/cart', auth(), h(async (req, res) => {
  const { product_id } = req.body;
  const [[p]] = await db.query('SELECT stock FROM products WHERE id=? AND status="active"', [product_id]);
  if (!p || p.stock <= 0) return res.status(400).json({ error: 'Product out of stock' });
  await db.query('INSERT INTO cart(user_id, product_id, qty) VALUES(?,?,1) ON DUPLICATE KEY UPDATE qty=LEAST(qty+1, ?)', [req.user.id, product_id, p.stock]);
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

// --- ADDRESS BOOK ENDPOINTS ---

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

// --- COUPON ENDPOINTS ---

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

// --- CHECKOUT & ORDERS ENDPOINTS ---

app.post('/api/orders', auth(), h(async (req, res) => {  
  const [[ad]] = await db.query('SELECT * FROM addresses WHERE id=? AND user_id=?', [req.body.address_id, req.user.id]);
  if (!ad) return res.status(400).json({ error: 'Please choose a delivery address' });
  const addr = `${ad.label}: ${ad.line}, ${ad.city} · ${ad.phone}`;
  const [[fee]] = await db.query("SELECT v FROM settings WHERE k='delivery_fee'");
  const delivery = +(fee ? fee.v : 0);
  const c = await db.getConnection();  
  try {    
    await c.beginTransaction();    
    const [items] = await c.query(
      'SELECT c.product_id, c.qty, p.price, p.store_id FROM cart c JOIN products p ON p.id=c.product_id WHERE c.user_id=? FOR UPDATE', 
      [req.user.id]
    );    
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
      const [st] = await c.query(
        "UPDATE products SET stock=stock-?, sold=sold+? WHERE id=? AND stock>=? AND status='active'", 
        [i.qty, i.qty, i.product_id, i.qty]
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
    res.json({ order_id: o.insertId, total });  
  } catch (e) { 
    await c.rollback(); 
    res.status(400).json({ error: e.message }); 
  }   
  finally { 
    c.release(); 
  }
}));

// --- ORDER TRACKING ENDPOINTS ---

const STAGES = ['Placed', 'Confirmed', 'Packed', 'Courier', 'In Transit', 'Out for Delivery', 'Delivered'];
const SUB = `SELECT so.*, o.address, o.created_at, s.name store FROM sub_orders so JOIN orders o ON o.id=so.order_id JOIN stores s ON s.id=so.store_id`;

const details = async subs => {
  for (const s of subs) {
    [s.items] = await db.query('SELECT i.qty,i.price,p.name FROM order_items i JOIN products p ON p.id=i.product_id WHERE i.sub_order_id=?', [s.id]);
    [s.events] = await db.query('SELECT stage,created_at FROM tracking WHERE sub_order_id=? ORDER BY stage', [s.id]);
    s.stage_name = STAGES[s.status - 1];
  }
  return subs;
};

app.get('/api/orders', auth(), h(async (req, res) => {  
  try {
    const [subs] = await db.query(SUB + ` WHERE o.user_id = ? ORDER BY so.id DESC`, [req.user.id]);  
    await details(subs);
    res.json(subs);
  } catch (err) {
    res.json([]);
  }
}));

app.get('/api/admin/orders', auth('admin', 'seller'), h(async (req, res) => {  
  try {
    const [subs] = await db.query(SUB + ` ORDER BY so.id DESC`);  
    await details(subs);
    res.json(subs);
  } catch (err) {
    res.json([]);
  }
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
  const [d] = await details(s);
  delete d.address;
  res.json(d);
}));

// --- NOTIFICATIONS & SUPPORT ENDPOINTS ---

app.get('/api/notifications', auth(), h(async (req, res) => {
  const [items] = await db.query('SELECT * FROM notifications WHERE user_id=? OR user_id IS NULL ORDER BY id DESC LIMIT 20', [req.user.id]);
  const [[un]] = await db.query('SELECT COUNT(*) c FROM notifications WHERE (user_id=? OR user_id IS NULL) AND is_read=0', [req.user.id]);
  res.json({ items, unread: un.c });
}));

app.post('/api/notifications/read', auth(), h(async (req, res) => {
  await db.query('UPDATE notifications SET is_read=1 WHERE user_id=? OR user_id IS NULL', [req.user.id]);
  res.json({ ok: 1 });
}));

app.post('/api/admin/notify', auth('admin'), h(async (req, res) => {
  const { title, message } = req.body;
  if (!title || !message) return res.status(400).json({ error: 'Title and message required' });
  await db.query('INSERT INTO notifications(title, message) VALUES(?,?)', [title, message]);
  res.json({ ok: 1 });
}));

app.get('/api/tickets', auth(), h(async (req, res) => {
  const [r] = await db.query('SELECT * FROM support_tickets WHERE user_id=? ORDER BY id DESC', [req.user.id]);
  res.json(r);
}));

app.post('/api/tickets', auth(), h(async (req, res) => {
  const { subject, message } = req.body;
  if (!subject || !message) return res.status(400).json({ error: 'Subject and message required' });
  await db.query('INSERT INTO support_tickets(user_id, subject, message) VALUES(?,?,?)', [req.user.id, subject, message]);
  res.json({ ok: 1 });
}));

app.get('/api/admin/tickets', auth('admin'), h(async (req, res) => {
  const [r] = await db.query('SELECT t.*, u.name user_name, u.email user_email FROM support_tickets t JOIN users u ON u.id=t.user_id ORDER BY t.id DESC');
  res.json(r);
}));

app.post('/api/admin/tickets/:id/reply', auth('admin'), h(async (req, res) => {
  await db.query("UPDATE support_tickets SET reply=?, status='closed' WHERE id=?", [req.body.reply, req.params.id]);
  res.json({ ok: 1 });
}));

app.get('/api/admin/reviews', auth('admin'), h(async (req, res) => {
  const [r] = await db.query('SELECT r.*, p.name product_name, u.name user_name FROM reviews r JOIN products p ON p.id=r.product_id JOIN users u ON u.id=r.user_id ORDER BY r.id DESC');
  res.json(r);
}));

app.delete('/api/admin/reviews/:id', auth('admin'), h(async (req, res) => {
  await db.query('DELETE FROM reviews WHERE id=?', [req.params.id]);
  res.json({ ok: 1 });
}));

app.get('/api/admin/returns', auth('admin', 'seller'), h(async (req, res) => {
  const [r] = await db.query('SELECT rn.*, u.name user_name FROM returns rn JOIN orders o ON o.id=rn.order_id JOIN users u ON u.id=o.user_id ORDER BY rn.id DESC');
  res.json(r);
}));

app.patch('/api/admin/returns/:id', auth('admin', 'seller'), h(async (req, res) => {
  await db.query('UPDATE returns SET status=? WHERE id=?', [req.body.status, req.params.id]);
  res.json({ ok: 1 });
}));

// --- ADMIN DASHBOARD STATS ENDPOINTS ---

app.get('/api/admin/stats', auth('admin'), h(async (req, res) => {
  const days = { today: 1, 7: 7, 30: 30 }[req.query.range] || 7;
  const since = `CURDATE() - INTERVAL ${days - 1} DAY`;
  const [[t]] = await db.query(`SELECT COALESCE(SUM(total),0) revenue, COUNT(*) orders FROM orders WHERE created_at>=${since}`);
  const [[v]] = await db.query(`SELECT COUNT(*) views FROM product_views WHERE created_at>=${since}`);
  const [[r]] = await db.query(`SELECT COUNT(DISTINCT o.user_id) cust, COUNT(DISTINCT CASE WHEN (SELECT COUNT(*) FROM orders x WHERE x.user_id=o.user_id)>1 THEN o.user_id END) rep FROM orders o WHERE o.created_at>=${since}`);
  const [daily] = await db.query(`SELECT DATE_FORMAT(created_at,'%Y-%m-%d') d, COUNT(*) n FROM orders WHERE created_at>=${since} GROUP BY d`);
  const J = `FROM order_items i JOIN sub_orders so ON so.id=i.sub_order_id JOIN orders o ON o.id=so.order_id JOIN products p ON p.id=i.product_id LEFT JOIN categories c ON c.id=p.category_id WHERE o.created_at>=${since} AND so.cancelled=0`;
  const [popular] = await db.query(`SELECT p.name, SUM(i.qty) qty ${J} GROUP BY p.id,p.name ORDER BY qty DESC LIMIT 5`);
  const [cats] = await db.query(`SELECT COALESCE(c.name,'Other') name, SUM(i.qty) qty ${J} GROUP BY c.name ORDER BY c.name DESC LIMIT 5`);
  const [low] = await db.query("SELECT id,name,stock FROM products WHERE status='active' AND stock<=5 ORDER BY stock LIMIT 10");
  res.json({ ...t, views: v.views, cust: r.cust, rep: r.rep, daily, popular, cats, low });
}));

// ================= Step 16 & 17: AI Shopper, Smart Score & Visual Search =================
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
const loadPool = async () => {
  const [rows] = await db.query(PSEL + " WHERE p.status='active' AND p.stock>0");
  return rows.map(p => ({ ...p, _kind: kindOf(p), _colors: colorsOf(p) }));
};
const withScores = (pool, f) => pool.map(p => ({ ...p, _score: scoreOf(p, f) }));

// Smart Score & Weights (Step 17)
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
recomputeScores().catch(console.error);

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

// Personalised Recommended Endpoint (Step 17)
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
  res.json(ranked.slice(0, 20));
}));

// Visual Search Endpoint (Step 17)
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
const slim = p => ({ id: p.id, name: p.name, price: p.price, old_price: p.old_price, image: p.image, stock: p.stock, store: p.store, store_id: p.store_id, kind: p._kind, badge: p.badge, rating: p.rating, sold: p.sold, km: p.km });
const bundleOut = (b, i) => ({ title: titleOf(b, i), total: b.total, items: b.items.map(slim) });

const haversine = (a, b, c, d) => {
  const r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b);
  const x = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(x));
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

// Default admin seeding
(async () => {  
  const [[a]] = await db.query("SELECT id FROM users WHERE role='admin'");  
  if (!a) await db.query("INSERT INTO users(name,email,password,role) VALUES('Admin','admin@auraverse.com',?,'admin')", [await bcrypt.hash('admin123', 10)]);
})().catch(console.error);

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`API running on port ${PORT}`));